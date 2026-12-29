"""Identity adapters within Users and access."""

import hmac
import secrets
from datetime import timedelta

from fastapi import APIRouter, HTTPException, Request, Response
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request as Transport
from google.oauth2.id_token import verify_oauth2_token
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from pymongo.errors import DuplicateKeyError

from . import delivery
from .db import DEV, GOOGLE, MAIL, SECRET, atomic, db, now

router = APIRouter()
COOKIE = "mmm_session" if DEV else "__Host-mmm_session"


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Address(Input):
    email: EmailStr


class Proof(Input):
    challenge: str = Field(pattern=r"^[a-zA-Z0-9_-]{20,100}$")
    code: str = Field(pattern=r"^[0-9]{6}$")


class Credential(Input):
    credential: str = Field(max_length=8192)


def digest(value):
    return hmac.digest(SECRET.encode(), value.encode(), "sha256").hex()


def cookie(response, name, value, seconds):
    response.set_cookie(
        name, value, max_age=seconds, secure=not DEV, httponly=True, samesite="lax"
    )


SESSION_SECONDS = 7 * 86400


def session_id(request):
    return digest(request.cookies.get(COOKIE, ""))


def current(request: Request):
    session = db.sessions.find_one(
        {"_id": session_id(request), "expires_at": {"$gt": now()}}
    )
    user = session and db.users.find_one(
        {"_id": session["user_id"], "status": {"$ne": "disabled"}}
    )
    if not user:
        raise HTTPException(401, "Sign in to continue.")
    return user


def profile(user):
    return {
        "email": user["email"],
        "name": user["name"],
        "profile_completed": user.get("profile_completed", False),
    }


class Profile(Input):
    name: str = Field(min_length=1, max_length=60)


@router.patch("/me")
def edit(data: Profile, request: Request):
    user = current(request)
    db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"name": data.name, "profile_completed": True, "updated_at": now()}},
    )
    return {"name": data.name}


def finish(request, response, email, subject=None, name=None):
    # Both paths prove control of one address. Never merge separate user records.
    verified = not subject.startswith("dev:") if subject else delivery.MODE == "ses"
    user = db.users.find_one({"google_id": subject}) if subject else None
    if user and user["email"] != email:
        raise HTTPException(
            409, "Google account details changed. Account review required."
        )
    user = user or db.users.find_one({"email": email})
    if user and user.get("status") == "disabled":
        raise HTTPException(403, "Account disabled.")
    if (
        user
        and not verified
        and (user.get("email_verified") or user.get("google_id") != subject)
    ):
        raise HTTPException(403, "Use a verified sign-in method for this account.")
    stamp = now()
    fields = {"updated_at": stamp, "last_login_at": stamp}
    if verified:
        fields["email_verified"] = True
    if subject:
        fields["google_id"] = subject
    if not user:
        uid = db.users.insert_one(
            {
                "email": email,
                "name": (name or "").strip()[:60] or email.split("@")[0],
                "created_at": stamp,
                "profile_completed": False,
                "status": "active",
                "email_verified": verified,
                **fields,
            }
        ).inserted_id
    else:
        uid = user["_id"]
        query = {"_id": uid, "email": email, "status": {"$ne": "disabled"}}
        if subject:
            # Pin the stable Google subject on first use, including concurrent logins.
            query["google_id"] = {"$in": [None, subject]}
        if not verified:
            query["email_verified"] = {"$ne": True}
        if not db.users.update_one(query, {"$set": fields}).matched_count:
            raise HTTPException(409, "Account details do not match. Sign-in stopped.")
    db.sessions.delete_one({"_id": session_id(request)})
    key = secrets.token_urlsafe()
    db.sessions.insert_one(
        {
            "_id": digest(key),
            "user_id": uid,
            "created_at": stamp,
            "expires_at": stamp + timedelta(seconds=SESSION_SECONDS),
        }
    )
    cookie(response, COOKIE, key, SESSION_SECONDS)
    return {"signed_in": True, "next": "/dashboard"}


@router.post("/auth/email/start", status_code=202)
def start(data: Address, request: Request, response: Response):
    if not delivery.enabled():
        raise HTTPException(503, "Email delivery is disabled.")
    email = data.email.lower()
    challenge, flow = secrets.token_urlsafe(), secrets.token_urlsafe()
    code = f"{secrets.randbelow(1000000):06d}"
    stamp = now()

    def reserve():
        previous = db.challenges.find_one_and_replace(
            {"_id": email, "retry_at": {"$lte": stamp}},
            {
                "_id": email,
                "challenge": challenge,
                "flow": digest(flow),
                "transport": delivery.MODE,
                "proof": digest(challenge + code),
                "expires_at": stamp + timedelta(minutes=10),
                "attempts": 5,
                "retry_at": stamp + timedelta(seconds=30),
            },
            upsert=True,
        )
        delivery.reserve(
            digest(email), digest(request.client.host if request.client else "unknown")
        )
        return previous

    try:
        previous = atomic(reserve)
    except DuplicateKeyError:
        raise HTTPException(
            429,
            "Wait 30 seconds before requesting another code.",
            headers={"Retry-After": "30"},
        )
    if previous and delivery.MODE == "mailbox":
        (MAIL / (previous["challenge"] + ".txt")).unlink(missing_ok=True)
    try:
        # FastAPI runs this synchronous route in a worker thread. Never expose the provider ID.
        delivery.send(email, challenge, code)
    except HTTPException:
        # Retain the cooldown even if SES rejects the request.
        db.challenges.update_one(
            {"_id": email, "challenge": challenge},
            {"$unset": {"proof": ""}, "$set": {"attempts": 0}},
        )
        raise
    cookie(response, "mmm_flow", flow, 600)
    return {"challenge": challenge, "expires_in": 600, "retry_in": 30}


@router.post("/auth/email/verify")
def verify(data: Proof, request: Request, response: Response):
    if not delivery.enabled():
        raise HTTPException(503, "Email delivery is disabled.")
    query = {
        "challenge": data.challenge,
        "transport": delivery.MODE,
        "flow": digest(request.cookies.get("mmm_flow", "")),
        "expires_at": {"$gt": now()},
        "attempts": {"$gt": 0},
    }
    record = db.challenges.find_one_and_update(
        {**query, "proof": digest(data.challenge + data.code)},
        {"$set": {"attempts": 0}, "$unset": {"proof": ""}},
    )
    if not record:
        db.challenges.update_one(query, {"$inc": {"attempts": -1}})
        raise HTTPException(
            400, "Invalid or expired code. Check your code or request a new one."
        )
    response.delete_cookie("mmm_flow")
    if delivery.MODE == "mailbox":
        (MAIL / f"{data.challenge}.txt").unlink(missing_ok=True)
    return finish(request, response, record["_id"])


@router.post("/auth/google/start")
def google_start(response: Response):

    nonce, key = secrets.token_urlsafe(), secrets.token_urlsafe()
    db.google_flows.insert_one(
        {
            "_id": digest(key),
            "nonce": nonce,
            "expires_at": now() + timedelta(minutes=10),
        }
    )
    cookie(response, "mmm_google", key, 600)
    return {
        "client_id": GOOGLE,
        "nonce": nonce,
        "development": DEV,
        "email": delivery.enabled(),
        "mailbox": delivery.MODE == "mailbox" and DEV,
    }


@router.post("/auth/google")
def google(data: Credential, request: Request, response: Response):
    flow = db.google_flows.find_one_and_delete(
        {
            "_id": digest(request.cookies.get("mmm_google", "")),
            "expires_at": {"$gt": now()},
        }
    )
    if not flow:
        raise HTTPException(400, "Restart Google sign-in.")
    if DEV and not GOOGLE and data.credential == "simulate":
        key = request.cookies.get("mmm_simulator") or secrets.token_urlsafe()
        cookie(response, "mmm_simulator", key, 86400)
        sub = digest("simulator:" + key)
        return finish(
            request, response, f"test-{sub[:12]}@example.invalid", "dev:" + sub
        )
    if not GOOGLE:
        raise HTTPException(503, "Google sign-in is not configured.")
    try:
        claims = verify_oauth2_token(data.credential, Transport(), GOOGLE)
    except (ValueError, GoogleAuthError):
        raise HTTPException(400, "Could not verify Google sign-in.")
    email = claims.get("email", "").lower()
    if (
        not isinstance(claims.get("sub"), str)
        or not claims["sub"]
        or claims["sub"].startswith("dev:")
        or claims.get("nonce") != flow["nonce"]
        or claims.get("email_verified") is not True
        or not email
        or not (email.endswith("@gmail.com") or claims.get("hd"))
    ):
        raise HTTPException(403, "Verify this address using email instead.")
    return finish(request, response, email, claims["sub"], claims.get("name"))


@router.post("/auth/logout")
def logout(request: Request, response: Response):
    db.sessions.delete_one({"_id": digest(request.cookies.get(COOKIE, ""))})
    response.delete_cookie(COOKIE, secure=not DEV, httponly=True)
    return {"signed_in": False}


@router.post("/auth/logout-all")
def logout_all(request: Request, response: Response):
    user = current(request)
    db.sessions.delete_many({"user_id": user["_id"]})
    response.delete_cookie(COOKIE, secure=not DEV, httponly=True)
    return {"signed_in": False}

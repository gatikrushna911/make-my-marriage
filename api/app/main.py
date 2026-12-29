from contextlib import asynccontextmanager
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pymongo.errors import DuplicateKeyError

from . import access, events, expenses, identity, notifications, planning
from .db import DEV, ORIGIN, atomic, initialize
from .views import CountedEvent, Dashboard, Event, Invitation


@asynccontextmanager
async def lifespan(app):
    initialize()
    yield


app = FastAPI(title="Make My Marriage", version="0.1.0", lifespan=lifespan)
router = APIRouter(prefix="/api/v1")
router.include_router(identity.router)
User = Annotated[dict, Depends(identity.current)]


def trusted_origins(origin: str, development: bool) -> set[str]:
    allowed = {origin}
    parsed = urlsplit(origin)
    if development and parsed.hostname in {"127.0.0.1", "localhost"}:
        port = f":{parsed.port}" if parsed.port is not None else ""
        allowed.update(
            f"{parsed.scheme}://{host}{port}" for host in ("localhost", "127.0.0.1")
        )
    return allowed


ALLOWED_ORIGINS = trusted_origins(ORIGIN, DEV)


@app.middleware("http")
async def protect(request: Request, call_next):
    if (
        request.method not in {"GET", "HEAD", "OPTIONS"}
        and request.headers.get("origin") not in ALLOWED_ORIGINS
    ):
        return JSONResponse({"detail": "Invalid request origin."}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(DuplicateKeyError)
async def conflict(request, exc):
    return JSONResponse(
        {
            "detail": "An invitation or membership already exists. Refresh and review it."
        },
        409,
    )


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    error = exc.errors()[0]
    return JSONResponse({"detail": str(error["loc"][-1]) + " â€” " + error["msg"]}, 422)


@router.get("/me")
def me(user: User):
    m = access.membership(user)
    if m:
        access.plan(m["wedding_id"])
    return {
        **identity.profile(user),
        "role": m["role"] if m else None,
        "invitations": [] if m else access.inbox(user),
    }


@router.get("/member-invitations", response_model=list[Invitation])
def incoming(user: User):
    return access.inbox(user)


@router.post("/weddings", status_code=201)
def create(user: User, data: planning.Wedding):
    return atomic(lambda: planning.create(user, data))


@router.post("/member-invitations")
def invite(user: User, data: access.Offer):
    return atomic(lambda: access.invite(user, data))


@router.post("/member-invitations/{key}/{action}")
def respond(user: User, key: str, action: Literal["accept", "decline", "revoke"]):
    return atomic(lambda: access.respond(user, key, action))


@router.delete("/members/{key}")
def remove(user: User, key: str):
    return atomic(lambda: access.remove(user, key))


def view(user):
    member = access.membership(user)
    if not member:
        return {
            "state": "setup",
            "email": user["email"],
            "invitations": access.inbox(user),
        }
    wid, role = member["wedding_id"], member["role"]
    wedding = access.plan(wid)
    households = planning.households(wid) if role != "member" else {}
    ceremonies, tasks, rates = events.workspace(member, households)
    result = {
        "state": "ready",
        "email": user["email"],
        "role": role,
        "couple": wedding["couple"],
        "day": wedding.get("wedding_date"),
        "city": wedding.get("city"),
        "events": ceremonies,
        "tasks": tasks,
        "unread": notifications.unread(member),
    }
    if role == "admin":
        result.update(
            team=access.team(wedding, user),
            households=list(households.values()),
            summary={
                **expenses.summary(wedding, rates),
                "total_tasks": len(tasks),
                "completed_tasks": sum(t["status"] == "completed" for t in tasks),
                "wedding_guests": next(
                    (e["confirmed"] for e in ceremonies if e["name"] == "Wedding"), 0
                ),
            },
        )
    return result


@router.get("/dashboard", response_model=Dashboard)
def dashboard(user: User):
    return atomic(lambda: view(user))


@router.get("/events/{key}", response_model=CountedEvent | Event)
def event(user: User, key: str):
    for item in dashboard(user).get("events", []):
        if item["id"] == key:
            return item
    raise HTTPException(404, "Event unavailable.")


app.include_router(router)

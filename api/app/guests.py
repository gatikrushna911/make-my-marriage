"""Household invitations and event-scoped replies."""
import secrets
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import Field

from . import access, identity
from .db import atomic, db, now, oid

router = APIRouter()
User = Annotated[dict, Depends(identity.current)]
Token = Annotated[str, Header(alias="X-Invitation", max_length=128)]
Count = Annotated[int, Field(strict=True, ge=0, le=999)]


class Household(identity.Input):
    name: str = Field(min_length=1, max_length=90)
    side: Literal["bride", "groom", "both", "other"]
    adults: Count
    children: Count
    invitations: dict[str, Count]
    revision: int | None = None


class Reply(identity.Input):
    status: Literal["pending", "accepted", "declined"]
    adults: Count
    children: Count
    version: int = Field(ge=0)


def household(wid, gid):
    row = db.guests.find_one({"_id": gid, "wedding_id": wid, "status": "active"})
    if not row:
        raise HTTPException(404, "Household unavailable.")
    return row


def revision(row):
    return int(row["updated_at"].timestamp() * 1000)


def listing(wedding, guest=None):
    wid = wedding["_id"]
    scope = {"wedding_id": wid, "status": "active"}
    events = {e["_id"]: e for e in db.events.find(scope).sort("date")}
    query = dict(scope)
    if guest:
        query["guest_id"] = guest["_id"]
    by_guest = {}
    for a in db.event_attendance.find(query):
        e = events.get(a["event_id"])
        if not e:
            continue
        item = dict(event=str(e["_id"]), name=e["name"], date=e["date"],
                    venue=e["venue"]["name"], limit=a["invited_count"],
                    status=a["rsvp_status"], adults=a["adults"],
                    children=a["children"], version=a["version"])
        if not guest:
            item["id"] = str(a["_id"])
        by_guest.setdefault(a["guest_id"], []).append(item)
    result = []
    for g in [guest] if guest else db.guests.find(scope).sort("name"):
        rows = sorted(by_guest.get(g["_id"], []), key=lambda x: x["date"])
        item = dict(name=g["name"], adults=g["adults"], children=g["children"], replies=rows)
        if guest:
            couple = wedding["couple"]
            return {**item, "couple": couple["partner1_name"] + " and " + couple["partner2_name"]}
        result.append({**item, "id": str(g["_id"]), "side": g["side"], "revision": revision(g)})
    return result


@router.get("/households")
def households(user: User):
    return atomic(lambda: listing(access.admin(user)))


def store(wedding, data, key=None):
    wid = wedding["_id"]
    total = data.adults + data.children
    if not total:
        raise HTTPException(422, "Enter at least one household member.")
    choices = {oid(k): n for k, n in data.invitations.items()}
    available = {e["_id"] for e in db.events.find({"wedding_id": wid, "status": "active"}, {"_id": 1})}
    if choices.keys() - available or any(not 1 <= n <= total for n in choices.values()):
        raise HTTPException(422, "Check the selected events and invitation limits.")
    fields = dict(name=data.name, side=data.side, adults=data.adults,
                  children=data.children, updated_at=now())
    if key:
        gid = oid(key)
        if revision(household(wid, gid)) != data.revision:
            raise HTTPException(409, "This household changed. Reopen the editor.")
        db.guests.update_one({"_id": gid}, {"$set": fields})
    else:
        gid = db.guests.insert_one({**fields, "wedding_id": wid, "created_at": now(),
                                    "status": "active"}).inserted_id
    scope = {"guest_id": gid, "wedding_id": wid}
    for row in db.event_attendance.find(scope):
        eid = row["event_id"]
        if eid not in available:
            continue
        limit = choices.pop(eid, None)
        if row["status"] == "active" and limit:
            if (row["adults"] > data.adults or row["children"] > data.children
                    or row["adults"] + row["children"] > limit):
                raise HTTPException(409, "Correct the existing reply before reducing these limits.")
            if limit == row["invited_count"]:
                continue
            changes = {"invited_count": limit}
        elif not limit:
            if row["status"] == "withdrawn":
                continue
            changes = {"status": "withdrawn"}
        else:
            changes = dict(status="active", invited_count=limit, adults=0, children=0,
                           rsvp_status="pending")
        update = {"$set": {**changes, "updated_at": now()}, "$inc": {"version": 1}}
        if "rsvp_status" in changes:
            update["$unset"] = {"responded_at": "", "message": ""}
        db.event_attendance.update_one({"_id": row["_id"]}, update)
    for eid, limit in choices.items():
        db.event_attendance.insert_one({**scope, "event_id": eid, "invited_count": limit,
            "status": "active", "rsvp_status": "pending", "adults": 0, "children": 0,
            "created_at": now(), "updated_at": now(), "version": 0})
    return {"id": str(gid)}


@router.post("/households", status_code=201)
def create(user: User, data: Household):
    return atomic(lambda: store(access.admin(user), data))


@router.patch("/households/{key}")
def edit(user: User, key: str, data: Household):
    return atomic(lambda: store(access.admin(user), data, key))


def share(wedding, key, issue):
    scope = dict(wedding_id=wedding["_id"], guest_id=oid(key), type="rsvp", status="active")
    household(wedding["_id"], scope["guest_id"])
    db.public_links.update_many(scope, {"$set": {"status": "revoked", "updated_at": now()}})
    if not issue:
        return {"revoked": True}
    token = secrets.token_urlsafe(32)
    db.public_links.insert_one({**scope, "token_hash": identity.digest(token),
        "expires_at": now() + timedelta(days=30), "created_at": now(), "updated_at": now()})
    return {"token": token}


@router.post("/households/{key}/link")
def issue_link(user: User, key: str):
    return atomic(lambda: share(access.admin(user), key, True))


@router.delete("/households/{key}/link")
def revoke(user: User, key: str):
    return atomic(lambda: share(access.admin(user), key, False))


def resolve(token, lock=False):
    link = db.public_links.find_one({"token_hash": identity.digest(token), "type": "rsvp",
                                     "status": "active", "expires_at": {"$gt": now()}})
    if not link:
        raise HTTPException(404, "This invitation has expired or been revoked.")
    wid = link["wedding_id"]
    return access.plan(wid, lock), household(wid, link["guest_id"])


@router.get("/guest/invitation")
def invitation(token: Token):
    return atomic(lambda: listing(*resolve(token)))


def respond(wid, query, data):
    scope = {"wedding_id": wid, "status": "active"}
    row = db.event_attendance.find_one({**scope, **query})
    if not row or not db.events.find_one({**scope, "_id": row["event_id"]}):
        raise HTTPException(404, "Invitation unavailable.")
    g = household(wid, row["guest_id"])
    total = data.adults + data.children
    if row["version"] != data.version:
        raise HTTPException(409, "Reply changed. Refresh before updating it.")
    if (data.adults > g["adults"] or data.children > g["children"]
            or total > row["invited_count"] or (data.status == "accepted") != (total > 0)):
        raise HTTPException(422, "Check attendance against the household and invitation limits.")
    fields = dict(rsvp_status=data.status, adults=data.adults, children=data.children, updated_at=now())
    update = {"$set": fields, "$inc": {"version": 1}}
    if data.status == "pending":
        update["$unset"] = {"responded_at": ""}
    else:
        fields["responded_at"] = now()
    db.event_attendance.update_one({"_id": row["_id"]}, update)
    return {"version": data.version + 1}


@router.put("/attendance/{key}")
def correct(user: User, key: str, data: Reply):
    return atomic(lambda: respond(access.admin(user)["_id"], {"_id": oid(key)}, data))


@router.put("/guest/attendance/{event}")
def reply(token: Token, event: str, data: Reply):
    def save():
        wedding, g = resolve(token, True)
        return respond(wedding["_id"], {"guest_id": g["_id"], "event_id": oid(event)}, data)
    return atomic(save)

"""Task changes share the wedding lock with member removal and event edits."""
from typing import Literal

from fastapi import HTTPException
from pydantic import AwareDatetime, Field

from . import access
from .db import db, now, oid
from .identity import Input


class Assignment(Input):
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)
    owner: str
    event: str | None = None
    due: AwareDatetime
    priority: Literal["low", "medium", "high"]


class Edit(Assignment):
    revision: int = Field(ge=0)


class Progress(Input):
    status: Literal["todo", "in_progress", "completed", "cancelled"]
    revision: int = Field(ge=0)


def fields(wid, data):
    scope = {"wedding_id": wid, "status": "active"}
    owner = oid(data.owner)
    if not db.wedding_members.find_one({**scope, "_id": owner}):
        raise HTTPException(422, "Choose an active planner from this wedding.")
    if not 2000 <= data.due.year <= 2100:
        raise HTTPException(422, "Choose a deadline between 2000 and 2100.")
    values = dict(title=data.title, assigned_to=owner, due_date=data.due,
                  priority=data.priority, updated_at=now())
    if data.description:
        values["description"] = data.description
    if data.event is not None:
        event = oid(data.event)
        if not db.events.find_one({**scope, "_id": event}):
            raise HTTPException(422, "Choose an active ceremony from this wedding.")
        values["event_id"] = event
    return values


def create(user, data):
    wid = access.admin(user)["_id"]
    task = db.tasks.insert_one({
        **fields(wid, data), "wedding_id": wid, "status": "todo",
        "created_at": now(), "created_by": user["_id"],
    })
    return {"id": str(task.inserted_id)}


def update(user, key, data):
    member = access.membership(user)
    if not member:
        raise HTTPException(403, "Active membership required.")
    wid = member["wedding_id"]
    access.plan(wid, True)
    query = {"_id": oid(key), "wedding_id": wid, "status": {"$ne": "cancelled"}}
    if member["role"] != "admin":
        if not isinstance(data, Progress) or data.status == "cancelled":
            raise HTTPException(403, "Only partners can change assignments or cancel tasks.")
        query["assigned_to"] = member["_id"]
    row = db.tasks.find_one(query)
    if not row:
        raise HTTPException(404, "Task unavailable.")
    if data.revision != int(row["updated_at"].timestamp() * 1000):
        raise HTTPException(409, "This task changed. Reopen it to review the latest details.")
    if isinstance(data, Edit):
        values = fields(wid, data)
        change = {"$set": values}
        remove = {k: "" for k in ("description", "event_id") if k not in values}
        if remove:
            change["$unset"] = remove
    else:
        if data.status in ("todo", "in_progress") and not db.wedding_members.find_one({
            "_id": row.get("assigned_to"), "wedding_id": wid, "status": "active"
        }):
            raise HTTPException(409, "Assign an active planner before reopening this task.")
        change = {"$set": {"status": data.status, "updated_at": now()}}
    db.tasks.update_one(query, change)
    return {"id": key}

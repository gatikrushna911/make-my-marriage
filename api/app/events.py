from datetime import datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import AwareDatetime, Field

from .db import db, now, oid
from .identity import Input

IST = ZoneInfo("Asia/Kolkata")
SCHEDULE = {
    "Haldi": (-2, time(10, tzinfo=IST)),
    "Mehndi": (-2, time(15, 30, tzinfo=IST)),
    "Sangeet": (-1, time(19, tzinfo=IST)),
    "Wedding": (0, time(19, tzinfo=IST)),
    "Reception": (1, time(18, tzinfo=IST)),
}


def schedule(wid, uid, data):
    for name, (offset, start) in SCHEDULE.items():
        if name in data.ceremonies or name == "Wedding":
            db.events.insert_one(
                {
                    "wedding_id": wid,
                    "name": name,
                    "event_type": name.lower(),
                    "date": datetime.combine(data.day + timedelta(days=offset), start),
                    "venue": {"name": "To confirm"},
                    "status": "active",
                    "created_by": uid,
                    "created_at": now(),
                    "updated_at": now(),
                }
            )


def unassign(member):
    return db.tasks.update_many(
        {
            "wedding_id": member["wedding_id"],
            "assigned_to": member["_id"],
            "status": {"$in": ["todo", "in_progress"]},
        },
        {"$unset": {"assigned_to": ""}, "$set": {"updated_at": now()}},
    ).modified_count


def workspace(member, households):
    wid, role = member["wedding_id"], member["role"]
    scope = {"wedding_id": wid, "status": {"$ne": "cancelled"}}
    if role != "admin":
        scope["assigned_to"] = member["_id"]
    tasks = list(db.tasks.find(scope).sort("due_date"))
    query = {"wedding_id": wid, "status": "active"}
    if role != "admin":
        query["_id"] = {
            "$in": [
                t["event_id"]
                for t in tasks
                if t.get("event_id") and t["status"] != "completed"
            ]
        }
    ceremonies = []
    rates = {}
    for e in db.events.find(query).sort("date"):
        item = {
            "id": str(e["_id"]),
            "name": e["name"],
            "date": e["date"],
            "venue": e["venue"]["name"],
            "description": e.get("description", ""),
            "revision": int(e["updated_at"].timestamp() * 1000),
        }
        if role != "member":
            replies = list(
                db.event_attendance.find(
                    {
                        "wedding_id": wid,
                        "event_id": e["_id"],
                        "guest_id": {"$in": list(households)},
                        "status": "active",
                    }
                )
            )
            item.update(
                confirmed=sum(
                    a["adults"] + a["children"]
                    for a in replies
                    if a["rsvp_status"] == "accepted"
                ),
                pending=sum(a["rsvp_status"] == "pending" for a in replies),
            )
            if role == "admin":
                item["_pending_key"] = sorted((str(r["_id"]), r["version"]) for r in replies
                                              if r["rsvp_status"] == "pending")
            rates[e["_id"]] = item["confirmed"] * e.get("meal_rate_paise", 0)
        ceremonies.append(item)
    return (
        ceremonies,
        [
            {
                "id": str(t["_id"]),
                "owner": str(t["assigned_to"]) if t.get("assigned_to") else None,
                "event": str(t["event_id"]) if t.get("event_id") else None,
                "priority": t["priority"],
                "description": t.get("description", ""),
                "revision": int(t["updated_at"].timestamp() * 1000),
                "title": t["title"],
                "status": t["status"],
                "due": t["due_date"],
                "unassigned": "assigned_to" not in t,
            }
            for t in tasks
        ],
        rates,
    )


class Ceremony(Input):
    name: str = Field(min_length=1, max_length=60)
    date: AwareDatetime
    venue: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)


class EditCeremony(Ceremony):
    revision: int = Field(ge=0)


class Cancel(Input):
    revision: int = Field(ge=0)
    status: Literal["cancelled"]


def write(wedding, user, data, key=None):
    # access.admin has locked this wedding for the transaction.
    wid = wedding["_id"]
    active = {"wedding_id": wid, "status": "active"}
    current = None
    if key is not None:
        current = db.events.find_one({**active, "_id": oid(key)})
        if not current:
            raise HTTPException(404, "Event unavailable.")
        if data.revision != int(current["updated_at"].timestamp() * 1000):
            raise HTTPException(409, "This event changed. Close the editor and reopen it.")
        if current["name"] == "Wedding" and (
            isinstance(data, Cancel) or data.name != "Wedding"
        ):
            raise HTTPException(409, "The main Wedding can be rescheduled only.")
        if isinstance(data, Cancel):
            db.events.update_one(
                {"_id": current["_id"], "wedding_id": wid},
                {"$set": {"status": "cancelled", "updated_at": now()}},
            )
            return {"id": key}

    if not 2000 <= data.date.year <= 2100:
        raise HTTPException(422, "Choose a date between 2000 and 2100.")
    name = data.name
    normalized = name.casefold()
    if normalized == "wedding" and (not current or current["name"] != "Wedding"):
        raise HTTPException(409, "Edit the existing Wedding ceremony instead.")
    for other in db.events.find(active, {"name": 1, "date": 1}):
        if current and other["_id"] == current["_id"]:
            continue
        if other["name"].casefold() == normalized and other["date"] == data.date:
            raise HTTPException(409, "An event with this name and time already exists.")
    fields = {
        "name": name,
        "event_type": normalized if name.title() in SCHEDULE else "custom",
        "date": data.date,
        **({"description": data.description} if data.description else {}),
        "updated_at": now(),
    }
    if not current:
        result = db.events.insert_one({
            **active, **fields, "venue": {"name": data.venue},
            "created_by": user["_id"], "created_at": now(),
        })
        return {"id": str(result.inserted_id)}
    db.events.update_one(
        {"_id": current["_id"], "wedding_id": wid},
        {
            "$set": {**fields, "venue.name": data.venue},
            **({} if data.description else {"$unset": {"description": ""}}),
        },
    )
    if name == "Wedding":
        db.weddings.update_one({"_id": wid}, {"$set": {"wedding_date": data.date}})
    return {"id": key}

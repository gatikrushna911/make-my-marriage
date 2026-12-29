from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from .db import db, now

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
            rates[e["_id"]] = item["confirmed"] * e.get("meal_rate_paise", 0)
        ceremonies.append(item)
    return (
        ceremonies,
        [
            {
                "title": t["title"],
                "status": t["status"],
                "due": t["due_date"],
                "unassigned": "assigned_to" not in t,
            }
            for t in tasks
        ],
        rates,
    )

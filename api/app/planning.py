from datetime import date, datetime
from typing import Literal

from bson import Int64, ObjectId
from pydantic import Field

from . import access, events
from .db import db, now
from .identity import Input


class Wedding(Input):
    name: str = Field(min_length=1, max_length=20)
    partner: str = Field(min_length=1, max_length=20)
    city: str = Field(min_length=1, max_length=32)
    day: date = Field(ge=date(2000, 1, 1), le=date(2100, 12, 31))
    timezone: Literal["Asia/Kolkata"] = "Asia/Kolkata"
    budget_paise: int = Field(strict=True, ge=0, le=9999999900)
    ceremonies: set[Literal["Haldi", "Mehndi", "Sangeet", "Reception", "Wedding"]]


def create(user, data):
    wid = ObjectId()
    uid = user["_id"]
    access.activate(uid, wid, "admin")
    db.weddings.insert_one(
        {
            "_id": wid,
            "slug": str(wid),
            "created_by": uid,
            "couple": {"partner1_name": data.name, "partner2_name": data.partner},
            "city": data.city,
            "wedding_date": datetime.combine(data.day, events.SCHEDULE["Wedding"][1]),
            "budget_paise": Int64(data.budget_paise),
            "currency": "INR",
            "timezone": data.timezone,
            "settings": {"site_public": False},
            "status": "active",
            "created_at": now(),
            "updated_at": now(),
        }
    )
    events.schedule(wid, uid, data)
    return {"id": str(wid)}


def households(wid):
    return {
        g["_id"]: g["name"]
        for g in db.guests.find({"wedding_id": wid, "status": "active"}, {"name": 1})
    }

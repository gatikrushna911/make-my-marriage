"""Partner-managed supplier records. Only linked bills affect spending."""
from typing import Literal

from bson import Int64
from fastapi import HTTPException
from pydantic import EmailStr, Field

from .db import db, now, oid
from .identity import Input


class Vendor(Input):
    name: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=60)
    phone: str = Field(default="", max_length=32)
    email: EmailStr | None = None
    quote_paise: int | None = Field(default=None, strict=True, ge=0, le=9999999900)
    status: Literal["shortlisted", "booked", "completed", "cancelled"]
    events: list[str]
    revision: int | None = None


class Link(Input):
    vendor: str | None
    version: int = Field(ge=0)


def listing(wid):
    active = {"wedding_id": wid, "status": "active"}
    events = {e["_id"] for e in db.events.find(active, {"_id": 1})}
    links = {}
    for link in db.vendor_event_links.find(active):
        if link["event_id"] in events:
            links.setdefault(link["vendor_id"], []).append(str(link["event_id"]))
    return [
        dict(id=str(v["_id"]), name=v["name"], category=v["category"],
             phone=v.get("phone", ""), email=v.get("email", ""),
             quote_paise=v.get("quote_paise"), status=v["status"],
             revision=int(v["updated_at"].timestamp() * 1000),
             events=links.get(v["_id"], []))
        for v in db.vendors.find({"wedding_id": wid}).sort("name")
    ]


def find(wid, key):
    row = db.vendors.find_one({"wedding_id": wid, "_id": oid(key)})
    if not row:
        raise HTTPException(404, "Vendor unavailable.")
    return row


def write(wedding, data, key=None):
    wid = wedding["_id"]
    selected = {oid(value) for value in data.events}
    if db.events.count_documents({"wedding_id": wid, "status": "active",
                                  "_id": {"$in": list(selected)}}) != len(selected):
        raise HTTPException(422, "Choose active ceremonies from this wedding.")
    stamp = now()
    fields = dict(name=data.name, category=data.category, status=data.status, updated_at=stamp)
    if data.email:
        fields["email"] = str(data.email)
    if data.phone:
        fields["phone"] = data.phone
    if data.quote_paise is not None:
        fields["quote_paise"] = Int64(data.quote_paise)
    if key:
        row = find(wid, key)
        if data.revision != int(row["updated_at"].timestamp() * 1000):
            raise HTTPException(409, "Vendor changed. Reopen the editor to review it.")
        vid = row["_id"]
        update = {"$set": fields}
        missing = {k: "" for k in ("phone", "email", "quote_paise") if k not in fields}
        if missing:
            update["$unset"] = missing
        db.vendors.update_one({"wedding_id": wid, "_id": vid}, update)
    else:
        vid = db.vendors.insert_one({**fields, "wedding_id": wid, "created_at": stamp}).inserted_id
    scope = {"wedding_id": wid, "vendor_id": vid}
    if data.status == "cancelled":
        selected.clear()
    db.vendor_event_links.update_many(
        {**scope, "event_id": {"$nin": list(selected)}, "status": "active"},
        {"$set": {"status": "removed", "updated_at": stamp}},
    )
    for eid in selected:
        db.vendor_event_links.update_one(
            {**scope, "event_id": eid},
            {"$set": {"status": "active", "updated_at": stamp}, "$setOnInsert": {"created_at": stamp}},
            upsert=True,
        )
    return {"id": str(vid)}


def eligible(wid, key):
    row = find(wid, key)
    if row["status"] not in ("booked", "completed"):
        raise HTTPException(422, "Choose a booked or completed vendor.")
    return row["_id"]


def link(wedding, key, data):
    wid = wedding["_id"]
    change = {"$inc": {"version": 1}, "$set": {"updated_at": now()}}
    if data.vendor:
        change["$set"]["vendor_id"] = eligible(wid, data.vendor)
    else:
        change["$unset"] = {"vendor_id": ""}
    result = db.expenses.update_one({"_id": oid(key), "wedding_id": wid, "status": "active",
                                    "version": data.version}, change)
    if not result.matched_count:
        raise HTTPException(409, "Expense changed. Review the latest details.")
    return {"id": key}

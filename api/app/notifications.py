"""Compute current reminders from the member-scoped dashboard. Store only acknowledgements."""
from datetime import timedelta

from fastapi import HTTPException
from pymongo import UpdateOne

from . import access
from .db import db, now
from .identity import Input, digest


class Acknowledge(Input):
    ids: list[str]


def feed(member, data, acknowledge=None):
    stamp = now()
    scope = dict(wedding_id=member["wedding_id"], member_id=member["_id"], channel="in_app")
    items = []

    def add(kind, target, title, detail, fingerprint):
        key = digest(f'{member["_id"]}:{kind}:{fingerprint}')
        items.append(dict(id=key, kind=kind, target=target, title=title, detail=detail))

    tasks = [t for t in data["tasks"] if t["status"] != "completed"]
    late = [t for t in tasks if t["due"] < stamp]
    if late:
        add("overdue", "tasks", f"{len(late)} overdue task" + ("s" if len(late) != 1 else ""),
            late[0]["title"], sorted((t["id"], t["revision"]) for t in late))
    unassigned = [t for t in tasks if t["unassigned"]]
    if unassigned:
        add("unassigned", "tasks", "Tasks need an owner", str(len(unassigned)) + " unassigned",
            sorted(t["id"] for t in unassigned))
    for t in tasks:
        if stamp <= t["due"] <= stamp + timedelta(days=2):
            add("due", "tasks", t["title"], t["due"], (t["id"], t["revision"]))
    summary = data.get("summary")
    if summary:
        over = summary["projected_paise"] - summary["budget_paise"]
        if summary["budget_paise"] and over > 0:
            add("overrun", "budget", "Projected overrun", over,
                (summary["budget_paise"], summary["projected_paise"]))
        for b in summary["bills"]:
            balance = b["amount_paise"] - sum(p["amount_paise"] for p in b["payments"])
            if balance:
                add("balance", "budget", b["name"], balance, (b["id"], b["version"]))
    for e in data["events"]:
        if summary and e["pending"]:
            add("pending", "guests", e["name"], e["pending"],
                (e["id"], e["_pending_key"]))
        if e["date"] >= stamp:
            add("event", "events", e["name"], e["date"], (e["id"], e["revision"]))

    if not items:
        return []
    keys = [n["id"] for n in items]
    seen = {r["dedupe_key"] for r in db.notifications.find(
        {**scope, "dedupe_key": {"$in": keys}, "read_at": {"$exists": True}}, {"dedupe_key": 1}
    )}
    if acknowledge:
        requested = set(acknowledge) - seen
        changes = []
        for n in items:
            if n["id"] in requested:
                changes.append(UpdateOne({**scope, "dedupe_key": n["id"]}, {
                    "$setOnInsert": {"created_at": stamp, "kind": n["kind"], "due_at": stamp},
                    "$set": {"updated_at": stamp, "state": "visible", "read_at": stamp}
                }, upsert=True))
                seen.add(n["id"])
        if changes:
            db.notifications.bulk_write(changes)
    for n in items:
        n["read"] = n["id"] in seen
    return items


def preview(user):
    member = access.membership(user)
    if not member or member["role"] != "admin":
        raise HTTPException(403, "Partner access required.")
    wid = member["wedding_id"]
    access.plan(wid)
    scope = {"wedding_id": wid, "status": "active"}
    events = {e["_id"]: e["name"] for e in db.events.find(scope).sort("date")}
    pending = {}
    for r in db.event_attendance.find({**scope, "rsvp_status": "pending"}):
        if r["event_id"] in events:
            pending.setdefault(r["guest_id"], set()).add(r["event_id"])
    return [{"name": g["name"], "events": [name for eid, name in events.items()
                                           if eid in pending[g["_id"]]]}
            for g in db.guests.find(scope).sort("name") if g["_id"] in pending]

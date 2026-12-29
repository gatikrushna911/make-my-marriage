"""Membership and invitation operations. Call mutations in a transaction."""

import secrets
from datetime import timedelta
from typing import Literal

from fastapi import HTTPException

from . import events
from .db import db, now, oid
from .identity import Address, digest


class Offer(Address):
    role: Literal["admin", "manager", "member"]


def membership(user):
    return db.wedding_members.find_one({"user_id": user["_id"], "status": "active"})


def activate(uid, wid, role):
    if db.wedding_members.find_one({"user_id": uid, "status": "active"}):
        raise HTTPException(409, "You already have an active wedding.")
    db.wedding_members.update_one(
        {"user_id": uid, "wedding_id": wid},
        {
            "$set": {
                "role": role,
                "status": "active",
                "joined_at": now(),
                "updated_at": now(),
            },
            "$unset": {"removed_at": ""},
            "$setOnInsert": {"created_at": now()},
        },
        upsert=True,
    )


def plan(wid, lock=False):
    query = {"_id": wid, "status": "active"}
    # Serialize team changes against this wedding so two transactions cannot both take the partner slot.
    wedding = (
        db.weddings.find_one_and_update(query, {"$currentDate": {"updated_at": True}})
        if lock
        else db.weddings.find_one(query)
    )
    if not wedding:
        raise HTTPException(404, "Wedding unavailable.")
    return wedding


def admin(user):
    member = membership(user)
    if not member or member["role"] != "admin":
        raise HTTPException(403, "Partner access required.")
    return plan(member["wedding_id"], True)


def partner_slot(wedding, role, author):
    if role == "admin" and (
        wedding["created_by"] != author
        or db.wedding_members.count_documents(
            {"wedding_id": wedding["_id"], "status": "active", "role": "admin"}
        )
        >= 2
    ):
        raise HTTPException(403, "Only the creator can invite one partner.")


def pending():
    return {"status": "pending", "expires_at": {"$gt": now()}}


def inbox(user):
    offers = []
    for row in db.member_invitations.find({**pending(), "email": user["email"]}):
        wedding = db.weddings.find_one({"_id": row["wedding_id"], "status": "active"})
        if wedding:
            couple = wedding["couple"]
            offers.append(
                {
                    "id": str(row["_id"]),
                    "role": row["role"],
                    "title": couple["partner1_name"]
                    + " and "
                    + couple["partner2_name"],
                }
            )
    return offers


def team(wedding, user):
    wid = wedding["_id"]
    members = []
    for row in db.wedding_members.find({"wedding_id": wid, "status": "active"}):
        person = db.users.find_one({"_id": row["user_id"]})
        members.append(
            {
                "id": str(row["_id"]),
                "email": person["email"],
                "role": row["role"],
                "removable": row["user_id"] not in (user["_id"], wedding["created_by"])
                and (row["role"] != "admin" or wedding["created_by"] == user["_id"]),
            }
        )
    offers = [
        {"id": str(i["_id"]), "email": i["email"], "role": i["role"]}
        for i in db.member_invitations.find({**pending(), "wedding_id": wid})
    ]
    return {
        "members": members,
        "pending": offers,
        "partner_open": user["_id"] == wedding["created_by"]
        and sum(p["role"] == "admin" for p in members + offers) == 1,
    }


def invite(user, data):
    wedding = admin(user)
    wid = wedding["_id"]
    email = data.email.lower()
    person = db.users.find_one({"email": email})
    if person and db.wedding_members.find_one(
        {"user_id": person["_id"], "wedding_id": wid, "status": "active"}
    ):
        raise HTTPException(409, "Already on the team.")
    partner_slot(wedding, data.role, user["_id"])
    db.member_invitations.update_many(
        {"wedding_id": wid, "status": "pending", "expires_at": {"$lte": now()}},
        {"$set": {"status": "expired", "updated_at": now()}},
    )
    existing = db.member_invitations.find_one(
        {"wedding_id": wid, "email": email, **pending()}
    )
    if existing and existing["role"] == data.role:
        return {"id": str(existing["_id"])}
    key = db.member_invitations.insert_one(
        {
            "wedding_id": wid,
            "email": email,
            "role": data.role,
            "invited_by": user["_id"],
            "token_hash": digest(secrets.token_urlsafe()),
            "status": "pending",
            "expires_at": now() + timedelta(days=7),
            "created_at": now(),
            "updated_at": now(),
        }
    ).inserted_id
    return {"id": str(key)}


def respond(user, key, action):
    query = {"_id": oid(key), **pending()}
    update = {
        "updated_at": now(),
        "status": {"revoke": "revoked", "accept": "accepted", "decline": "declined"}[
            action
        ],
    }
    if action == "revoke":
        query["wedding_id"] = admin(user)["_id"]
    else:
        query["email"] = user["email"]
    offer = db.member_invitations.find_one(query)
    if not offer:
        raise HTTPException(404, "Invitation unavailable. Ask for a new invitation.")
    if action == "accept":
        wedding = plan(offer["wedding_id"], True)
        partner_slot(wedding, offer["role"], offer["invited_by"])
        activate(user["_id"], wedding["_id"], offer["role"])
        update.update(accepted_by=user["_id"], accepted_at=now())
    db.member_invitations.update_one(query, {"$set": update})
    return {"status": update["status"]}


def remove(user, key):
    wedding = admin(user)
    row = db.wedding_members.find_one(
        {"_id": oid(key), "wedding_id": wedding["_id"], "status": "active"}
    )
    if (
        not row
        or row["user_id"] in (user["_id"], wedding["created_by"])
        or (row["role"] == "admin" and user["_id"] != wedding["created_by"])
    ):
        raise HTTPException(404, "Member unavailable.")
    db.wedding_members.update_one(
        {"_id": row["_id"], "wedding_id": wedding["_id"]},
        {"$set": {"status": "removed", "removed_at": now(), "updated_at": now()}},
    )
    db.member_invitations.update_many(
        {
            "wedding_id": wedding["_id"],
            "invited_by": row["user_id"],
            "status": "pending",
        },
        {"$set": {"status": "revoked", "updated_at": now()}},
    )
    return {"unassigned": events.unassign(row)}

from datetime import date, datetime, time
from typing import Literal

from bson import Int64
from fastapi import HTTPException
from pydantic import Field

from .db import db, now, oid
from .events import IST
from . import vendors
from .identity import Input

MAX = 9999999900


class Budget(Input):
    budget_paise: int = Field(strict=True, ge=0, le=MAX)
    expected_paise: int = Field(strict=True, ge=0, le=MAX)


class Rate(Input):
    rate_paise: int = Field(strict=True, ge=0, le=MAX)
    expected_paise: int = Field(strict=True, ge=0, le=MAX)


class Expense(Input):
    name: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=50)
    kind: Literal["standard", "meal_bill"] = "standard"
    event: str | None = None
    vendor: str | None = None
    amount_paise: int = Field(strict=True, ge=1, le=MAX)
    expense_date: date = Field(ge=date(2000, 1, 1), le=date(2100, 12, 31))


class Version(Input):
    version: int = Field(strict=True, ge=0)


class Payment(Version):
    payment_id: str = Field(min_length=1, max_length=100)
    amount_paise: int = Field(strict=True, ge=1, le=MAX)


def conflict():
    raise HTTPException(409, "This record changed. Review the latest amounts before retrying.")


def set_budget(wedding, data):
    if wedding["budget_paise"] != data.expected_paise:
        conflict()
    db.weddings.update_one({"_id": wedding["_id"]},
                           {"$set": {"budget_paise": Int64(data.budget_paise)}})
    return {"budget_paise": data.budget_paise}


def event(wid, key):
    row = db.events.find_one({"_id": oid(key), "wedding_id": wid, "status": "active"})
    if not row:
        raise HTTPException(404, "Ceremony unavailable.")
    return row


def set_rate(wedding, key, data):
    row = event(wedding["_id"], key)
    if row.get("meal_rate_paise", 0) != data.expected_paise:
        conflict()
    db.events.update_one({"_id": row["_id"], "wedding_id": wedding["_id"]},
                         {"$set": {"meal_rate_paise": Int64(data.rate_paise), "updated_at": now()}})
    return {"rate_paise": data.rate_paise}


def public_bill(row):
    return dict(id=str(row["_id"]), name=row["name"], category=row["category"],
                vendor=str(row["vendor_id"]) if row.get("vendor_id") else None,
                kind=row["kind"], event=str(row["event_id"]) if row.get("event_id") else None,
                amount_paise=row["amount_paise"], expense_date=row["expense_date"],
                version=row["version"], payments=[
                    {"amount_paise": p["amount_paise"], "paid_at": p["paid_at"],
                     "payment_id": p["payment_id"]} for p in row["payments"]])


def create(wedding, data):
    wid = wedding["_id"]
    row = dict(wedding_id=wid, name=data.name, category=data.category, kind=data.kind,
               currency="INR", amount_paise=Int64(data.amount_paise), status="active",
               expense_date=datetime.combine(data.expense_date, time(0, tzinfo=IST)),
               payments=[], version=0, created_at=now(), updated_at=now())
    if data.vendor:
        row["vendor_id"] = vendors.eligible(wid, data.vendor)
    if data.event:
        row["event_id"] = event(wid, data.event)["_id"]
    if data.kind == "meal_bill":
        if not data.event:
            raise HTTPException(422, "Choose a ceremony for the meal bill.")
        if db.expenses.find_one({"wedding_id": wid, "event_id": row["event_id"],
                                 "kind": "meal_bill", "status": "active"}):
            raise HTTPException(409, "This ceremony already has a meal bill.")
    db.expenses.insert_one(row)
    return public_bill(row)


def change(wedding, user, key, data):
    query = {"wedding_id": wedding["_id"], "_id": oid(key), "status": "active"}
    row = db.expenses.find_one(query)
    if not row:
        raise HTTPException(404, "Expense unavailable.")
    payments = row["payments"]
    query["version"] = data.version
    update = {"$inc": {"version": 1}, "$set": {"updated_at": now()}}
    if isinstance(data, Payment):
        for p in payments:
            if p["payment_id"] == data.payment_id:
                if p["amount_paise"] != data.amount_paise or p["paid_by"] != user["_id"]:
                    conflict()
                return public_bill(row)
        if row["version"] != data.version:
            conflict()
        if len(payments) >= 20:
            raise HTTPException(409, "This expense already has 20 payments.")
        remaining = row["amount_paise"] - sum(p["amount_paise"] for p in payments)
        if data.amount_paise > remaining:
            raise HTTPException(422, "Payment exceeds the remaining balance.")
        query["payments.payment_id"] = {"$ne": data.payment_id}
        update["$push"] = {"payments": dict(payment_id=data.payment_id, paid_at=now(),
            paid_by=user["_id"], amount_paise=Int64(data.amount_paise))}
    else:
        if payments:
            raise HTTPException(409, "Only unpaid expenses can be voided.")
        update["$set"]["status"] = "void"
    result = db.expenses.find_one_and_update(query, update, return_document=True)
    if not result:
        conflict()
    return public_bill(result)



def summary(wedding, estimates):
    bills = list(db.expenses.find({"wedding_id": wedding["_id"], "status": "active"}))
    committed = sum(b["amount_paise"] for b in bills)
    paid = sum(p["amount_paise"] for b in bills for p in b["payments"])
    covered = {b["event_id"] for b in bills if b["kind"] == "meal_bill"}
    return {
        "bills": [public_bill(row) for row in sorted(bills, key=lambda b: b["expense_date"], reverse=True)],
        "rates": {str(e["_id"]): e.get("meal_rate_paise", 0) for e in db.events.find(
            {"wedding_id": wedding["_id"], "status": "active"}, {"meal_rate_paise": 1})},
        "budget_paise": wedding["budget_paise"],
        "committed_paise": committed,
        "paid_paise": paid,
        "balance_paise": committed - paid,
        "projected_paise": committed
        + sum(v for k, v in estimates.items() if k not in covered),
    }

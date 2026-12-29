from .db import db


def summary(wedding, estimates):
    bills = list(db.expenses.find({"wedding_id": wedding["_id"], "status": "active"}))
    committed = sum(b["amount_paise"] for b in bills)
    paid = sum(p["amount_paise"] for b in bills for p in b["payments"])
    covered = {b["event_id"] for b in bills if b["kind"] == "meal_bill"}
    return {
        "budget_paise": wedding["budget_paise"],
        "committed_paise": committed,
        "paid_paise": paid,
        "balance_paise": committed - paid,
        "projected_paise": committed
        + sum(v for k, v in estimates.items() if k not in covered),
    }

"""OTP transport. Live delivery requires explicit opt-in and a verified sender."""

import logging
import os
from datetime import timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

from .db import DEV, MAIL, db, now
from .ses import EmailError, send_email

logger = logging.getLogger(__name__)
MODE = os.getenv("MMM_EMAIL_MODE") or os.getenv(
    "EMAIL_PROVIDER", "mailbox" if DEV else "disabled"
)
SENDER = (os.getenv("SES_FROM_EMAIL") or os.getenv("MMM_SES_FROM", "")).strip()
REGION = os.getenv("AWS_REGION", os.getenv("MMM_SES_REGION", "ap-south-1")).strip()


def enabled():
    return (MODE == "mailbox" and DEV) or (MODE == "ses" and bool(SENDER and REGION))


def quota(key, limit, stamp, cutoff, expiry):
    # Atomic sliding window. The unique key rejects an upsert when the window is full.
    active = {
        "$filter": {
            "input": {"$ifNull": ["$hits", []]},
            "as": "hit",
            "cond": {"$gt": ["$$hit", cutoff]},
        }
    }
    try:
        db.auth_rate_limits.update_one(
            {
                "_id": key,
                "$or": [
                    {f"hits.{limit - 1}": {"$exists": False}},
                    {"hits.0": {"$lte": cutoff}},
                ],
            },
            [
                {
                    "$set": {
                        "hits": {"$concatArrays": [active, [stamp]]},
                        "expires_at": expiry,
                    }
                }
            ],
            upsert=True,
        )
    except DuplicateKeyError:
        raise HTTPException(429, "Sign-in code limit reached. Please try again later.")


def reserve(address, ip):
    stamp = now()
    hour = timedelta(hours=1)
    for key, limit in (("email:" + address, 5), ("ip:" + ip, 30)):
        quota(key, limit, stamp, stamp - hour, stamp + hour)
    midnight = stamp.astimezone(ZoneInfo("Asia/Kolkata")).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    quota(
        "day:" + midnight.date().isoformat(),
        100,
        stamp,
        midnight - timedelta(milliseconds=1),
        midnight + timedelta(days=1),
    )


def content(code):
    text = f"Your Make My Marriage sign-in code is {code}. It expires in 10 minutes. Never share it. If you did not request it, ignore this email."
    html = f"""<div style="background:#faf9f3;color:#122f29;padding:28px;font:16px/1.6 Arial,sans-serif">
    <div style="max-width:480px;margin:auto"><h2 style="font-family:Georgia;color:#164e40">Make My Marriage</h2>
    <p>Use this code to sign in within 10 minutes.</p>
    <strong style="font-size:30px;letter-spacing:6px;color:#164e40">{code}</strong>
    <p>Never share your code. If you didn't request it, ignore this email.</p>
    <em style="font-family:Georgia">Many celebrations. One shared plan.</em></div></div>"""
    return text, html


def send(email: str, challenge: str, code: str) -> str | None:
    if not enabled():
        raise HTTPException(503, "Email sign-in is disabled.")
    try:
        if MODE == "mailbox":
            MAIL.mkdir(parents=True, exist_ok=True)
            (MAIL / f"{challenge}.txt").write_text(
                f"{email}\n{code}\n", encoding="utf8"
            )
            return None
        text, html = content(code)
        return send_email(
            email,
            "Your Make My Marriage sign-in code",
            text,
            html,
            sender=SENDER,
            region=REGION,
        )
    except (EmailError, OSError) as exc:
        logger.warning(
            "Sign-in delivery failed (%s)",
            str(exc) if isinstance(exc, EmailError) else "mailbox",
        )
        raise HTTPException(503, "Unable to send a code. Try again later.") from None

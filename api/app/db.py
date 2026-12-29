import json
import os
import secrets
from datetime import UTC, datetime
from pathlib import Path

from bson import ObjectId
from dotenv import dotenv_values, load_dotenv
from fastapi import HTTPException
from pymongo import MongoClient

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env", interpolate=False)
DEV = os.getenv("MMM_ENV", "development") == "development"
ORIGIN = os.getenv("MMM_ORIGIN", "http://127.0.0.1:3300")
SECRET = os.getenv("MMM_SECRET") or (secrets.token_urlsafe() if DEV else "")
GOOGLE = os.getenv("MMM_GOOGLE_CLIENT_ID")
MAIL = ROOT / ".local/mail"
if not DEV and (len(SECRET) < 32 or not ORIGIN.startswith("https://")):
    raise RuntimeError("Configure MMM_SECRET and an HTTPS origin")


def cluster_client():
    uri = os.getenv("MMM_MONGO_URI", "").strip()
    credentials = {}
    if not uri:
        atlas = dotenv_values(
            ROOT / "atlas-credentials.env", encoding="utf-8-sig", interpolate=False
        )
        uri = (atlas.get("MONGODB_URI") or "").strip()
        username, password = (
            atlas.get("MONGODB_USERNAME"),
            atlas.get("MONGODB_PASSWORD"),
        )
        if username and password:
            # Pass raw credentials separately, including any reserved URI characters.
            scheme, separator, address = uri.partition("://")
            uri = scheme + separator + address.rsplit("@", 1)[-1]
            credentials = {"username": username, "password": password}
    if not uri.startswith(("mongodb+srv://", "mongodb://")):
        raise RuntimeError("Configure atlas-credentials.env or MMM_MONGO_URI in .env.")
    return MongoClient(
        uri, **credentials, tz_aware=True, serverSelectionTimeoutMS=10000
    )


client = cluster_client()
db = client[os.getenv("MMM_DATABASE") or "make_my_marriage"]


def initialize():
    hello = client.admin.command("hello")
    if not hello.get("setName") and hello.get("msg") != "isdbgrid":
        raise RuntimeError("Use a transaction-capable MongoDB cluster.")
    plan = json.loads((ROOT / "data/mongo-model.json").read_text(encoding="utf8"))
    existing = set(db.list_collection_names())
    for name in [
        "users",
        "weddings",
        "wedding_members",
        "member_invitations",
        "events",
        "tasks",
        "guests",
        "event_attendance",
        "expenses",
        "vendors",
        "vendor_event_links",
        "invitation_designs",
        "public_links",
        "notifications",
    ]:
        if name not in existing:
            db.create_collection(name, validator=plan[name]["validator"])
        for idx in plan[name]["indexes"]:
            db[name].create_index(list(idx["keys"].items()), **idx["options"])
    db.sessions.create_index("user_id")
    for name in [
        "sessions",
        "challenges",
        "google_flows",
        "auth_rate_limits",
    ]:
        db[name].create_index("expires_at", expireAfterSeconds=0)


def now():
    return datetime.now(UTC)


def oid(value):
    if not ObjectId.is_valid(value):
        raise HTTPException(404, "Record unavailable.")
    return ObjectId(value)


def atomic(work):
    # Bind the session so reads and writes across module boundaries share the transaction.
    with client.start_session().bind() as session:
        return session.with_transaction(lambda _: work())

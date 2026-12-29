import os
import secrets
from datetime import timedelta
from pathlib import Path

import pytest
from bson import json_util
from dotenv import dotenv_values
from fastapi.testclient import TestClient

# Never inherit the application's connection for destructive integration tests.
config = dotenv_values(Path(__file__).resolve().parents[2] / ".env", interpolate=False)
test_uri = os.getenv("MMM_TEST_MONGO_URI") or config.get("MMM_TEST_MONGO_URI")
if not test_uri and os.getenv("MMM_ISOLATED_ATLAS_TESTS") != "1":
    pytest.skip(
        "Provide MMM_TEST_MONGO_URI for cluster integration tests",
        allow_module_level=True,
    )
test_name = "mmm_test_" + secrets.token_hex(10)
os.environ.update(
    MMM_DATABASE=test_name,
    MMM_ENV="development",
    MMM_MONGO_URI=test_uri or "",
    MMM_EMAIL_MODE="mailbox",
    MMM_GOOGLE_CLIENT_ID="",
)
from api.app.db import MAIL, ORIGIN, ROOT, client, db, now
from api.app.main import app, view


@pytest.fixture(scope="module", autouse=True)
def database():
    assert db.name == test_name and test_name.startswith("mmm_test_")
    assert test_name not in client.list_database_names()
    with TestClient(app):
        yield
    assert db.name == test_name
    client.drop_database(db.name)


def browser():
    return TestClient(
        app, base_url="http://testserver/api/v1/", headers={"Origin": ORIGIN}
    )


def challenge(c, email):
    r = c.post("auth/email/start", json={"email": email})
    assert r.status_code == 202 and "code" not in r.json(), r.text
    key = r.json()["challenge"]
    return {"challenge": key, "code": (MAIL / f"{key}.txt").read_text().splitlines()[1]}


def login(email):
    c = browser()
    proof = challenge(c, email)
    assert c.post("auth/email/verify", json=proof).is_success
    assert c.post("auth/email/verify", json=proof).status_code == 400
    return c


plan = {
    "name": "Priya",
    "partner": "Dev",
    "day": "2027-11-20",
    "city": "Pune",
    "ceremonies": ["Haldi"],
    "budget_paise": 50000000,
}


def test_shared():
    a, b, c = [login(x + "@example.com") for x in ("creator", "partner", "third")]
    assert a.post("weddings", json=plan).status_code == 201
    assert a.post("weddings", json=plan).status_code == 409
    data = {"email": "PARTNER@example.com", "role": "admin"}
    offer = a.post("member-invitations", json=data).json()
    assert offer == a.post("member-invitations", json=data).json()
    path = "member-invitations/" + offer["id"] + "/accept"
    assert c.post(path).status_code == 404
    assert c.get("dashboard").json()["invitations"] == []
    assert b.post(path).is_success
    assert b.post(path).status_code == 404
    shared = b.get("dashboard").json()
    assert shared["events"] == a.get("dashboard").json()["events"]
    assert (
        b.post(
            "member-invitations", json={**data, "email": "extra@example.com"}
        ).status_code
        == 403
    )
    assert c.post("weddings", json={**plan, "name": "Other"}).is_success
    assert c.get("events/" + shared["events"][0]["id"]).status_code == 404
    member = next(
        m for m in shared["team"]["members"] if m["email"] == data["email"].lower()
    )
    assert c.delete("members/" + member["id"]).status_code == 404
    assert a.delete("members/" + member["id"]).is_success
    assert b.get("dashboard").json()["state"] == "setup"
    assert b.post("auth/logout").is_success
    assert b.get("dashboard").status_code == 401


def test_auth():
    c = browser()
    assert (
        c.post("auth/logout", headers={"Origin": "https://other.example"}).status_code
        == 403
    )
    email = "retry@example.com"
    proof = challenge(c, email)
    assert c.post("auth/email/start", json={"email": email}).status_code == 429
    assert browser().post("auth/email/verify", json=proof).status_code == 400
    for _ in range(5):
        wrong = "111111" if proof["code"] != "111111" else "222222"
        assert (
            c.post("auth/email/verify", json={**proof, "code": wrong}).status_code
            == 400
        )
    assert c.post("auth/email/verify", json=proof).status_code == 400
    db.challenges.update_one(
        {"_id": email}, {"$set": {"retry_at": now() - timedelta(minutes=1)}}
    )
    fresh = challenge(c, email)
    assert c.post("auth/email/verify", json=proof).status_code == 400
    assert c.post("auth/email/verify", json=fresh).is_success
    for _ in range(2):
        assert c.post("auth/google/start").is_success
        assert c.post("auth/google", json={"credential": "simulate"}).is_success
        assert c.post("auth/google", json={"credential": "simulate"}).status_code == 400
    assert db.users.count_documents({"google_id": {"$exists": True}}) == 1


def test_fixture_scope():
    seed = json_util.loads((ROOT / "data/seed.ejson").read_text(encoding="utf8"))
    for name, rows in seed.items():
        if rows:
            db[name].insert_many(rows)
    admin = view(seed["users"][0])
    assert admin["summary"]["wedding_guests"] == 92
    assert admin["summary"]["balance_paise"] == 3000000
    assert admin["summary"]["projected_paise"] == 6520000
    assert admin["events"][0]["confirmed"] == 42
    for user in seed["users"][2:]:
        result = view(user)
        assert not {"team", "summary", "households"} & result.keys()
        if result["role"] == "member":
            assert all("confirmed" not in e for e in result["events"])


@pytest.mark.parametrize("role", ["manager", "member"])
def test_work_scope(role):
    owner = login("owner-" + role + "@example.com")
    email = role + "@example.com"
    worker = login(email)
    assert owner.post("weddings", json=plan).is_success

    def offer():
        return (
            "member-invitations/"
            + owner.post(
                "member-invitations", json={"email": email, "role": role}
            ).json()["id"]
        )

    old = offer()
    assert owner.post(old + "/revoke").is_success
    assert worker.post(old + "/accept").status_code == 404
    assert worker.post(offer() + "/accept").is_success
    assert (
        worker.post(
            "member-invitations", json={"email": "foo@example.com", "role": "admin"}
        ).status_code
        == 403
    )
    member = db.wedding_members.find_one(
        {"user_id": db.users.find_one({"email": email})["_id"]}
    )
    wid = member["wedding_id"]
    event = db.events.find_one({"wedding_id": wid, "name": "Haldi"})
    assert worker.get("events/" + str(event["_id"])).status_code == 404
    for status in ["todo", "completed"]:
        db.tasks.insert_one(
            {
                "wedding_id": wid,
                "event_id": event["_id"],
                "title": status,
                "status": status,
                "assigned_to": member["_id"],
                "due_date": now(),
                "priority": "medium",
                "created_at": now(),
                "updated_at": now(),
                "created_by": event["created_by"],
            }
        )
    body = worker.get("dashboard").json()
    assert not {"summary", "team", "households"} & body.keys()
    assert len(body["events"]) == 1 and len(body["tasks"]) == 2
    assert ("confirmed" in body["events"][0]) == (role == "manager")
    assert owner.delete("members/" + str(member["_id"])).json() == {"unassigned": 1}
    assert worker.get("dashboard").json()["state"] == "setup"
    assert "assigned_to" not in db.tasks.find_one({"wedding_id": wid, "status": "todo"})
    assert (
        db.tasks.find_one({"wedding_id": wid, "status": "completed"})["assigned_to"]
        == member["_id"]
    )


def test_atomic_setup(monkeypatch):
    from api.app import events

    user = login("rollback@example.com")

    def abort(*args):
        raise RuntimeError("interrupted schedule")

    monkeypatch.setattr(events, "schedule", abort)
    with pytest.raises(RuntimeError, match="interrupted schedule"):
        user.post("weddings", json=plan)
    uid = db.users.find_one({"email": "rollback@example.com"})["_id"]
    assert not db.wedding_members.find_one({"user_id": uid})
    assert not db.weddings.find_one({"created_by": uid})


def test_profile_and_sessions():
    email = "my.profile@example.com"
    a = login(email)
    assert a.get("me").json()["name"] == "my.profile"
    assert a.patch("me", json={"name": "  Gati "}).is_success
    assert a.patch("me", json={"name": " "}).status_code == 422
    assert a.patch("me", json={"name": "Test", "role": "admin"}).status_code == 422
    db.challenges.update_one(
        {"_id": email}, {"$set": {"retry_at": now() - timedelta(minutes=1)}}
    )
    b = login(email)
    assert b.get("me").json()["name"] == "Gati"
    assert a.get("me").is_success
    uid = db.users.find_one({"email": email})["_id"]
    assert (
        db.sessions.count_documents(
            {"user_id": uid, "expires_at": {"$gt": now() + timedelta(days=6)}}
        )
        == 2
    )
    assert b.post("auth/logout-all").is_success
    assert a.get("me").status_code == b.get("me").status_code == 401


def test_rate_limit():
    from fastapi import HTTPException

    from api.app.delivery import reserve

    for _ in range(5):
        reserve("test-address", "test-ip")
    with pytest.raises(HTTPException) as err:
        reserve("test-address", "test-ip")
    assert err.value.status_code == 429
    for key, count in [("ip:full", 30), ("email:full", 5)]:
        db.auth_rate_limits.insert_one({"_id": key, "hits": [now()] * count})
        with pytest.raises(HTTPException):
            reserve(
                "free" if count == 30 else "full", "full" if count == 30 else "free"
            )
    daily = db.auth_rate_limits.find_one({"_id": {"$regex": "^day:"}})
    db.auth_rate_limits.update_one(
        {"_id": daily["_id"]}, {"$set": {"hits": [now()] * 100}}
    )
    try:
        with pytest.raises(HTTPException):
            reserve("other", "other")
    finally:
        db.auth_rate_limits.replace_one({"_id": daily["_id"]}, daily)


@pytest.mark.parametrize("first", ["email", "google"])
def test_independent_sign_in(monkeypatch, first):
    from unittest.mock import Mock

    from api.app import delivery, identity

    monkeypatch.setattr(identity, "GOOGLE", "test-client")
    monkeypatch.setattr(delivery, "MODE", "ses")
    monkeypatch.setattr(delivery, "SENDER", "sender@example.com")
    sender = Mock()
    sender.send_email.return_value = {"MessageId": "private-id"}
    monkeypatch.setattr("api.app.ses._client", lambda *a, **kw: sender)
    c = browser()
    address = first + "-testing@gmail.com"

    def google(bad=False, subject=first + "-sub", verified=True):
        nonce = c.post("auth/google/start").json()["nonce"]
        monkeypatch.setattr(
            identity,
            "verify_oauth2_token",
            lambda *args: {
                "nonce": "bad" if bad else nonce,
                "email": address,
                "sub": subject,
                "name": "Planner",
                "email_verified": verified,
            },
        )
        return c.post("auth/google", json={"credential": "mock"})

    def otp():
        start = c.post("auth/email/start", json={"email": address}).json()
        body = sender.send_email.call_args.kwargs["Content"]["Simple"]["Body"]
        code = body["Text"]["Data"].split(" is ")[1][:6]
        assert set(start) == {"challenge", "expires_in", "retry_in"}
        assert "ConfigurationSetName" not in sender.send_email.call_args.kwargs
        assert code in body["Html"]["Data"]
        return c.post(
            "auth/email/verify", json={"challenge": start["challenge"], "code": code}
        )

    assert google(bad=True).status_code == 403
    assert google(verified=False).status_code == 403
    assert c.get("me").status_code == 401
    initial, alternate = (google, otp) if first == "google" else (otp, google)
    assert initial().json()["next"] == "/dashboard"
    if first == "google":
        sender.send_email.assert_not_called()
        assert c.get("me").json()["name"] == "Planner"
    assert c.post("weddings", json=plan).is_success
    events = c.get("dashboard").json()["events"]
    assert c.patch("me", json={"name": "My profile"}).is_success
    assert c.post("auth/logout").is_success
    assert alternate().json()["next"] == "/dashboard"
    assert c.get("me").json()["name"] == "My profile"
    assert c.get("dashboard").json()["events"] == events
    assert db.users.count_documents({"email": address}) == 1
    sender.send_email.assert_called_once()
    assert c.post("auth/link/start").status_code == 404
    assert c.post("auth/link/confirm").status_code == 404
    c.post("auth/logout")
    assert google(subject="conflict-" + first).status_code == 409
    assert c.get("me").status_code == 401
    assert google().is_success
    assert c.get("dashboard").json()["events"] == events


def test_expiry_and_disabled_account():
    c = browser()
    email = "timeout@example.com"
    proof = challenge(c, email)
    db.challenges.update_one(
        {"_id": email}, {"$set": {"expires_at": now() - timedelta(seconds=1)}}
    )
    assert c.post("auth/email/verify", json=proof).status_code == 400
    (MAIL / (proof["challenge"] + ".txt")).unlink(missing_ok=True)
    email = "expiry@example.com"
    c = login(email)
    uid = db.users.find_one({"email": email})["_id"]
    db.users.update_one({"_id": uid}, {"$set": {"status": "disabled"}})
    assert c.get("dashboard").status_code == 401
    db.users.update_one({"_id": uid}, {"$set": {"status": "active"}})
    db.sessions.update_many(
        {"user_id": uid}, {"$set": {"expires_at": now() - timedelta(seconds=2)}}
    )
    assert c.get("me").status_code == 401


def test_delivery_error(monkeypatch):
    from unittest.mock import Mock

    from botocore.exceptions import NoCredentialsError

    from api.app import delivery

    monkeypatch.setattr(delivery, "MODE", "ses")
    monkeypatch.setattr(delivery, "SENDER", "sender@example.com")
    monkeypatch.setattr("api.app.ses._client", Mock(side_effect=NoCredentialsError()))
    email = "delivery-failure@example.com"
    r = browser().post("auth/email/start", json={"email": email})
    assert r.status_code == 503
    failed = db.challenges.find_one({"_id": email})
    assert "proof" not in failed and failed["attempts"] == 0
    assert browser().post("auth/email/start", json={"email": email}).status_code == 429
    assert not db.users.find_one({"email": email})

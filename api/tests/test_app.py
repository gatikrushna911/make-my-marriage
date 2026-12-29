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


def test_household_scope_and_forecast():
    from bson import Int64, ObjectId

    planner = login("rsvp-host@example.com")
    assert planner.post("weddings", json=plan).is_success
    events = {e["name"]: e["id"] for e in planner.get("events").json()}
    wedding = events["Wedding"]
    db.events.update_one({"_id": ObjectId(wedding)}, {"$set": {"meal_rate_paise": Int64(25000)}})
    family = dict(name="Test family", adults=2, children=1, side="both",
                  invitations={wedding: 2})
    gid = planner.post("households", json=family).json()["id"]
    path = "households/" + gid
    guest = browser()
    guest.headers["X-Invitation"] = planner.post(path + "/link").json()["token"]
    assert guest.get("households").status_code == 401
    response = dict(adults=1, children=1, status="accepted", version=0)
    assert guest.put("guest/attendance/" + events["Haldi"], json=response).status_code == 404
    target = "guest/attendance/" + wedding
    assert guest.put(target, json={**response, "adults": 2}).status_code == 422
    assert guest.put(target, json=response).is_success
    assert guest.put(target, json=response).status_code == 409
    summary = planner.get("dashboard").json()["summary"]
    assert summary["wedding_guests"] == 2 and summary["projected_paise"] == 50000
    row = planner.get("households").json()[0]
    family.update(revision=row["revision"], invitations={wedding: 2, events["Haldi"]: 1})
    assert planner.patch(path, json=family).is_success
    replies = guest.get("guest/invitation").json()["replies"]
    assert {r["name"]: r["status"] for r in replies} == {"Wedding": "accepted", "Haldi": "pending"}
    correction = dict(adults=0, children=0, status="declined", version=1)
    assert planner.put("attendance/" + row["replies"][0]["id"], json=correction).is_success
    assert planner.get("dashboard").json()["summary"]["projected_paise"] == 0


@pytest.mark.parametrize("role", ["manager", "member"])
def test_task_permissions(role):
    host = login("task-host-" + role + "@example.com")
    email = "task-" + role + "@example.com"
    worker = login(email)
    assert host.post("weddings", json=plan).is_success
    offer = host.post("member-invitations", json={"email": email, "role": role}).json()
    assert worker.post("member-invitations/" + offer["id"] + "/accept").is_success
    data = host.get("dashboard").json()
    team = data["team"]["members"]
    assert worker.get("vendors").status_code == 403
    assert "vendors" not in worker.get("dashboard").json()
    assert worker.get("expenses").status_code == 403
    assert worker.post("campaigns/preview").status_code == 403
    assert worker.patch("budget", json={"expected_paise": 0, "budget_paise": 1}).status_code == 403
    owner = next(m["id"] for m in team if m["email"] == email)
    partner = next(m["id"] for m in team if m["email"] != email)
    task = dict(title="Book music", priority="high", due="2027-02-01T10:30:00+05:30",
                owner=owner, event=data["events"][0]["id"])
    assert worker.post("tasks", json=task).status_code == 403
    assert host.post("tasks", json={**task, "owner": task["event"]}).status_code == 422
    assert host.post("tasks", json={**task, "event": owner}).status_code == 422
    assert host.post("tasks", json=task).is_success
    other = host.post("tasks", json={**task, "owner": partner}).json()["id"]
    mine = worker.get("tasks").json()
    assert len(mine) == 1
    assert all(n["target"] in ("tasks", "events") for n in worker.get("notifications").json())
    url = "tasks/" + mine[0]["id"]
    change = dict(status="completed", revision=mine[0]["revision"])
    assert worker.patch("tasks/" + other, json=change).status_code == 404
    assert worker.patch(url, json={**task, "revision": change["revision"]}).status_code == 403
    assert worker.patch(url, json={**change, "status": "cancelled"}).status_code == 403
    assert worker.patch(url, json=change).is_success
    assert host.patch(url, json=change).status_code == 409
    assert host.get("dashboard").json()["summary"]["completed_tasks"] == 1
    assert host.delete("members/" + owner).is_success
    assert worker.patch(url, json=change).status_code == 403
    assert host.get("dashboard").json()["summary"]["completed_tasks"] == 1


def test_budget_and_payments():
    a = login("budget@example.com")
    assert a.post("weddings", json=plan).is_success
    update = dict(expected_paise=plan["budget_paise"], budget_paise=40000)
    assert a.patch("budget", json=update).is_success
    assert a.patch("budget", json=update).status_code == 409
    event = next(e["id"] for e in a.get("events").json() if e["name"] == "Wedding")
    assert a.patch("events/" + event + "/meal-rate",
                   json=dict(expected_paise=0, rate_paise=20000)).is_success
    family = dict(name="Test family", side="both", adults=2, children=1, invitations={event: 2})
    assert a.post("households", json=family).is_success
    row = a.get("households").json()[0]["replies"][0]
    assert a.put("attendance/" + row["id"], json=dict(status="accepted", version=0, adults=2, children=0)).is_success
    assert a.get("expenses").json()["projected_paise"] == 40000
    data = dict(name="Lunch", category="Catering", event=event, kind="meal_bill",
                expense_date="2027-05-20", amount_paise=50050)
    result = a.post("expenses", json=data)
    assert result.status_code == 201
    assert a.post("expenses", json=data).status_code == 409
    path = "expenses/" + result.json()["id"]
    assert a.get("expenses").json()["projected_paise"] == 50050
    assert a.post(path + "/void", json={"version": 0}).is_success
    assert a.get("expenses").json()["projected_paise"] == 40000
    path = "expenses/" + a.post("expenses", json=data).json()["id"]
    tx = dict(payment_id="deposit", version=0, amount_paise=10025)
    url = path + "/payments"
    first = a.post(url, json=tx)
    assert first.is_success
    assert a.post(url, json=tx).json() == first.json()
    assert a.post(url, json={**tx, "amount_paise": 1}).status_code == 409
    assert a.post(url, json={**tx, "payment_id": "other"}).status_code == 409
    assert a.post(path + "/void", json={"version": 1}).status_code == 409
    final = dict(payment_id="last", version=1, amount_paise=40025)
    assert a.post(url, json={**final, "amount_paise": 40026}).status_code == 422
    assert a.post(url, json=final).is_success
    summary = a.get("expenses").json()
    assert summary["balance_paise"] == 0 and summary["paid_paise"] == 50050
    assert len(summary["bills"][0]["payments"]) == 2


def test_reminders_and_preview():
    host = login("notice-host@example.com")
    other = login("notice-partner@example.com")
    assert host.post("weddings", json={**plan, "day": "2090-03-10"}).is_success
    offer = host.post("member-invitations", json={"email": "notice-partner@example.com", "role": "admin"}).json()
    assert other.post("member-invitations/" + offer["id"] + "/accept").is_success
    events = host.get("events").json()
    family = dict(name="Test household", adults=2, children=0, side="both",
                  invitations={e["id"]: 2 for e in events})
    assert host.post("households", json=family).is_success
    before = db.notifications.count_documents({})
    for _ in range(2):
        assert host.post("campaigns/preview").json() == [
            {"name": "Test household", "events": ["Haldi", "Wedding"]}]
    assert before == db.notifications.count_documents({})
    notes = host.get("notifications").json()
    assert sorted(n["kind"] for n in notes) == ["event", "event", "pending", "pending"]
    ids = [n["id"] for n in notes]
    for _ in range(2):
        assert host.post("notifications/read", json={"ids": ids}).is_success
    assert host.get("dashboard").json()["unread"] == 0
    assert other.post("notifications/read", json={"ids": ids}).is_success
    assert other.get("dashboard").json()["unread"] == 4
    row = host.get("households").json()[0]["replies"][0]
    assert host.put("attendance/" + row["id"], json=dict(
        adults=0, children=0, status="declined", version=0)).is_success
    assert host.post("campaigns/preview").json()[0]["events"] == ["Wedding"]
    assert other.get("dashboard").json()["unread"] == 3
    bill = dict(name="Decor", amount_paise=60000000, category="Flowers", expense_date="2027-05-01")
    key = host.post("expenses", json=bill).json()["id"]
    assert {n["kind"] for n in host.get("notifications").json() if not n["read"]} == {"overrun", "balance"}
    tx = dict(payment_id="test", amount_paise=60000000, version=0)
    assert host.post("expenses/" + key + "/payments", json=tx).is_success
    assert [n["kind"] for n in host.get("notifications").json() if not n["read"]] == ["overrun"]


def test_vendor_package():
    a = login("vendor-host@example.com")
    b = login("other-vendor@example.com")
    for client in [a, b]:
        assert client.post("weddings", json=plan).is_success
    events = [e["id"] for e in a.get("events").json()]
    data = dict(name="Two days", category="Photo", phone="123456", email="studio@example.com",
                quote_paise=5000000, events=events, status="shortlisted")
    assert b.post("vendors", json=data).status_code == 422
    v = a.post("vendors", json=data)
    assert v.status_code == 201
    key = v.json()["id"]
    path = "vendors/" + key
    assert b.get("vendors").json() == []
    assert a.get("expenses").json()["committed_paise"] == 0
    bill = dict(name="Photo package", category="Photo", amount_paise=4500000,
                expense_date="2027-05-20", vendor=key)
    assert a.post("expenses", json=bill).status_code == 422
    row = a.get("vendors").json()[0]
    assert set(row["events"]) == set(events)
    data.update(status="booked", revision=row["revision"])
    assert b.patch(path, json={**data, "events": []}).status_code == 404
    assert a.patch(path, json=data).is_success
    assert a.patch(path, json=data).status_code == 409
    assert b.post("expenses", json=bill).status_code == 404
    expense = "expenses/" + a.post("expenses", json=bill).json()["id"]
    tx = dict(payment_id="deposit", amount_paise=1000000, version=0)
    assert a.post(expense+"/payments", json=tx).is_success
    data.update(events=events[:1], revision=a.get("vendors").json()[0]["revision"])
    assert a.patch(path, json=data).is_success
    assert a.get("vendors").json()[0]["events"] == events[:1]
    summary = a.get("expenses").json()
    assert summary["committed_paise"] == 4500000
    assert summary["balance_paise"] == 3500000
    assert summary["bills"][0]["vendor"] == key
    link = expense + "/vendor"
    assert a.patch(link, json={"version": 1, "vendor": None}).is_success
    assert a.patch(link, json={"version": 2, "vendor": key}).is_success
    assert a.get("expenses").json()["paid_paise"] == 1000000
    data.update(status="cancelled", revision=a.get("vendors").json()[0]["revision"])
    assert a.patch(path, json=data).is_success
    assert a.get("vendors").json()[0]["events"] == []
    assert a.get("expenses").json()["balance_paise"] == 3500000

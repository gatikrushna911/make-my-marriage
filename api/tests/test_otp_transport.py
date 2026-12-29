"""Exercise the public OTP request contract without network access."""

from unittest.mock import Mock, patch

import pytest
from botocore.exceptions import ClientError
from fastapi import FastAPI
from fastapi.testclient import TestClient


@pytest.mark.parametrize("case", ["accepted", "rejected", "disabled"])
def test_otp_transport(monkeypatch, caplog, case):
    # Avoid DNS lookups even when the developer only has an Atlas SRV URI.
    with (
        patch("pymongo.MongoClient"),
        patch.dict("os.environ", {"MMM_MONGO_URI": "mongodb://offline.invalid/"}),
    ):
        from api.app import delivery, identity, ses
    db = Mock()
    db.challenges.find_one_and_replace.return_value = None
    monkeypatch.setattr(identity, "db", db)
    monkeypatch.setattr(identity, "atomic", lambda fn: fn())
    monkeypatch.setattr(delivery, "reserve", Mock())
    monkeypatch.setattr(delivery, "MODE", "ses")
    monkeypatch.setattr(
        delivery, "SENDER", "" if case == "disabled" else "sender@example.com"
    )
    monkeypatch.setattr(delivery, "REGION", "ap-south-1")
    client = Mock()
    monkeypatch.setattr(ses, "_client", Mock(return_value=client))
    client.send_email.return_value = {"MessageId": "private-provider-id"}
    if case == "rejected":
        client.send_email.side_effect = ClientError(
            {
                "Error": {
                    "Code": "MessageRejected",
                    "Message": "private-provider-reason",
                }
            },
            "SendEmail",
        )
    app = FastAPI()
    app.include_router(identity.router)
    response = TestClient(app).post(
        "/auth/email/start", json={"email": "planner@example.com"}
    )
    if case == "disabled":
        assert response.status_code == 503
        client.send_email.assert_not_called()
        db.challenges.find_one_and_replace.assert_not_called()
        return
    client.send_email.assert_called_once()
    request = client.send_email.call_args.kwargs
    assert set(request) == {"Destination", "Content", "FromEmailAddress"}
    assert request["Destination"] == {"ToAddresses": ["planner@example.com"]}
    body = request["Content"]["Simple"]["Body"]
    code = body["Text"]["Data"].split(" is ")[1][:6]
    assert code.isdigit() and code in body["Html"]["Data"]
    record = db.challenges.find_one_and_replace.call_args.args[1]
    assert record["proof"] == identity.digest(record["challenge"] + code)
    assert record["attempts"] == 5
    assert "code" not in record
    assert code not in caplog.text
    assert "private-provider" not in response.text + caplog.text
    if case == "accepted":
        assert response.status_code == 202
        assert set(response.json()) == {"challenge", "expires_in", "retry_in"}
        assert response.json()["challenge"] == record["challenge"]
    else:
        assert response.status_code == 503
        update = db.challenges.update_one.call_args.args[1]
        assert "proof" in update["$unset"] and update["$set"]["attempts"] == 0

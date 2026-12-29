"""Unit tests require no Atlas connection and never construct a real AWS session."""

from unittest.mock import Mock

import pytest
from botocore.exceptions import (
    ClientError,
    EndpointConnectionError,
    NoCredentialsError,
    ProfileNotFound,
)

from api.app import ses

SETTINGS = {"sender": "sender@example.com", "region": "ap-south-1"}


@pytest.fixture
def sdk(monkeypatch):
    ses._client.cache_clear()
    session = Mock()
    monkeypatch.setattr(ses.boto3, "Session", session)
    monkeypatch.setenv("AWS_PROFILE", "mmm-dev")
    session.return_value.client.return_value.send_email.return_value = {
        "MessageId": "submission-123"
    }
    yield session
    ses._client.cache_clear()


def submit(html=None, **settings):
    return ses.send_email(
        "recipient@example.com",
        "Sign in",
        "Test message",
        html,
        **{**SETTINGS, **settings},
    )


@pytest.mark.parametrize("html", [None, "<p>Test message</p>"])
def test_request_and_message_id(sdk, html):
    assert submit(html) == "submission-123"
    sdk.assert_called_once_with(profile_name="mmm-dev")
    factory = sdk.return_value.client
    assert factory.call_args.args == ("sesv2",)
    assert factory.call_args.kwargs["region_name"] == "ap-south-1"
    assert factory.call_args.kwargs["config"].retries["total_max_attempts"] == 1
    body = {"Text": {"Data": "Test message", "Charset": "UTF-8"}}
    if html:
        body["Html"] = {"Data": html, "Charset": "UTF-8"}
    factory.return_value.send_email.assert_called_once_with(
        FromEmailAddress="Make My Marriage <sender@example.com>",
        Destination={"ToAddresses": ["recipient@example.com"]},
        Content={
            "Simple": {"Subject": {"Data": "Sign in", "Charset": "UTF-8"}, "Body": body}
        },
    )


def test_workload_credentials(sdk, monkeypatch):
    monkeypatch.delenv("AWS_PROFILE")
    submit()
    sdk.assert_called_once_with()


@pytest.mark.parametrize(
    "code,category",
    [
        ("AccessDeniedException", "access_denied"),
        ("ExpiredToken", "authentication"),
        ("MessageRejected", "rejected"),
        ("TooManyRequestsException", "throttled"),
        ("ThrottlingException", "throttled"),
        ("InternalServiceError", "service"),
    ],
)
def test_provider_errors(sdk, code, category):
    send = sdk.return_value.client.return_value.send_email
    send.side_effect = ClientError(
        {
            "Error": {
                "Code": code,
                "Message": "Email address is not verified: recipient@example.com",
            }
        },
        "SendEmail",
    )
    with pytest.raises(ses.EmailError) as err:
        submit()
    assert str(err.value) == category
    send.assert_called_once()


@pytest.mark.parametrize(
    "problem,category",
    [
        (NoCredentialsError(), "authentication"),
        (ProfileNotFound(profile="missing"), "authentication"),
        (EndpointConnectionError(endpoint_url="https://example.invalid"), "service"),
    ],
)
def test_client_failure(sdk, problem, category):
    sdk.side_effect = problem
    with pytest.raises(ses.EmailError) as err:
        submit()
    assert str(err.value) == category


@pytest.mark.parametrize("field", ["sender", "region"])
def test_missing_configuration(sdk, field):
    with pytest.raises(ses.EmailError, match="configuration"):
        submit(**{field: ""})
    sdk.assert_not_called()


@pytest.mark.parametrize("result", [{}, {"MessageId": ""}, {"MessageId": None}])
def test_no_acceptance_id(sdk, result):
    sdk.return_value.client.return_value.send_email.return_value = result
    with pytest.raises(ses.EmailError, match="missing_message_id"):
        submit()


def test_header_injection(sdk):
    with pytest.raises(ses.EmailError, match="invalid_message"):
        submit(sender="invalid\nBcc: other@example.com")
    sdk.assert_not_called()

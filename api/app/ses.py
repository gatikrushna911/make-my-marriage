"""Internal SES v2 submission. Call from a synchronous route or worker thread."""

import os
from functools import lru_cache

import boto3
from botocore.config import Config
from botocore.exceptions import (
    BotoCoreError,
    ClientError,
    CredentialRetrievalError,
    NoCredentialsError,
    PartialCredentialsError,
    ProfileNotFound,
    TokenRetrievalError,
)


class EmailError(Exception):
    """Non-sensitive failure category. Never include addresses, codes or AWS messages."""


@lru_cache(maxsize=4)
def _client(region: str, profile: str | None):
    # Reuse the client and let the SDK refresh temporary role credentials.
    session = boto3.Session(profile_name=profile) if profile else boto3.Session()
    return session.client(
        "sesv2",
        region_name=region,
        config=Config(
            retries={"total_max_attempts": 1}, connect_timeout=5, read_timeout=8
        ),
    )


def send_email(
    recipient: str,
    subject: str,
    text: str,
    html: str | None = None,
    *,
    sender: str,
    region: str,
) -> str:
    """Return the SES submission ID. Acceptance does not confirm delivery."""
    if not sender.strip() or not region.strip():
        raise EmailError("configuration")
    if (
        any(
            not value.strip() or "\r" in value or "\n" in value
            for value in (recipient, subject, sender)
        )
        or not text.strip()
    ):
        raise EmailError("invalid_message")
    body = {"Text": {"Data": text, "Charset": "UTF-8"}}
    if html:
        body["Html"] = {"Data": html, "Charset": "UTF-8"}
    try:
        client = _client(region, os.getenv("AWS_PROFILE") or None)
        response = client.send_email(
            FromEmailAddress=f"Make My Marriage <{sender}>",
            Destination={"ToAddresses": [recipient]},
            Content={
                "Simple": {
                    "Subject": {"Data": subject, "Charset": "UTF-8"},
                    "Body": body,
                }
            },
        )
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code")
        if code in ("AccessDenied", "AccessDeniedException"):
            category = "access_denied"
        elif code in ("MessageRejected", "MailFromDomainNotVerifiedException"):
            category = "rejected"
        elif code in (
            "TooManyRequestsException",
            "Throttling",
            "ThrottlingException",
            "LimitExceededException",
        ):
            category = "throttled"
        elif code in (
            "ExpiredToken",
            "ExpiredTokenException",
            "InvalidClientTokenId",
            "UnrecognizedClientException",
            "SignatureDoesNotMatch",
        ):
            category = "authentication"
        else:
            category = "service"
        raise EmailError(category) from None
    except (
        NoCredentialsError,
        PartialCredentialsError,
        ProfileNotFound,
        CredentialRetrievalError,
        TokenRetrievalError,
    ):
        raise EmailError("authentication") from None
    except (BotoCoreError, OSError):
        raise EmailError("service") from None
    message_id = response.get("MessageId")
    if not isinstance(message_id, str) or not message_id.strip():
        raise EmailError("missing_message_id")
    return message_id

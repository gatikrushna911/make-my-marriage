# Authentication | Development and verification

See [the daily tracker](TRACKER.md) for current work. This feature extends the Users and access module. All API paths below start with `/api/v1`. Browser writes use the configured web origin.

## Run locally with Atlas

1. Follow the [project setup](../README.md). For a database with the previous users validator, run `.venv\Scripts\python.exe -m api.migrate_auth` once before starting FastAPI. The migration accepts only the known previous schema and the current one. New databases get the new schema at startup.
2. Keep a randomly generated `MMM_SECRET` of at least 32 characters in the ignored .env file. Rotating it invalidates sessions and unexpired codes. Never reuse a development secret or database for production.
3. By default development codes go to .local/mail and Google is simulated when the client ID is blank. Use fictional accounts. Simulations do not mark accounts as externally verified. Google and OTP are independent sign-in choices. A server-verified Gmail or Google Workspace identity opens the same profile as an OTP for that exact email. A conflicting Google subject is rejected. No manual linking step exists.

## Live provider checks still required

- In Google Cloud, configure a web client with the authorized JavaScript origin `http://localhost:3300`. Set `MMM_GOOGLE_CLIENT_ID` and restart the API. Verify cancellation, returning sign-in, and an address conflict. Google Identity Services uses a browser-bound nonce. Check [Google token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
- Keep live and simulated identities in separate environments. For public hosting use HTTPS, disable development mode and configure the reverse proxy to replace untrusted forwarding headers. The IP limit uses the client address supplied to FastAPI.

## API and acceptance criteria

| Method | Path | Behavior |
| --- | --- | --- |
| POST | /auth/email/start | Normalize email. Return a challenge, ten-minute validity and 30-second cooldown. Reserve capacity before delivery. |
| POST | /auth/email/verify | Match the browser flow, challenge and six-digit code. Invalidate after five incorrect attempts, replacement or success. |
| POST | /auth/google/start | Get a client ID, nonce and available sign-in modes. |
| POST | /auth/google | Verify the Google credential and match the provider subject and authoritative address. |
| GET, PATCH | /me | Read the profile, wedding role and invitations. Update only the display name, 1–60 characters. |
| POST | /auth/logout | Revoke this browser session. |
| POST | /auth/logout-all | Revoke every session for the current user. |

Email starts reserve at most five sends per email and 30 per client IP in a rolling hour, plus 100 shared sends per India calendar day. Failed deliveries consume capacity. Rate-limit records expire automatically. Login creates a seven-day opaque HTTP-only session. The default display name comes from Google or the email prefix. Returning users retain their chosen name.

## Tests

Use `MMM_TEST_MONGO_URI` for a disposable cluster. Alternatively, explicitly set `$env:MMM_ISOLATED_ATLAS_TESTS='1'` for this shell to use a random test database on the configured cluster. Run `.venv\Scripts\python.exe -m pytest api/tests -q`. The suite removes its generated database after completion. Provider tests mock Google and SES. For browser checks use a separate development database with mailbox mode, as described in the README. Never run the browser suite against live delivery.



## Amazon SES v2 delivery

The existing synchronous FastAPI email-start route runs on a worker thread. It reserves the challenge and limits before calling the OTP adapter in `api/app/delivery.py`. The adapter renders plain text and HTML. The internal `api/app/ses.py` function accepts one recipient, subject, text and optional HTML. Its MessageId means AWS accepted the submission. Check the recipient inbox separately. There is no HTTP endpoint for arbitrary mail.

A failed submission invalidates the OTP but preserves the resend cooldown and reserved capacity. The API returns a generic error. Logs contain a failure category only. Do not enable SDK wire logging. Automatic SES retries are disabled to avoid duplicate emails after an uncertain result. No configuration set, SNS, VDM or tracking options are requested.

### Windows development

Install the pinned requirements, including the CRT dependency for browser login. The existing operator uses temporary credentials. Renew an expired login in your own terminal and complete MFA in the browser.

```powershell
aws login --profile mmm-operator
aws sts get-caller-identity --profile mmm-dev --query Arn --output text
```

Confirm that the role is MMM-Dev-SES-ExecutionRole. The execution profile assumes this role for one hour. Boto3 uses the configured profile and refreshes temporary credentials when possible. Keep AWS login files outside the repository. Never paste tokens into logs or chat. See [AWS login](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html) and [Boto3 credentials](https://boto3.amazonaws.com/v1/documentation/api/latest/guide/credentials.html).

| Setting | Development value |
| --- | --- |
| EMAIL_PROVIDER | mailbox by default. Switch to ses only for authorized delivery. |
| AWS_PROFILE | mmm-dev |
| AWS_REGION | ap-south-1 |
| SES_FROM_EMAIL | Verified email address only, set in the ignored .env |

The legacy MMM_EMAIL_MODE overrides EMAIL_PROVIDER, including the mailbox override in the test suite. Remove a stale override before using SES. AWS_REGION and SES_FROM_EMAIL take precedence over the older MMM_SES_REGION and MMM_SES_FROM. Development mailbox files are for simulated identities only. SES delivery never writes a plaintext code to the mailbox.

### Verification

1. Run `.venv\Scripts\python.exe -m pytest api/tests/test_ses.py api/tests/test_otp_transport.py -q` for offline, mocked SES tests. The integration suite above also mocks AWS. Never run browser automation with live delivery enabled.
2. Obtain explicit approval for exactly one test to the verified recipient. Confirm the Mumbai identity and intended destination. In the [sandbox](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html), senders and ordinary recipients must be verified in that region. The sandbox permits 200 messages per 24 hours and one per second. The app also reserves 100 sends per India calendar day.
3. For the approved test only, stop other API instances and run the commands below in a fresh PowerShell window. Keep the UI on the configured loopback origin. Do not enable an email tracking configuration set.

```powershell
$env:EMAIL_PROVIDER = 'ses'
.venv\Scripts\python.exe -m uvicorn api.app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

4. Submit the verified address once on /login. Do not resend automatically. Check Gmail, including spam. If desired, enter the code privately in the same browser to complete login. This may create a user. Never put the code in the tracker. Stop the API with Ctrl+C, close that terminal and restart normally in mailbox mode. Record submission and receipt separately.

### Permissions and deployment

The existing MMM-Dev-SES-SendPolicy should permit only ses:SendEmail on the approved identity, scoped to the approved sender and demo recipients. Listing identities is unnecessary. Do not grant administrative permissions to resolve a sending error. See [SES permissions](https://docs.aws.amazon.com/ses/latest/dg/control-user-access.html) and [SendEmail](https://boto3.amazonaws.com/v1/documentation/api/latest/reference/services/sesv2/client/send_email.html).

For future hosting, omit AWS_PROFILE and all developer credentials. Provide temporary workload credentials via the platform's supported SDK provider chain, a verified sending identity and an explicit region. Use a separate database and secret, disable simulations, configure HTTPS and trusted proxy handling, and review quotas, bounce handling and production access before public signups. This integration makes no infrastructure changes.

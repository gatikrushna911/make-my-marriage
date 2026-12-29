# Make My Marriage

A local wedding planner for families organizing several Indian wedding ceremonies. This scaffold implements sign-in, wedding setup, planner invitations and a shared dashboard. Use fictional data only.

[Daily tracker](docs/TRACKER.md) ? [Authentication guide](docs/07-Authentication.md)

## Start on Windows

Run commands from the directory containing this README. The project was tested with Node.js 24, npm 11, Python 3.14 and Microsoft Edge. The first installation needs internet access.

```powershell
npm.cmd ci
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r api\requirements.txt
```

Copy `.env.example` to `.env` if needed. Place `atlas-credentials.env` in this directory with `MONGODB_URI`, `MONGODB_USERNAME` and `MONGODB_PASSWORD`. Use the raw password in its own field. Alternatively, a complete `MMM_MONGO_URI` in the environment or `.env` takes precedence. Set `MMM_DATABASE` to a dedicated development database (default `make_my_marriage`). Keep credentials out of Git. Grant access from your machine to the cluster. The API initializes collections and indexes at startup. Use a transaction-capable cluster and keep simulated authentication away from production data.

Open two PowerShell terminals in this folder.

| Terminal | Command | What to expect |
| --- | --- | --- |
| API | `.venv\Scripts\python.exe -m uvicorn api.app.main:app --host 127.0.0.1 --port 8000 --reload` | [FastAPI documentation](http://127.0.0.1:8000/docs) |
| Web | `npm.cmd run dev` | [Open Make My Marriage](http://127.0.0.1:3300) |

Development allows both http://localhost:3300 and http://127.0.0.1:3300. Stay on the same hostname throughout sign-in because cookies are host-specific. Production requires the exact configured origin. Changing the web port also requires updating `MMM_ORIGIN` and the browser test URL.

## Try the shared plan

1. Open **Explore demo** on Home to try the fictional example. It stays on the public page.
2. Choose **Sign in**, enter a fictional address such as `priya@example.com` and select **Continue with email**. The local mailbox writes a file in `.local/mail`. To read the newest local message, run the following in a separate terminal.

   ```powershell
   Get-ChildItem .local\mail -Filter *.txt | Sort-Object LastWriteTime -Descending | Select-Object -First 1 | Get-Content
   ```

3. Enter the six-digit code. It expires after ten minutes or five failed attempts. Wait 30 seconds between requests. Successful verification removes the file. A new API process invalidates sessions and challenges if you leave `MMM_SECRET` blank.
4. Choose **Create a wedding**, enter the names, date, city and budget in rupees, and select ceremonies. The API stores integer paise. Times are suggestions in Asia/Kolkata. Venues need confirmation.
5. Choose **Invite** or **Account â†’ Planning team**. Invite `dev@example.com` as Partner. In a different browser profile, sign in with that address and accept. An unrelated address sees its own setup screen. Try removing a member and refreshing their session.
6. The Google simulation assigns a fictional identity to the browser. To exercise real Google Identity Services, configure a web client for the origin and set `MMM_GOOGLE_CLIENT_ID` before starting the API. The adapter checks the Google token and nonce. Choose Google or email OTP directly. The same verified address opens the same profile and wedding. SES delivery is off by default. See the [SES setup and single-send procedure](docs/07-Authentication.md#amazon-ses-v2-delivery).

## Verify

By default, backend integration tests require a separate `MMM_TEST_MONGO_URI` for a disposable test cluster. They create and drop a randomly named test database and import `data/seed.ejson` there. Without this setting the integration suite skips. Regular startup never imports the sample.

```powershell
.venv\Scripts\python.exe -m pytest api/tests -q
.venv\Scripts\ruff.exe check api
npm.cmd run build
```

Stop the web dev server before building. For the browser checks, run the web app with `npm.cmd start` after the build and keep the API running. Set `$env:MMM_DATABASE = 'mmm_browser_tests'` in the API terminal before starting the test API to keep the generated fictional accounts separate. The browser test writes to the running API and leaves those records in that database. Restart the API without this override afterward.

```powershell
npm.cmd run test:browser
```

On Windows the browser test uses Edge. Set `MMM_CHROME` to a Chromium executable to override it. On other platforms install Playwright Chromium with `npx playwright install chromium`. The original offline checks are documented in [START-HERE.md](START-HERE.md).

## Code map

- [web/app](web/app) contains the Next.js App Router routes. The public handler serves the original interactive Home with its login links redirected. Private pages use React and the supplied artwork and styles. Only the API resolves identity and membership.
- [api/app/main.py](api/app/main.py) composes the dashboard and exposes `/api/v1`. [views.py](api/app/views.py) defines separate response shapes for partners, organizers and helpers.
- [api/app](api/app) contains five business modules. Users and access spans `identity.py` and `access.py`. Wedding planning, events and tasks, expenses, and notifications live in `planning.py`, `events.py`, `expenses.py` and `notifications.py`.
- [db.py](api/app/db.py) initializes 12 business collections from [the MongoDB model](data/mongo-model.json) plus expiring operational collections. Existing validators require an explicit migration if the model changes.
- [design](design) contains the offline prototypes. [docs](docs) contains the specifications. The numbered files take precedence over the archive.

## Scope

The dashboard reads real MongoDB records. Ceremony, guest, task and budget details are read-only in this slice. A new plan starts with empty lists and no financial commitments. The next workflows are editing ceremonies and tasks, household invitations, event-specific RSVP links, catering handoffs, payment recording and reminders. See the [delivery plan](docs/06-Delivery-and-tests.md).

Keep this development stack on loopback. Its development database and mailbox are for testing. Production delivery, cloud deployment and live provider verification tests remain outside the scaffold.

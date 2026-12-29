from contextlib import asynccontextmanager
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pymongo.errors import DuplicateKeyError

from . import vendors, tasks, guests, access, events, expenses, identity, notifications, planning
from .db import DEV, ORIGIN, atomic, initialize
from .views import CountedEvent, Dashboard, Event, Invitation


@asynccontextmanager
async def lifespan(app):
    initialize()
    yield


app = FastAPI(title="Make My Marriage", version="0.1.0", lifespan=lifespan)
router = APIRouter(prefix="/api/v1")
router.include_router(identity.router)
router.include_router(guests.router)
User = Annotated[dict, Depends(identity.current)]


def trusted_origins(origin: str, development: bool) -> set[str]:
    allowed = {origin}
    parsed = urlsplit(origin)
    if development and parsed.hostname in {"127.0.0.1", "localhost"}:
        port = f":{parsed.port}" if parsed.port is not None else ""
        allowed.update(
            f"{parsed.scheme}://{host}{port}" for host in ("localhost", "127.0.0.1")
        )
    return allowed


ALLOWED_ORIGINS = trusted_origins(ORIGIN, DEV)


@app.middleware("http")
async def protect(request: Request, call_next):
    if (
        request.method not in {"GET", "HEAD", "OPTIONS"}
        and request.headers.get("origin") not in ALLOWED_ORIGINS
    ):
        return JSONResponse({"detail": "Invalid request origin."}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(DuplicateKeyError)
async def conflict(request, exc):
    return JSONResponse(
        {
            "detail": "An invitation or membership already exists. Refresh and review it."
        },
        409,
    )


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    error = exc.errors()[0]
    return JSONResponse({"detail": str(error["loc"][-1]) + " â€” " + error["msg"]}, 422)


@router.get("/me")
def me(user: User):
    m = access.membership(user)
    if m:
        access.plan(m["wedding_id"])
    return {
        **identity.profile(user),
        "role": m["role"] if m else None,
        "invitations": [] if m else access.inbox(user),
    }


@router.get("/member-invitations", response_model=list[Invitation])
def incoming(user: User):
    return access.inbox(user)


@router.post("/weddings", status_code=201)
def create(user: User, data: planning.Wedding):
    return atomic(lambda: planning.create(user, data))


@router.post("/member-invitations")
def invite(user: User, data: access.Offer):
    return atomic(lambda: access.invite(user, data))


@router.post("/member-invitations/{key}/{action}")
def respond(user: User, key: str, action: Literal["accept", "decline", "revoke"]):
    return atomic(lambda: access.respond(user, key, action))


@router.delete("/members/{key}")
def remove(user: User, key: str):
    return atomic(lambda: access.remove(user, key))


def view(user, acknowledge=None):
    member = access.membership(user)
    if not member:
        return {
            "state": "setup",
            "email": user["email"],
            "invitations": access.inbox(user),
        }
    wid, role = member["wedding_id"], member["role"]
    wedding = access.plan(wid)
    households = planning.households(wid) if role != "member" else {}
    ceremonies, tasks, rates = events.workspace(member, households)
    result = {
        "state": "ready",
        "email": user["email"],
        "role": role,
        "couple": wedding["couple"],
        "day": wedding.get("wedding_date"),
        "city": wedding.get("city"),
        "events": ceremonies,
        "tasks": tasks,
    }
    if role == "admin":
        result.update(
            team=access.team(wedding, user),
            vendors=vendors.listing(wid),
            households=list(households.values()),
            summary={
                **expenses.summary(wedding, rates),
                "total_tasks": len(tasks),
                "completed_tasks": sum(t["status"] == "completed" for t in tasks),
                "wedding_guests": next(
                    (e["confirmed"] for e in ceremonies if e["name"] == "Wedding"), 0
                ),
            },
        )
    reminders = notifications.feed(member, result, acknowledge)
    for ceremony in ceremonies:
        ceremony.pop("_pending_key", None)
    result.update(reminders=reminders, unread=sum(not n["read"] for n in reminders))
    return result


@router.get("/notifications")
def reminders(user: User):
    return dashboard(user).get("reminders", [])


@router.post("/notifications/read")
def acknowledge_reminders(user: User, data: notifications.Acknowledge):
    return atomic(lambda: view(user, data.ids).get("reminders", []))


@router.post("/campaigns/preview")
def preview_reminders(user: User):
    return atomic(lambda: notifications.preview(user))


@router.get("/dashboard", response_model=Dashboard)
def dashboard(user: User):
    return atomic(lambda: view(user))


@router.get("/events", response_model=list[CountedEvent | Event])
def ceremonies(user: User):
    return dashboard(user).get("events", [])


@router.post("/events", status_code=201)
def add_event(user: User, data: events.Ceremony):
    return atomic(lambda: events.write(access.admin(user), user, data))


@router.patch("/events/{key}")
def update_event(user: User, key: str, data: events.EditCeremony | events.Cancel):
    return atomic(lambda: events.write(access.admin(user), user, data, key))


@router.get("/events/{key}", response_model=CountedEvent | Event)
def event(user: User, key: str):
    for item in dashboard(user).get("events", []):
        if item["id"] == key:
            return item
    raise HTTPException(404, "Event unavailable.")


@router.get("/tasks")
def task_list(user: User):
    return dashboard(user).get("tasks", [])


@router.post("/tasks", status_code=201)
def add_task(user: User, data: tasks.Assignment):
    return atomic(lambda: tasks.create(user, data))


@router.patch("/tasks/{key}")
def update_task(user: User, key: str, data: tasks.Edit | tasks.Progress):
    return atomic(lambda: tasks.update(user, key, data))


@router.get("/expenses")
def list_expenses(user: User):
    result = dashboard(user)
    if "summary" not in result:
        raise HTTPException(403, "Partner access required.")
    return result["summary"]


@router.patch("/budget")
def set_budget(user: User, data: expenses.Budget):
    return atomic(lambda: expenses.set_budget(access.admin(user), data))


@router.patch("/events/{key}/meal-rate")
def set_rate(user: User, key: str, data: expenses.Rate):
    return atomic(lambda: expenses.set_rate(access.admin(user), key, data))


@router.post("/expenses", status_code=201)
def add_expense(user: User, data: expenses.Expense):
    return atomic(lambda: expenses.create(access.admin(user), data))


@router.post("/expenses/{key}/payments")
def add_payment(user: User, key: str, data: expenses.Payment):
    return atomic(lambda: expenses.change(access.admin(user), user, key, data))


@router.post("/expenses/{key}/void")
def void_expense(user: User, key: str, data: expenses.Version):
    return atomic(lambda: expenses.change(access.admin(user), user, key, data))


@router.get("/vendors")
def list_vendors(user: User):
    def read():
        member = access.membership(user)
        if not member or member["role"] != "admin":
            raise HTTPException(403, "Partner access required.")
        return vendors.listing(access.plan(member["wedding_id"])["_id"])
    return atomic(read)


@router.post("/vendors", status_code=201)
def add_vendor(user: User, data: vendors.Vendor):
    return atomic(lambda: vendors.write(access.admin(user), data))


@router.patch("/vendors/{key}")
def edit_vendor(user: User, key: str, data: vendors.Vendor):
    return atomic(lambda: vendors.write(access.admin(user), data, key))


@router.patch("/expenses/{key}/vendor")
def expense_vendor(user: User, key: str, data: vendors.Link):
    return atomic(lambda: vendors.link(access.admin(user), key, data))


app.include_router(router)

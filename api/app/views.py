"""Explicit API projections keep member and organizer responses separate from partner data."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Role = Literal["admin", "manager", "member"]


class Invitation(BaseModel):
    id: str
    title: str
    role: Role


class Setup(BaseModel):
    state: Literal["setup"]
    email: str
    invitations: list[Invitation]


class Event(BaseModel):
    id: str
    name: str
    venue: str
    description: str
    revision: int
    date: datetime


class CountedEvent(Event):
    confirmed: int
    pending: int


class Task(BaseModel):
    id: str
    owner: str | None
    event: str | None
    priority: str
    description: str
    revision: int
    title: str
    status: str
    due: datetime
    unassigned: bool


class Couple(BaseModel):
    partner1_name: str
    partner2_name: str


class Reminder(BaseModel):
    id: str
    kind: str
    target: str
    title: str
    detail: str | int | datetime
    read: bool


class Workspace(BaseModel):
    state: Literal["ready"]
    email: str
    couple: Couple
    day: datetime | None
    city: str | None
    tasks: list[Task]
    unread: int
    reminders: list[Reminder]


class Helper(Workspace):
    role: Literal["member"]
    events: list[Event]


class Organizer(Workspace):
    role: Literal["manager"]
    events: list[CountedEvent]


class Offer(BaseModel):
    id: str
    email: str
    role: Role


class Member(Offer):
    removable: bool


class Team(BaseModel):
    members: list[Member]
    pending: list[Offer]
    partner_open: bool


class PaymentView(BaseModel):
    payment_id: str
    amount_paise: int
    paid_at: datetime


class Bill(BaseModel):
    vendor: str | None
    id: str
    name: str
    category: str
    kind: str
    event: str | None
    expense_date: datetime
    amount_paise: int
    version: int
    payments: list[PaymentView]


class Summary(BaseModel):
    bills: list[Bill]
    rates: dict[str, int]
    total_tasks: int
    completed_tasks: int
    wedding_guests: int
    budget_paise: int
    committed_paise: int
    paid_paise: int
    balance_paise: int
    projected_paise: int


class VendorView(BaseModel):
    id: str
    name: str
    category: str
    phone: str
    email: str
    quote_paise: int | None
    status: str
    events: list[str]
    revision: int


class Partner(Workspace):
    vendors: list[VendorView]
    role: Literal["admin"]
    events: list[CountedEvent]
    team: Team
    summary: Summary
    households: list[str]


Dashboard = Setup | Helper | Organizer | Partner

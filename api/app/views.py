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
    date: datetime


class CountedEvent(Event):
    confirmed: int
    pending: int


class Task(BaseModel):
    title: str
    status: str
    due: datetime
    unassigned: bool


class Couple(BaseModel):
    partner1_name: str
    partner2_name: str


class Workspace(BaseModel):
    state: Literal["ready"]
    email: str
    couple: Couple
    day: datetime | None
    city: str | None
    tasks: list[Task]
    unread: int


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


class Summary(BaseModel):
    total_tasks: int
    completed_tasks: int
    wedding_guests: int
    budget_paise: int
    committed_paise: int
    paid_paise: int
    balance_paise: int
    projected_paise: int


class Partner(Workspace):
    role: Literal["admin"]
    events: list[CountedEvent]
    team: Team
    summary: Summary
    households: list[str]


Dashboard = Setup | Helper | Organizer | Partner

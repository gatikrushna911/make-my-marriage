from .db import db


def unread(member):
    return db.notifications.count_documents(
        {
            "wedding_id": member["wedding_id"],
            "member_id": member["_id"],
            "channel": "in_app",
            "state": "visible",
            "read_at": {"$exists": False},
        }
    )

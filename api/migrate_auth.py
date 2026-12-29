"""Apply the additive user validator only if the previous schema matches exactly."""

import json

from .app.db import ROOT, db


def migrate():
    expected = json.loads((ROOT / "data/mongo-model.json").read_text(encoding="utf8"))[
        "users"
    ]["validator"]
    actual = db.users.options().get("validator")
    if actual == expected:
        return
    previous = json.loads(json.dumps(expected))
    for field in [
        "auth_providers",
        "email_verified",
        "profile_completed",
        "status",
        "last_login_at",
    ]:
        previous["$jsonSchema"]["properties"].pop(field)
    if actual != previous:
        raise RuntimeError(
            "Unexpected users validator. Review the schema before migration."
        )
    db.command("collMod", "users", validator=expected)
    assert db.users.options()["validator"] == expected


if __name__ == "__main__":
    migrate()
    print("Users validator verified.")

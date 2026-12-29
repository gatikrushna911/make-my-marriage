"""Build the proposed v2 MongoDB plan and typed development fixture with the standard library."""
import json
import re
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
def load(path):
    return json.loads(path.read_text(encoding="utf8"))

def save(name, value):
    (DATA / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf8")

model = load(ROOT / "docs/archive/mongo-validators-v1.json")
seed = load(DATA / "seed.json")
assert len(model) == 17 and set(seed) == set(list(model)[:12])

def schema(name):
    v = model[name]["validator"]
    return (v["$and"][0] if "$and" in v else v)["$jsonSchema"]

# Only the creator can issue a pending second-admin invitation.
model["member_invitations"]["indexes"].append({
    "keys":{"wedding_id":1},
    "options":{"name":"uq_pending_partner","unique":True,
               "partialFilterExpression":{"role":"admin","status":"pending"}}
})
schema("member_invitations")["properties"]["status"]["enum"].append("declined")
schema("weddings")["properties"]["city"] = {"bsonType":"string","minLength":1}

schema("users")["properties"].update({'auth_providers': {'bsonType': 'array', 'uniqueItems': True, 'minItems': 1, 'items': {'enum': ['google', 'email']}}, 'email_verified': {'bsonType': 'bool'}, 'profile_completed': {'bsonType': 'bool'}, 'status': {'enum': ['active', 'disabled']}, 'last_login_at': {'bsonType': 'date'}})

def encode(value, spec, path):
    kind = spec.get("bsonType")
    if "enum" in spec:
        assert value in spec["enum"], path
    if kind == "object":
        assert isinstance(value, dict), path
        props = spec.get("properties", {})
        assert set(spec.get("required", [])) <= set(value), (path,"missing",set(spec.get("required", []))-set(value))
        assert set(value) <= set(props), (path,"unknown",set(value)-set(props))
        return {k:encode(v,props[k],path+"."+k) for k,v in value.items()}
    if kind == "array":
        assert isinstance(value, list) and len(value) <= spec.get("maxItems",len(value)), path
        return [encode(item,spec["items"],path+"[]") for item in value]
    if kind == "objectId":
        assert re.fullmatch("[0-9a-f]{24}",value), path
        return {"$oid":value}
    if kind == "date":
        assert datetime.fromisoformat(value.replace("Z","+00:00")).tzinfo is not None, path
        return {"$date":value}
    if kind == "string":
        assert isinstance(value,str) and len(value) >= spec.get("minLength",0), path
    if kind == "bool":
        assert isinstance(value,bool), path
    if kind in ("int","long"):
        bound = 2**(63 if kind=="long" else 31)
        assert type(value) is int and -bound <= value < bound and value >= spec.get("minimum",-bound), path
        if kind == "long":
            return {"$numberLong":str(value)}
    return value

typed = {k:[encode(row,schema(k),k) for row in rows] for k,rows in seed.items()}
by_id = {k:{r["_id"]:r for r in rows} for k,rows in seed.items()}
refs = {"wedding_id":"weddings","event_id":"events","user_id":"users","created_by":"users",
        "guest_id":"guests","assigned_to":"wedding_members","catering_task_id":"tasks"}
for name,rows in seed.items():
    assert len(rows) == len(by_id[name])
    for row in rows:
        for field, target in refs.items():
            if field in row:
                dest = by_id[target][row[field]]
                if "wedding_id" in row and "wedding_id" in dest:
                    assert row["wedding_id"] == dest["wedding_id"]
assert len(seed["guests"]) == 23 and len(seed["event_attendance"]) == 34
assert len(seed["tasks"]) == 12 and sum(t["status"]=="completed" for t in seed["tasks"])==8
assert sum(m["role"]=="admin" for m in seed["wedding_members"])==2
seen=set()
counts={event["name"]:0 for event in seed["events"]}
for reply in seed["event_attendance"]:
    pair = reply["event_id"],reply["guest_id"]
    assert pair not in seen
    seen.add(pair)
    family=by_id["guests"][reply["guest_id"]]
    event=by_id["events"][reply["event_id"]]
    assert reply["adults"]<=family["adults"] and reply["children"]<=family["children"]
    n=reply["adults"]+reply["children"]
    assert n<=reply["invited_count"]<=family["adults"]+family["children"]
    if reply["rsvp_status"]=="accepted" and family["status"]==event["status"]==reply["status"]=="active":
        counts[event["name"]]+=n
    else:
        assert n==0
assert counts["Haldi"]==42 and counts["Wedding"]==92
rate = next(e["meal_rate_paise"] for e in seed["events"] if e["name"]=="Haldi")
assert (counts["Haldi"]+1)*rate == 2580000
bills = seed["expenses"]
assert sum(x["amount_paise"] for x in bills)==4000000
assert sum(p["amount_paise"] for x in bills for p in x["payments"])==1000000
assert all(p["paid_by"] in by_id["users"] for x in bills for p in x["payments"])
save("mongo-model.json",model)
save("seed.ejson",typed)
print("PASS fixture shapes and references, 12 active and 5 future collections, 23 households, 34 invitations, 8 of 12 tasks complete, 42 Haldi, 92 Wedding, INR 30,000 due.")


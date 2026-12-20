import time
from datetime import datetime, timezone


def lambda_handler(event, _context):
    started = time.time()
    started_at = datetime.now(timezone.utc).isoformat()
    state = event.get("state") or {}
    guests = state.get("guests") or []
    families = state.get("families") or []
    tables = state.get("tables") or []

    seen_ids = set()
    for g in guests:
        gid = g.get("id")
        if not gid or not g.get("name") or not g.get("familyId"):
            return _fail(event, started, started_at, "Malformed guest record detected.")
        if gid in seen_ids:
            return _fail(event, started, started_at, f"Duplicate guest ID detected: {gid}")
        seen_ids.add(gid)

    fam_ids = {f.get("id") for f in families}
    for g in guests:
        if g.get("familyId") not in fam_ids:
            return _fail(event, started, started_at, f"Guest {g.get('name')} references unknown family.")

    active_cap = sum(t.get("capacity", 0) for t in tables if t.get("isActive"))
    total_cap = sum(t.get("capacity", 0) for t in tables)
    pending = sum(1 for g in guests if not g.get("tableId"))

    if len(guests) > total_cap:
        return _fail(
            event,
            started,
            started_at,
            f"Total guests ({len(guests)}) exceed configured venue capacity ({total_cap}).",
        )

    duration_ms = max(1, int((time.time() - started) * 1000))
    log = {
        "stage": "ValidateGuests",
        "label": "Validate Guests",
        "status": "completed",
        "startedAt": started_at,
        "completedAt": datetime.now(timezone.utc).isoformat(),
        "durationMs": duration_ms,
        "message": f"Validated {len(guests)} guests ({pending} pending). Active {active_cap}, Total {total_cap}.",
    }
    return {
        **event,
        "validation": {"ok": True},
        "stages": [log],
    }


def _fail(event, started, started_at, message):
    duration_ms = max(1, int((time.time() - started) * 1000))
    return {
        **event,
        "validation": {"ok": False, "error": message},
        "stages": [
            {
                "stage": "ValidateGuests",
                "label": "Validate Guests",
                "status": "failed",
                "startedAt": started_at,
                "completedAt": datetime.now(timezone.utc).isoformat(),
                "durationMs": duration_ms,
                "message": message,
            }
        ],
    }

import time
from datetime import datetime, timezone


def _table_compatible(guest, table, rules):
    needs_warm = bool(guest.get("needsWarm"))
    avoid_cold = bool(guest.get("avoidCold"))
    needs_wheel = bool(guest.get("needsWheelchair"))
    for r in rules:
        if not r.get("active"):
            continue
        if r.get("guestId") == guest.get("id"):
            if r.get("type") == "require_warm":
                needs_warm = True
            elif r.get("type") == "avoid_cold":
                avoid_cold = True
            elif r.get("type") == "require_accessible":
                needs_wheel = True
    zones = table.get("zones") or []
    if needs_warm and "warm" not in zones:
        return False
    if avoid_cold and "cold" in zones:
        return False
    if needs_wheel and "accessible" not in zones:
        return False
    return True


def lambda_handler(event, _context):
    started = time.time()
    started_at = datetime.now(timezone.utc).isoformat()
    state = event.get("state") or {}
    guests = state.get("guests") or []
    tables = state.get("tables") or []
    rules = state.get("rules") or []
    guest_map = {g["id"]: g for g in guests}
    table_map = {t["id"]: t for t in tables}

    contradictions = []
    for r in rules:
        if not r.get("active"):
            continue
        if r.get("type") == "separate_guests":
            ga = guest_map.get(r.get("guestId"))
            gb = guest_map.get(r.get("otherGuestId"))
            if ga and gb and ga["id"] == gb["id"]:
                contradictions.append("A guest cannot be separated from themselves.")
            elif ga and gb and ga.get("isLocked") and gb.get("isLocked") and ga.get("tableId") and ga.get("tableId") == gb.get("tableId"):
                contradictions.append(f"{ga['name']} and {gb['name']} are locked at the same table.")

    for g in guests:
        if not any(_table_compatible(g, t, rules) for t in tables):
            contradictions.append(f"{g['name']} has no compatible table in configured zones.")

    duration_ms = max(1, int((time.time() - started) * 1000))
    ok = len(contradictions) == 0
    stages = list(event.get("stages") or [])
    stages.append(
        {
            "stage": "CheckConstraints",
            "label": "Check Constraints",
            "status": "completed" if ok else "failed",
            "startedAt": started_at,
            "completedAt": datetime.now(timezone.utc).isoformat(),
            "durationMs": duration_ms,
            "message": (
                f"All hard rules consistent across {len(guests)} guests."
                if ok
                else f"Contradiction detected: {contradictions[0]}"
            ),
        }
    )
    return {
        **event,
        "constraints": {"ok": ok, "contradictions": contradictions},
        "stages": stages,
    }

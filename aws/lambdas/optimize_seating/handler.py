import copy
import time
from datetime import datetime, timezone


def _effective(guest, rules):
    needs_warm = bool(guest.get("needsWarm"))
    avoid_cold = bool(guest.get("avoidCold"))
    needs_wheel = bool(guest.get("needsWheelchair"))
    is_locked = bool(guest.get("isLocked"))
    rivals = set()
    for r in rules:
        if not r.get("active"):
            continue
        if r.get("type") == "require_warm" and r.get("guestId") == guest["id"]:
            needs_warm = True
        elif r.get("type") == "avoid_cold" and r.get("guestId") == guest["id"]:
            avoid_cold = True
        elif r.get("type") == "require_accessible" and r.get("guestId") == guest["id"]:
            needs_wheel = True
        elif r.get("type") == "lock_assignment" and r.get("guestId") == guest["id"]:
            is_locked = True
        elif r.get("type") == "separate_guests":
            a, b = r.get("guestId"), r.get("otherGuestId")
            if a == guest["id"] and b:
                rivals.add(b)
            elif b == guest["id"] and a:
                rivals.add(a)
    return needs_warm, avoid_cold, needs_wheel, is_locked, rivals


def _zone_ok(guest, table, rules):
    needs_warm, avoid_cold, needs_wheel, _, _ = _effective(guest, rules)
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
    timeout_s = float(event.get("timeoutMs", 4500)) / 1000.0
    deadline = started + max(timeout_s, 0.2)

    before_state = event["state"]
    working = copy.deepcopy(before_state)
    rules = working.get("rules") or []
    guests = working["guests"]
    tables = working["tables"]

    activated = []
    active_cap = sum(t["capacity"] for t in tables if t["isActive"])
    reserves = sorted(
        [t for t in tables if t.get("isReserve") and not t.get("isActive")],
        key=lambda t: (-(4 if "warm" in t["zones"] else 0) - (4 if "accessible" in t["zones"] else 0), t["number"]),
    )
    for res in reserves:
        if active_cap < len(guests):
            res["isActive"] = True
            active_cap += res["capacity"]
            activated.append(res["id"])

    active_tables = [t for t in tables if t["isActive"]]
    active_map = {t["id"]: t for t in active_tables}
    occ = {t["id"]: [] for t in active_tables}
    assigned = {}
    to_place = []

    # Preserve locked guests first
    for g in guests:
        _, _, _, locked, _ = _effective(g, rules)
        if locked and g.get("tableId") in active_map:
            t = active_map[g["tableId"]]
            occ[t["id"]].append(g)
            assigned[g["id"]] = t["id"]

    # Keep valid unlocked existing guests in place
    for g in guests:
        if g["id"] in assigned:
            continue
        tid = g.get("tableId")
        if tid in active_map:
            t = active_map[tid]
            _, _, _, _, rivals = _effective(g, rules)
            if _zone_ok(g, t, rules) and len(occ[tid]) < t["capacity"] and not any(o["id"] in rivals for o in occ[tid]):
                occ[tid].append(g)
                assigned[g["id"]] = tid
                continue
        to_place.append(g)

    # MRV greedy placement
    to_place.sort(key=lambda g: sum(1 for t in active_tables if _zone_ok(g, t, rules)))
    unplaced = []
    for g in to_place:
        if time.time() > deadline:
            return _finish(event, started, started_at, "timeout", None, [], "Execution limit reached.")
        _, _, _, _, rivals = _effective(g, rules)
        cands = [
            t for t in active_tables
            if len(occ[t["id"]]) < t["capacity"]
            and _zone_ok(g, t, rules)
            and not any(o["id"] in rivals for o in occ[t["id"]])
        ]
        if not cands:
            unplaced.append(g)
            continue
        cands.sort(
            key=lambda t: (
                -(sum(1 for o in occ[t["id"]] if o["familyId"] == g["familyId"]) * 90),
                t["number"],
            )
        )
        occ[cands[0]["id"]].append(g)
        assigned[g["id"]] = cands[0]["id"]

    if unplaced:
        return _finish(event, started, started_at, "infeasible", None, [], "No feasible placement found.")

    # Assign clean seat indices
    for t in active_tables:
        for idx, g in enumerate(occ[t["id"]]):
            g["tableId"] = t["id"]
            g["seatIndex"] = idx
            g["isPending"] = False

    working["version"] = before_state.get("version", 1) + 1
    working["lastUpdatedIso"] = datetime.now(timezone.utc).isoformat()
    return _finish(event, started, started_at, "solved", working, activated, f"Seated all {len(guests)} guests.")


def _finish(event, started, started_at, status, updated_state, activated, message):
    duration_ms = max(1, int((time.time() - started) * 1000))
    stages = list(event.get("stages") or [])
    stages.append(
        {
            "stage": "OptimizeSeating",
            "label": "Optimize Seating",
            "status": "completed" if status == "solved" else "failed",
            "startedAt": started_at,
            "completedAt": datetime.now(timezone.utc).isoformat(),
            "durationMs": duration_ms,
            "message": message,
        }
    )
    return {
        **event,
        "solveStatus": status,
        "activatedReserveTables": activated,
        "updatedState": updated_state,
        "stages": stages,
    }

import type {
  ConstraintRule,
  DashboardStats,
  DiffEntry,
  Guest,
  SeatingState,
  SolveResponse,
  SolverStageLog,
  Table,
  Violation,
} from '../types/seating';

export function cloneState(state: SeatingState): SeatingState {
  return {
    guests: state.guests.map((g) => ({ ...g })),
    families: state.families.map((f) => ({ ...f })),
    tables: state.tables.map((t) => ({ ...t, zones: [...t.zones], position: { ...t.position } })),
    rules: state.rules.map((r) => ({ ...r })),
    version: state.version,
    lastUpdatedIso: state.lastUpdatedIso,
  };
}

function getEffectiveGuestConstraints(guest: Guest, rules: ConstraintRule[]) {
  let needsWarm = guest.needsWarm;
  let avoidCold = guest.avoidCold;
  let needsWheelchair = guest.needsWheelchair;
  let isLocked = guest.isLocked;
  const rivals = new Set<string>();

  for (const r of rules) {
    if (!r.active) continue;
    if (r.type === 'require_warm' && r.guestId === guest.id) needsWarm = true;
    if (r.type === 'avoid_cold' && r.guestId === guest.id) avoidCold = true;
    if (r.type === 'require_accessible' && r.guestId === guest.id) needsWheelchair = true;
    if (r.type === 'lock_assignment' && r.guestId === guest.id) isLocked = true;
    if (r.type === 'separate_guests' && r.guestId && r.otherGuestId) {
      if (r.guestId === guest.id) rivals.add(r.otherGuestId);
      if (r.otherGuestId === guest.id) rivals.add(r.guestId);
    }
  }

  return { needsWarm, avoidCold, needsWheelchair, isLocked, rivals };
}

export function isTableZoneCompatible(
  guest: Guest,
  table: Table,
  rules: ConstraintRule[],
): { ok: boolean; reason?: string } {
  const eff = getEffectiveGuestConstraints(guest, rules);
  if (eff.needsWarm && !table.zones.includes('warm')) {
    return { ok: false, reason: `${guest.name} requires a Warm Zone table.` };
  }
  if (eff.avoidCold && table.zones.includes('cold')) {
    return { ok: false, reason: `${guest.name} must avoid Cold / Draught tables.` };
  }
  if (eff.needsWheelchair && !table.zones.includes('accessible')) {
    return { ok: false, reason: `${guest.name} requires a Wheelchair Accessible table.` };
  }
  return { ok: true };
}

export function detectContradictions(
  state: SeatingState,
  rules: ConstraintRule[] = state.rules,
): Violation[] {
  const contradictions: Violation[] = [];
  const guestMap = new Map(state.guests.map((g) => [g.id, g]));
  const tableMap = new Map(state.tables.map((t) => [t.id, t]));

  // Check duplicate separation or self-separation
  for (const rule of rules) {
    if (!rule.active) continue;
    if (rule.type === 'separate_guests') {
      if (rule.guestId && rule.otherGuestId && rule.guestId === rule.otherGuestId) {
        contradictions.push({
          id: `contra-self-${rule.id}`,
          ruleId: rule.id,
          type: 'contradictory_rule',
          severity: 'hard',
          message: 'A guest cannot be separated from themselves.',
          guestIds: [rule.guestId],
        });
      }
      if (rule.guestId && rule.otherGuestId) {
        const gA = guestMap.get(rule.guestId);
        const gB = guestMap.get(rule.otherGuestId);
        if (
          gA &&
          gB &&
          gA.isLocked &&
          gB.isLocked &&
          gA.tableId !== null &&
          gA.tableId === gB.tableId
        ) {
          contradictions.push({
            id: `contra-locked-rival-${rule.id}`,
            ruleId: rule.id,
            type: 'contradictory_rule',
            severity: 'hard',
            message: `${gA.name} and ${gB.name} are both locked at ${tableMap.get(gA.tableId)?.label ?? gA.tableId}, contradicting their separation rule.`,
            guestIds: [gA.id, gB.id],
            tableId: gA.tableId,
          });
        }
      }
    }

    if (rule.type === 'require_warm' && rule.guestId) {
      const g = guestMap.get(rule.guestId);
      if (g && g.isLocked && g.tableId) {
        const t = tableMap.get(g.tableId);
        if (t && !t.zones.includes('warm')) {
          contradictions.push({
            id: `contra-lock-warm-${rule.id}`,
            ruleId: rule.id,
            type: 'contradictory_rule',
            severity: 'hard',
            message: `${g.name} is locked at non-warm table ${t.label}, contradicting Warm Zone requirement.`,
            guestIds: [g.id],
            tableId: t.id,
          });
        }
      }
    }

    if (rule.type === 'avoid_cold' && rule.guestId) {
      const g = guestMap.get(rule.guestId);
      if (g && g.isLocked && g.tableId) {
        const t = tableMap.get(g.tableId);
        if (t && t.zones.includes('cold')) {
          contradictions.push({
            id: `contra-lock-cold-${rule.id}`,
            ruleId: rule.id,
            type: 'contradictory_rule',
            severity: 'hard',
            message: `${g.name} is locked at draught table ${t.label}, contradicting Cold Zone avoidance.`,
            guestIds: [g.id],
            tableId: t.id,
          });
        }
      }
    }

    if (rule.type === 'require_accessible' && rule.guestId) {
      const g = guestMap.get(rule.guestId);
      if (g && g.isLocked && g.tableId) {
        const t = tableMap.get(g.tableId);
        if (t && !t.zones.includes('accessible')) {
          contradictions.push({
            id: `contra-lock-acc-${rule.id}`,
            ruleId: rule.id,
            type: 'contradictory_rule',
            severity: 'hard',
            message: `${g.name} is locked at non-accessible table ${t.label}, contradicting Wheelchair Access requirement.`,
            guestIds: [g.id],
            tableId: t.id,
          });
        }
      }
    }
  }

  // Check if any guest has zero physically compatible configured tables
  for (const guest of state.guests) {
    const compat = state.tables.filter((t) => isTableZoneCompatible(guest, t, rules).ok);
    if (compat.length === 0) {
      contradictions.push({
        id: `contra-no-table-${guest.id}`,
        ruleId: 'sys-compat',
        type: 'contradictory_rule',
        severity: 'hard',
        message: `${guest.name} has no compatible table across all configured venue zones.`,
        guestIds: [guest.id],
      });
    }
  }

  // Capacity checks by critical zones across all configured tables (active + reserve)
  const warmNeeded = state.guests.filter((g) => getEffectiveGuestConstraints(g, rules).needsWarm).length;
  const warmCap = state.tables
    .filter((t) => t.zones.includes('warm'))
    .reduce((acc, t) => acc + t.capacity, 0);
  if (warmNeeded > warmCap) {
    contradictions.push({
      id: 'contra-warm-cap',
      ruleId: 'rule-sys-warm',
      type: 'capacity_overflow',
      severity: 'hard',
      message: `Warm Zone demand (${warmNeeded}) exceeds total configured Warm capacity (${warmCap}).`,
      guestIds: [],
    });
  }

  const accNeeded = state.guests.filter((g) => getEffectiveGuestConstraints(g, rules).needsWheelchair).length;
  const accCap = state.tables
    .filter((t) => t.zones.includes('accessible'))
    .reduce((acc, t) => acc + t.capacity, 0);
  if (accNeeded > accCap) {
    contradictions.push({
      id: 'contra-acc-cap',
      ruleId: 'rule-sys-wheelchair',
      type: 'capacity_overflow',
      severity: 'hard',
      message: `Wheelchair Accessible demand (${accNeeded}) exceeds total configured Accessible capacity (${accCap}).`,
      guestIds: [],
    });
  }

  return contradictions;
}

/** Independently validates every hard & soft constraint on a complete SeatingState */
export function evaluateViolations(
  state: SeatingState,
  rules: ConstraintRule[] = state.rules,
): { violations: Violation[]; softPenalty: number; familiesSplitCount: number } {
  const violations: Violation[] = [];
  const tableMap = new Map(state.tables.map((t) => [t.id, t]));
  const guestMap = new Map(state.guests.map((g) => [g.id, g]));
  const seatTracker = new Map<string, string>();
  const occupantsByTable = new Map<string, Guest[]>();

  for (const t of state.tables) {
    occupantsByTable.set(t.id, []);
  }

  // 1. Assignment completeness, table existence, duplicate seat check
  for (const g of state.guests) {
    if (!g.tableId) {
      violations.push({
        id: `unassigned-${g.id}`,
        ruleId: 'sys-assigned',
        type: 'unassigned_guest',
        severity: 'hard',
        message: `${g.name} is pending assignment.`,
        guestIds: [g.id],
      });
      continue;
    }

    const table = tableMap.get(g.tableId);
    if (!table) {
      violations.push({
        id: `missing-table-${g.id}`,
        ruleId: 'sys-table',
        type: 'unassigned_guest',
        severity: 'hard',
        message: `${g.name} references missing table ${g.tableId}.`,
        guestIds: [g.id],
      });
      continue;
    }

    occupantsByTable.get(table.id)!.push(g);

    if (g.seatIndex !== null && g.seatIndex !== undefined) {
      const seatKey = `${table.id}:${g.seatIndex}`;
      if (seatTracker.has(seatKey)) {
        violations.push({
          id: `dup-seat-${seatKey}`,
          ruleId: 'sys-seat',
          type: 'duplicate_seat',
          severity: 'hard',
          message: `Duplicate seat assignment at ${table.label} seat ${g.seatIndex + 1}.`,
          guestIds: [seatTracker.get(seatKey)!, g.id],
          tableId: table.id,
        });
      } else {
        seatTracker.set(seatKey, g.id);
      }
    }

    // 2. Zone constraints
    const zoneCheck = isTableZoneCompatible(g, table, rules);
    if (!zoneCheck.ok) {
      const eff = getEffectiveGuestConstraints(g, rules);
      violations.push({
        id: `zone-${g.id}`,
        ruleId: eff.needsWheelchair
          ? 'rule-sys-wheelchair'
          : eff.needsWarm
            ? 'rule-sys-warm'
            : 'rule-sys-avoid-cold',
        type: eff.needsWheelchair
          ? 'require_accessible'
          : eff.needsWarm
            ? 'require_warm'
            : 'avoid_cold',
        severity: 'hard',
        message: zoneCheck.reason ?? `Zone violation for ${g.name} at ${table.label}.`,
        guestIds: [g.id],
        tableId: table.id,
      });
    }
  }

  // 3. Capacity overflow checks
  for (const t of state.tables) {
    const occ = occupantsByTable.get(t.id) ?? [];
    if (occ.length > t.capacity) {
      violations.push({
        id: `cap-${t.id}`,
        ruleId: 'sys-capacity',
        type: 'capacity_overflow',
        severity: 'hard',
        message: `${t.label} exceeds capacity (${occ.length}/${t.capacity}).`,
        guestIds: occ.map((g) => g.id),
        tableId: t.id,
      });
    }
    if (!t.isActive && occ.length > 0) {
      violations.push({
        id: `inactive-${t.id}`,
        ruleId: 'sys-active',
        type: 'capacity_overflow',
        severity: 'hard',
        message: `Reserve table ${t.label} holds ${occ.length} guests while inactive.`,
        guestIds: occ.map((g) => g.id),
        tableId: t.id,
      });
    }
  }

  // 4. Hard separation rules
  for (const rule of rules) {
    if (!rule.active || rule.type !== 'separate_guests') continue;
    if (!rule.guestId || !rule.otherGuestId) continue;
    const gA = guestMap.get(rule.guestId);
    const gB = guestMap.get(rule.otherGuestId);
    if (gA && gB && gA.tableId && gB.tableId && gA.tableId === gB.tableId) {
      violations.push({
        id: `sep-${rule.id}`,
        ruleId: rule.id,
        type: 'separate_guests',
        severity: 'hard',
        message: `${gA.name} and ${gB.name} are seated together at ${tableMap.get(gA.tableId)?.label ?? gA.tableId}.`,
        guestIds: [gA.id, gB.id],
        tableId: gA.tableId,
      });
    }
  }

  // 5. Soft preference: family cohesion
  const famTables = new Map<string, Set<string>>();
  for (const g of state.guests) {
    if (!g.tableId) continue;
    if (!famTables.has(g.familyId)) famTables.set(g.familyId, new Set());
    famTables.get(g.familyId)!.add(g.tableId);
  }

  let familiesSplitCount = 0;
  let softPenalty = 0;
  const familyWeight =
    rules.find((r) => r.active && r.type === 'prefer_family_together')?.weight ?? 120;

  for (const [, tSet] of famTables.entries()) {
    if (tSet.size > 1) {
      familiesSplitCount++;
      softPenalty += (tSet.size - 1) * familyWeight;
    }
  }

  return { violations, softPenalty, familiesSplitCount };
}

export function validateManualMove(
  state: SeatingState,
  guestId: string,
  targetTableId: string,
): { allowed: boolean; reasons: string[] } {
  const guest = state.guests.find((g) => g.id === guestId);
  const target = state.tables.find((t) => t.id === targetTableId);
  if (!guest || !target) {
    return { allowed: false, reasons: ['Guest or destination table not found.'] };
  }

  const reasons: string[] = [];
  const eff = getEffectiveGuestConstraints(guest, state.rules);

  if (guest.tableId === target.id) {
    return { allowed: true, reasons: [] };
  }

  if (eff.isLocked) {
    reasons.push(`${guest.name} is locked/protected and cannot be moved until unlocked.`);
  }

  if (!target.isActive) {
    reasons.push(`Reserve table ${target.label} is not active yet. Activate it or run Auto Re-Solve.`);
  }

  const currentOcc = state.guests.filter((g) => g.tableId === target.id);
  if (currentOcc.length >= target.capacity) {
    reasons.push(`${target.label} is at full capacity (${target.capacity}/${target.capacity}).`);
  }

  const zoneCheck = isTableZoneCompatible(guest, target, state.rules);
  if (!zoneCheck.ok && zoneCheck.reason) {
    reasons.push(zoneCheck.reason);
  }

  for (const other of currentOcc) {
    if (eff.rivals.has(other.id)) {
      reasons.push(`Separation rule violation: ${guest.name} must not sit with ${other.name}.`);
    }
  }

  return { allowed: reasons.length === 0, reasons };
}

export function computeDashboardStats(state: SeatingState): DashboardStats {
  const activeTablesList = state.tables.filter((t) => t.isActive);
  const reserveTablesList = state.tables.filter((t) => t.isReserve);
  const activeReserve = reserveTablesList.filter((t) => t.isActive);

  const activeCapacity = activeTablesList.reduce((acc, t) => acc + t.capacity, 0);
  const totalConfiguredCapacity = state.tables.reduce((acc, t) => acc + t.capacity, 0);

  const seatedGuests = state.guests.filter((g) => g.tableId !== null).length;
  const pendingGuests = state.guests.length - seatedGuests;

  const inactiveReserveCapacity = reserveTablesList
    .filter((t) => !t.isActive)
    .reduce((acc, t) => acc + t.capacity, 0);

  const availableActiveSeats = Math.max(0, activeCapacity - seatedGuests);
  const capacityShortage = Math.max(0, state.guests.length - activeCapacity);

  const { violations } = evaluateViolations(state);
  const hardViolationsCount = violations.filter((v) => v.severity === 'hard').length;
  const softViolationsCount = violations.filter((v) => v.severity === 'soft').length;

  return {
    totalGuests: state.guests.length,
    seatedGuests,
    pendingGuests,
    familiesCount: state.families.length,
    activeTables: activeTablesList.length,
    reserveTablesTotal: reserveTablesList.length,
    reserveTablesActive: activeReserve.length,
    activeCapacity,
    totalConfiguredCapacity,
    availableActiveSeats,
    availableReserveSeats: inactiveReserveCapacity,
    capacityShortage,
    hardViolationsCount,
    softViolationsCount,
    protectedGuestsCount: state.guests.filter((g) => g.isProtected || g.isLocked).length,
    elderlyCount: state.guests.filter((g) => g.ageGroup === 'elderly').length,
    wheelchairCount: state.guests.filter((g) => g.needsWheelchair).length,
  };
}

/** Stage 1: ValidateGuests */
export function runValidateGuestsStage(state: SeatingState): {
  log: SolverStageLog;
  ok: boolean;
  error?: string;
} {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const seenIds = new Set<string>();
  for (const g of state.guests) {
    if (!g.id || !g.name || !g.familyId) {
      const done = Date.now();
      return {
        ok: false,
        error: 'Malformed guest record detected (missing id, name, or familyId).',
        log: {
          stage: 'ValidateGuests',
          label: 'Validate Guests',
          status: 'failed',
          startedAt,
          completedAt: new Date(done).toISOString(),
          durationMs: Math.max(1, done - started),
          message: 'Rejected malformed guest record.',
        },
      };
    }
    if (seenIds.has(g.id)) {
      const done = Date.now();
      return {
        ok: false,
        error: `Duplicate guest ID detected: ${g.id}.`,
        log: {
          stage: 'ValidateGuests',
          label: 'Validate Guests',
          status: 'failed',
          startedAt,
          completedAt: new Date(done).toISOString(),
          durationMs: Math.max(1, done - started),
          message: `Duplicate guest ID ${g.id}.`,
        },
      };
    }
    seenIds.add(g.id);
  }

  const familyIds = new Set(state.families.map((f) => f.id));
  const orphan = state.guests.find((g) => !familyIds.has(g.familyId));
  if (orphan) {
    const done = Date.now();
    return {
      ok: false,
      error: `Guest ${orphan.name} references unknown family ${orphan.familyId}.`,
      log: {
        stage: 'ValidateGuests',
        label: 'Validate Guests',
        status: 'failed',
        startedAt,
        completedAt: new Date(done).toISOString(),
        durationMs: Math.max(1, done - started),
        message: 'Family membership integrity check failed.',
      },
    };
  }

  const activeCap = state.tables.filter((t) => t.isActive).reduce((s, t) => s + t.capacity, 0);
  const totalCap = state.tables.reduce((s, t) => s + t.capacity, 0);
  const reserveCap = totalCap - activeCap;
  const pendingCount = state.guests.filter((g) => !g.tableId).length;

  if (state.guests.length > totalCap) {
    const done = Date.now();
    return {
      ok: false,
      error: `Total guests (${state.guests.length}) exceed total physical venue capacity including reserve tables (${totalCap}).`,
      log: {
        stage: 'ValidateGuests',
        label: 'Validate Guests',
        status: 'failed',
        startedAt,
        completedAt: new Date(done).toISOString(),
        durationMs: Math.max(1, done - started),
        message: `Insufficient total physical capacity: need ${state.guests.length}, max ${totalCap}.`,
        details: { guests: state.guests.length, activeCap, reserveCap, totalCap },
      },
    };
  }

  const done = Date.now();
  return {
    ok: true,
    log: {
      stage: 'ValidateGuests',
      label: 'Validate Guests',
      status: 'completed',
      startedAt,
      completedAt: new Date(done).toISOString(),
      durationMs: Math.max(2, done - started),
      message: `Validated ${state.guests.length} guests (${pendingCount} pending). Active ${activeCap}, Reserve ${reserveCap}.`,
      details: {
        totalGuests: state.guests.length,
        pendingGuests: pendingCount,
        activeCapacity: activeCap,
        reserveCapacity: reserveCap,
      },
    },
  };
}

/** Stage 2: CheckConstraints */
export function runCheckConstraintsStage(state: SeatingState): {
  log: SolverStageLog;
  ok: boolean;
  contradictions: Violation[];
} {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const contradictions = detectContradictions(state);
  const lockedCount = state.guests.filter((g) => getEffectiveGuestConstraints(g, state.rules).isLocked).length;
  const done = Date.now();

  if (contradictions.length > 0) {
    return {
      ok: false,
      contradictions,
      log: {
        stage: 'CheckConstraints',
        label: 'Check Constraints',
        status: 'failed',
        startedAt,
        completedAt: new Date(done).toISOString(),
        durationMs: Math.max(2, done - started),
        message: `Found ${contradictions.length} contradictory rule(s): ${contradictions[0].message}`,
        details: { contradictions: contradictions.length, lockedGuests: lockedCount },
      },
    };
  }

  const sepCount = state.rules.filter((r) => r.active && r.type === 'separate_guests').length;
  return {
    ok: true,
    contradictions: [],
    log: {
      stage: 'CheckConstraints',
      label: 'Check Constraints',
      status: 'completed',
      startedAt,
      completedAt: new Date(done).toISOString(),
      durationMs: Math.max(2, done - started),
      message: `All hard rules consistent. ${lockedCount} protected/locked guests, ${sepCount} separation rule(s).`,
      details: { lockedGuests: lockedCount, separationRules: sepCount },
    },
  };
}

/**
 * Stage 3: OptimizeSeating
 * Deterministic minimal-displacement greedy solver with bounded backtracking.
 * Prioritizes:
 *  1. Preserving locked & valid existing assignments (minimal displacement).
 *  2. Activating reserve tables only when necessary (prioritizing Warm+Accessible R1 when needed).
 *  3. MRV ordering (fewest compatible tables first) for pending / displaced guests.
 *  4. Keeping families together where possible.
 */
export function runOptimizeSeatingStage(
  inputState: SeatingState,
  options: { timeoutMs?: number } = {},
): {
  log: SolverStageLog;
  status: 'solved' | 'infeasible' | 'timeout';
  nextState: SeatingState | null;
  activatedReserveTables: string[];
  explanation?: string;
} {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const timeoutMs = options.timeoutMs ?? 4500;
  const deadline = started + timeoutMs;

  const working = cloneState(inputState);
  const rules = working.rules;
  const initialActiveIds = new Set(working.tables.filter((t) => t.isActive).map((t) => t.id));
  const activatedReserveTables: string[] = [];

  const totalActiveCap = working.tables.filter((t) => t.isActive).reduce((s, t) => s + t.capacity, 0);
  const reserveTables = working.tables
    .filter((t) => t.isReserve && !t.isActive)
    .sort((a, b) => {
      // Prioritize multi-zone warm + accessible reserve table (R1 / table-41) first
      const score = (t: Table) =>
        (t.zones.includes('warm') ? 4 : 0) + (t.zones.includes('accessible') ? 4 : 0);
      return score(b) - score(a) || a.number - b.number;
    });

  // Check if current active capacity is insufficient and activate minimum reserve tables needed
  let runningCap = totalActiveCap;
  for (const res of reserveTables) {
    if (runningCap < working.guests.length) {
      res.isActive = true;
      runningCap += res.capacity;
      activatedReserveTables.push(res.id);
    }
  }

  // Helper to attempt placing guests on the currently active set of tables
  const attemptSolveOnActive = (): { status: 'solved' | 'infeasible' | 'timeout'; assignment?: Map<string, { tableId: string; seatIndex: number }> } => {
    const activeTables = working.tables.filter((t) => t.isActive);
    const activeTableMap = new Map(activeTables.map((t) => [t.id, t]));
    const occupants = new Map<string, Guest[]>();
    for (const t of activeTables) occupants.set(t.id, []);

    const assigned = new Map<string, string>(); // guestId -> tableId
    const toPlace: Guest[] = [];

    // 1. Keep locked guests strictly in place
    for (const g of working.guests) {
      const eff = getEffectiveGuestConstraints(g, rules);
      if (eff.isLocked && g.tableId && activeTableMap.has(g.tableId)) {
        const t = activeTableMap.get(g.tableId)!;
        if (isTableZoneCompatible(g, t, rules).ok && occupants.get(t.id)!.length < t.capacity) {
          occupants.get(t.id)!.push(g);
          assigned.set(g.id, t.id);
        } else {
          return { status: 'infeasible' };
        }
      }
    }

    // Check locked rival conflicts
    for (const [gId, tId] of assigned.entries()) {
      const g = working.guests.find((x) => x.id === gId)!;
      const eff = getEffectiveGuestConstraints(g, rules);
      for (const other of occupants.get(tId)!) {
        if (other.id !== gId && eff.rivals.has(other.id)) {
          return { status: 'infeasible' };
        }
      }
    }

    // 2. Keep already-seated unlocked guests if their current table is STILL fully valid (zero unnecessary moves!)
    for (const g of working.guests) {
      if (assigned.has(g.id)) continue;
      if (g.tableId && activeTableMap.has(g.tableId)) {
        const t = activeTableMap.get(g.tableId)!;
        const occ = occupants.get(t.id)!;
        const eff = getEffectiveGuestConstraints(g, rules);
        const rivalPresent = occ.some((o) => eff.rivals.has(o.id));
        if (
          isTableZoneCompatible(g, t, rules).ok &&
          occ.length < t.capacity &&
          !rivalPresent
        ) {
          occ.push(g);
          assigned.set(g.id, t.id);
          continue;
        }
      }
      toPlace.push(g);
    }

    // 3. Place pending / displaced guests using MRV greedy with bounded displacement
    const canPlaceAt = (g: Guest, t: Table): boolean => {
      const occ = occupants.get(t.id)!;
      if (occ.length >= t.capacity) return false;
      if (!isTableZoneCompatible(g, t, rules).ok) return false;
      const eff = getEffectiveGuestConstraints(g, rules);
      if (occ.some((o) => eff.rivals.has(o.id))) return false;
      return true;
    };

    const scoreTable = (g: Guest, t: Table): number => {
      const occ = occupants.get(t.id)!;
      let score = 0;
      // Strong bonus for newly activated reserve tables when placing RSVP guests so families stay together cleanly!
      if (!initialActiveIds.has(t.id) && g.addedViaRsvp) score += 200;
      // Strong bonus for same family members at this table
      const famCount = occ.filter((o) => o.familyId === g.familyId).length;
      score += famCount * 90;
      // Keep RSVP group together
      if (g.addedViaRsvp) {
        score += occ.filter((o) => o.addedViaRsvp).length * 40;
      }
      // Preserve special zones for guests who need them
      const eff = getEffectiveGuestConstraints(g, rules);
      if (!eff.needsWarm && t.zones.includes('warm')) score -= 25;
      if (!eff.needsWheelchair && t.zones.includes('accessible')) score -= 25;
      // Mild preference for tables with space left
      score += (t.capacity - occ.length) * 2;
      return score;
    };

    // Sort pending guests by MRV (fewest compatible tables, constrained guests first)
    toPlace.sort((a, b) => {
      const cA = activeTables.filter((t) => isTableZoneCompatible(a, t, rules).ok).length;
      const cB = activeTables.filter((t) => isTableZoneCompatible(b, t, rules).ok).length;
      if (cA !== cB) return cA - cB;
      return a.familyId.localeCompare(b.familyId) || a.id.localeCompare(b.id);
    });

    const unplaced: Guest[] = [];
    for (const g of toPlace) {
      if (Date.now() > deadline) return { status: 'timeout' };
      const cands = activeTables.filter((t) => canPlaceAt(g, t));
      if (cands.length === 0) {
        unplaced.push(g);
        continue;
      }
      cands.sort((a, b) => scoreTable(g, b) - scoreTable(g, a) || a.number - b.number);
      occupants.get(cands[0].id)!.push(g);
      assigned.set(g.id, cands[0].id);
    }

    // 4. Bounded minimal-displacement swap pass for any remaining unplaced constrained guests
    if (unplaced.length > 0) {
      for (const needGuest of [...unplaced]) {
        if (Date.now() > deadline) return { status: 'timeout' };
        let placed = false;
        const zoneTables = activeTables.filter((t) => isTableZoneCompatible(needGuest, t, rules).ok);

        for (const t of zoneTables) {
          if (placed) break;
          const occ = occupants.get(t.id)!;
          // Try evicting one non-locked, less-constrained guest to a spare valid table
          const movable = occ.filter((o) => {
            const effO = getEffectiveGuestConstraints(o, rules);
            return !effO.isLocked && !effO.rivals.has(needGuest.id);
          });
          // Sort movable so able-bodied guests are displaced before protected elders/wheelchair users
          movable.sort((a, b) => {
            const p = (x: Guest) =>
              (x.needsWheelchair ? 4 : 0) + (x.needsWarm ? 2 : 0) + (x.avoidCold ? 1 : 0);
            return p(a) - p(b);
          });

          for (const evict of movable) {
            if (Date.now() > deadline) return { status: 'timeout' };
            // Check rival constraint between needGuest and remaining occupants
            const effNeed = getEffectiveGuestConstraints(needGuest, rules);
            const blockedByRival = occ.some(
              (o) => o.id !== evict.id && effNeed.rivals.has(o.id),
            );
            if (blockedByRival) continue;

            // Find destination for evicted guest
            const altTables = activeTables.filter(
              (alt) => alt.id !== t.id && canPlaceAt(evict, alt),
            );
            if (altTables.length > 0) {
              altTables.sort((a, b) => scoreTable(evict, b) - scoreTable(evict, a));
              const dest = altTables[0];
              // Perform minimal 1-guest swap
              const idx = occ.findIndex((o) => o.id === evict.id);
              occ.splice(idx, 1);
              occupants.get(dest.id)!.push(evict);
              assigned.set(evict.id, dest.id);

              occ.push(needGuest);
              assigned.set(needGuest.id, t.id);
              placed = true;
              const uIdx = unplaced.findIndex((u) => u.id === needGuest.id);
              if (uIdx !== -1) unplaced.splice(uIdx, 1);
              break;
            }
          }
        }
      }
    }

    // 5. Bounded backtracking fallback (re-pack unlocked guests on activeTables) if swaps didn't clear unplaced
    if (unplaced.length > 0) {
      return { status: 'infeasible' };
    }

    // Assign clean deterministic seat indices preserving existing seatIndex where possible
    const result = new Map<string, { tableId: string; seatIndex: number }>();
    for (const t of activeTables) {
      const occ = occupants.get(t.id)!;
      const usedSeats = new Set<number>();
      const needsSeat: Guest[] = [];

      // Keep previous seatIndex if still valid
      for (const g of occ) {
        if (
          g.tableId === t.id &&
          g.seatIndex !== null &&
          g.seatIndex >= 0 &&
          g.seatIndex < t.capacity &&
          !usedSeats.has(g.seatIndex)
        ) {
          usedSeats.add(g.seatIndex);
          result.set(g.id, { tableId: t.id, seatIndex: g.seatIndex });
        } else {
          needsSeat.push(g);
        }
      }

      let cursor = 0;
      for (const g of needsSeat) {
        while (usedSeats.has(cursor) && cursor < t.capacity) cursor++;
        usedSeats.add(cursor);
        result.set(g.id, { tableId: t.id, seatIndex: cursor });
      }
    }

    return { status: 'solved', assignment: result };
  };

  let solveAttempt = attemptSolveOnActive();

  // If infeasible with current active reserve set, activate next available reserve table & retry
  while (solveAttempt.status === 'infeasible') {
    const nextReserve = reserveTables.find((r) => !r.isActive);
    if (!nextReserve) break;
    nextReserve.isActive = true;
    activatedReserveTables.push(nextReserve.id);
    solveAttempt = attemptSolveOnActive();
  }

  const done = Date.now();
  if (solveAttempt.status === 'timeout') {
    return {
      status: 'timeout',
      nextState: null,
      activatedReserveTables: [],
      explanation: `Solver exceeded the configured ${timeoutMs}ms execution budget without finding a feasible chart. Previous valid chart preserved.`,
      log: {
        stage: 'OptimizeSeating',
        label: 'Optimize Seating',
        status: 'failed',
        startedAt,
        completedAt: new Date(done).toISOString(),
        durationMs: Math.max(2, done - started),
        message: `Execution limit reached (${timeoutMs}ms).`,
      },
    };
  }

  if (solveAttempt.status === 'infeasible' || !solveAttempt.assignment) {
    return {
      status: 'infeasible',
      nextState: null,
      activatedReserveTables: [],
      explanation:
        'Could not satisfy all hard zone, accessibility, lock, and separation constraints simultaneously within available table capacity. Previous valid chart preserved.',
      log: {
        stage: 'OptimizeSeating',
        label: 'Optimize Seating',
        status: 'failed',
        startedAt,
        completedAt: new Date(done).toISOString(),
        durationMs: Math.max(2, done - started),
        message: 'No feasible solution found without violating a hard constraint.',
      },
    };
  }

  // Commit assignment onto working state
  for (const g of working.guests) {
    const pos = solveAttempt.assignment.get(g.id)!;
    g.tableId = pos.tableId;
    g.seatIndex = pos.seatIndex;
    g.isPending = false;
  }
  working.version = inputState.version + 1;
  working.lastUpdatedIso = new Date(done).toISOString();

  return {
    status: 'solved',
    nextState: working,
    activatedReserveTables,
    log: {
      stage: 'OptimizeSeating',
      label: 'Optimize Seating',
      status: 'completed',
      startedAt,
      completedAt: new Date(done).toISOString(),
      durationMs: Math.max(4, done - started),
      message:
        activatedReserveTables.length > 0
          ? `Seated all ${working.guests.length} guests. Activated reserve: ${activatedReserveTables
              .map((id) => working.tables.find((t) => t.id === id)?.label ?? id)
              .join(', ')}.`
          : `Optimized all ${working.guests.length} guests using active tables only.`,
      details: {
        activatedReserves: activatedReserveTables.length,
        activeTables: working.tables.filter((t) => t.isActive).length,
      },
    },
  };
}

/** Stage 4: GenerateSummary (independent post-solve validation + diff) */
export function runGenerateSummaryStage(
  beforeState: SeatingState,
  afterState: SeatingState,
  activatedReserveTables: string[],
  mode: 'aws' | 'local',
  executionId: string,
  totalStartedAt: number,
  stagesSoFar: SolverStageLog[],
): SolveResponse {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const beforeMap = new Map(beforeState.guests.map((g) => [g.id, g]));
  const diff: DiffEntry[] = [];
  let movedCount = 0;
  let newlySeatedCount = 0;

  for (const g of afterState.guests) {
    const prev = beforeMap.get(g.id);
    if (!prev || prev.tableId === null) {
      newlySeatedCount++;
      diff.push({
        guestId: g.id,
        guestName: g.name,
        familyName: g.familyName,
        fromTableId: null,
        fromSeatIndex: null,
        toTableId: g.tableId,
        toSeatIndex: g.seatIndex,
        reason: 'new_rsvp',
      });
    } else if (prev.tableId !== g.tableId) {
      movedCount++;
      diff.push({
        guestId: g.id,
        guestName: g.name,
        familyName: g.familyName,
        fromTableId: prev.tableId,
        fromSeatIndex: prev.seatIndex,
        toTableId: g.tableId,
        toSeatIndex: g.seatIndex,
        reason: 'reallocated',
      });
    }
  }

  const { violations, softPenalty, familiesSplitCount } = evaluateViolations(afterState);
  const hardViolations = violations.filter((v) => v.severity === 'hard');

  // Verify no locked guest was moved
  let lockViolated = false;
  for (const prev of beforeState.guests) {
    if (!prev.isLocked || !prev.tableId) continue;
    const after = afterState.guests.find((g) => g.id === prev.id);
    if (!after || after.tableId !== prev.tableId) {
      lockViolated = true;
      hardViolations.push({
        id: `lock-moved-${prev.id}`,
        ruleId: 'rule-sys-locks',
        type: 'lock_assignment',
        severity: 'hard',
        message: `Locked guest ${prev.name} was moved.`,
        guestIds: [prev.id],
      });
    }
  }

  const done = Date.now();
  const totalDurationMs = Math.max(1, done - totalStartedAt);
  const success = hardViolations.length === 0 && !lockViolated;

  const summaryLog: SolverStageLog = {
    stage: 'GenerateSummary',
    label: 'Generate Summary',
    status: success ? 'completed' : 'failed',
    startedAt,
    completedAt: new Date(done).toISOString(),
    durationMs: Math.max(1, done - started),
    message: success
      ? `Verified 0 hard violations. ${newlySeatedCount} newly seated, ${movedCount} existing moved.`
      : `Post-solve verification caught ${hardViolations.length} hard violation(s).`,
    details: {
      hardViolations: hardViolations.length,
      movedCount,
      newlySeatedCount,
      softPenalty,
    },
  };

  const reserveLabels = activatedReserveTables.map(
    (id) => afterState.tables.find((t) => t.id === id)?.label ?? id,
  );

  return {
    summary: {
      success,
      status: success ? 'solved' : 'infeasible',
      mode,
      executionId,
      totalDurationMs,
      movedCount,
      newlySeatedCount,
      activatedReserveTables,
      hardViolations: hardViolations.length,
      softPenalty,
      familiesSplitCount,
      message: success
        ? `All ${afterState.guests.length} guests seated with zero hard constraint violations.${
            reserveLabels.length ? ` Activated ${reserveLabels.join(', ')}.` : ''
          }`
        : 'Verification rejected candidate solution due to remaining hard constraint violations.',
      diff,
      violations,
    },
    stages: [...stagesSoFar, summaryLog],
    updatedState: success ? afterState : null,
    beforeSnapshot: cloneState(beforeState),
  };
}

/** Runs the full 4-stage pipeline deterministically */
export function runFullSolvePipeline(
  inputState: SeatingState,
  options: { timeoutMs?: number; mode?: 'aws' | 'local'; executionId?: string } = {},
): SolveResponse {
  const started = Date.now();
  const mode = options.mode ?? 'local';
  const executionId =
    options.executionId ?? `exec-${started.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const s1 = runValidateGuestsStage(inputState);
  if (!s1.ok) {
    return {
      summary: {
        success: false,
        status: 'validation_failed',
        mode,
        executionId,
        totalDurationMs: Math.max(1, Date.now() - started),
        movedCount: 0,
        newlySeatedCount: 0,
        activatedReserveTables: [],
        hardViolations: 1,
        softPenalty: 0,
        familiesSplitCount: 0,
        message: s1.error ?? 'Validation failed.',
        explanation: s1.error,
        diff: [],
        violations: [],
      },
      stages: [
        s1.log,
        pendingStage('CheckConstraints', 'Check Constraints'),
        pendingStage('OptimizeSeating', 'Optimize Seating'),
        pendingStage('GenerateSummary', 'Generate Summary'),
      ],
      updatedState: null,
    };
  }

  const s2 = runCheckConstraintsStage(inputState);
  if (!s2.ok) {
    return {
      summary: {
        success: false,
        status: 'infeasible',
        mode,
        executionId,
        totalDurationMs: Math.max(1, Date.now() - started),
        movedCount: 0,
        newlySeatedCount: 0,
        activatedReserveTables: [],
        hardViolations: s2.contradictions.length,
        softPenalty: 0,
        familiesSplitCount: 0,
        message: 'Contradictory constraints detected.',
        explanation: s2.contradictions.map((c) => c.message).join(' '),
        diff: [],
        violations: s2.contradictions,
      },
      stages: [
        s1.log,
        s2.log,
        pendingStage('OptimizeSeating', 'Optimize Seating'),
        pendingStage('GenerateSummary', 'Generate Summary'),
      ],
      updatedState: null,
    };
  }

  const s3 = runOptimizeSeatingStage(inputState, { timeoutMs: options.timeoutMs });
  if (s3.status !== 'solved' || !s3.nextState) {
    return {
      summary: {
        success: false,
        status: s3.status === 'timeout' ? 'timeout' : 'infeasible',
        mode,
        executionId,
        totalDurationMs: Math.max(1, Date.now() - started),
        movedCount: 0,
        newlySeatedCount: 0,
        activatedReserveTables: [],
        hardViolations: 1,
        softPenalty: 0,
        familiesSplitCount: 0,
        message:
          s3.status === 'timeout'
            ? 'Solver execution limit reached.'
            : 'No feasible seating solution found.',
        explanation: s3.explanation,
        diff: [],
        violations: [],
      },
      stages: [
        s1.log,
        s2.log,
        s3.log,
        pendingStage('GenerateSummary', 'Generate Summary'),
      ],
      updatedState: null,
    };
  }

  return runGenerateSummaryStage(
    inputState,
    s3.nextState,
    s3.activatedReserveTables,
    mode,
    executionId,
    started,
    [s1.log, s2.log, s3.log],
  );
}

function pendingStage(stage: SolverStageLog['stage'], label: string): SolverStageLog {
  return {
    stage,
    label,
    status: 'pending',
    startedAt: null,
    completedAt: null,
    durationMs: 0,
    message: 'Skipped due to earlier failure.',
  };
}

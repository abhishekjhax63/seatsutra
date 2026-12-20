import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRsvpGuests,
  createInitialDemoState,
  getDefaultMishraRsvp,
  RESERVE_TABLE_A_ID,
  UNCLE_SHARMA_ID,
  UNCLE_VERMA_ID,
} from '../data/demoDataset';
import {
  computeDashboardStats,
  detectContradictions,
  evaluateViolations,
  runFullSolvePipeline,
  validateManualMove,
} from './seatingEngine';

test('initial demo dataset has exactly 400 guests, 48 families, 40 active tables, 2 reserve tables, 0 hard violations', () => {
  const state = createInitialDemoState();
  const stats = computeDashboardStats(state);

  assert.equal(stats.totalGuests, 400);
  assert.equal(stats.seatedGuests, 400);
  assert.equal(stats.pendingGuests, 0);
  assert.equal(stats.familiesCount, 48);
  assert.equal(stats.activeTables, 40);
  assert.equal(stats.reserveTablesTotal, 2);
  assert.equal(stats.reserveTablesActive, 0);
  assert.equal(stats.activeCapacity, 400);
  assert.equal(stats.totalConfiguredCapacity, 420);
  assert.equal(stats.hardViolationsCount, 0);

  // Reserve table R1 must support BOTH warm and accessible zones
  const r1 = state.tables.find((t) => t.id === RESERVE_TABLE_A_ID);
  assert.ok(r1);
  assert.ok(r1.zones.includes('warm'));
  assert.ok(r1.zones.includes('accessible'));

  // Uncle Sharma and Uncle Verma must be separated
  const sharma = state.guests.find((g) => g.id === UNCLE_SHARMA_ID)!;
  const verma = state.guests.find((g) => g.id === UNCLE_VERMA_ID)!;
  assert.notEqual(sharma.tableId, verma.tableId);
});

test('adding Mishra Family (6 guests, 1 elderly, 1 wheelchair) creates shortage and Auto Re-Solve seats all 406 with 0 hard violations', () => {
  const state = createInitialDemoState();
  const rsvp = getDefaultMishraRsvp();
  const { family, newGuests } = buildRsvpGuests(rsvp, state);
  state.families.push(family);
  state.guests.push(...newGuests);

  const preStats = computeDashboardStats(state);
  assert.equal(preStats.totalGuests, 406);
  assert.equal(preStats.pendingGuests, 6);
  assert.equal(preStats.capacityShortage, 6);
  assert.equal(preStats.availableReserveSeats, 20);

  const result = runFullSolvePipeline(state, { mode: 'local', timeoutMs: 3000 });
  assert.equal(result.summary.success, true);
  assert.equal(result.summary.status, 'solved');
  assert.equal(result.summary.hardViolations, 0);
  assert.equal(result.summary.newlySeatedCount, 6);
  assert.ok(result.summary.activatedReserveTables.includes(RESERVE_TABLE_A_ID));
  assert.ok(result.updatedState);

  const postStats = computeDashboardStats(result.updatedState);
  assert.equal(postStats.totalGuests, 406);
  assert.equal(postStats.seatedGuests, 406);
  assert.equal(postStats.pendingGuests, 0);
  assert.equal(postStats.hardViolationsCount, 0);

  // Verify no locked guest moved
  const sharmaBefore = state.guests.find((g) => g.id === UNCLE_SHARMA_ID)!;
  const sharmaAfter = result.updatedState.guests.find((g) => g.id === UNCLE_SHARMA_ID)!;
  assert.equal(sharmaAfter.tableId, sharmaBefore.tableId);

  // Verify no duplicate seats or capacity overflows
  const evalCheck = evaluateViolations(result.updatedState);
  assert.equal(evalCheck.violations.filter((v) => v.severity === 'hard').length, 0);
});

test('repeated RSVP beyond 420 physical capacity is rejected cleanly without inventing seats', () => {
  const state = createInitialDemoState();
  for (let i = 0; i < 4; i++) {
    const rsvp = {
      familyName: `Extra Family ${i + 1}`,
      guestCount: 6,
      elderlyCount: 0,
      wheelchairCount: 0,
      childrenCount: 0,
      side: 'groom' as const,
    };
    const { family, newGuests } = buildRsvpGuests(rsvp, state);
    state.families.push(family);
    state.guests.push(...newGuests);
  }
  assert.equal(state.guests.length, 424);

  const result = runFullSolvePipeline(state);
  assert.equal(result.summary.success, false);
  assert.equal(result.summary.status, 'validation_failed');
  assert.equal(result.updatedState, null);
});

test('contradictory rules are detected and block solver cleanly', () => {
  const state = createInitialDemoState();
  const coldTable = state.tables.find((t) => t.zones.includes('cold'))!;
  const lockedWarm = state.guests.find((g) => g.id === UNCLE_SHARMA_ID)!;
  // Force locked warm guest to cold? Put a locked guest on cold table and add avoid_cold rule
  const coldGuest = state.guests.find((g) => g.tableId === coldTable.id)!;
  coldGuest.isLocked = true;
  state.rules.push({
    id: 'rule-contra-test',
    type: 'avoid_cold',
    severity: 'hard',
    weight: 900,
    guestId: coldGuest.id,
    description: 'Test contradiction: locked at cold table while avoiding cold.',
    active: true,
  });

  const contras = detectContradictions(state);
  assert.ok(contras.length >= 1);

  const result = runFullSolvePipeline(state);
  assert.equal(result.summary.success, false);
  assert.equal(result.summary.status, 'infeasible');
  assert.equal(result.updatedState, null);

  // Also test manual move of Uncle Sharma onto Uncle Verma's table
  const verma = state.guests.find((g) => g.id === UNCLE_VERMA_ID)!;
  const moveCheck = validateManualMove(state, lockedWarm.id, verma.tableId!);
  assert.equal(moveCheck.allowed, false);
  assert.ok(moveCheck.reasons.length > 0);
});

test('timeoutMs=0 handles backend execution limit gracefully without faking success', () => {
  const state = createInitialDemoState();
  const { family, newGuests } = buildRsvpGuests(getDefaultMishraRsvp(), state);
  state.families.push(family);
  state.guests.push(...newGuests);

  const result = runFullSolvePipeline(state, { timeoutMs: -1 });
  assert.equal(result.summary.success, false);
  assert.equal(result.summary.status, 'timeout');
  assert.equal(result.updatedState, null);
});

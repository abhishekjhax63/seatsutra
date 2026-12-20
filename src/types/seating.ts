export type ZoneType = 'warm' | 'accessible' | 'standard' | 'cold';

export type MascotState =
  | 'idle'
  | 'welcome'
  | 'thinking'
  | 'conflict'
  | 'solving'
  | 'success';

export type CameraMode = '3d' | 'top' | '2d';

export type ComparisonView = 'current' | 'before' | 'after' | 'diff';

export type RuleType =
  | 'require_warm'
  | 'avoid_cold'
  | 'require_accessible'
  | 'separate_guests'
  | 'prefer_family_together'
  | 'lock_assignment';

export interface Table {
  id: string;
  number: number;
  label: string;
  capacity: number;
  zones: ZoneType[];
  position: { x: number; z: number };
  isReserve: boolean;
  isActive: boolean;
  section: string;
  notes?: string;
}

export interface Family {
  id: string;
  name: string;
  side: 'bride' | 'groom' | 'shared';
  priority: 'vip' | 'standard';
  colorHex: string;
}

export interface Guest {
  id: string;
  name: string;
  familyId: string;
  familyName: string;
  ageGroup: 'elderly' | 'adult' | 'child';
  needsWarm: boolean;
  avoidCold: boolean;
  needsWheelchair: boolean;
  isLocked: boolean;
  isProtected: boolean;
  isPending?: boolean;
  isVip?: boolean;
  tableId: string | null;
  seatIndex: number | null;
  roleLabel?: string;
  addedViaRsvp?: boolean;
}

export interface ConstraintRule {
  id: string;
  type: RuleType;
  severity: 'hard' | 'soft';
  weight: number;
  guestId?: string;
  otherGuestId?: string;
  familyId?: string;
  tableId?: string;
  description: string;
  active: boolean;
  isSystemDefault?: boolean;
}

export interface SeatingState {
  guests: Guest[];
  families: Family[];
  tables: Table[];
  rules: ConstraintRule[];
  version: number;
  lastUpdatedIso: string;
}

export interface Violation {
  id: string;
  ruleId: string;
  type: RuleType | 'capacity_overflow' | 'unassigned_guest' | 'duplicate_seat' | 'contradictory_rule';
  severity: 'hard' | 'soft';
  message: string;
  guestIds: string[];
  tableId?: string;
}

export interface DiffEntry {
  guestId: string;
  guestName: string;
  familyName: string;
  fromTableId: string | null;
  fromSeatIndex: number | null;
  toTableId: string | null;
  toSeatIndex: number | null;
  reason: 'new_rsvp' | 'reallocated' | 'zone_fix' | 'unchanged';
}

export type StageKey =
  | 'ValidateGuests'
  | 'CheckConstraints'
  | 'OptimizeSeating'
  | 'GenerateSummary';

export type StageStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface SolverStageLog {
  stage: StageKey;
  label: string;
  status: StageStatus;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number;
  message: string;
  details?: Record<string, string | number | boolean>;
}

export interface SolveSummary {
  success: boolean;
  status: 'solved' | 'infeasible' | 'timeout' | 'validation_failed';
  mode: 'aws' | 'local';
  executionId: string;
  executionArn?: string;
  totalDurationMs: number;
  movedCount: number;
  newlySeatedCount: number;
  activatedReserveTables: string[];
  hardViolations: number;
  softPenalty: number;
  familiesSplitCount: number;
  message: string;
  explanation?: string;
  diff: DiffEntry[];
  violations: Violation[];
}

export interface SolveResponse {
  summary: SolveSummary;
  stages: SolverStageLog[];
  updatedState: SeatingState | null;
  beforeSnapshot?: SeatingState;
}

export interface RsvpPayload {
  familyName: string;
  guestCount: number;
  elderlyCount: number;
  wheelchairCount: number;
  childrenCount: number;
  side: 'bride' | 'groom' | 'shared';
  needsWarmAll?: boolean;
}

export interface DashboardStats {
  totalGuests: number;
  seatedGuests: number;
  pendingGuests: number;
  familiesCount: number;
  activeTables: number;
  reserveTablesTotal: number;
  reserveTablesActive: number;
  activeCapacity: number;
  totalConfiguredCapacity: number;
  availableActiveSeats: number;
  availableReserveSeats: number;
  capacityShortage: number;
  hardViolationsCount: number;
  softViolationsCount: number;
  protectedGuestsCount: number;
  elderlyCount: number;
  wheelchairCount: number;
}

export interface WorkflowEventItem {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  kind: 'info' | 'rsvp' | 'solve' | 'warning' | 'error' | 'undo';
}

export interface VenueProp {
  id: string;
  kind: 'heater' | 'plant' | 'door' | 'stage' | 'ramp';
  x: number;
  z: number;
  rotation?: number;
  label?: string;
}

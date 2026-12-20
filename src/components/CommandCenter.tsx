import { useMemo, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  ArrowLeftRight,
  Box,
  CheckCircle2,
  Eye,
  Flame,
  Lock,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Undo2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CameraMode,
  ComparisonView,
  DashboardStats,
  DiffEntry,
  SeatingState,
  SolveSummary,
  WorkflowEventItem,
  ZoneType,
} from '../types/seating';
import { UNCLE_SHARMA_ID, UNCLE_VERMA_ID } from '../data/demoDataset';
import { validateManualMove } from '../utils/seatingEngine';
import { ShinyButton } from './ShinyButton';
import { VenueScene3D, type HoveredTableInfo } from './VenueScene3D';
import { VenueMap2D } from './VenueMap2D';

interface CommandCenterProps {
  state: SeatingState;
  beforeState: SeatingState | null;
  stats: DashboardStats;
  lastSummary: SolveSummary | null;
  diffEntries: DiffEntry[];
  events: WorkflowEventItem[];
  isSolving: boolean;
  canUndo: boolean;
  comparisonView: ComparisonView;
  onChangeComparisonView: (mode: ComparisonView) => void;
  onOpenRsvp: () => void;
  onAutoResolve: () => void;
  onUndo: () => void;
  onReset: () => void;
  onToggleLock: (guestId: string) => void;
  onMoveGuest: (guestId: string, targetTableId: string) => { ok: boolean; error?: string };
}

const ZONE_META: Record<
  ZoneType,
  { label: string; colorClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  warm: { label: 'Warm', colorClass: 'text-amber-400', icon: Flame },
  accessible: { label: 'Accessible', colorClass: 'text-sky-400', icon: Accessibility },
  standard: { label: 'Standard', colorClass: 'text-[#A6FF36]', icon: Sparkles },
  cold: { label: 'Cold / Draught', colorClass: 'text-slate-400', icon: Snowflake },
};

export function CommandCenter({
  state,
  beforeState,
  stats,
  lastSummary,
  diffEntries,
  events,
  isSolving,
  canUndo,
  comparisonView,
  onChangeComparisonView,
  onOpenRsvp,
  onAutoResolve,
  onUndo,
  onReset,
  onToggleLock,
  onMoveGuest,
}: CommandCenterProps) {
  const [cameraMode, setCameraMode] = useState<CameraMode>('3d');
  const [resetCounter, setResetCounter] = useState(0);
  const [selectedTableId, setSelectedTableId] = useState<string | null>('table-4');
  const [hoveredInfo, setHoveredInfo] = useState<HoveredTableInfo | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [leftOpen, setLeftOpen] = useState(true);
  const [zoneVisibility, setZoneVisibility] = useState<Record<ZoneType, boolean>>({
    warm: true,
    accessible: true,
    standard: true,
    cold: true,
  });
  const [moveTargetByGuest, setMoveTargetByGuest] = useState<Record<string, string>>({});
  const [moveFeedback, setMoveFeedback] = useState<{ guestId: string; message: string; ok: boolean } | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const selectedTable = useMemo(
    () => state.tables.find((t) => t.id === selectedTableId) ?? null,
    [state.tables, selectedTableId],
  );

  const selectedOccupants = useMemo(
    () =>
      selectedTable
        ? state.guests
            .filter((g) => g.tableId === selectedTable.id)
            .sort((a, b) => (a.seatIndex ?? 99) - (b.seatIndex ?? 99))
        : [],
    [state.guests, selectedTable],
  );

  const filteredFamilies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.families;
    return state.families.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        state.guests.some(
          (g) => g.familyId === f.id && g.name.toLowerCase().includes(q),
        ),
    );
  }, [state.families, state.guests, searchQuery]);

  const matchingGuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return state.guests
      .filter((g) => g.name.toLowerCase().includes(q) || g.familyName.toLowerCase().includes(q))
      .slice(0, 8);
  }, [state.guests, searchQuery]);

  const uncleSharma = state.guests.find((g) => g.id === UNCLE_SHARMA_ID);
  const uncleVerma = state.guests.find((g) => g.id === UNCLE_VERMA_ID);

  const handleSelectTable = (tableId: string) => {
    setSelectedTableId(tableId);
    setMoveFeedback(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const toggleZone = (z: ZoneType) => {
    setZoneVisibility((prev) => ({ ...prev, [z]: !prev[z] }));
  };

  const hoveredOccupants = useMemo(() => {
    if (!hoveredInfo) return null;
    const occ = state.guests.filter((g) => g.tableId === hoveredInfo.table.id);
    const families = Array.from(new Set(occ.map((g) => g.familyName.replace(' Family', ''))));
    return {
      count: occ.length,
      families,
      elderly: occ.filter((g) => g.ageGroup === 'elderly').length,
      wheelchair: occ.filter((g) => g.needsWheelchair).length,
      locked: occ.filter((g) => g.isLocked).length,
      available: Math.max(0, hoveredInfo.table.capacity - occ.length),
    };
  }, [hoveredInfo, state.guests]);

  const handleTryMove = (guestId: string) => {
    const targetTableId = moveTargetByGuest[guestId];
    if (!targetTableId) return;
    const check = validateManualMove(state, guestId, targetTableId);
    if (!check.allowed) {
      setMoveFeedback({ guestId, ok: false, message: check.reasons[0] });
      return;
    }
    const res = onMoveGuest(guestId, targetTableId);
    setMoveFeedback({
      guestId,
      ok: res.ok,
      message: res.ok ? 'Guest moved and validated.' : res.error ?? 'Move rejected.',
    });
  };

  const sharmaTableLabel =
    state.tables.find((t) => t.id === uncleSharma?.tableId)?.label ?? 'Unassigned';
  const vermaTableLabel =
    state.tables.find((t) => t.id === uncleVerma?.tableId)?.label ?? 'Unassigned';

  return (
    <section
      id="venue"
      className="scroll-mt-24 px-3 sm:px-6 lg:px-8 py-10 max-w-[1440px] mx-auto"
    >
      {/* Header + Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6FF36]">
            Live Command Center
          </p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl sm:text-4xl font-bold tracking-tight text-[#F5F7F2]">
            Interactive 3D Banquet Venue
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ShinyButton
            variant="lime"
            size="md"
            icon={<UserPlus className="h-4 w-4" />}
            onClick={onOpenRsvp}
          >
            + Last-Minute RSVP
          </ShinyButton>

          {(stats.pendingGuests > 0 || stats.hardViolationsCount > 0) && (
            <ShinyButton
              variant="lime"
              size="md"
              loading={isSolving}
              loadingLabel="Solving…"
              onClick={onAutoResolve}
              icon={<Sparkles className="h-4 w-4" />}
            >
              Auto Re-Solve
            </ShinyButton>
          )}

          {stats.pendingGuests === 0 && stats.hardViolationsCount === 0 && (
            <ShinyButton
              variant="dark"
              size="md"
              loading={isSolving}
              loadingLabel="Optimizing…"
              onClick={onAutoResolve}
              icon={<Sparkles className="h-4 w-4 text-[#A6FF36]" />}
            >
              Re-Run Solver
            </ShinyButton>
          )}

          <ShinyButton
            variant="dark"
            size="md"
            disabled={!canUndo || isSolving}
            onClick={onUndo}
            icon={<Undo2 className="h-4 w-4" />}
          >
            Undo
          </ShinyButton>

          <ShinyButton
            variant="dark"
            size="md"
            disabled={isSolving}
            onClick={onReset}
            icon={<RotateCcw className="h-4 w-4" />}
          >
            Reset Demo
          </ShinyButton>
        </div>
      </div>

      {/* Live Pending / Capacity Shortage Banner */}
      {stats.pendingGuests > 0 && (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-amber-100">
                {stats.pendingGuests} guest{stats.pendingGuests > 1 ? 's' : ''} pending assignment
                {stats.capacityShortage > 0
                  ? ` · Active capacity shortage: ${stats.capacityShortage} seat${stats.capacityShortage > 1 ? 's' : ''}`
                  : ''}
              </p>
              <p className="text-xs text-amber-100/80 mt-0.5">
                Active capacity: {stats.activeCapacity} seats · Available reserve capacity: {stats.availableReserveSeats} seats (Reserve R1 supports Warm + Accessible).
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-amber-200 whitespace-nowrap">
            Click Auto Re-Solve above ↑
          </span>
        </div>
      )}

      {/* Post-Solve Optimization Summary & Before/After Switcher */}
      {lastSummary && (
        <div
          className={`mb-5 rounded-2xl border px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
            lastSummary.success
              ? 'border-[#A6FF36]/40 bg-[#A6FF36]/[0.07]'
              : 'border-red-500/40 bg-red-500/10'
          }`}
        >
          <div className="flex items-start gap-3 text-sm">
            {lastSummary.success ? (
              <CheckCircle2 className="h-5 w-5 text-[#A6FF36] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold text-[#F5F7F2]">{lastSummary.message}</p>
              <p className="text-xs text-[#F5F7F2]/68 font-[family-name:var(--font-mono)] tabular-nums mt-0.5">
                {lastSummary.newlySeatedCount} new · {lastSummary.movedCount} moved ·{' '}
                {lastSummary.activatedReserveTables.length} reserve activated ·{' '}
                {lastSummary.hardViolations} hard violations · {lastSummary.totalDurationMs}ms ({lastSummary.mode})
              </p>
              {lastSummary.explanation && (
                <p className="text-xs text-red-200/85 mt-1">{lastSummary.explanation}</p>
              )}
            </div>
          </div>

          {beforeState && lastSummary.success && (
            <div className="flex items-center gap-1 rounded-xl bg-black/45 p-1 border border-white/10 shrink-0 self-start lg:self-auto">
              {(
                [
                  { id: 'before', label: 'Before RSVP' },
                  { id: 'after', label: 'After Re-Solve' },
                  { id: 'diff', label: 'Highlight Changes' },
                ] as { id: ComparisonView; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeComparisonView(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    comparisonView === tab.id
                      ? 'bg-[#A6FF36] text-[#090909] font-semibold'
                      : 'text-[#F5F7F2]/70 hover:text-[#F5F7F2]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Top Live KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
        <StatCell label="Total Guests" value={stats.totalGuests} sub={stats.pendingGuests > 0 ? `${stats.pendingGuests} pending` : 'All seated'} accent={stats.pendingGuests > 0 ? 'amber' : 'lime'} />
        <StatCell label="Families" value={stats.familiesCount} sub="Indian groups" />
        <StatCell label="Active Tables" value={stats.activeTables} sub={`${stats.reserveTablesActive}/${stats.reserveTablesTotal} reserve live`} />
        <StatCell label="Available Seats" value={stats.availableActiveSeats} sub={`+${stats.availableReserveSeats} reserve`} />
        <StatCell
          label="Hard Violations"
          value={stats.hardViolationsCount}
          sub={stats.hardViolationsCount === 0 ? 'Verified clean' : 'Needs resolve'}
          accent={stats.hardViolationsCount === 0 ? 'lime' : 'red'}
        />
        <StatCell label="Protected Guests" value={stats.protectedGuestsCount} sub={`${stats.wheelchairCount} wheelchair`} />
      </div>

      {/* Main 3-Column Command Center Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Drawer: Guest Search, Rival Monitor, Zones, Families */}
        <aside
          id="guests"
          className={`${
            leftOpen ? 'lg:col-span-3 flex' : 'hidden'
          } flex-col rounded-3xl border border-white/10 bg-[#131512] p-4 max-h-[650px] overflow-hidden`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#F5F7F2]">
              Guests & Zones
            </h3>
            <button
              type="button"
              onClick={() => setLeftOpen(false)}
              aria-label="Collapse guest panel"
              className="hidden lg:inline-flex p-1.5 rounded-lg text-[#F5F7F2]/55 hover:text-[#F5F7F2] hover:bg-white/[0.06] cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          {/* Search */}
          <div className="relative mb-3">
            <Search className="h-3.5 w-3.5 text-[#F5F7F2]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guest or family…"
              aria-label="Search guest or family"
              className="w-full rounded-xl border border-white/10 bg-[#0B0C0A] pl-9 pr-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#F5F7F2]/35 focus:border-[#A6FF36] focus:outline-none"
            />
          </div>

          {/* Quick search matches */}
          {matchingGuests.length > 0 && (
            <div className="mb-3 rounded-xl border border-white/10 bg-[#0C0E0B] p-2 space-y-1">
              {matchingGuests.map((g) => {
                const tLabel = state.tables.find((t) => t.id === g.tableId)?.label ?? 'Pending';
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => g.tableId && handleSelectTable(g.tableId)}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left text-xs hover:bg-white/[0.06] cursor-pointer"
                  >
                    <span className="truncate text-[#F5F7F2]">{g.name}</span>
                    <span className="font-[family-name:var(--font-mono)] text-[11px] text-[#A6FF36] shrink-0 ml-2">
                      {tLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Uncle Sharma & Uncle Verma separation spotlight */}
          <div className="mb-3 rounded-2xl border border-white/10 bg-[#0D0F0C] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E1FF9B]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Rival Separation Active</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => uncleSharma?.tableId && handleSelectTable(uncleSharma.tableId)}
                className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left hover:border-[#A6FF36]/45 transition-colors cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-[#F5F7F2] truncate">Uncle Sharma</div>
                <div className="font-[family-name:var(--font-mono)] text-[10px] text-[#A6FF36]">{sharmaTableLabel} · Locked</div>
              </button>
              <button
                type="button"
                onClick={() => uncleVerma?.tableId && handleSelectTable(uncleVerma.tableId)}
                className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left hover:border-[#A6FF36]/45 transition-colors cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-[#F5F7F2] truncate">Uncle Verma</div>
                <div className="font-[family-name:var(--font-mono)] text-[10px] text-[#A6FF36]">{vermaTableLabel} · Locked</div>
              </button>
            </div>
          </div>

          {/* Zone visibility toggles */}
          <div className="mb-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F5F7F2]/45 mb-2">
              Zone Overlays
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(ZONE_META) as ZoneType[]).map((z) => {
                const Icon = ZONE_META[z].icon;
                const active = zoneVisibility[z];
                return (
                  <button
                    key={z}
                    type="button"
                    onClick={() => toggleZone(z)}
                    aria-pressed={active}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-white/20 bg-white/[0.08] text-[#F5F7F2]'
                        : 'border-white/[0.06] bg-transparent text-[#F5F7F2]/35'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? ZONE_META[z].colorClass : 'opacity-40'}`} />
                    <span className="truncate">{ZONE_META[z].label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Family List */}
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#F5F7F2]/45 mb-1.5">
            <span>Families ({filteredFamilies.length})</span>
            <Users className="h-3 w-3" />
          </div>
          <div className="flex-1 overflow-y-auto pr-1 space-y-1">
            {filteredFamilies.map((f) => {
              const members = state.guests.filter((g) => g.familyId === f.id);
              const tables = Array.from(
                new Set(
                  members
                    .map((m) => state.tables.find((t) => t.id === m.tableId)?.label)
                    .filter(Boolean),
                ),
              );
              const firstTableId = members.find((m) => m.tableId)?.tableId;
              const isPendingFam = members.some((m) => !m.tableId);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => firstTableId && handleSelectTable(firstTableId)}
                  className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <span className="truncate text-[#F5F7F2]/85">
                    {f.name.replace(' Family', '')}
                    <span className="text-[#F5F7F2]/40 ml-1">({members.length})</span>
                  </span>
                  <span
                    className={`font-[family-name:var(--font-mono)] text-[10px] shrink-0 ml-2 ${
                      isPendingFam ? 'text-amber-300' : 'text-[#F5F7F2]/55'
                    }`}
                  >
                    {isPendingFam ? 'Pending' : tables.join(', ')}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center: Interactive 3D / Top-Down / 2D Venue Viewport */}
        <div
          className={`${
            leftOpen ? 'lg:col-span-6' : 'lg:col-span-9'
          } relative flex flex-col rounded-3xl border border-white/12 bg-[#0B0C0A] overflow-hidden min-h-[460px] lg:h-[650px]`}
        >
          {/* Floating solid viewport toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/[0.08] bg-[#141613]">
            <div className="flex items-center gap-1.5">
              {!leftOpen && (
                <button
                  type="button"
                  onClick={() => setLeftOpen(true)}
                  aria-label="Open guest panel"
                  className="hidden lg:inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0C0E0B] p-1.5 text-[#F5F7F2]/75 hover:text-[#A6FF36] cursor-pointer"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              )}

              <div className="inline-flex items-center rounded-xl bg-[#0B0C0A] p-0.5 border border-white/10">
                {(
                  [
                    { id: '3d', label: '3D View', icon: Box },
                    { id: 'top', label: 'Top-Down', icon: Eye },
                    { id: '2d', label: '2D Map', icon: MapIcon },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCameraMode(m.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        cameraMode === m.id
                          ? 'bg-[#A6FF36] text-[#090909] font-semibold'
                          : 'text-[#F5F7F2]/68 hover:text-[#F5F7F2]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {cameraMode !== '2d' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTableId(null);
                    setResetCounter((c) => c + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0C0A] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F7F2]/75 hover:text-[#A6FF36] transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Camera</span>
                </button>
              )}
            </div>
          </div>

          {/* Scene container */}
          <div className="relative flex-1 min-h-[390px]">
            {cameraMode === '2d' ? (
              <VenueMap2D
                state={state}
                beforeState={beforeState}
                comparisonView={comparisonView}
                diffEntries={diffEntries}
                selectedTableId={selectedTableId}
                zoneVisibility={zoneVisibility}
                onSelectTable={handleSelectTable}
              />
            ) : (
              <VenueScene3D
                state={state}
                beforeState={beforeState}
                comparisonView={comparisonView}
                diffEntries={diffEntries}
                cameraMode={cameraMode}
                resetCounter={resetCounter}
                selectedTableId={selectedTableId}
                zoneVisibility={zoneVisibility}
                isSolving={isSolving}
                onSelectTable={handleSelectTable}
                onHoverTable={setHoveredInfo}
                onWebGLUnavailable={() => setCameraMode('2d')}
              />
            )}

            {/* Hover floating info panel (solid dark backing, zero blur over WebGL) */}
            {hoveredInfo && hoveredOccupants && cameraMode !== '2d' && (
              <div
                style={{
                  left: Math.min(Math.max(hoveredInfo.x + 14, 12), 420),
                  top: Math.max(hoveredInfo.y - 110, 12),
                }}
                className="pointer-events-none absolute z-20 w-56 rounded-2xl border border-[#A6FF36]/40 bg-[#141713]/95 p-3 shadow-[0_14px_34px_rgba(0,0,0,0.8)] text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-[family-name:var(--font-display)] text-sm font-bold text-[#F5F7F2]">
                    {hoveredInfo.table.label}
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-[11px] text-[#A6FF36] tabular-nums">
                    {hoveredOccupants.count}/{hoveredInfo.table.capacity}
                  </span>
                </div>
                <p className="text-[11px] text-[#F5F7F2]/60 mt-0.5">{hoveredInfo.table.section}</p>
                <div className="mt-2 pt-2 border-t border-white/10 space-y-1 text-[11px] text-[#F5F7F2]/80">
                  <p>Available: {hoveredOccupants.available} seats</p>
                  <p>Zones: {hoveredInfo.table.zones.map((z) => ZONE_META[z].label).join(' + ')}</p>
                  <p>Families: {hoveredOccupants.families.join(', ') || 'None'}</p>
                  <p>
                    Elderly: {hoveredOccupants.elderly} · Wheelchair: {hoveredOccupants.wheelchair}
                  </p>
                </div>
              </div>
            )}

            {/* Discrete bottom zone hint bar */}
            {cameraMode !== '2d' && (
              <div className="hidden sm:flex items-center justify-between px-3.5 py-2 border-t border-white/[0.06] bg-[#121411] text-[11px] text-[#F5F7F2]/55">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1"><Flame className="h-3 w-3 text-amber-400" /> Warm</span>
                  <span className="inline-flex items-center gap-1"><Accessibility className="h-3 w-3 text-sky-400" /> Accessible</span>
                  <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3 text-[#A6FF36]" /> Standard / Reserve</span>
                  <span className="inline-flex items-center gap-1"><Snowflake className="h-3 w-3 text-slate-400" /> Draught</span>
                </div>
                <span>Drag to orbit · Scroll to zoom · Click table</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Inspector: Selected Table & Guest Assignment Details */}
        <aside className="hidden lg:flex lg:col-span-3 flex-col rounded-3xl border border-white/10 bg-[#131512] p-4 max-h-[650px] overflow-hidden">
          <TableInspectorBody
            state={state}
            selectedTable={selectedTable}
            selectedOccupants={selectedOccupants}
            moveTargetByGuest={moveTargetByGuest}
            moveFeedback={moveFeedback}
            onToggleLock={onToggleLock}
            onChangeTarget={(guestId, tId) =>
              setMoveTargetByGuest((prev) => ({ ...prev, [guestId]: tId }))
            }
            onTryMove={handleTryMove}
          />
        </aside>
      </div>

      {/* Mobile Swipe-style Table Detail Sheet */}
      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-[80] flex items-end justify-center">
          <div
            className="absolute inset-0 bg-black/65"
            onClick={() => setMobileSheetOpen(false)}
          />
          <div className="relative z-10 w-full max-h-[76vh] rounded-t-3xl border-t border-white/15 bg-[#151814] p-5 flex flex-col overflow-hidden">
            <div className="flex justify-end mb-1">
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close table details"
                className="p-1.5 rounded-lg bg-white/[0.06] text-[#F5F7F2]/75"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <TableInspectorBody
              state={state}
              selectedTable={selectedTable}
              selectedOccupants={selectedOccupants}
              moveTargetByGuest={moveTargetByGuest}
              moveFeedback={moveFeedback}
              onToggleLock={onToggleLock}
              onChangeTarget={(guestId, tId) =>
                setMoveTargetByGuest((prev) => ({ ...prev, [guestId]: tId }))
              }
              onTryMove={handleTryMove}
            />
          </div>
        </div>
      )}

      {/* Recent Event Timeline */}
      {events.length > 0 && (
        <div className="mt-5 rounded-2xl border border-white/[0.08] bg-[#121411] px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F5F7F2]/50">
              Recent Seating Events
            </span>
            <span className="text-[11px] font-[family-name:var(--font-mono)] text-[#F5F7F2]/40">
              {events.length} logged
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {events.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-white/[0.06] bg-[#0B0C0A] px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F5F7F2] truncate">{ev.title}</span>
                  <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#F5F7F2]/40 shrink-0">
                    {ev.timestamp}
                  </span>
                </div>
                <p className="text-[11px] text-[#F5F7F2]/55 truncate mt-0.5">{ev.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function StatCell({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: number;
  sub: string;
  accent?: 'lime' | 'amber' | 'red';
}) {
  const numColor =
    accent === 'lime'
      ? 'text-[#A6FF36]'
      : accent === 'amber'
        ? 'text-amber-300'
        : accent === 'red'
          ? 'text-red-400'
          : 'text-[#F5F7F2]';

  return (
    <div className="rounded-2xl border border-white/[0.09] bg-[#131512] px-4 py-3">
      <div className="text-[11px] font-medium text-[#F5F7F2]/55">{label}</div>
      <div className={`mt-1 font-[family-name:var(--font-mono)] text-2xl font-semibold tabular-nums leading-none ${numColor}`}>
        {value}
      </div>
      <div className="mt-1 text-[11px] text-[#F5F7F2]/45 truncate">{sub}</div>
    </div>
  );
}

function TableInspectorBody({
  state,
  selectedTable,
  selectedOccupants,
  moveTargetByGuest,
  moveFeedback,
  onToggleLock,
  onChangeTarget,
  onTryMove,
}: {
  state: SeatingState;
  selectedTable: SeatingState['tables'][number] | null;
  selectedOccupants: SeatingState['guests'];
  moveTargetByGuest: Record<string, string>;
  moveFeedback: { guestId: string; message: string; ok: boolean } | null;
  onToggleLock: (guestId: string) => void;
  onChangeTarget: (guestId: string, tableId: string) => void;
  onTryMove: (guestId: string) => void;
}) {
  if (!selectedTable) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-center p-6 text-[#F5F7F2]/55">
        <Box className="h-8 w-8 mb-3 opacity-40" />
        <p className="text-sm font-semibold text-[#F5F7F2]">Select a Table</p>
        <p className="mt-1 text-xs">
          Click any table in the 3D venue or 2D map to inspect seats, locks, zones, and manual moves.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="pb-3 border-b border-white/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-[family-name:var(--font-display)] text-lg font-bold text-[#F5F7F2]">
            Table {selectedTable.label}
          </h3>
          <span className="font-[family-name:var(--font-mono)] text-xs font-semibold text-[#A6FF36] tabular-nums">
            {selectedOccupants.length}/{selectedTable.capacity} seats
          </span>
        </div>
        <p className="text-xs text-[#F5F7F2]/58 mt-0.5">{selectedTable.section}</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {selectedTable.zones.map((z) => {
            const Icon = ZONE_META[z].icon;
            return (
              <span
                key={z}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0C0E0B] px-2 py-1 text-[11px] text-[#F5F7F2]/80"
              >
                <Icon className={`h-3 w-3 ${ZONE_META[z].colorClass}`} />
                <span>{ZONE_META[z].label}</span>
              </span>
            );
          })}
          {selectedTable.isReserve && (
            <span className="inline-flex items-center rounded-lg border border-[#A6FF36]/40 bg-[#A6FF36]/10 px-2 py-1 text-[11px] text-[#E1FF9B]">
              {selectedTable.isActive ? 'Reserve Active' : 'Reserve Standby'}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-3 pr-1 space-y-2">
        {selectedOccupants.length === 0 ? (
          <p className="text-xs text-[#F5F7F2]/55 py-6 text-center">
            {selectedTable.isActive
              ? 'All 10 seats are currently open.'
              : 'Reserve table on standby. Confirm an RSVP and run Auto Re-Solve to activate if needed.'}
          </p>
        ) : (
          selectedOccupants.map((g) => (
            <div
              key={g.id}
              className="rounded-xl border border-white/[0.08] bg-[#0D0F0C] p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F5F7F2] truncate">
                    Seat {(g.seatIndex ?? 0) + 1} · {g.name}
                  </p>
                  <p className="text-[11px] text-[#F5F7F2]/50 truncate mt-0.5">
                    {g.familyName}
                    {g.ageGroup === 'elderly' ? ' · Elderly' : ''}
                    {g.needsWheelchair ? ' · Wheelchair' : ''}
                    {g.addedViaRsvp ? ' · RSVP' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleLock(g.id)}
                  aria-label={g.isLocked ? `Unlock ${g.name}` : `Lock ${g.name}`}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    g.isLocked
                      ? 'border-fuchsia-400/45 bg-fuchsia-400/12 text-fuchsia-300'
                      : 'border-white/10 bg-transparent text-[#F5F7F2]/40 hover:text-[#F5F7F2]'
                  }`}
                >
                  {g.isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>
              </div>

              {/* Manual validated move control */}
              <div className="mt-2 flex items-center gap-1.5">
                <select
                  aria-label={`Move ${g.name} to table`}
                  value={moveTargetByGuest[g.id] ?? ''}
                  onChange={(e) => onChangeTarget(g.id, e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#151814] px-2 py-1 text-[11px] text-[#F5F7F2]/80 focus:border-[#A6FF36] focus:outline-none"
                >
                  <option value="">Move to…</option>
                  {state.tables
                    .filter((t) => t.id !== selectedTable.id && t.isActive)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} ({t.zones.join('/')})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={() => onTryMove(g.id)}
                  disabled={!moveTargetByGuest[g.id]}
                  aria-label={`Confirm move for ${g.name}`}
                  className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] p-1.5 text-[#A6FF36] disabled:opacity-35 hover:bg-[#A6FF36]/15 cursor-pointer"
                >
                  <ArrowLeftRight className="h-3 w-3" />
                </button>
              </div>

              {moveFeedback && moveFeedback.guestId === g.id && (
                <p
                  className={`mt-1.5 text-[11px] ${
                    moveFeedback.ok ? 'text-[#A6FF36]' : 'text-red-300'
                  }`}
                >
                  {moveFeedback.message}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

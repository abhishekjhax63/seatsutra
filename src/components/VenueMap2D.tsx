import { Accessibility, Flame, Snowflake, Sparkles } from 'lucide-react';
import type { ComparisonView, DiffEntry, SeatingState, ZoneType } from '../types/seating';

interface VenueMap2DProps {
  state: SeatingState;
  beforeState: SeatingState | null;
  comparisonView: ComparisonView;
  diffEntries: DiffEntry[];
  selectedTableId: string | null;
  zoneVisibility: Record<ZoneType, boolean>;
  onSelectTable: (tableId: string) => void;
}

const ZONE_BORDER: Record<ZoneType, string> = {
  warm: '#F59E0B',
  accessible: '#38BDF8',
  standard: '#A6FF36',
  cold: '#64748B',
};

export function VenueMap2D({
  state,
  beforeState,
  comparisonView,
  diffEntries,
  selectedTableId,
  zoneVisibility,
  onSelectTable,
}: VenueMap2DProps) {
  const activeState = comparisonView === 'before' && beforeState ? beforeState : state;
  const changedTables = new Set<string>();
  if (comparisonView === 'diff') {
    for (const d of diffEntries) {
      if (d.fromTableId) changedTables.add(d.fromTableId);
      if (d.toTableId) changedTables.add(d.toTableId);
    }
  }

  const occMap = new Map<string, number>();
  for (const g of activeState.guests) {
    if (g.tableId) occMap.set(g.tableId, (occMap.get(g.tableId) ?? 0) + 1);
  }

  // Transform hall world coordinates to SVG coords
  const toX = (wx: number) => (wx + 27) * 18;
  const toY = (wz: number) => (wz + 19.5) * 18;

  const tablePosMap = new Map(activeState.tables.map((t) => [t.id, t.position]));

  return (
    <div
      data-testid="venue-2d-map"
      className="relative h-full w-full overflow-auto bg-[#0c0e0b] p-3 flex items-center justify-center"
    >
      <svg
        viewBox="0 0 972 720"
        className="w-full h-full max-w-[1000px] max-h-[680px] select-none"
        role="img"
        aria-label="Interactive 2D banquet seating map"
      >
        {/* Background floor */}
        <rect x="8" y="8" width="956" height="704" rx="22" fill="#131612" stroke="rgba(245,247,242,0.12)" strokeWidth="2" />

        {/* Accessible central boulevard */}
        <rect x={toX(-2.6)} y={toY(-12)} width={93.6} height={540} rx="12" fill="rgba(56,189,248,0.09)" stroke="rgba(56,189,248,0.35)" strokeDasharray="8 6" />
        <text x={toX(0)} y={toY(15.2)} textAnchor="middle" fill="#38BDF8" fontSize="11" fontWeight="600">
          Accessible Boulevard
        </text>

        {/* Stage */}
        <rect x={toX(-8.8)} y={toY(-17.4)} width={316} height={80} rx="14" fill="#232620" stroke="#D4A94E" strokeWidth="2" />
        <text x={toX(0)} y={toY(-15.0)} textAnchor="middle" fill="#F5F7F2" fontSize="15" fontWeight="700">
          Wedding Stage & Mandap
        </text>

        {/* Main Entrance */}
        <rect x={toX(-3.2)} y={toY(17.2)} width={115} height={24} rx="8" fill="#1d2c0e" stroke="#A6FF36" strokeWidth="1.5" />
        <text x={toX(0)} y={toY(18.1)} textAnchor="middle" fill="#A6FF36" fontSize="10" fontWeight="700">
          Main Entrance
        </text>

        {/* Terrace Draught Doors */}
        <rect x={14} y={toY(4.5)} width={14} height={90} rx="5" fill="rgba(100,116,139,0.3)" stroke="#64748B" />
        <text
          x={40}
          y={toY(7.0)}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="10"
          fontWeight="600"
          transform={`rotate(-90 40 ${toY(7.0)})`}
        >
          West Draught Door
        </text>
        <rect x={944} y={toY(4.5)} width={14} height={90} rx="5" fill="rgba(100,116,139,0.3)" stroke="#64748B" />
        <text
          x={932}
          y={toY(7.0)}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="10"
          fontWeight="600"
          transform={`rotate(90 932 ${toY(7.0)})`}
        >
          East Draught Door
        </text>

        {/* Before/After diff lines */}
        {comparisonView === 'diff' &&
          diffEntries.map((d) => {
            if (!d.fromTableId || !d.toTableId || d.fromTableId === d.toTableId) return null;
            const p0 = tablePosMap.get(d.fromTableId);
            const p1 = tablePosMap.get(d.toTableId);
            if (!p0 || !p1) return null;
            const x1 = toX(p0.x);
            const y1 = toY(p0.z);
            const x2 = toX(p1.x);
            const y2 = toY(p1.z);
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2 - 42;
            return (
              <path
                key={d.guestId}
                d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                fill="none"
                stroke="#A6FF36"
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
            );
          })}

        {/* Tables */}
        {activeState.tables.map((t) => {
          const cx = toX(t.position.x);
          const cy = toY(t.position.z);
          const occ = occMap.get(t.id) ?? 0;
          const isSelected = t.id === selectedTableId;
          const isMuted =
            comparisonView === 'diff' && diffEntries.length > 0 && !changedTables.has(t.id) && !isSelected;

          const primaryZone = t.zones.find((z) => zoneVisibility[z]) ?? t.zones[0];
          const strokeColor = isSelected
            ? '#A6FF36'
            : t.isReserve && !t.isActive
              ? 'rgba(166,255,54,0.55)'
              : ZONE_BORDER[primaryZone];

          return (
            <g
              key={t.id}
              transform={`translate(${cx}, ${cy})`}
              onClick={() => onSelectTable(t.id)}
              className="cursor-pointer"
              opacity={isMuted ? 0.35 : 1}
              role="button"
              tabIndex={0}
              aria-label={`Table ${t.label}, ${occ} of ${t.capacity} seats occupied`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTable(t.id);
                }
              }}
            >
              {/* Outer secondary zone ring for multi-zone tables */}
              {t.zones.length > 1 && zoneVisibility[t.zones[1]] && (
                <circle r="34" fill="none" stroke={ZONE_BORDER[t.zones[1]]} strokeWidth="2.5" strokeDasharray={t.isActive ? undefined : '4 4'} />
              )}

              <circle
                r="28"
                fill={
                  isSelected
                    ? '#23340f'
                    : t.isReserve && !t.isActive
                      ? 'rgba(25,33,15,0.65)'
                      : '#1c1f1b'
                }
                stroke={strokeColor}
                strokeWidth={isSelected ? 3.5 : 2}
                strokeDasharray={t.isReserve && !t.isActive ? '5 4' : undefined}
              />

              <text y="-3" textAnchor="middle" fill="#F5F7F2" fontSize="13" fontWeight="700">
                {t.label}
              </text>
              <text y="12" textAnchor="middle" fill={occ >= t.capacity ? '#A6FF36' : 'rgba(245,247,242,0.72)'} fontSize="10" fontWeight="600">
                {t.isActive ? `${occ}/${t.capacity}` : 'Reserve'}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Accessible Legend */}
      <div className="hidden sm:flex items-center gap-4 absolute bottom-4 left-4 rounded-xl border border-white/10 bg-[#141713]/92 px-3.5 py-2 text-[11px] text-[#F5F7F2]/80">
        <span className="inline-flex items-center gap-1.5"><Flame className="h-3.5 w-3.5 text-amber-400" /> Warm</span>
        <span className="inline-flex items-center gap-1.5"><Accessibility className="h-3.5 w-3.5 text-sky-400" /> Accessible</span>
        <span className="inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5 text-[#A6FF36]" /> Standard / Reserve</span>
        <span className="inline-flex items-center gap-1.5"><Snowflake className="h-3.5 w-3.5 text-slate-400" /> Cold Draught</span>
      </div>
    </div>
  );
}

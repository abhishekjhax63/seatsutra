import { useState } from 'react';
import { AlertTriangle, Lock, Plus, ShieldCheck, Trash2, Accessibility, Flame, Snowflake, Users } from 'lucide-react';
import type { ConstraintRule, RuleType, SeatingState, Violation } from '../types/seating';
import { ShinyButton } from './ShinyButton';

interface RuleEditorSectionProps {
  state: SeatingState;
  contradictions: Violation[];
  onAddRule: (rule: Omit<ConstraintRule, 'id'>) => void;
  onToggleRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
}

const RULE_META: Record<
  RuleType,
  { label: string; severity: 'hard' | 'soft'; icon: React.ComponentType<{ className?: string }> }
> = {
  require_warm: { label: 'Must sit in Warm Zone', severity: 'hard', icon: Flame },
  avoid_cold: { label: 'Must avoid Cold / Draught Zone', severity: 'hard', icon: Snowflake },
  require_accessible: { label: 'Requires Wheelchair Accessible', severity: 'hard', icon: Accessibility },
  separate_guests: { label: 'Must not share table with guest', severity: 'hard', icon: AlertTriangle },
  lock_assignment: { label: 'Lock current seating assignment', severity: 'hard', icon: Lock },
  prefer_family_together: { label: 'Prefer family members together', severity: 'soft', icon: Users },
};

export function RuleEditorSection({
  state,
  contradictions,
  onAddRule,
  onToggleRule,
  onDeleteRule,
}: RuleEditorSectionProps) {
  const [ruleType, setRuleType] = useState<RuleType>('separate_guests');
  const [guestId, setGuestId] = useState<string>(state.guests[0]?.id ?? '');
  const [otherGuestId, setOtherGuestId] = useState<string>(state.guests[9]?.id ?? '');
  const [weight, setWeight] = useState<number>(120);
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreate = () => {
    const meta = RULE_META[ruleType];
    if (ruleType === 'separate_guests') {
      if (!guestId || !otherGuestId) {
        setFormError('Select two guests to separate.');
        return;
      }
      if (guestId === otherGuestId) {
        setFormError('Cannot create a separation rule between the same guest.');
        return;
      }
      const gA = state.guests.find((g) => g.id === guestId);
      const gB = state.guests.find((g) => g.id === otherGuestId);
      onAddRule({
        type: ruleType,
        severity: 'hard',
        weight: 1000,
        guestId,
        otherGuestId,
        active: true,
        description: `${gA?.name ?? guestId} and ${gB?.name ?? otherGuestId} must not share a table.`,
      });
    } else if (ruleType === 'prefer_family_together') {
      onAddRule({
        type: ruleType,
        severity: 'soft',
        weight,
        active: true,
        description: `Weighted family cohesion preference (penalty ${weight}).`,
      });
    } else {
      const g = state.guests.find((x) => x.id === guestId);
      if (!g) {
        setFormError('Select a guest for this rule.');
        return;
      }
      onAddRule({
        type: ruleType,
        severity: meta.severity,
        weight: 950,
        guestId,
        active: true,
        description: `${g.name}: ${meta.label}.`,
      });
    }
    setFormError(null);
  };

  const hardRules = state.rules.filter((r) => r.severity === 'hard');
  const softRules = state.rules.filter((r) => r.severity === 'soft');

  return (
    <section
      id="rules"
      className="scroll-mt-24 px-4 sm:px-6 lg:px-8 py-14 max-w-[1380px] mx-auto"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6FF36]">
            Constraint Engine
          </p>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl sm:text-4xl font-bold tracking-tight text-[#F5F7F2]">
            Hard Rules & Soft Preferences
          </h2>
        </div>
        <p className="text-sm text-[#F5F7F2]/62 max-w-md">
          Hard constraints are never silently violated. Contradictory rules are flagged before optimization runs.
        </p>
      </div>

      {/* Live contradiction alert */}
      {contradictions.length > 0 && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-red-500/45 bg-red-500/10 p-4 text-sm text-red-100"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {contradictions.length} Contradictory Constraint{contradictions.length > 1 ? 's' : ''} Detected
              </p>
              <ul className="mt-1.5 space-y-1 text-xs text-red-100/85 list-disc pl-4">
                {contradictions.map((c) => (
                  <li key={c.id}>{c.message}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Rule Builder Form */}
        <div className="lg:col-span-5 rounded-3xl border border-white/10 bg-[#141613] p-6">
          <h3 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F5F7F2]">
            Add Rule
          </h3>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="rule-type-select" className="block text-xs font-medium text-[#F5F7F2]/70 mb-1.5">
                Rule Type
              </label>
              <select
                id="rule-type-select"
                value={ruleType}
                onChange={(e) => {
                  setRuleType(e.target.value as RuleType);
                  setFormError(null);
                }}
                className="w-full rounded-xl border border-white/12 bg-[#0C0E0B] px-3.5 py-2.5 text-sm text-[#F5F7F2] focus:border-[#A6FF36] focus:outline-none"
              >
                {(Object.keys(RULE_META) as RuleType[]).map((key) => (
                  <option key={key} value={key}>
                    [{RULE_META[key].severity.toUpperCase()}] {RULE_META[key].label}
                  </option>
                ))}
              </select>
            </div>

            {ruleType !== 'prefer_family_together' && (
              <div>
                <label htmlFor="rule-guest-a" className="block text-xs font-medium text-[#F5F7F2]/70 mb-1.5">
                  {ruleType === 'separate_guests' ? 'First Guest' : 'Guest'}
                </label>
                <select
                  id="rule-guest-a"
                  value={guestId}
                  onChange={(e) => setGuestId(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-[#0C0E0B] px-3.5 py-2.5 text-sm text-[#F5F7F2] focus:border-[#A6FF36] focus:outline-none"
                >
                  {state.guests.slice(0, 80).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.familyName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {ruleType === 'separate_guests' && (
              <div>
                <label htmlFor="rule-guest-b" className="block text-xs font-medium text-[#F5F7F2]/70 mb-1.5">
                  Second Guest (Must Separate)
                </label>
                <select
                  id="rule-guest-b"
                  value={otherGuestId}
                  onChange={(e) => setOtherGuestId(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-[#0C0E0B] px-3.5 py-2.5 text-sm text-[#F5F7F2] focus:border-[#A6FF36] focus:outline-none"
                >
                  {state.guests.slice(0, 80).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.familyName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {ruleType === 'prefer_family_together' && (
              <div>
                <label htmlFor="rule-weight" className="flex justify-between text-xs font-medium text-[#F5F7F2]/70 mb-1.5">
                  <span>Soft Penalty Weight</span>
                  <span className="font-[family-name:var(--font-mono)] text-[#A6FF36] tabular-nums">{weight}</span>
                </label>
                <input
                  id="rule-weight"
                  type="range"
                  min={20}
                  max={300}
                  step={10}
                  value={weight}
                  onChange={(e) => setWeight(Number(e.target.value))}
                  className="w-full accent-[#A6FF36]"
                />
              </div>
            )}

            {formError && <p className="text-xs text-red-300">{formError}</p>}

            <ShinyButton
              variant="lime"
              onClick={handleCreate}
              icon={<Plus className="h-4 w-4" />}
              className="w-full"
            >
              Add Constraint Rule
            </ShinyButton>
          </div>
        </div>

        {/* Active Rules List */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-3xl border border-white/10 bg-[#141613] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-semibold text-[#F5F7F2]">
                <ShieldCheck className="h-4 w-4 text-[#A6FF36]" />
                Hard Constraints ({hardRules.length})
              </h3>
              <span className="text-xs text-[#F5F7F2]/50">Strict · Never violated</span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {hardRules.map((rule) => {
                const Icon = RULE_META[rule.type].icon;
                return (
                  <div key={rule.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className="h-4 w-4 text-[#A6FF36] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className={`text-sm ${rule.active ? 'text-[#F5F7F2]' : 'text-[#F5F7F2]/40 line-through'}`}>
                          {rule.description}
                        </p>
                        <p className="text-[11px] text-[#F5F7F2]/45 mt-0.5">
                          {RULE_META[rule.type].label} · Hard weight {rule.weight}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleRule(rule.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                          rule.active
                            ? 'border-[#A6FF36]/40 bg-[#A6FF36]/12 text-[#E1FF9B]'
                            : 'border-white/10 bg-white/[0.03] text-[#F5F7F2]/50'
                        }`}
                      >
                        {rule.active ? 'Active' : 'Paused'}
                      </button>
                      {!rule.isSystemDefault && (
                        <button
                          type="button"
                          onClick={() => onDeleteRule(rule.id)}
                          aria-label={`Delete rule ${rule.description}`}
                          className="p-1.5 rounded-lg text-[#F5F7F2]/45 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#141613] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-semibold text-[#F5F7F2]">
                <Users className="h-4 w-4 text-sky-400" />
                Soft Preferences ({softRules.length})
              </h3>
              <span className="text-xs text-[#F5F7F2]/50">Weighted optimization</span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {softRules.map((rule) => (
                <div key={rule.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className={`text-sm ${rule.active ? 'text-[#F5F7F2]' : 'text-[#F5F7F2]/40 line-through'}`}>
                      {rule.description}
                    </p>
                    <p className="text-[11px] text-[#F5F7F2]/45 mt-0.5">
                      Soft penalty weight {rule.weight}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                        rule.active
                          ? 'border-sky-400/40 bg-sky-400/12 text-sky-200'
                          : 'border-white/10 bg-white/[0.03] text-[#F5F7F2]/50'
                      }`}
                    >
                      {rule.active ? 'Active' : 'Paused'}
                    </button>
                    {!rule.isSystemDefault && (
                      <button
                        type="button"
                        onClick={() => onDeleteRule(rule.id)}
                        aria-label={`Delete soft rule ${rule.description}`}
                        className="p-1.5 rounded-lg text-[#F5F7F2]/45 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

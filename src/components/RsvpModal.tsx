import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Accessibility, Flame, UserPlus, Users, X, AlertTriangle } from 'lucide-react';
import { getDefaultMishraRsvp } from '../data/demoDataset';
import type { RsvpPayload } from '../types/seating';
import { ShinyButton } from './ShinyButton';

interface RsvpModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (payload: RsvpPayload) => void;
  currentGuests: number;
  activeCapacity: number;
  totalConfiguredCapacity: number;
}

export function RsvpModal({
  open,
  onClose,
  onConfirm,
  currentGuests,
  activeCapacity,
  totalConfiguredCapacity,
}: RsvpModalProps) {
  const [form, setForm] = useState<RsvpPayload>(getDefaultMishraRsvp());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(getDefaultMishraRsvp());
      setError(null);
    }
  }, [open]);

  const projectedTotal = currentGuests + form.guestCount;
  const exceedsConfigured = projectedTotal > totalConfiguredCapacity;
  const projectedShortage = Math.max(0, projectedTotal - activeCapacity);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.familyName.trim()) {
      setError('Please enter a family name.');
      return;
    }
    if (form.guestCount < 1 || form.guestCount > 24) {
      setError('Guest count must be between 1 and 24.');
      return;
    }
    if (form.elderlyCount + form.wheelchairCount + form.childrenCount > form.guestCount) {
      setError('Elderly, wheelchair, and child counts cannot exceed total guests in this family.');
      return;
    }
    setError(null);
    onConfirm(form);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rsvp-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg rounded-3xl border border-white/15 bg-[#161915] p-6 sm:p-7 shadow-[0_28px_80px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6FF36]">
                  Live Capacity Event
                </p>
                <h2
                  id="rsvp-modal-title"
                  className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold text-[#F5F7F2]"
                >
                  Last-Minute RSVP
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close RSVP modal"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#F5F7F2]/70 hover:text-[#F5F7F2] hover:border-white/25 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="rsvp-family-name"
                  className="block text-xs font-medium text-[#F5F7F2]/75 mb-1.5"
                >
                  Family Name
                </label>
                <input
                  id="rsvp-family-name"
                  type="text"
                  value={form.familyName}
                  onChange={(e) => setForm({ ...form, familyName: e.target.value })}
                  className="w-full rounded-xl border border-white/12 bg-[#0D0F0C] px-3.5 py-2.5 text-sm text-[#F5F7F2] focus:border-[#A6FF36] focus:outline-none"
                  placeholder="e.g., Mishra Family"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <NumberField
                  id="rsvp-total"
                  label="Guests"
                  icon={<Users className="h-3.5 w-3.5 text-[#A6FF36]" />}
                  value={form.guestCount}
                  min={1}
                  max={24}
                  onChange={(v) => setForm({ ...form, guestCount: v })}
                />
                <NumberField
                  id="rsvp-elderly"
                  label="Elderly"
                  icon={<Flame className="h-3.5 w-3.5 text-amber-400" />}
                  value={form.elderlyCount}
                  min={0}
                  max={24}
                  onChange={(v) => setForm({ ...form, elderlyCount: v })}
                />
                <NumberField
                  id="rsvp-wheelchair"
                  label="Wheelchair"
                  icon={<Accessibility className="h-3.5 w-3.5 text-sky-400" />}
                  value={form.wheelchairCount}
                  min={0}
                  max={24}
                  onChange={(v) => setForm({ ...form, wheelchairCount: v })}
                />
                <NumberField
                  id="rsvp-children"
                  label="Children"
                  value={form.childrenCount}
                  min={0}
                  max={24}
                  onChange={(v) => setForm({ ...form, childrenCount: v })}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F5F7F2]/75 mb-1.5">
                  Wedding Side
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['bride', 'groom', 'shared'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setForm({ ...form, side })}
                      className={`rounded-xl py-2 text-xs font-medium capitalize border transition-colors cursor-pointer ${
                        form.side === side
                          ? 'bg-[#A6FF36] text-[#090909] border-[#A6FF36] font-semibold'
                          : 'bg-[#0D0F0C] text-[#F5F7F2]/75 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {side}
                    </button>
                  ))}
                </div>
              </div>

              {/* Capacity forecast */}
              <div
                className={`rounded-2xl border p-3.5 text-xs ${
                  exceedsConfigured
                    ? 'border-red-500/40 bg-red-500/10 text-red-200'
                    : projectedShortage > 0
                      ? 'border-amber-400/35 bg-amber-400/10 text-amber-100'
                      : 'border-white/10 bg-[#0D0F0C] text-[#F5F7F2]/75'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      Projected total: {currentGuests} → {projectedTotal} guests (Active capacity: {activeCapacity})
                    </p>
                    {exceedsConfigured ? (
                      <p className="text-red-200/85">
                        Exceeds total configured physical capacity ({totalConfiguredCapacity} seats including reserve). Auto Re-Solve will reject without inventing seats.
                      </p>
                    ) : projectedShortage > 0 ? (
                      <p className="text-amber-100/85">
                        Creates a {projectedShortage}-seat shortage on active tables. {totalConfiguredCapacity - activeCapacity} reserve seats are available for Auto Re-Solve.
                      </p>
                    ) : (
                      <p className="text-[#F5F7F2]/65">
                        Fits within currently active seats.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-red-300">
                  {error}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <ShinyButton type="button" variant="dark" onClick={onClose}>
                  Cancel
                </ShinyButton>
                <ShinyButton
                  type="submit"
                  variant="lime"
                  icon={<UserPlus className="h-4 w-4" />}
                >
                  Confirm RSVP (+{form.guestCount})
                </ShinyButton>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function NumberField({
  id,
  label,
  icon,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  icon?: React.ReactNode;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="flex items-center gap-1 text-xs font-medium text-[#F5F7F2]/75 mb-1.5"
      >
        {icon}
        <span>{label}</span>
      </label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
        className="w-full rounded-xl border border-white/12 bg-[#0D0F0C] px-3 py-2 text-sm font-[family-name:var(--font-mono)] tabular-nums text-[#F5F7F2] focus:border-[#A6FF36] focus:outline-none"
      />
    </div>
  );
}

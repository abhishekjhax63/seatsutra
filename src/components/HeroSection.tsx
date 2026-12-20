import { ArrowRight, Compass, Users, Layers, Cpu, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { ShinyButton } from './ShinyButton';
import { SutraMascot3D } from './SutraMascot3D';
import type { MascotState } from '../types/seating';

interface HeroSectionProps {
  mascotState: MascotState;
  onLaunchDemo: () => void;
  onExploreVenue: () => void;
}

const PROOF_ITEMS = [
  { icon: Users, value: '400', label: 'Demo Guests' },
  { icon: Layers, value: '48', label: 'Families' },
  { icon: ShieldCheck, value: '0', label: 'Hard Violations' },
  { icon: Cpu, value: '4-Stage', label: 'AWS Step Functions' },
];

export function HeroSection({ mascotState, onLaunchDemo, onExploreVenue }: HeroSectionProps) {
  return (
    <section
      id="home"
      className="relative px-3 pt-20 pb-8 sm:px-5 sm:pt-24 sm:pb-12 bg-[#090909]"
    >
      {/* Signature neon-lime outer frame enclosing rounded pitch-black hero canvas */}
      <div className="mx-auto max-w-[1380px] rounded-[28px] sm:rounded-[38px] bg-[#A6FF36] p-[3px] sm:p-[4px] shadow-[0_28px_90px_rgba(166,255,54,0.12)]">
        <div className="relative overflow-hidden rounded-[25px] sm:rounded-[34px] bg-[#0B0C0A] px-6 py-10 sm:px-12 sm:py-14 lg:px-16 lg:py-16">
          {/* Subtle atmospheric studio radial glow behind mascot */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-20 h-[520px] w-[520px] rounded-full bg-[#A6FF36]/[0.11] blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-8 bottom-0 h-[280px] w-[420px] rounded-full bg-[#A6FF36]/[0.05] blur-[90px]"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy Column */}
            <motion.div
              initial={{ opacity: 1, y: 0 }}
              animate={{ opacity: 1, y: 0 }}
              className="lg:col-span-7 max-w-2xl"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-[#A6FF36]/35 bg-[#A6FF36]/10 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#E1FF9B] uppercase">
                Intelligent Wedding Planning
              </div>

              <h1 className="mt-6 font-[family-name:var(--font-display)] text-[clamp(2.55rem,5.4vw,4.9rem)] font-extrabold leading-[0.98] tracking-[-0.035em] text-[#F5F7F2] text-balance">
                400 Guests.{' '}
                <span className="text-[#A6FF36]">Zero Chaos.</span>{' '}
                Perfectly Seated.
              </h1>

              <p className="mt-5 max-w-[54ch] text-base sm:text-lg leading-relaxed text-[#F5F7F2]/72">
                An intelligent seating engine that understands comfort, accessibility, family dynamics, and unexpected arrivals.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <ShinyButton
                  size="lg"
                  variant="lime"
                  onClick={onLaunchDemo}
                  trailingIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Launch Live Demo
                </ShinyButton>

                <ShinyButton
                  size="lg"
                  variant="dark"
                  onClick={onExploreVenue}
                  icon={<Compass className="h-4 w-4 text-[#A6FF36]" />}
                >
                  Explore 3D Venue
                </ShinyButton>
              </div>

              <p className="mt-5 text-xs tracking-wide text-[#F5F7F2]/48">
                Every Guest. The Right Place. · Powered by deterministic constraint solving & AWS architecture
              </p>
            </motion.div>

            {/* Right Interactive 3D SUTRA Mascot Column */}
            <div className="lg:col-span-5 relative flex flex-col items-center justify-center">
              <div className="w-full h-[300px] sm:h-[380px] lg:h-[430px]">
                <SutraMascot3D state={mascotState} />
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-[#F5F7F2]/55">
                <span className="font-semibold text-[#E1FF9B]">SUTRA</span>
                <span aria-hidden="true">·</span>
                <span>Interactive 3D seating assistant ({mascotState})</span>
              </div>
            </div>
          </div>

          {/* Full-width proof strip below split */}
          <div className="relative z-10 mt-10 pt-7 border-t border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-6">
            {PROOF_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#171916] text-[#A6FF36]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-[family-name:var(--font-mono)] text-lg font-semibold tabular-nums text-[#F5F7F2] leading-tight">
                      {item.value}
                    </div>
                    <div className="text-xs text-[#F5F7F2]/58">{item.label}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

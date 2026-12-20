import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Accessibility, Flame, ShieldAlert, UserPlus, Sparkles, Layers } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const SCENES = [
  {
    step: '01',
    icon: UsersIcon,
    title: 'Every family arrives with real needs',
    desc: '48 multi-generational Indian families across 40 primary tables — elderly grandparents, young children, VIP hosts, and longtime rivals.',
  },
  {
    step: '02',
    icon: Flame,
    title: 'Comfort & accessibility zones illuminate',
    desc: 'Radiant heaters anchor Warm Zones for elders, wide blue-lit boulevards ensure wheelchair clearance, and draught doors stay restricted.',
  },
  {
    step: '03',
    icon: ShieldAlert,
    title: 'Hard rules never bend silently',
    desc: 'Uncle Sharma and Uncle Verma remain strictly separated. Locked VIP seats stay anchored during every optimization pass.',
  },
  {
    step: '04',
    icon: UserPlus,
    title: 'Six guests RSVP at the last minute',
    desc: 'The Mishra Family arrives with one elderly guest and one wheelchair user, pushing 400 active seats to 406.',
  },
  {
    step: '05',
    icon: Layers,
    title: 'Reserve capacity activates cleanly',
    desc: 'The deterministic 4-stage engine wakes Reserve R1 — configured for both warmth and wheelchair access — with minimal disruption.',
  },
  {
    step: '06',
    icon: Sparkles,
    title: 'Verified diff & instant undo',
    desc: 'Inspect every moved seat in animated 3D arcs, verify zero hard violations, or roll back cleanly in one click.',
  },
];

function UsersIcon(props: { className?: string }) {
  return <Accessibility {...props} />;
}

export function ScrollStorySection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>('.story-card');
      cards.forEach((card, i) => {
        gsap.fromTo(
          card,
          { opacity: 0.72, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.55,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 90%',
              once: true,
            },
            delay: (i % 3) * 0.05,
          },
        );
      });
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="How SeatSutra AI solves wedding seating"
      className="px-4 sm:px-6 lg:px-8 py-12 sm:py-16 max-w-[1380px] mx-auto"
    >
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#A6FF36]">
            How It Works
          </p>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl sm:text-4xl font-bold tracking-tight text-[#F5F7F2] text-balance">
            From last-minute chaos to a verified seating chart.
          </h2>
        </div>
        <p className="max-w-md text-sm text-[#F5F7F2]/62">
          Built to avoid scroll hijacking — explore the narrative or jump straight into the live 3D command center below.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {SCENES.map((scene) => {
          const Icon = scene.icon;
          return (
            <article
              key={scene.step}
              className="story-card rounded-2xl border border-white/[0.08] bg-[#141613] p-6 transition-colors hover:border-[#A6FF36]/30"
            >
              <div className="flex items-center justify-between">
                <span className="font-[family-name:var(--font-mono)] text-xs font-medium text-[#A6FF36]/80 tabular-nums">
                  Scene {scene.step}
                </span>
                <Icon className="h-4 w-4 text-[#F5F7F2]/65" />
              </div>
              <h3 className="mt-4 font-[family-name:var(--font-display)] text-lg font-semibold text-[#F5F7F2]">
                {scene.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#F5F7F2]/64">
                {scene.desc}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

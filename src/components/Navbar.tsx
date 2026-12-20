import { ArrowRight, Cpu, Home, Layers, ShieldCheck, Users } from 'lucide-react';
import { ShinyButton } from './ShinyButton';

export type NavSection = 'home' | 'venue' | 'guests' | 'rules' | 'aws';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onLaunchDemo: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'venue', label: 'Venue', icon: Layers },
  { id: 'guests', label: 'Guests', icon: Users },
  { id: 'rules', label: 'Rules', icon: ShieldCheck },
  { id: 'aws', label: 'AWS Engine', icon: Cpu },
];

export function Navbar({ activeSection, onNavigate, onLaunchDemo }: NavbarProps) {
  return (
    <>
      {/* Desktop / Tablet floating capsule navbar */}
      <header className="fixed top-4 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto flex w-full max-w-[1160px] items-center justify-between gap-6 rounded-full border border-white/[0.14] bg-[#141613]/92 px-3.5 py-2 shadow-[0_14px_38px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)]">
          {/* Zone 1: Brand mark & wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 pl-1 pr-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A6FF36] rounded-full"
            aria-label="SeatSutra AI Home"
          >
            <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0" aria-hidden="true">
              <defs>
                <linearGradient id="ssLogoGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#E1FF9B" />
                  <stop offset="55%" stopColor="#A6FF36" />
                  <stop offset="100%" stopColor="#5CA605" />
                </linearGradient>
              </defs>
              <rect x="2" y="2" width="32" height="32" rx="10" fill="#1C1E1B" stroke="url(#ssLogoGrad)" strokeWidth="2" />
              <circle cx="18" cy="18" r="6.5" fill="url(#ssLogoGrad)" />
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                const a = (i / 8) * Math.PI * 2;
                return (
                  <circle
                    key={i}
                    cx={18 + Math.cos(a) * 11.2}
                    cy={18 + Math.sin(a) * 11.2}
                    r="1.9"
                    fill="#F5F7F2"
                  />
                );
              })}
            </svg>
            <span className="font-[family-name:var(--font-display)] text-[15px] font-bold tracking-tight text-[#F5F7F2] whitespace-nowrap shrink-0">
              SeatSutra <span className="text-[#A6FF36]">AI</span>
            </span>
          </button>

          {/* Zone 2: Clean single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 rounded-full bg-black/35 p-1 border border-white/[0.06]"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative px-3.5 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#A6FF36] ${
                    isActive
                      ? 'bg-[#A6FF36] text-[#090909] font-semibold'
                      : 'text-[#F5F7F2]/72 hover:text-[#F5F7F2]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onLaunchDemo}
              className="hidden sm:inline-flex items-center px-3 py-1.5 text-[13px] font-medium text-[#F5F7F2]/78 hover:text-[#A6FF36] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Live Demo
            </button>
            <ShinyButton
              size="sm"
              variant="lime"
              onClick={onLaunchDemo}
              trailingIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Launch Planner
            </ShinyButton>
          </div>
        </div>
      </header>

      {/* Mobile native-app bottom navigation bar (<= 64px height, < 8% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t border-white/12 bg-[#111310]/96 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl min-h-[44px] transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#A6FF36] bg-[#A6FF36]/12'
                    : 'text-[#F5F7F2]/60 hover:text-[#F5F7F2]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                  {item.label === 'AWS Engine' ? 'Engine' : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

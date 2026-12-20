import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface LoadingIntroProps {
  onComplete: () => void;
}

export function LoadingIntro({ onComplete }: LoadingIntroProps) {
  const [phase, setPhase] = useState<'sphere' | 'table' | 'mark' | 'done'>('sphere');

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase('table'), 360);
    const t2 = window.setTimeout(() => setPhase('mark'), 960);
    const t3 = window.setTimeout(() => {
      setPhase('done');
      onComplete();
    }, 1520);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onComplete]);

  const chairs = Array.from({ length: 10 }, (_, i) => i);

  return (
    <AnimatePresence>
      {phase !== 'done' && (
        <motion.div
          key="seatsutra-loader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#090909]"
          role="status"
          aria-live="polite"
        >
          <div className="relative flex h-44 w-44 items-center justify-center">
            {/* Ambient radial glow */}
            <motion.div
              animate={{
                scale: phase === 'sphere' ? 0.8 : phase === 'table' ? 1.2 : 1.05,
                opacity: phase === 'mark' ? 0.3 : 0.45,
              }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-4 rounded-full bg-[#A6FF36]/25 blur-2xl"
            />

            {/* 10 miniature emerging chairs */}
            <motion.svg
              viewBox="-100 -100 200 200"
              className="h-44 w-44"
              animate={{ rotate: phase === 'table' ? 28 : phase === 'mark' ? 90 : 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Table top */}
              <motion.circle
                cx="0"
                cy="0"
                r={phase === 'sphere' ? 18 : 34}
                fill={phase === 'mark' ? 'none' : '#A6FF36'}
                stroke="#A6FF36"
                strokeWidth={phase === 'mark' ? 8 : 2}
                initial={{ scale: 0.2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              />

              {/* Inner mark motif */}
              {phase === 'mark' && (
                <motion.circle
                  cx="0"
                  cy="0"
                  r="14"
                  fill="#A6FF36"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                />
              )}

              {/* 10 chairs */}
              {chairs.map((i) => {
                const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
                const radius = phase === 'sphere' ? 14 : phase === 'table' ? 54 : 60;
                const cx = Math.cos(angle) * radius;
                const cy = Math.sin(angle) * radius;
                return (
                  <motion.circle
                    key={i}
                    cx={cx}
                    cy={cy}
                    r={phase === 'mark' ? 6.5 : 8}
                    fill="#F5F7F2"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{
                      scale: phase === 'sphere' ? 0 : 1,
                      opacity: phase === 'sphere' ? 0 : phase === 'mark' ? 0.95 : 0.9,
                    }}
                    transition={{
                      delay: phase === 'table' ? i * 0.025 : 0,
                      duration: 0.28,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  />
                );
              })}
            </motion.svg>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mt-4 text-center"
          >
            <p className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#F5F7F2]">
              SeatSutra <span className="text-[#A6FF36]">AI</span>
            </p>
            <p className="mt-1 text-xs tracking-wide text-[#F5F7F2]/60">
              Making room for everyone.
            </p>
          </motion.div>

          <button
            type="button"
            onClick={() => {
              setPhase('done');
              onComplete();
            }}
            className="mt-8 text-xs font-medium text-[#F5F7F2]/45 hover:text-[#A6FF36] transition-colors cursor-pointer"
          >
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

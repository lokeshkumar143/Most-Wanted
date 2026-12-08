import { useEffect, useRef, useState } from 'react';

interface HoldToSkipRingProps {
  onSkip: () => void;
  label?: string;
  keyLabel?: string;
  holdMs?: number;
  className?: string;
}

export function HoldToSkipRing({
  onSkip,
  label = 'TO SKIP',
  keyLabel = 'SPACE',
  holdMs = 620,
  className = '',
}: HoldToSkipRingProps) {
  const [progress, setProgress] = useState(0);
  const holdingRef = useRef(false);
  const startTimeRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const firedRef = useRef(false);
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;

  const stopHold = () => {
    holdingRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
  };

  const startHold = () => {
    if (holdingRef.current || firedRef.current) return;
    holdingRef.current = true;
    startTimeRef.current = performance.now();

    const step = (now: number) => {
      if (!holdingRef.current) return;
      const pct = Math.min(1, (now - startTimeRef.current) / holdMs);
      setProgress(pct);
      if (pct >= 1) {
        firedRef.current = true;
        holdingRef.current = false;
        onSkipRef.current();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        startHold();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        stopHold();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [holdMs]);

  const radius = 12;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault();
        startHold();
      }}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onClick={(e) => {
        // Also support deliberate double-click or quick accessibility click if needed
        if (e.detail === 0) {
          onSkipRef.current();
        }
      }}
      className={`pointer-events-auto group inline-flex items-center gap-2.5 px-3 py-1.5 glass-panel chamfer-4 text-[#F4F5F7] hover:border-white/25 transition-colors cursor-pointer select-none ${className}`}
      title="Hold Spacebar or Hold Click to Skip"
    >
      <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
        <svg className="w-7 h-7 -rotate-90" viewBox="0 0 32 32" aria-hidden="true">
          <circle
            cx="16"
            cy="16"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="2"
          />
          <circle
            cx="16"
            cy="16"
            r={radius}
            fill="none"
            stroke="#E62E2D"
            strokeWidth="2.4"
            strokeLinecap="butt"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[9px] font-bold text-[#F4F5F7]">
          »
        </span>
      </div>

      <span className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E] group-hover:text-[#F4F5F7] transition-colors whitespace-nowrap">
        HOLD <span className="text-[#F4F5F7] font-bold">[{keyLabel}]</span> {label}
      </span>
    </button>
  );
}

export interface TelemetryMetricValues {
  topSpeedMph: number;
  accel: number; // 0..100
  handling: number; // 0..100
  nitrous: number; // 0..100
}

interface TelemetryStatBarsProps {
  current: TelemetryMetricValues;
  compare?: TelemetryMetricValues | null;
  compareLabel?: string;
  compact?: boolean;
  segments?: number;
}

interface BarRowSpec {
  key: keyof TelemetryMetricValues;
  label: string;
  max: number;
  format: (v: number) => string;
  formatDelta: (d: number) => string;
}

const ROWS: BarRowSpec[] = [
  {
    key: 'topSpeedMph',
    label: 'TOP SPEED',
    max: 270,
    format: (v) => `${Math.round(v)} MPH`,
    formatDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
  },
  {
    key: 'accel',
    label: 'ACCELERATION',
    max: 100,
    format: (v) => `${Math.round(v)}`,
    formatDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
  },
  {
    key: 'handling',
    label: 'HANDLING',
    max: 100,
    format: (v) => `${Math.round(v)}`,
    formatDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
  },
  {
    key: 'nitrous',
    label: 'NITROUS',
    max: 100,
    format: (v) => `${Math.round(v)}`,
    formatDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)}`,
  },
];

export function TelemetryStatBars({
  current,
  compare,
  compareLabel,
  compact = false,
  segments = 20,
}: TelemetryStatBarsProps) {
  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      {compare && compareLabel && (
        <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.14em] pb-1 border-b border-white/10">
          <span className="text-[#8A909E]">COMPARING</span>
          <span className="text-[#F59E0B] truncate max-w-[200px]">{compareLabel}</span>
        </div>
      )}

      {ROWS.map((row) => {
        const curVal = current[row.key];
        const cmpVal = compare ? compare[row.key] : curVal;
        const delta = cmpVal - curVal;

        const curSegs = Math.max(1, Math.min(segments, Math.round((curVal / row.max) * segments)));
        const cmpSegs = Math.max(1, Math.min(segments, Math.round((cmpVal / row.max) * segments)));

        const baseLit = compare ? Math.min(curSegs, cmpSegs) : curSegs;
        const isGain = compare !== null && compare !== undefined && delta > 0.4;
        const isLoss = compare !== null && compare !== undefined && delta < -0.4;

        return (
          <div key={row.key}>
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <span className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E]">
                {row.label}
              </span>
              <div className="flex items-baseline gap-2 font-mono-num text-xs">
                <span className="font-semibold text-[#F4F5F7]">{row.format(cmpVal)}</span>
                {isGain && (
                  <span className="text-[11px] font-bold text-[#10B981]">
                    {row.formatDelta(delta)}
                  </span>
                )}
                {isLoss && (
                  <span className="text-[11px] font-bold text-[#E62E2D]">
                    {row.formatDelta(delta)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-[2px]">
              {Array.from({ length: segments }).map((_, idx) => {
                let bg = 'bg-white/10';
                if (idx < baseLit) {
                  bg = 'bg-[#F4F5F7]';
                } else if (isGain && idx < cmpSegs) {
                  bg = 'bg-[#10B981]';
                } else if (isLoss && idx < curSegs) {
                  bg = 'bg-[#E62E2D]';
                }
                return (
                  <div
                    key={idx}
                    className={`${compact ? 'h-1.5' : 'h-2'} flex-1 transition-colors duration-200 ${bg}`}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

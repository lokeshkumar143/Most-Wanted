interface GameLogoProps {
  size?: 'hero' | 'md' | 'sm';
  section?: string;
}

export function GameEmblem({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Angled carbon motorsport shield */}
      <path
        d="M8 7H42L38 41H4L8 7Z"
        fill="#0d111a"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth="1.8"
      />
      {/* Precision tachometer sweep track */}
      <path
        d="M14 33C13.2 26.2 17.5 19.5 24.4 17.8C27.2 17.1 30.1 17.4 32.5 18.6"
        stroke="#cbd5e1"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Redline zone arc */}
      <path
        d="M32.5 18.6C35.8 20.3 37.8 23.7 37.6 27.6C37.5 29.8 36.8 31.7 35.6 33.2"
        stroke="#ff2e4c"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      {/* High-contrast apex redline needle */}
      <path
        d="M23.2 31.8L35.2 19.2"
        stroke="#ffffff"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="23.2" cy="31.8" r="3" fill="#ff2e4c" />
      {/* Velocity underline bar */}
      <path d="M10.5 37.5H31.5L30.6 39.8H9.8L10.5 37.5Z" fill="#ff2e4c" />
      <path d="M33.2 37.5H36.6L35.8 39.8H32.4L33.2 37.5Z" fill="#00f0ff" />
    </svg>
  );
}

export function GameLogo({ size = 'sm', section }: GameLogoProps) {
  if (size === 'hero') {
    return (
      <div className="flex items-end gap-4">
        <GameEmblem size={68} />
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 text-[11px] font-mono-num tracking-[0.26em] text-[#ff2e4c] font-bold uppercase mb-1">
            <span>Rockport Underground Circuit</span>
            <span className="text-white/25" aria-hidden="true">
              ·
            </span>
            <span className="text-[#c8ff00]">Open-World Racing</span>
          </div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <h1 className="font-display italic font-extrabold text-6xl sm:text-7xl md:text-[5.5rem] leading-[0.84] tracking-tight text-white">
              REDLINE
            </h1>
            <span className="font-display italic font-extrabold text-3xl sm:text-4xl md:text-5xl leading-[0.86] tracking-[0.06em] text-[#ff2e4c] uppercase">
              ROCKPORT
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (size === 'md') {
    return (
      <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <GameEmblem size={30} />
        <div className="flex items-baseline gap-1.5 leading-none">
          <span className="font-display italic font-extrabold text-xl tracking-tight text-white uppercase">
            Redline
          </span>
          <span className="font-display italic font-bold text-sm tracking-[0.12em] text-[#ff2e4c] uppercase">
            {section ?? 'Rockport'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <GameEmblem size={24} />
      <div className="flex items-baseline gap-1.5 leading-none">
        <span className="font-display italic font-extrabold text-base lg:text-lg tracking-tight text-white uppercase">
          Redline
        </span>
        <span className="text-white/25 font-mono-num text-xs" aria-hidden="true">
          /
        </span>
        <span className="font-display italic font-bold text-sm tracking-wider text-[#ff2e4c] uppercase">
          {section ?? 'Rockport'}
        </span>
      </div>
    </div>
  );
}

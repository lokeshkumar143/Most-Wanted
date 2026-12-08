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
      {/* Chamfered Obsidian Motorsport Crest */}
      <path
        d="M8 6H42L38 42H4L8 6Z"
        fill="#0B0C0E"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.5"
      />
      {/* Tachometer Sweep Track */}
      <path
        d="M14 33C13.2 26.2 17.5 19.5 24.4 17.8C27.2 17.1 30.1 17.4 32.5 18.6"
        stroke="#8A909E"
        strokeWidth="2.8"
        strokeLinecap="butt"
        opacity="0.55"
      />
      {/* Apex Crimson Redline Arc */}
      <path
        d="M32.5 18.6C35.8 20.3 37.8 23.7 37.6 27.6C37.5 29.8 36.8 31.7 35.6 33.2"
        stroke="#E62E2D"
        strokeWidth="3.4"
        strokeLinecap="butt"
      />
      {/* Precision Titanium Needle */}
      <path
        d="M23.2 31.8L35.2 19.2"
        stroke="#F4F5F7"
        strokeWidth="2.4"
        strokeLinecap="butt"
      />
      <circle cx="23.2" cy="31.8" r="2.6" fill="#E62E2D" />
      {/* Velocity Baseline Rule */}
      <path d="M10.5 37.8H32.5L31.8 39.6H9.8L10.5 37.8Z" fill="#E62E2D" />
      <path d="M34.2 37.8H37.2L36.5 39.6H33.5L34.2 37.8Z" fill="#F59E0B" />
    </svg>
  );
}

export function GameLogo({ size = 'sm', section }: GameLogoProps) {
  if (size === 'hero') {
    return (
      <div className="flex items-end gap-4">
        <GameEmblem size={60} />
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-mono-num tracking-[0.26em] text-[#8A909E] uppercase mb-1">
            <span>FAIRHAVEN CITY</span>
            <span className="text-white/20" aria-hidden="true">
              /
            </span>
            <span className="text-[#E62E2D]">OPEN-WORLD STREET</span>
          </div>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h1 className="font-display font-bold text-5xl sm:text-6xl md:text-7xl leading-[0.86] tracking-[0.04em] text-[#F4F5F7] uppercase">
              REDLINE
            </h1>
            <span className="font-display font-semibold text-2xl sm:text-3xl md:text-4xl leading-[0.88] tracking-[0.14em] text-[#E62E2D] uppercase">
              FAIRHAVEN
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (size === 'md') {
    return (
      <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <GameEmblem size={28} />
        <div className="flex items-baseline gap-1.5 leading-none">
          <span className="font-display font-bold text-lg tracking-[0.08em] text-[#F4F5F7] uppercase">
            REDLINE
          </span>
          <span className="font-display font-semibold text-xs tracking-[0.16em] text-[#E62E2D] uppercase">
            {section ?? 'FAIRHAVEN'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <GameEmblem size={22} />
      <div className="flex items-baseline gap-1.5 leading-none">
        <span className="font-display font-bold text-base tracking-[0.08em] text-[#F4F5F7] uppercase">
          REDLINE
        </span>
        <span className="text-white/20 font-mono-num text-[10px]" aria-hidden="true">
          /
        </span>
        <span className="font-display font-semibold text-xs tracking-[0.16em] text-[#E62E2D] uppercase">
          {section ?? 'FAIRHAVEN'}
        </span>
      </div>
    </div>
  );
}

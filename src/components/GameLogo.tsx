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
      <path d="M5 7H43L40 41H2L5 7Z" fill="#111318" stroke="#d9dce2" strokeWidth="1.4" />
      <path d="M9 13H39L37.8 17H8.6L9 13Z" fill="#e2e5e9" />
      <text x="23.5" y="33" textAnchor="middle" fill="#f4f5f7" fontSize="18" fontWeight="900" fontFamily="sans-serif" fontStyle="italic" letterSpacing="-1.5">MW</text>
      <path d="M7 36H38L37.5 39H6.7L7 36Z" fill="#e2e5e9" />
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
            <span>NEED FOR SPEED</span>
            <span className="text-white/20" aria-hidden="true">
              /
            </span>
            <span className="text-[#F59E0B]">MOST WANTED</span>
          </div>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h1 className="font-display font-bold text-5xl sm:text-6xl md:text-7xl leading-[0.86] tracking-[0.04em] text-[#F4F5F7] uppercase">
              MOST
            </h1>
            <span className="font-display font-semibold text-2xl sm:text-3xl md:text-4xl leading-[0.88] tracking-[0.14em] text-[#F59E0B] uppercase">
              WANTED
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
            NFS
          </span>
          <span className="font-display font-semibold text-xs tracking-[0.16em] text-[#F59E0B] uppercase">
            {section ?? 'MOST WANTED'}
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
          NFS
        </span>
        <span className="text-white/20 font-mono-num text-[10px]" aria-hidden="true">
          /
        </span>
        <span className="font-display font-semibold text-xs tracking-[0.16em] text-[#F59E0B] uppercase">
          {section ?? 'MOST WANTED'}
        </span>
      </div>
    </div>
  );
}

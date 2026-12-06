import type { UpcomingTurnGuidance } from '../game/routeAnalysis';

interface TurnDirectionIconProps {
  guidance: UpcomingTurnGuidance;
  size?: number;
}

/**
 * Crisp high-contrast NFS vector turn-by-turn directional arrow icon.
 * Supports Hairpin Left/Right, Sharp Turn Left/Right, Chicane S-Curves,
 * Straightaway, and Checkered Finish.
 */
export function TurnDirectionIcon({ guidance, size = 28 }: TurnDirectionIconProps) {
  const { kind, turnSign, isBrakingZone } = guidance;
  const stroke =
    kind === 'finish'
      ? '#ffffff'
      : isBrakingZone || kind === 'hairpin'
        ? '#ff2a92'
        : kind === 'chicane'
          ? '#e879f9'
          : '#00f0ff';

  const flipX = turnSign < 0 ? 'scale(-1 1) translate(-32 0)' : undefined;

  if (kind === 'finish') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <rect x="6" y="6" width="20" height="14" rx="2" stroke="#00f0ff" strokeWidth="2" />
        <rect x="8" y="8" width="4" height="5" fill="#ffffff" />
        <rect x="16" y="8" width="4" height="5" fill="#ffffff" />
        <rect x="12" y="13" width="4" height="5" fill="#ffffff" />
        <rect x="20" y="13" width="4" height="5" fill="#ffffff" />
        <line x1="6" y1="6" x2="6" y2="27" stroke="#00f0ff" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'straight') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <path
          d="M16 27V7M16 7L9.5 13.5M16 7L22.5 13.5"
          stroke={stroke}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === 'hairpin') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <g transform={flipX}>
          <path
            d="M10 27V12C10 7.8 13.2 5.5 16.5 5.5C19.8 5.5 23 7.8 23 12V22"
            stroke={stroke}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M18.2 17.5L23 22.8L27.6 17.5"
            stroke={stroke}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }

  if (kind === 'chicane') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <g transform={flipX}>
          <path
            d="M10 27V20.5C10 18.5 11.2 17 13.5 16.2L19 14.3C21.2 13.5 22 12 22 10V6"
            stroke={stroke}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17.2 10.2L22 5.5L26.8 10.2"
            stroke={stroke}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }

  // Sharp Turn Left / Right
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <g transform={flipX}>
        <path
          d="M10 27V14.5C10 11.5 12 10 15 10H24.5"
          stroke={stroke}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 5.2L25 10L19.5 14.8"
          stroke={stroke}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

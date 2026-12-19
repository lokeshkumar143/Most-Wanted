interface BrandLogoProps {
  brand: string;
  size?: number;
  className?: string;
}

/**
 * Custom vector manufacturer emblems for every vehicle brand in Rockport's roster.
 * Designed for crisp legibility from 18px HUD badges up to 48px Garage hero headers.
 */
export function BrandLogo({ brand, size = 32, className = '' }: BrandLogoProps) {
  const key = brand.trim().toLowerCase();

  const svgProps = {
    width: size,
    height: size,
    viewBox: '0 0 64 64',
    fill: 'none',
    role: 'img' as const,
    'aria-label': `${brand} logo`,
    className: `shrink-0 ${className}`.trim(),
  };

  // BMW: Iconic black ring + quartered Bavarian blue & white roundel
  if (key === 'bmw') {
    return (
      <svg {...svgProps}>
        <circle cx="32" cy="32" r="30" fill="#0b0e14" stroke="#d1d8e3" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="20.5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
        {/* Top-left & bottom-right Bavarian blue quadrants */}
        <path d="M32 32 L32 12 A20 20 0 0 0 12 32 Z" fill="#1c69d4" />
        <path d="M32 32 L52 32 A20 20 0 0 1 32 52 Z" fill="#1c69d4" />
        <path d="M32 12 V52 M12 32 H52" stroke="#cbd5e1" strokeWidth="1.4" />
        <text
          x="32"
          y="9.2"
          textAnchor="middle"
          fill="#e2e8f0"
          fontSize="6.5"
          fontWeight="800"
          fontFamily="sans-serif"
          letterSpacing="1.6"
        >
          BMW
        </text>
      </svg>
    );
  }

  // Porsche: Golden Stuttgart crest shield with red/black bars & antler heraldry
  if (key === 'porsche') {
    return (
      <svg {...svgProps}>
        <path
          d="M12 10 H52 V30 C52 46 42 55 32 60 C22 55 12 46 12 30 Z"
          fill="#d4a73d"
          stroke="#f4d57a"
          strokeWidth="2.2"
        />
        <rect x="14" y="12" width="36" height="6.5" fill="#16181f" />
        <text
          x="32"
          y="17.2"
          textAnchor="middle"
          fill="#f4d57a"
          fontSize="4.8"
          fontWeight="800"
          fontFamily="sans-serif"
          letterSpacing="0.9"
        >
          PORSCHE
        </text>
        {/* Top-right & bottom-left red/black heraldic stripes */}
        <rect x="32" y="20" width="18" height="3.2" fill="#b91c1c" />
        <rect x="32" y="24.5" width="18" height="3.2" fill="#111319" />
        <rect x="32" y="29" width="18" height="3.2" fill="#b91c1c" />
        <rect x="14" y="34" width="18" height="3.2" fill="#b91c1c" />
        <rect x="14" y="38.5" width="18" height="3.2" fill="#111319" />
        <rect x="14" y="43" width="18" height="3.2" fill="#b91c1c" />
        {/* Stylized antlers top-left & bottom-right */}
        <path d="M17 23 Q23 21 28 24 M17 27 Q23 25 28 28 M18 31 Q23 29 28 31" stroke="#14161d" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M36 37 Q42 35 47 38 M36 41 Q42 39 46 42 M36 45 Q41 44 44 46" stroke="#14161d" strokeWidth="1.7" strokeLinecap="round" />
        {/* Center Stuttgart inner crest */}
        <path
          d="M25 27 H39 V36 C39 41.5 35.5 45 32 47 C28.5 45 25 41.5 25 36 Z"
          fill="#e7c258"
          stroke="#14161d"
          strokeWidth="1.6"
        />
        <path
          d="M32.5 31 C34.5 31.5 35.5 33.5 34.5 35.5 L35.5 41 H32.8 L32 37.5 L29.5 41 H28 L30.2 35.2 C29.5 33.4 30.8 31.2 32.5 31 Z"
          fill="#111319"
        />
      </svg>
    );
  }

  // Ferrari: Modenese yellow shield with Italian tricolore bar & prancing stallion
  if (key === 'ferrari') {
    return (
      <svg {...svgProps}>
        <path
          d="M13 8 H51 V30 C51 45 41.5 54.5 32 59.5 C22.5 54.5 13 45 13 30 Z"
          fill="#facc15"
          stroke="#17191f"
          strokeWidth="2.4"
        />
        {/* Italian Tricolore top header */}
        <rect x="14.5" y="9.5" width="35" height="3" fill="#16a34a" />
        <rect x="14.5" y="12.5" width="35" height="3" fill="#ffffff" />
        <rect x="14.5" y="15.5" width="35" height="3" fill="#dc2626" />
        {/* Sculpted prancing stallion silhouette */}
        <path
          d="M35.5 21.5 C33.5 21.8 31.5 23.6 31 26 L26 23.8 L24.5 26 L29.2 28.8 L25.5 32.2 L27.5 33.8 L31.2 31.2 C31 35 30.2 38.4 27.6 41.8 L24.2 44.5 L26.2 46.2 L31.2 42.2 L33.2 48.5 H36.2 L35 41.2 C38.5 39.2 40.8 35.4 40.5 30.8 C42.8 31.8 44.2 34.5 43.2 38.2 C45.8 35.5 45.2 29.8 40.4 27.5 C39.5 24.4 38 22 35.5 21.5 Z"
          fill="#111318"
        />
        <text
          x="21.5"
          y="50.5"
          fill="#111318"
          fontSize="6.5"
          fontWeight="900"
          fontFamily="sans-serif"
        >
          S
        </text>
        <text
          x="39"
          y="50.5"
          fill="#111318"
          fontSize="6.5"
          fontWeight="900"
          fontFamily="sans-serif"
        >
          F
        </text>
      </svg>
    );
  }

  // Lamborghini: Black & gold crest shield with golden charging bull
  if (key === 'lamborghini') {
    return (
      <svg {...svgProps}>
        <path
          d="M12 10 L32 6 L52 10 V31 C52 46 42 55 32 60 C22 55 12 46 12 31 Z"
          fill="#0c0e13"
          stroke="#e2b444"
          strokeWidth="2.8"
        />
        <text
          x="32"
          y="19"
          textAnchor="middle"
          fill="#f2c95d"
          fontSize="4.7"
          fontWeight="800"
          fontFamily="sans-serif"
          letterSpacing="0.5"
        >
          LAMBORGHINI
        </text>
        {/* Charging golden bull silhouette */}
        <path
          d="M19 37 C21 31 27 27 35 28 C39 28.5 42 26.8 45 24.8 C44.5 27.8 43.5 29.6 41.8 30.8 C44.2 31.6 46 33.4 47 35.5 L43.4 36.2 L42.5 43.5 L39.2 43.5 L39.5 37.8 L34.2 37.2 L32.2 45.5 L29 45.5 L29.8 39 L24.5 41.2 L23.2 46.5 L20.2 45.5 L21.4 39.2 L18.2 38.2 Z"
          fill="#f2c95d"
        />
      </svg>
    );
  }

  // McLaren: Signature sweeping scarlet-papaya speedmark swoosh
  if (key === 'mclaren') {
    return (
      <svg {...svgProps}>
        <rect x="4" y="10" width="56" height="44" rx="10" fill="#10141d" stroke="#2c3547" strokeWidth="1.6" />
        <path
          d="M13 39.5 C23 25.5 39 18.5 52.5 21.5 C54.5 22 54.5 24.5 51.5 26.2 C43.5 30.8 36 36.2 32.5 40.5 C36.5 33.8 41.2 29 44.5 26.4 C35.5 26.4 24.5 31.8 15.5 41 C13.5 42.5 11.8 41 13 39.5 Z"
          fill="#ff4514"
        />
        <text
          x="32"
          y="48.5"
          textAnchor="middle"
          fill="#f1f5f9"
          fontSize="6.5"
          fontWeight="800"
          fontStyle="italic"
          fontFamily="sans-serif"
          letterSpacing="1"
        >
          McLAREN
        </text>
      </svg>
    );
  }

  // Bugatti: Iconic red oval with white beaded border & bold EB monogram
  if (key === 'bugatti') {
    return (
      <svg {...svgProps}>
        <ellipse cx="32" cy="32" rx="29" ry="18.5" fill="#d91424" stroke="#f8fafc" strokeWidth="2.8" />
        <ellipse
          cx="32"
          cy="32"
          rx="25.5"
          ry="15"
          fill="none"
          stroke="#f8fafc"
          strokeWidth="1.6"
          strokeDasharray="1.8 3.2"
          strokeLinecap="round"
        />
        <text
          x="32"
          y="25.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="8.5"
          fontWeight="900"
          fontFamily="serif"
          letterSpacing="1.2"
        >
          EB
        </text>
        <text
          x="32"
          y="39"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="9.5"
          fontWeight="900"
          fontFamily="sans-serif"
          letterSpacing="1.1"
        >
          BUGATTI
        </text>
      </svg>
    );
  }

  // Mercedes-Benz: Precision metallic three-pointed star inside chrome ring
  if (key === 'mercedes-benz') {
    return (
      <svg {...svgProps}>
        <circle cx="32" cy="32" r="28" fill="#0d111a" stroke="#e2e8f0" strokeWidth="3" />
        <circle cx="32" cy="32" r="24" fill="none" stroke="#64748b" strokeWidth="1" />
        {/* Three-pointed faceted star */}
        <path d="M32 6 L35.2 29.2 L32 32 L28.8 29.2 Z" fill="#f8fafc" />
        <path d="M32 32 L54.5 45 L33.8 35.5 L32 32 Z" fill="#cbd5e1" />
        <path d="M32 32 L54.5 45 L35.2 29.2 Z" fill="#f8fafc" />
        <path d="M32 32 L9.5 45 L28.8 29.2 Z" fill="#e2e8f0" />
        <path d="M32 32 L9.5 45 L30.2 35.5 Z" fill="#94a3b8" />
        <circle cx="32" cy="32" r="2.2" fill="#ffffff" />
      </svg>
    );
  }

  // Aston Martin: Wide sculpted silver-white feathered wings with British racing green core
  if (key === 'aston martin') {
    return (
      <svg {...svgProps}>
        <path
          d="M4 24 H60 L54 39 C44 43 38 45 32 45 C26 45 20 43 10 39 Z"
          fill="#f1f5f9"
          stroke="#94a3b8"
          strokeWidth="1.5"
        />
        {/* Feathered wing engraving lines */}
        <path
          d="M7 28 H57 M9 32 H55 M12 36 H52"
          stroke="#334155"
          strokeWidth="1.15"
        />
        <rect x="15" y="22" width="34" height="10" rx="2" fill="#0a5c36" stroke="#e2e8f0" strokeWidth="1.4" />
        <text
          x="32"
          y="29"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="5.2"
          fontWeight="800"
          fontFamily="sans-serif"
          letterSpacing="0.5"
        >
          ASTON MARTIN
        </text>
      </svg>
    );
  }

  // Chevrolet: Brushed gold metallic bowtie with chrome trim
  if (key === 'chevrolet') {
    return (
      <svg {...svgProps}>
        <path
          d="M6 25 H22 V20 H42 V25 H58 L53 39 H42 V44 H22 V39 H11 Z"
          fill="#e2b43b"
          stroke="#f8fafc"
          strokeWidth="2.4"
          strokeLinejoin="miter"
        />
        <path
          d="M10 28 H24 V23 H40 V28 H54 L51 36 H40 V41 H24 V36 H13 Z"
          fill="#c4911d"
          opacity="0.45"
        />
      </svg>
    );
  }

  // Ford: Classic deep Ford blue oval with chrome double bezel
  if (key === 'ford') {
    return (
      <svg {...svgProps}>
        <ellipse cx="32" cy="32" rx="29" ry="16.5" fill="#003478" stroke="#e2e8f0" strokeWidth="2.8" />
        <ellipse cx="32" cy="32" rx="25" ry="12.5" fill="none" stroke="#93c5fd" strokeWidth="1.1" />
        <text
          x="32"
          y="37"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="15.5"
          fontWeight="800"
          fontStyle="italic"
          fontFamily="Georgia, serif"
        >
          Ford
        </text>
      </svg>
    );
  }

  // Dodge: Twin forward-slanted crimson racing stripes
  if (key === 'dodge') {
    return (
      <svg {...svgProps}>
        <rect x="4" y="10" width="56" height="44" rx="10" fill="#0f131c" stroke="#2d3648" strokeWidth="1.6" />
        <polygon points="15,44 26,18 35,18 24,44" fill="#ef1d2e" />
        <polygon points="31,44 42,18 51,18 40,44" fill="#ef1d2e" />
      </svg>
    );
  }

  // Volkswagen: Metallic circular roundel with stacked V over W
  if (key === 'volkswagen') {
    return (
      <svg {...svgProps}>
        <circle cx="32" cy="32" r="28" fill="#102952" stroke="#e2e8f0" strokeWidth="3" />
        <path
          d="M20 13 L32 34 L44 13"
          stroke="#f8fafc"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 23 L24 49 L32 35 L40 49 L50 23"
          stroke="#f8fafc"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Fiat: Crimson inner shield inside chrome ring with crisp FIAT lettering
  if (key === 'fiat') {
    return (
      <svg {...svgProps}>
        <circle cx="32" cy="32" r="28" fill="#111622" stroke="#d8dee9" strokeWidth="3" />
        <rect x="13" y="15" width="38" height="34" rx="8" fill="#9f1229" stroke="#e2e8f0" strokeWidth="1.8" />
        <text
          x="32"
          y="37.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="14"
          fontWeight="900"
          fontFamily="sans-serif"
          letterSpacing="1"
        >
          FIAT
        </text>
      </svg>
    );
  }

  // Toyota: Three interlocking metallic ellipses
  if (key === 'toyota') {
    return (
      <svg {...svgProps}>
        <ellipse cx="32" cy="32" rx="28" ry="18.5" fill="#0d121b" stroke="#e2e8f0" strokeWidth="3" />
        <ellipse cx="32" cy="24.5" rx="18" ry="6.2" stroke="#f8fafc" strokeWidth="2.8" />
        <ellipse cx="32" cy="32" rx="7.2" ry="16" stroke="#f8fafc" strokeWidth="2.8" />
      </svg>
    );
  }

  // Lexus: Sleek swept metallic L inside sculpted oval
  if (key === 'lexus') {
    return (
      <svg {...svgProps}>
        <ellipse cx="32" cy="32" rx="28" ry="19.5" fill="#0e131e" stroke="#e2e8f0" strokeWidth="3" />
        <path
          d="M36.5 16.5 L20.5 39.5 H46.5 L44.5 43.5 H14.5 L31.5 16.5 Z"
          fill="#f8fafc"
        />
      </svg>
    );
  }

  // Mazda: Soaring winged M inside chrome oval
  if (key === 'mazda') {
    return (
      <svg {...svgProps}>
        <ellipse cx="32" cy="32" rx="28" ry="21" fill="#0e131e" stroke="#e2e8f0" strokeWidth="3" />
        <path
          d="M11 23 C19 25 26 30 32 42 C38 30 45 25 53 23 C45 28 38 35 32 47 C26 35 19 28 11 23 Z"
          fill="#f8fafc"
        />
      </svg>
    );
  }

  // Mitsubishi: Three precision crimson diamonds meeting at center
  if (key === 'mitsubishi') {
    return (
      <svg {...svgProps}>
        <polygon points="32,8 40.5,22 32,36 23.5,22" fill="#e60012" />
        <polygon points="32,36 48,36 56.5,50 40.5,50" fill="#e60012" />
        <polygon points="32,36 16,36 7.5,50 23.5,50" fill="#e60012" />
      </svg>
    );
  }

  // Subaru: Deep midnight navy oval with the glowing six-star Pleiades cluster
  if (key === 'subaru') {
    return (
      <svg {...svgProps}>
        <ellipse cx="32" cy="32" rx="28.5" ry="18" fill="#0d2b66" stroke="#e2e8f0" strokeWidth="2.8" />
        {/* Primary star */}
        <path d="M21 20 L23.4 29.5 L32 32 L23.4 34.5 L21 44 L18.6 34.5 L10 32 L18.6 29.5 Z" fill="#f8fafc" />
        {/* Five smaller Pleiades stars */}
        <path d="M35 20 L36.3 24 L40 25.2 L36.3 26.4 L35 30.2 L33.7 26.4 L30 25.2 L33.7 24 Z" fill="#f8fafc" />
        <path d="M46 21.5 L47.1 24.8 L50.2 25.8 L47.1 26.8 L46 30 L44.9 26.8 L41.8 25.8 L44.9 24.8 Z" fill="#f8fafc" />
        <path d="M41.5 29 L42.5 32 L45.5 33 L42.5 34 L41.5 37 L40.5 34 L37.5 33 L40.5 32 Z" fill="#f8fafc" />
        <path d="M51 31.5 L52 34.5 L55 35.5 L52 36.5 L51 39.5 L50 36.5 L47 35.5 L50 34.5 Z" fill="#f8fafc" />
        <path d="M36 37.5 L37 40.2 L39.8 41.2 L37 42.2 L36 45 L35 42.2 L32.2 41.2 L35 40.2 Z" fill="#f8fafc" />
      </svg>
    );
  }

  // Nissan: Brushed chrome ring intersected by signature horizontal NISSAN bar
  if (key === 'nissan') {
    return (
      <svg {...svgProps}>
        <circle cx="32" cy="32" r="24" fill="#0d111a" stroke="#e2e8f0" strokeWidth="4.2" />
        <rect x="4" y="24" width="56" height="16" rx="2" fill="#131926" stroke="#e2e8f0" strokeWidth="2.4" />
        <text
          x="32"
          y="35.5"
          textAnchor="middle"
          fill="#f8fafc"
          fontSize="10.2"
          fontWeight="900"
          fontFamily="sans-serif"
          letterSpacing="1.1"
        >
          NISSAN
        </text>
      </svg>
    );
  }

  // Honda: Iconic rounded-none chrome trapezoid frame with flared sculptural silver H
  if (key === 'honda') {
    return (
      <svg {...svgProps}>
        <path
          d="M11 12 H53 C56 12 58 14 57 18 L53 48 C52 52 49 54 45 54 H19 C15 54 12 52 11 48 L7 18 C6 14 8 12 11 12 Z"
          fill="#0f141e"
          stroke="#e2e8f0"
          strokeWidth="3.2"
        />
        <path
          d="M17 17 H23 L25 31 H39 L41 17 H47 L43 49 H37 L38.5 36.5 H25.5 L27 49 H21 Z"
          fill="#f8fafc"
        />
      </svg>
    );
  }

  // Audi: Four interlocking brushed-silver precision rings
  if (key === 'audi') {
    return (
      <svg {...svgProps}>
        <rect x="3" y="14" width="58" height="36" rx="8" fill="#0c1018" stroke="#2a3346" strokeWidth="1.5" />
        <circle cx="16.5" cy="32" r="9.2" fill="none" stroke="#f1f5f9" strokeWidth="2.8" />
        <circle cx="26.8" cy="32" r="9.2" fill="none" stroke="#e2e8f0" strokeWidth="2.8" />
        <circle cx="37.2" cy="32" r="9.2" fill="none" stroke="#f1f5f9" strokeWidth="2.8" />
        <circle cx="47.5" cy="32" r="9.2" fill="none" stroke="#e2e8f0" strokeWidth="2.8" />
      </svg>
    );
  }

  // Alfa Romeo: Classic Milanese red cross & emerald Biscione serpent crest
  if (key === 'alfa romeo') {
    return (
      <svg {...svgProps}>
        <circle cx="32" cy="32" r="29" fill="#0f2554" stroke="#e2b444" strokeWidth="2.6" />
        <circle cx="32" cy="32" r="20.5" fill="#f8fafc" stroke="#e2b444" strokeWidth="1.6" />
        {/* Right sky-blue field for Biscione serpent */}
        <path d="M32 11.5 A20.5 20.5 0 0 1 32 52.5 Z" fill="#93c5fd" />
        {/* Left Milanese crimson cross */}
        <rect x="20.5" y="15" width="4.8" height="34" fill="#dc2626" />
        <rect x="12.5" y="29.5" width="19.5" height="4.8" fill="#dc2626" />
        {/* Right emerald Biscione serpent */}
        <path
          d="M40 18 C45 21 36 27 42 32 C47 36 37 41 42 47"
          stroke="#15803d"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <circle cx="40.5" cy="17.5" r="2.2" fill="#e2b444" />
        <line x1="32" y1="11.5" x2="32" y2="52.5" stroke="#e2b444" strokeWidth="1.4" />
      </svg>
    );
  }

  // Rimac: Futuristic electric-cyan & brushed-silver cravat/infinity R crest
  if (key === 'rimac') {
    return (
      <svg {...svgProps}>
        <polygon
          points="32,5 56,19 56,45 32,59 8,45 8,19"
          fill="#0a1322"
          stroke="#38bdf8"
          strokeWidth="2.6"
        />
        <path
          d="M21 20 L32 28 L43 20 L39 32 L45 45 L32 37 L19 45 L25 32 Z"
          fill="#e2e8f0"
        />
        <path
          d="M32 13 L36 25 L32 32 L28 25 Z"
          fill="#F59E0B"
        />
      </svg>
    );
  }

  // Fallback metallic crest (never hit for any car in CAR_SPECS)
  const initials = brand
    .split(/[\s-]+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <svg {...svgProps}>
      <circle cx="32" cy="32" r="28" fill="#131926" stroke="#cbd5e1" strokeWidth="2.5" />
      <text
        x="32"
        y="38"
        textAnchor="middle"
        fill="#f8fafc"
        fontSize="18"
        fontWeight="800"
        fontFamily="sans-serif"
      >
        {initials}
      </text>
    </svg>
  );
}

import razorPortrait from '../assets/images/dossier_razor_callahan_1796655625493.jpg';
import sonnyPortrait from '../assets/images/dossier_sonny_seun_1796655628727.jpg';
import miaPortrait from '../assets/images/dossier_mia_townsend_1796655624912.jpg';
import crossPortrait from '../assets/images/dossier_sergeant_cross_1796655627989.jpg';

export const CAST_PORTRAITS = {
  razor: razorPortrait,
  sonny: sonnyPortrait,
  mia: miaPortrait,
  cross: crossPortrait,
} as const;

export interface RivalRapSheet {
  caseNumber: string;
  infractions: number;
  heatRating: string;
  arrests: number;
  specialty: string;
  policeNote: string;
  photoUrl?: string;
}

export const RIVAL_RAP_SHEETS: Record<number, RivalRapSheet> = {
  1: {
    caseNumber: 'FPD-BL-001',
    infractions: 142,
    heatRating: 'CONDITION 5 · EXTREME',
    arrests: 4,
    specialty: 'Pink-Slip Sabotage & Highway Domination',
    policeNote: 'Operating stolen blue/silver race-spec BMW M3 GTR. Armed with crew lookouts and scanner intercepts.',
    photoUrl: razorPortrait,
  },
  2: {
    caseNumber: 'FPD-BL-002',
    infractions: 118,
    heatRating: 'CONDITION 5 · HIGH',
    arrests: 2,
    specialty: 'Clean Apex Lines & High-Speed Interstates',
    policeNote: 'Rarely makes driving errors. Evaded 14 spike-strip deployments along Highway 99.',
  },
  3: {
    caseNumber: 'FPD-BL-003',
    infractions: 109,
    heatRating: 'CONDITION 4 · HIGH',
    arrests: 6,
    specialty: 'Aggressive Pursuit Ramming & Tollbooth Sprints',
    policeNote: 'Extremely hostile to unmarked units. Approaches roadblocks at full throttle.',
  },
  4: {
    caseNumber: 'FPD-BL-004',
    infractions: 97,
    heatRating: 'CONDITION 4 · HIGH',
    arrests: 1,
    specialty: 'Downtown Night Sprints & Heavy Traffic Weaving',
    policeNote: 'Suspected coordinator of downtown underground wagers. Uses underground parking decks to drop choppers.',
  },
  5: {
    caseNumber: 'FPD-BL-005',
    infractions: 88,
    heatRating: 'CONDITION 4 · ELEVATED',
    arrests: 0,
    specialty: 'Precision Circuit Racing & Tunnel Transitions',
    policeNote: 'Zero prior convictions. Keeps a spotless tuning bay near Rosewood campus.',
  },
  6: {
    caseNumber: 'FPD-BL-006',
    infractions: 84,
    heatRating: 'CONDITION 4 · ELEVATED',
    arrests: 3,
    specialty: 'Midnight Drag Runs & Industrial Alley Cuts',
    policeNote: 'Uses heavy torque launches from dockyard meets to outrun cruisers before backup arrives.',
  },
  7: {
    caseNumber: 'FPD-BL-007',
    infractions: 76,
    heatRating: 'CONDITION 3 · ELEVATED',
    arrests: 2,
    specialty: 'Technical Hairpins & Late-Braking Passes',
    policeNote: 'Frequents the riverfront industrial corridor after midnight.',
  },
  8: {
    caseNumber: 'FPD-BL-008',
    infractions: 71,
    heatRating: 'CONDITION 3 · ELEVATED',
    arrests: 1,
    specialty: 'Highway Overpass Sprints & Drafting',
    policeNote: 'Known for spotless paintwork and high-dollar side bets around Gray Point.',
  },
  9: {
    caseNumber: 'FPD-BL-009',
    infractions: 65,
    heatRating: 'CONDITION 3 · MODERATE',
    arrests: 2,
    specialty: 'All-Wheel-Drive Launch & Wet-Weather Runs',
    policeNote: 'Most active during rainstorms when patrol traction is compromised.',
  },
  10: {
    caseNumber: 'FPD-BL-010',
    infractions: 59,
    heatRating: 'CONDITION 3 · MODERATE',
    arrests: 3,
    specialty: 'High-RPM Speedtrap Runs',
    policeNote: 'Recorded 192 MPH past Camden automated speed cameras on three consecutive nights.',
  },
  11: {
    caseNumber: 'FPD-BL-011',
    infractions: 52,
    heatRating: 'CONDITION 2 · MODERATE',
    arrests: 1,
    specialty: 'Short-Track Street Circuits & Warehouse Shortcuts',
    policeNote: 'Uses narrow dock container lanes that patrol SUVs cannot clear.',
  },
  12: {
    caseNumber: 'FPD-BL-012',
    infractions: 47,
    heatRating: 'CONDITION 2 · MODERATE',
    arrests: 1,
    specialty: 'Garage Deck Escapes & Tight Chicanes',
    policeNote: 'Works out of an independent Camden import shop; frequently swaps plates.',
  },
  13: {
    caseNumber: 'FPD-BL-013',
    infractions: 41,
    heatRating: 'CONDITION 2 · MODERATE',
    arrests: 2,
    specialty: 'Suburban Cut-Throughs & Speed Traps',
    policeNote: 'Aggressive lane changer; multiple reckless endangerment citations on file.',
  },
  14: {
    caseNumber: 'FPD-BL-014',
    infractions: 36,
    heatRating: 'CONDITION 1 · WATCHLIST',
    arrests: 0,
    specialty: 'Balanced Street Sprints & Corner Exit Grip',
    policeNote: 'Disciplined young racer climbing fast through local Rosewood meets.',
  },
  15: {
    caseNumber: 'FPD-BL-015',
    infractions: 29,
    heatRating: 'CONDITION 1 · ACTIVE TARGET',
    arrests: 1,
    specialty: 'Short Rosewood Loops & Quick-Shift Launches',
    policeNote: 'Entry gatekeeper to the Blacklist. Drops thousands into custom hatch parts; drives predictable apexes.',
    photoUrl: sonnyPortrait,
  },
};

export function getRivalRapSheet(rank: number): RivalRapSheet {
  return (
    RIVAL_RAP_SHEETS[rank] || {
      caseNumber: `FPD-BL-${String(rank).padStart(3, '0')}`,
      infractions: 25 + (16 - rank) * 6,
      heatRating: rank <= 5 ? 'CONDITION 4 · HIGH' : 'CONDITION 2 · ACTIVE',
      arrests: 1,
      specialty: 'Underground Street Racing',
      policeNote: 'Active Fairhaven City street racing suspect on Highway Task Force watchlist.',
    }
  );
}

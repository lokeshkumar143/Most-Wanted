import {
  BLACKLIST_RIVALS,
  DEFAULT_UPGRADES,
  getCarSpec,
  RACE_CATEGORY_LABELS,
  RACE_EVENTS,
  resolveCarSpecId,
} from './data';
import type {
  BlacklistRival,
  CareerState,
  CarVisuals,
  DifficultyConfig,
  DifficultyMode,
  OwnedCar,
  RewardMarkerOption,
} from './types';

export const DIFFICULTY_CONFIGS: Record<DifficultyMode, DifficultyConfig> = {
  cruiser: {
    id: 'cruiser',
    label: 'CRUISER / STANDARD',
    shortLabel: 'STANDARD',
    tagline: 'Balanced street AI, forgiving patrol pursuit pressure, and 1.0x payouts.',
    aiPaceMult: 0.88,
    policeAggressionMult: 0.78,
    damageSensitivityMult: 0.82,
    rewardMult: 1.0,
  },
  pro: {
    id: 'pro',
    label: 'STREET PRO',
    shortLabel: 'STREET PRO',
    tagline: 'Aggressive apex-hunting rivals, tighter interceptors, and 1.35x cash & bounty.',
    aiPaceMult: 1.03,
    policeAggressionMult: 1.08,
    damageSensitivityMult: 1.08,
    rewardMult: 1.35,
  },
  hardcore: {
    id: 'hardcore',
    label: 'BLACKLIST / HARDCORE',
    shortLabel: 'HARDCORE',
    tagline: 'Relentless Blacklist pace, lethal pursuit heat, heavy sabotage impact, 1.75x payouts.',
    aiPaceMult: 1.15,
    policeAggressionMult: 1.35,
    damageSensitivityMult: 1.32,
    rewardMult: 1.75,
  },
};

export function getDifficultyConfig(mode?: DifficultyMode): DifficultyConfig {
  if (mode === 'pro' || mode === 'hardcore' || mode === 'cruiser') {
    return DIFFICULTY_CONFIGS[mode];
  }
  return DIFFICULTY_CONFIGS.cruiser;
}

const STORAGE_KEY = 'nfs_mw_fairhaven_career_v2';
const LEGACY_STORAGE_KEY = 'nfs_mw_rockport_career_v1';

export function normalizeCarVisuals(visuals: CarVisuals, specId: string): CarVisuals {
  const spec = getCarSpec(specId);
  return {
    ...spec.defaultVisuals,
    ...visuals,
    frontSplitter:
      visuals.frontSplitter ??
      spec.defaultVisuals.frontSplitter ??
      (visuals.bodyKit === 'widebody' ? 'carbon' : 'stock'),
    hoodStyle:
      visuals.hoodStyle ??
      spec.defaultVisuals.hoodStyle ??
      (spec.bodyStyle === 'exotic' || spec.bodyStyle === 'gtr' ? 'vented' : 'stock'),
    caliperColor: visuals.caliperColor ?? spec.defaultVisuals.caliperColor ?? '#dc2626',
    underglowColor: visuals.underglowColor ?? spec.defaultVisuals.underglowColor ?? 'none',
  };
}

export function createOwnedCar(
  specId: string,
  customVisuals?: OwnedCar['visuals'],
  maxed = false,
): OwnedCar {
  const spec = getCarSpec(specId);
  return {
    instanceId: `${specId}_${Math.random().toString(36).slice(2, 8)}`,
    specId,
    upgrades: maxed
      ? {
          engine: 4,
          transmission: 4,
          turbo: 4,
          suspension: 4,
          brakes: 4,
          tyres: 4,
          nitrous: 4,
        }
      : { ...DEFAULT_UPGRADES },
    visuals: normalizeCarVisuals(customVisuals ?? spec.defaultVisuals, specId),
    impoundStrikes: 0,
    heatLevel: 1,
  };
}

export function createInitialCareer(): CareerState {
  const m3 = createOwnedCar('bmw_m3_gtr', undefined, true);
  return {
    started: false,
    prologueDone: false,
    storyIntroSeen: false,
    driverCallsign: 'PHANTOM',
    homeSafehouseId: 'rosewood_garage',
    unlockedSafehouses: ['rosewood_garage', 'downtown_vault'],
    difficulty: 'cruiser',
    promoSeen: false,
    openingMissionDone: false,
    storyChapter: 'ch1_arrival',
    cash: 25000,
    rep: 0,
    bounty: 0,
    currentTargetRank: 15,
    finalEscapeActive: false,
    finalEscapeDone: false,
    ownedCars: [m3],
    activeCarId: m3.instanceId,
    completedEventIds: [],
    completedMilestoneIds: [],
    discoveredShortcuts: [],
    speedTrapsCleared: [],
    driftZonesCleared: [],
    bestDriftScore: 0,
    stuntJumpsCompleted: 0,
    topSpeedKmh: 0,
    defeatedRanks: [],
    completedChallengeIds: [],
    getOutOfJailPasses: 1,
    uniquePerfTokens: 1,
    rapSheet: {
      totalBounty: 0,
      highestSingleBounty: 0,
      totalCostToState: 0,
      totalInfractions: 0,
      pursuitsEvaded: 0,
      timesBusted: 0,
      copsDisabled: 0,
      roadblocksDodged: 0,
      spikeStripsEvaded: 0,
      longestPursuitSec: 0,
      racesWon: 0,
      racesEntered: 0,
      topSpeedMph: 0,
      pursuitBreakersUsed: 0,
    },
  };
}

export function loadCareer(): CareerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return createInitialCareer();
    const parsed = JSON.parse(raw) as CareerState;
    if (!parsed || !Array.isArray(parsed.ownedCars) || parsed.ownedCars.length === 0) {
      return createInitialCareer();
    }
    const difficulty: DifficultyMode =
      parsed.difficulty === 'pro' || parsed.difficulty === 'hardcore' ? parsed.difficulty : 'cruiser';
    const validSafehouseIds = [
      'rosewood_garage',
      'downtown_vault',
      'camden_docks',
      'coastal_overlook',
    ] as const;
    const rawUnlocked = Array.isArray(parsed.unlockedSafehouses)
      ? parsed.unlockedSafehouses.filter((id): id is (typeof validSafehouseIds)[number] =>
          (validSafehouseIds as readonly string[]).includes(id),
        )
      : [];
    const unlockedSafehouses = Array.from(
      new Set(['rosewood_garage', 'downtown_vault', ...rawUnlocked]),
    ) as CareerState['unlockedSafehouses'];
    const homeSafehouseId = (validSafehouseIds as readonly string[]).includes(parsed.homeSafehouseId)
      ? parsed.homeSafehouseId
      : 'rosewood_garage';
    const lastSavedPos =
      parsed.lastSavedPos &&
      typeof parsed.lastSavedPos.x === 'number' &&
      typeof parsed.lastSavedPos.z === 'number' &&
      Number.isFinite(parsed.lastSavedPos.x) &&
      Number.isFinite(parsed.lastSavedPos.z)
        ? parsed.lastSavedPos
        : undefined;
    const savedTimeOfDay =
      typeof parsed.savedTimeOfDay === 'number' &&
      Number.isFinite(parsed.savedTimeOfDay) &&
      parsed.savedTimeOfDay >= 0 &&
      parsed.savedTimeOfDay <= 24
        ? parsed.savedTimeOfDay
        : undefined;
    return {
      ...parsed,
      driverCallsign:
        typeof parsed.driverCallsign === 'string' && parsed.driverCallsign.trim().length > 0
          ? parsed.driverCallsign.trim().slice(0, 16).toUpperCase()
          : 'PHANTOM',
      homeSafehouseId,
      unlockedSafehouses,
      lastSavedPos,
      savedTimeOfDay,
      difficulty,
      promoSeen: Boolean(parsed.promoSeen),
      openingMissionDone: Boolean(parsed.openingMissionDone),
      rep: typeof parsed.rep === 'number' ? parsed.rep : Math.round((parsed.bounty ?? 0) * 0.5),
      storyIntroSeen: Boolean(parsed.storyIntroSeen ?? parsed.started),
      discoveredShortcuts: Array.isArray(parsed.discoveredShortcuts) ? parsed.discoveredShortcuts : [],
      speedTrapsCleared: Array.isArray(parsed.speedTrapsCleared) ? parsed.speedTrapsCleared : [],
      driftZonesCleared: Array.isArray(parsed.driftZonesCleared) ? parsed.driftZonesCleared : [],
      bestDriftScore: typeof parsed.bestDriftScore === 'number' ? parsed.bestDriftScore : 0,
      stuntJumpsCompleted: typeof parsed.stuntJumpsCompleted === 'number' ? parsed.stuntJumpsCompleted : 0,
      topSpeedKmh:
        typeof parsed.topSpeedKmh === 'number'
          ? parsed.topSpeedKmh
          : Math.round((parsed.rapSheet?.topSpeedMph ?? 0) * 1.609),
      rapSheet: {
        ...parsed.rapSheet,
        pursuitBreakersUsed:
          typeof parsed.rapSheet?.pursuitBreakersUsed === 'number'
            ? parsed.rapSheet.pursuitBreakersUsed
            : 0,
      },
      ownedCars: parsed.ownedCars.map((c) => {
        const canonicalSpecId = resolveCarSpecId(c.specId);
        return {
          ...c,
          specId: canonicalSpecId,
          upgrades: { ...DEFAULT_UPGRADES, ...(c.upgrades ?? {}) },
          visuals: normalizeCarVisuals(c.visuals, canonicalSpecId),
        };
      }),
    };
  } catch {
    return createInitialCareer();
  }
}

export function saveCareer(career: CareerState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(career));
  } catch {
    // ignore quota errors
  }
}

export function resetCareer(): CareerState {
  const fresh = createInitialCareer();
  saveCareer(fresh);
  return fresh;
}

export function getActiveCar(career: CareerState): OwnedCar {
  return career.ownedCars.find((c) => c.instanceId === career.activeCarId) || career.ownedCars[0];
}

export function getCurrentRival(career: CareerState): BlacklistRival | null {
  if (career.currentTargetRank <= 0) return null;
  return BLACKLIST_RIVALS.find((r) => r.rank === career.currentTargetRank) || null;
}

const DISTRICT_DISPLAY_NAMES: Record<string, string> = {
  rosewood: 'Rosewood',
  camden: 'Camden Beach & Point Camden',
  downtown: 'Downtown Rockport',
};

function getLiveMilestoneValue(
  career: CareerState,
  metric: BlacklistRival['milestones'][number]['metric'],
): { current: number; format: (v: number) => string } {
  switch (metric) {
    case 'speedCamera':
      return {
        current: Math.round(career.rapSheet.topSpeedMph ?? 0),
        format: (v) => `${v} MPH`,
      };
    case 'bountySingle':
      return {
        current: Math.round(career.rapSheet.highestSingleBounty ?? 0),
        format: (v) => `${v.toLocaleString()} BTY`,
      };
    case 'pursuitBreakers':
      return {
        current: career.rapSheet.pursuitBreakersUsed ?? 0,
        format: (v) => `${v}`,
      };
    case 'driftZone':
      return {
        current: career.driftZonesCleared?.length ?? 0,
        format: (v) => `${v}`,
      };
    case 'costToState':
      return {
        current: Math.round(career.rapSheet.totalCostToState ?? 0),
        format: (v) => `$${v.toLocaleString()}`,
      };
    case 'stuntJump':
      return {
        current: career.stuntJumpsCompleted ?? 0,
        format: (v) => `${v}`,
      };
    case 'roadblocks':
      return {
        current: career.rapSheet.roadblocksDodged ?? 0,
        format: (v) => `${v}`,
      };
    case 'copsRammed':
      return {
        current: career.rapSheet.copsDisabled ?? 0,
        format: (v) => `${v}`,
      };
    case 'pursuitDuration':
      return {
        current: Math.round(career.rapSheet.longestPursuitSec ?? 0),
        format: (v) => `${v}s`,
      };
    case 'spikeStrips':
      return {
        current: career.rapSheet.spikeStripsEvaded ?? 0,
        format: (v) => `${v}`,
      };
    case 'infractions':
      return {
        current: career.rapSheet.totalInfractions ?? 0,
        format: (v) => `${v}`,
      };
    default:
      return { current: 0, format: (v) => `${v}` };
  }
}

export function getRivalProgress(career: CareerState, rival: BlacklistRival) {
  const totalWins = Number.isFinite(career.rapSheet?.racesWon) ? career.rapSheet.racesWon : 0;
  const winsCurrent = Math.min(rival.requiredWins, totalWins);
  const winsMet = totalWins >= rival.requiredWins;

  // Blacklist qualification is based on total race wins, not specific event IDs.
  // Keep the listed events as suggested races in the dossier, while the requirement
  // counter follows the original game's cumulative Race Wins target.
  const qualifyingEventIds = rival.requiredEventIds ?? [];
  const qualifyingRaces = qualifyingEventIds
    .map((id) => RACE_EVENTS.find((e) => e.id === id))
    .filter((ev): ev is (typeof RACE_EVENTS)[number] => Boolean(ev))
    .map((event) => {
      const catMeta = RACE_CATEGORY_LABELS[event.type];
      return {
        event,
        completed: career.completedEventIds.includes(event.id),
        categoryLabel: catMeta?.label ?? event.type.toUpperCase(),
        categoryShort: catMeta?.short ?? event.type.toUpperCase(),
        categoryAccent: catMeta?.accent ?? '#E62E2D',
        districtLabel: DISTRICT_DISPLAY_NAMES[event.district] ?? event.district,
      };
    });

  const qualifyingDone = winsCurrent;
  const qualifyingRequired = rival.requiredWins;
  const qualifyingMet = winsMet;

  // Evaluate curated race categories checklist (kept in sync with completed events)
  const completedTypes = new Set<string>();
  for (const evId of career.completedEventIds) {
    const ev = RACE_EVENTS.find((e) => e.id === evId);
    if (ev) completedTypes.add(ev.type);
  }
  const requiredCats = rival.requiredCategories ?? ['circuit', 'sprint'];
  const categoryChecklist = requiredCats.map((cat) => ({
    type: cat,
    label: RACE_CATEGORY_LABELS[cat]?.label ?? cat.toUpperCase(),
    short: RACE_CATEGORY_LABELS[cat]?.short ?? cat.toUpperCase(),
    done: completedTypes.has(cat),
  }));
  const categoriesDone = categoryChecklist.filter((c) => c.done).length;
  const categoriesRequired = categoryChecklist.length;
  const categoriesMet = categoriesDone >= categoriesRequired;

  // Section 2: Live Stunt / Pursuit Milestone checklist with live numeric counters
  const milestoneChecklist = rival.milestones.map((ms) => {
    const live = getLiveMilestoneValue(career, ms.metric);
    const completedFlag = career.completedMilestoneIds.includes(ms.id);
    const done = completedFlag || live.current >= ms.target;
    const clampedCurrent = done ? ms.target : Math.min(live.current, ms.target);
    return {
      id: ms.id,
      label: ms.label,
      metric: ms.metric,
      current: clampedCurrent,
      target: ms.target,
      currentText: live.format(clampedCurrent),
      targetText: live.format(ms.target),
      bountyReward: ms.bountyReward,
      done,
    };
  });

  const rivalMilestonesDone = milestoneChecklist.filter((m) => m.done).length;
  // Combine completed Blacklist milestones + world Speed Traps + Drift Zones + Stunt Jumps + Pursuit Breakers + Pursuit Evasions
  const totalMilestonesRaw = Math.max(
    rivalMilestonesDone,
    career.completedMilestoneIds.length +
      (career.speedTrapsCleared?.length ?? 0) +
      (career.driftZonesCleared?.length ?? 0) +
      Math.min(4, career.stuntJumpsCompleted ?? 0) +
      Math.min(4, career.rapSheet.pursuitBreakersUsed ?? 0) +
      Math.min(3, career.rapSheet.pursuitsEvaded ?? 0),
  );
  const milestonesDone = Math.min(rival.requiredMilestones, totalMilestonesRaw);
  const milestonesMet = totalMilestonesRaw >= rival.requiredMilestones;

  // Section 3: Police Bounty requirement
  const bountyMet = career.bounty >= rival.requiredBounty;
  const bountyRemaining = Math.max(0, rival.requiredBounty - career.bounty);
  const racesRemaining = Math.max(0, qualifyingRequired - qualifyingDone);
  const milestonesRemaining = Math.max(0, rival.requiredMilestones - milestonesDone);

  const overallMetCount =
    (qualifyingMet ? 1 : 0) + (milestonesMet ? 1 : 0) + (bountyMet ? 1 : 0);

  const missingParts: string[] = [];
  if (racesRemaining > 0) {
    missingParts.push(`${racesRemaining} ${racesRemaining === 1 ? 'Race' : 'Races'}`);
  }
  if (milestonesRemaining > 0) {
    missingParts.push(
      `${milestonesRemaining} ${milestonesRemaining === 1 ? 'Milestone' : 'Milestones'}`,
    );
  }
  if (bountyRemaining > 0) {
    missingParts.push(`${bountyRemaining.toLocaleString()} Bounty`);
  }
  let remainingSummary = '';
  if (missingParts.length === 1) {
    remainingSummary = `${missingParts[0]} Remaining`;
  } else if (missingParts.length === 2) {
    remainingSummary = `${missingParts[0]} & ${missingParts[1]} Remaining`;
  } else if (missingParts.length === 3) {
    remainingSummary = `${missingParts[0]}, ${missingParts[1]} & ${missingParts[2]} Remaining`;
  }

  return {
    winsCurrent,
    winsRequired: rival.requiredWins,
    winsMet,
    qualifyingRaces,
    qualifyingDone,
    qualifyingRequired,
    qualifyingMet,
    categoryChecklist,
    categoriesDone,
    categoriesRequired,
    categoriesMet,
    milestoneChecklist,
    milestonesDone,
    milestonesTotalAchieved: totalMilestonesRaw,
    rivalMilestonesDone,
    milestonesRequired: rival.requiredMilestones,
    milestonesMet,
    bountyCurrent: career.bounty,
    bountyRequired: rival.requiredBounty,
    bountyMet,
    bountyRemaining,
    racesRemaining,
    milestonesRemaining,
    overallMetCount,
    overallTotalCount: 3,
    remainingSummary,
    canChallenge: qualifyingMet && milestonesMet && bountyMet,
  };
}

export function generateRewardMarkers(rival: BlacklistRival): RewardMarkerOption[] {
  const spec = getCarSpec(rival.carSpecId);
  const cashBonus = Math.round((17 - rival.rank) * 11000);
  const signaturePartTitle = rival.seriesRewardLabel.includes('+')
    ? rival.seriesRewardLabel.split('+')[1].trim()
    : 'Unique Performance Part';
  const options: RewardMarkerOption[] = [
    {
      id: 'pink_slip',
      type: 'pinkSlip',
      title: `Pink Slip: ${spec.brand} ${spec.name}`,
      detail: `Transfer ${rival.name}'s tuned ${spec.brand} ${spec.name} directly into your Safehouse Garage.`,
    },
    {
      id: 'unique_perf',
      type: 'uniquePerf',
      title: `Signature Part: ${signaturePartTitle}`,
      detail: `Grants ${rival.name}'s ${signaturePartTitle} + 1 Unique Performance Token for free top-tier install.`,
    },
    {
      id: 'cash_bonus',
      type: 'cash',
      title: `Bonus Cash: $${cashBonus.toLocaleString()}`,
      detail: 'Underground syndicate payout deposited straight into your Rockport bankroll.',
      cashAmount: cashBonus,
    },
    {
      id: 'unique_visual',
      type: 'uniqueVisual',
      title: 'Unique Blacklist Visual Kit',
      detail: `Unlocks ${rival.name}'s signature finish & bonus $8,500 street cash.`,
      cashAmount: 8500,
    },
    {
      id: 'out_of_jail',
      type: 'outOfJail',
      title: 'Get Out of Jail Free Marker',
      detail: 'Automatically waives arrest fines and prevents vehicle impoundment once.',
    },
    {
      id: 'impound_clear',
      type: 'impoundPass',
      title: 'Impound Release & Heat Reset Token',
      detail: 'Clears all impound strikes, resets active car Police Heat to Level 1, + $6,000 cash.',
      cashAmount: 6000,
    },
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

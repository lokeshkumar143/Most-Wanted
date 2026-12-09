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

export function getRivalProgress(career: CareerState, rival: BlacklistRival) {
  const totalWins = career.rapSheet.racesWon;
  const winsCurrent = Math.min(rival.requiredWins, totalWins);
  const winsMet = totalWins >= rival.requiredWins;

  // Evaluate Two-Step Blacklist curated race categories won across Fairhaven City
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

  const rivalMilestonesDone = rival.milestones.filter((m) =>
    career.completedMilestoneIds.includes(m.id),
  ).length;
  // Combine completed Blacklist pursuit/stunt milestones + Speed Traps + Drift Zones + Stunt Jumps + Pursuit Breakers
  const totalMilestonesRaw =
    career.completedMilestoneIds.length +
    (career.speedTrapsCleared?.length ?? 0) +
    (career.driftZonesCleared?.length ?? 0) +
    Math.min(4, career.stuntJumpsCompleted ?? 0) +
    Math.min(4, career.rapSheet.pursuitBreakersUsed ?? 0);
  const milestonesDone = Math.min(rival.requiredMilestones, totalMilestonesRaw);
  const milestonesMet = totalMilestonesRaw >= rival.requiredMilestones;

  const bountyMet = career.bounty >= rival.requiredBounty;

  return {
    winsCurrent,
    winsRequired: rival.requiredWins,
    winsMet,
    categoryChecklist,
    categoriesDone,
    categoriesRequired,
    categoriesMet,
    milestonesDone,
    milestonesTotalAchieved: totalMilestonesRaw,
    rivalMilestonesDone,
    milestonesRequired: rival.requiredMilestones,
    milestonesMet,
    bountyCurrent: career.bounty,
    bountyRequired: rival.requiredBounty,
    bountyMet,
    canChallenge: (winsMet || categoriesMet) && milestonesMet && bountyMet,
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
      detail: 'Underground syndicate payout deposited straight into your Fairhaven bankroll.',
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

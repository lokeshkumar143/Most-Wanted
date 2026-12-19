export type DistrictId = 'rosewood' | 'camden' | 'downtown';

export type DifficultyMode = 'cruiser' | 'pro' | 'hardcore';

export interface DifficultyConfig {
  id: DifficultyMode;
  label: string;
  shortLabel: string;
  tagline: string;
  aiPaceMult: number;
  policeAggressionMult: number;
  damageSensitivityMult: number;
  rewardMult: number;
}

export type RaceEventType =
  | 'circuit'
  | 'sprint'
  | 'drag'
  | 'speedtrap'
  | 'tollbooth'
  | 'knockout'
  | 'drift'
  | 'timeTrial'
  | 'endurance'
  | 'duel'
  | 'bountyRun'
  | 'takedown';

export interface PoliceStationDef {
  id: 'central_pd_hq' | 'harbor_pd_precinct' | 'hillside_pd_station';
  name: string;
  shortName: string;
  precinctCode: string;
  district: DistrictId;
  districtLabel: string;
  nodeId: string;
  sideSign: 1 | -1;
  offsetX: number;
  offsetZ: number;
  dispatchRadiusM: number;
  description: string;
}

export type MusicMood = 'race' | 'pursuit' | 'cruising' | 'garage';

export interface NowPlayingTrack {
  id: string;
  index: number; // 1..28+
  total: number; // 28+
  title: string;
  artist: string;
  mood: MusicMood;
  bpm: number;
  startSec: number;
  endSec: number;
  durationLabel: string;
  isCustom?: boolean;
}

export type BodyStyle = 'hatch' | 'coupe' | 'muscle' | 'tuner' | 'exotic' | 'gtr';
export type CarTier = 'tuner' | 'gt' | 'supercar' | 'hypercar';
export type PaintFinish = 'gloss' | 'metallic' | 'matte' | 'neon';
export type VinylStyle = 'none' | 'stripes' | 'm3gtr' | 'flames' | 'twotone';
export type SpoilerStyle = 'none' | 'lip' | 'gt' | 'drag';
export type BodyKitStyle = 'stock' | 'street' | 'widebody';
export type FrontSplitterStyle = 'stock' | 'carbon' | 'race';
export type HoodStyle = 'stock' | 'vented' | 'carbon';
export type RimStyle = 'stock' | 'mesh' | 'fiveSpoke' | 'deepDish';
export type GarageCameraAngle =
  | 'orbit'
  | 'front'
  | 'side'
  | 'rear'
  | 'wheels'
  | 'hood'
  | 'exhaust'
  | 'body';
export type GarageFeedbackCue =
  | 'paint'
  | 'wheels'
  | 'frontAero'
  | 'rearAero'
  | 'hood'
  | 'bodyKit'
  | 'underglow'
  | 'performance'
  | 'carSwitch';

export type UpgradeCategory =
  | 'engine'
  | 'transmission'
  | 'turbo'
  | 'suspension'
  | 'brakes'
  | 'tyres'
  | 'nitrous';

export interface CarUpgrades {
  engine: number; // 0..4
  transmission: number;
  turbo: number;
  suspension: number;
  brakes: number;
  tyres: number;
  nitrous: number;
}

export interface CarVisuals {
  paintColor: string;
  secondaryColor: string;
  finish: PaintFinish;
  vinyl: VinylStyle;
  bodyKit: BodyKitStyle;
  frontSplitter?: FrontSplitterStyle;
  hoodStyle?: HoodStyle;
  spoiler: SpoilerStyle;
  rims: RimStyle;
  rimColor: string;
  caliperColor?: string;
  underglowColor?: string; // 'none' or hex
  windowTint: number; // 0.15..0.88
  roofScoop: boolean;
}

export interface CarSpec {
  id: string;
  name: string;
  brand: string;
  bodyStyle: BodyStyle;
  tier?: CarTier;
  price: number;
  unlockRank: number; // 16 = starter, 15..1 = unlocked as you beat that rank
  unlockBounty?: number; // optional bounty unlock path
  baseTopSpeed: number; // mph (125..248)
  baseAccel: number; // 1..100
  baseHandling: number; // 1..100
  defaultVisuals: CarVisuals;
  length: number;
  width: number;
  height: number;
}

export interface OwnedCar {
  instanceId: string;
  specId: string;
  upgrades: CarUpgrades;
  visuals: CarVisuals;
  impoundStrikes: number; // 0..3
  heatLevel: number; // 1..6 car heat
}

export interface MilestoneRequirement {
  id: string;
  label: string;
  metric:
    | 'bountySingle'
    | 'pursuitDuration'
    | 'costToState'
    | 'copsRammed'
    | 'roadblocks'
    | 'infractions'
    | 'spikeStrips'
    | 'speedCamera'
    | 'driftZone'
    | 'stuntJump'
    | 'pursuitBreakers';
  target: number;
  bountyReward: number;
}

export interface BlacklistRival {
  rank: number; // 15 down to 1
  name: string;
  alias: string;
  carSpecId: string;
  district: DistrictId;
  territoryLabel: string;
  seriesRewardLabel: string;
  bio: string;
  quote: string;
  requiredWins: number;
  requiredMilestones: number;
  requiredBounty: number;
  requiredCategories?: RaceEventType[];
  requiredEventIds?: string[];
  milestones: MilestoneRequirement[];
  bossEvents: string[]; // ordered multi-race series event IDs (2 for #15-#11, 3 for #10-#02, 5 for #01 Razor)
  visuals: CarVisuals;
  aiSkill: number; // 0.65..1.04
}

export interface ActiveBossSeries {
  rivalRank: number;
  rivalName: string;
  eventIds: string[];
  currentLegIndex: number; // 0-based index into eventIds
  totalLegs: number;
  wins: number;
}

export interface Waypoint {
  x: number;
  z: number;
  label?: string;
  isSpeedCamera?: boolean;
  bonusTime?: number;
}

export interface RaceEvent {
  id: string;
  name: string;
  type: RaceEventType;
  district: DistrictId;
  unlockRank: number; // available when targeting this rank or better
  laps: number;
  cashReward: number;
  bountyReward: number;
  opponentsCount: number;
  aiDifficulty: number; // 0.6..1.05
  startTimeLimit?: number; // for tollbooth / bountyRun / takedown
  targetDriftScore?: number; // for drift events
  targetGoldTimeSec?: number; // for timeTrial events
  sectorCount?: number; // for timeTrial sector splits
  targetBounty?: number; // for bountyRun events
  targetTakedowns?: number; // for takedown / pursuit breaker combat events
  startHeat?: number; // initial pursuit heat level for bountyRun / takedown
  stationId?: PoliceStationDef['id']; // dispatching precinct for pursuit challenges
  waypoints: Waypoint[];
  routePoints?: Array<{ x: number; z: number }>;
  isBossEvent?: boolean;
  bossRank?: number;
  isPrologueRazor?: boolean;
}

export interface ChallengeMission {
  id: string;
  number: number;
  title: string;
  category: 'pursuit' | 'tollbooth' | 'roadblock' | 'bounty' | 'bridge';
  description: string;
  carSpecId: string;
  startHeat: number;
  objectiveType: 'evadeTime' | 'bounty' | 'roadblocks' | 'tollbooth' | 'costToState' | 'bridgeEscape';
  targetValue: number;
  timeLimit?: number;
  district: DistrictId;
}

export type StoryChapterId =
  | 'ch1_arrival'
  | 'ch2_betrayal'
  | 'ch3_restart'
  | 'ch4_climb'
  | 'ch5_razor'
  | 'ch6_mia'
  | 'ch7_escape'
  | 'epilogue';

export interface StoryBeat {
  id: StoryChapterId;
  chapterLabel: string;
  title: string;
  speaker: 'Mia Townsend' | 'Clarence "Razor" Callahan' | 'Rog' | 'Sergeant Cross';
  role: string;
  message: string;
  ctaLabel: string;
}

export interface RewardMarkerOption {
  id: string;
  type: 'pinkSlip' | 'cash' | 'uniquePerf' | 'uniqueVisual' | 'impoundPass' | 'outOfJail';
  title: string;
  detail: string;
  cashAmount?: number;
}

export interface RapSheetStats {
  totalBounty: number;
  highestSingleBounty: number;
  totalCostToState: number;
  totalInfractions: number;
  pursuitsEvaded: number;
  timesBusted: number;
  copsDisabled: number;
  roadblocksDodged: number;
  spikeStripsEvaded: number;
  pursuitBreakersUsed?: number;
  longestPursuitSec: number;
  racesWon: number;
  racesEntered: number;
  topSpeedMph: number;
}

export type SafehouseId =
  | 'rosewood_garage'
  | 'downtown_vault'
  | 'camden_docks'
  | 'coastal_overlook';

export interface SavedLocationSnapshot {
  x: number;
  z: number;
  heading: number;
  districtName: string;
  shelterName: string;
  savedAt: number;
}

export interface OpeningMissionProgress {
  active: boolean;
  speedRunDone: boolean;
  stuntDone: boolean;
  waypointDone: boolean;
  waypointLabel: string;
  waypointX: number;
  waypointZ: number;
}

export interface CareerState {
  started: boolean;
  prologueDone: boolean;
  storyIntroSeen?: boolean;
  driverCallsign: string;
  homeSafehouseId: SafehouseId;
  unlockedSafehouses?: SafehouseId[];
  lastSavedPos?: SavedLocationSnapshot;
  savedTimeOfDay?: number;
  difficulty: DifficultyMode;
  promoSeen?: boolean;
  openingMissionDone: boolean;
  storyChapter: StoryChapterId;
  cash: number;
  rep: number;
  bounty: number;
  currentTargetRank: number; // 15 down to 1, 0 = defeated Razor / completed
  finalEscapeActive: boolean;
  finalEscapeDone: boolean;
  ownedCars: OwnedCar[];
  activeCarId: string;
  completedEventIds: string[];
  completedMilestoneIds: string[];
  discoveredShortcuts: string[];
  speedTrapsCleared: string[];
  driftZonesCleared: string[];
  billboardsSmashed?: string[];
  bestDriftScore: number;
  stuntJumpsCompleted: number;
  topSpeedKmh: number;
  defeatedRanks: number[];
  completedChallengeIds: string[];
  getOutOfJailPasses: number;
  uniquePerfTokens: number;
  rapSheet: RapSheetStats;
}

export type PursuitStage = 'none' | 'pursuit' | 'evade' | 'cooldown';

export interface ActivePursuitHud {
  stage: PursuitStage;
  heatLevel: number;
  heatProgress: number; // 0..1 to next level
  bounty: number;
  costToState: number;
  durationSec: number;
  activeCops: number;
  copsDisabled: number;
  roadblocksPassed: number;
  spikeStripsEvaded: number;
  infractions: number;
  evadeProgress: number; // 0..1 (1 = busted if negative, 1 = escaped if positive)
  bustedProgress: number; // 0..1
  cooldownProgress: number; // 0..1
  inHidingSpot: boolean;
  helicopterActive: boolean;
  radioMessage: string;
  tirePuncturedSec: number;
}

export interface ActiveRaceHud {
  eventId: string;
  eventName: string;
  type: RaceEventType;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  elapsedSec: number;
  timeRemainingSec: number;
  speedtrapTotalMph: number;
  bestSpeedtrapRivalMph: number;
  dragShiftZone: 'low' | 'good' | 'perfect' | 'overrev';
  dragShiftFeedback: string;
  dragLightStage?: 0 | 1 | 2 | 3; // 3-light drag launch tree (0=staged, 1=amber1, 2=amber2, 3=green)
  dragBlowoutRisk?: number; // 0..1 over-rev engine blowout risk
  driftBankedScore?: number;
  driftTargetScore?: number;
  driftRivalScore?: number;
  driftWallResetFlash?: number; // 0..1 flash when wall impact wipes unbanked combo
  sectorIndex?: number;
  sectorTotal?: number;
  sectorDeltaSec?: number | null; // negative = ahead of gold (emerald), positive = behind (crimson)
  targetGoldTimeSec?: number;
  duelGapM?: number; // positive = player ahead of rival in meters, negative = behind
  enduranceProgressPct?: number; // 0..100 marathon completion
  eliminatedCount: number;
  isPrologueSabotage: boolean;
  sabotageTriggered: boolean;
  sabotageStage?: 0 | 1 | 2 | 3;
  sabotageWarning?: string | null;
  sabotageEngineTemp?: number;
  isChallenge: boolean;
  challengeObjectiveText: string;
  challengeProgressText: string;
  isFinalEscape: boolean;
  distanceToGoalM: number;
  bossSeriesLeg?: number;
  bossSeriesTotal?: number;
  bossRivalRank?: number;
  bossRivalName?: string;
  bountyTarget?: number;
  bountyCurrent?: number;
  takedownsDone?: number;
  takedownsTarget?: number;
  pursuitEventPhase?: 'objective' | 'evade';
  dispatchPrecinctName?: string;
  wrongWay?: boolean;
  nearestGapM?: number;
  nearestRivalName?: string;
  nearestRivalIsBoss?: boolean;
  barrierDeflectFlash?: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  heading: number;
  kind:
    | 'player'
    | 'racer'
    | 'rival'
    | 'cop'
    | 'rhino'
    | 'heli'
    | 'event'
    | 'safehouse'
    | 'breaker'
    | 'hide'
    | 'checkpoint'
    | 'bridge'
    | 'accident'
    | 'gps'
    | 'train'
    | 'station'
    | 'speedtrap'
    | 'driftzone'
    | 'ramp'
    | 'billboard'
    | 'gas'
    | 'police_station';
  label?: string;
  rank?: number;
  color?: string;
  isBoss?: boolean;
  gapM?: number;
}

export type RivalActivityKind =
  | 'garage_tuning'
  | 'dock_drifting'
  | 'highway_nitrous'
  | 'heat_evasion'
  | 'basement_meet'
  | 'alley_run';

export interface RivalStandoffHud {
  active: boolean;
  rivalRank: number;
  rivalName: string;
  rivalAlias: string;
  carLabel: string;
  territory: string;
  quote: string;
  stakesLabel?: string;
  eventName?: string;
  eventTypeLabel?: string;
  isBossShowdown?: boolean;
  seriesLeg?: number;
  seriesTotal?: number;
  seriesRewardLabel?: string;
  shotIndex?: 1 | 2 | 3;
  countdownText: string;
  progress: number; // 0..1
}

export type CinematicCutKind =
  | 'police_spot'
  | 'roadblock'
  | 'breaker'
  | 'jump'
  | 'nearmiss'
  | 'billboard'
  | 'takedown';

export interface CinematicCutHud {
  active: boolean;
  kind: CinematicCutKind;
  label: string;
  subtitle?: string;
  letterbox: boolean;
}

export type CameraMode =
  | 'chase'
  | 'close'
  | 'hood'
  | 'bumper'
  | 'wheel'
  | 'cinematic'
  | 'far'
  | 'drift';

export type WeatherMode = 'auto' | 'day' | 'night' | 'rain';
export type ActiveWeatherPhase = 'day' | 'sunset' | 'night';

export interface WeatherHudState {
  mode: WeatherMode;
  phase: ActiveWeatherPhase;
  isRaining: boolean;
  rainIntensity: number; // 0..1
  timeOfDay: number; // 0..24 hours
  clockText: string; // e.g. '15:20'
}

export interface ShelterHudState {
  id: string;
  name: string;
  district: string;
  kind: 'safehouse' | 'shed';
  nearby: boolean;
  inside: boolean;
  sheltered: boolean;
  lockedByPursuit: boolean;
  shutterClosed: number; // 0 = open, 1 = closed
  promptText: string;
  subText: string;
}

export interface HudSnapshot {
  speedMph: number;
  speedKmh: number;
  radarProximity: number; // 0 = clear, 0..1 = police closeness
  rpm: number; // 1000..8500
  gear: number; // 1..6 (0 = R)
  shiftFlash: number; // 0..1 visual pulse when a gear shift engages
  isShifting: boolean; // brief clutch cutout during gear change
  airflowIntensity: number; // 0..1 high-speed aerodynamic wind rush
  aeroForceKn: number; // aerodynamic downforce/drag load in kN
  nitrous: number; // 0..1
  nitrousActive: boolean;
  speedbreaker: number; // 0..1
  speedbreakerActive: boolean;
  timeScale?: number; // 0.25..1.0 live time-dilation factor
  drifting: boolean;
  driftScore: number;
  driftMultiplier: number;
  driftAngleDeg?: number;
  stuntChainTags?: string[];
  stuntChainTimer?: number;
  stuntChainMaxTimer?: number;
  wallCancelFlash?: number;
  airTimeSec: number;
  airDistanceM?: number;
  billboardsSmashedCount?: number;
  billboardsTotalCount?: number;
  nitrousCapacityBonusPct?: number;
  stuntCallout: string | null;
  stuntCalloutPoints: number;
  totalStuntScore: number;
  activeDriftZoneLabel?: string | null;
  activeDriftZoneScore?: number;
  activeDriftZoneTarget?: number;
  difficulty?: DifficultyMode;
  onShoulder: boolean;
  district: DistrictId;
  districtName: string;
  currentZoneLabel: string;
  areaName: string;
  streetName?: string;
  inTunnel: boolean;
  nearbySignal: 'red' | 'yellow' | 'green' | null;
  cameraMode: CameraMode;
  freeLookActive: boolean;
  freeLookLocked: boolean;
  weather: WeatherHudState;
  shelterState?: ShelterHudState | null;
  nearbyPrompt: {
    type: 'event' | 'safehouse' | 'shop' | 'bridge' | 'rival';
    id: string;
    title: string;
    subtitle: string;
    rivalRank?: number;
  } | null;
  standoff?: RivalStandoffHud | null;
  cinematicCut?: CinematicCutHud | null;
  pursuit: ActivePursuitHud;
  race: ActiveRaceHud | null;
  minimap: MinimapEntity[];
  playerX: number;
  playerZ: number;
  playerHeading: number;
  gpsTarget: { x: number; z: number; label: string } | null;
  activeRoutePoints: Array<{ x: number; z: number }>;
  bannerText: string | null;
  bannerTone: 'amber' | 'red' | 'cyan' | 'emerald';
  nowPlaying?: NowPlayingTrack | null;
}

export interface RaceFinishResult {
  won: boolean;
  eventId: string;
  eventName: string;
  eventType: RaceEventType;
  position: number;
  totalRacers: number;
  elapsedSec: number;
  topSpeedMph?: number;
  cashEarned: number;
  bountyEarned: number;
  speedtrapScore?: number;
  driftScore?: number;
  goldTimeSec?: number;
  duelGapM?: number;
  isBossEvent?: boolean;
  bossRank?: number;
  seriesLeg?: number;
  seriesTotal?: number;
  isPrologueRazor?: boolean;
  isChallenge?: boolean;
  challengeId?: string;
  isFinalEscape?: boolean;
  reason?: string;
}

export interface PostRaceRevealContext {
  result: RaceFinishResult;
  previousCompletedEventIds: string[];
  previousBounty: number;
  previousMilestonesDone: number;
  previousQualifyingDone: number;
  previousCanChallenge: boolean;
  targetRank: number;
}

export interface PursuitEndResult {
  escaped: boolean;
  bountyEarned: number;
  costToState: number;
  durationSec: number;
  copsDisabled: number;
  roadblocksPassed: number;
  spikeStripsEvaded: number;
  breakersTriggered?: number;
  infractions: number;
  finePaid: number;
  strikeAdded: boolean;
  usedPass: boolean;
  milestonesCompleted: string[];
}

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { SoundEngine } from './audio';
import { getDifficultyConfig } from './career';
import { PostFxPipeline, buildDuskCityEnvironment } from './postFx';
import {
  buildCommercialTrafficRig,
  buildPoliceHelicopter,
  buildVehicleMesh,
  disposeCarRig,
  type BuiltCarRig,
} from './carBuilder';
import { CutsceneDirector, type Act2CutsceneStage } from './cutsceneDirector';
import {
  BLACKLIST_RIVALS,
  BROKEN_BRIDGE_POS,
  CAR_SPECS,
  CHALLENGE_SERIES,
  getCarSpec,
  getComputedCarStats,
  RACE_EVENTS,
  SAFEHOUSE_POS,
} from './data';
import { getRivalIntel } from './blacklistIntel';
import type {
  ActivePursuitHud,
  ActiveRaceHud,
  ActiveWeatherPhase,
  CameraMode,
  CarSpec,
  CarUpgrades,
  CarVisuals,
  ChallengeMission,
  CinematicCutHud,
  CinematicCutKind,
  DifficultyMode,
  GarageCameraAngle,
  GarageFeedbackCue,
  HudSnapshot,
  MinimapEntity,
  MusicMood,
  NowPlayingTrack,
  OwnedCar,
  PursuitEndResult,
  PursuitStage,
  RaceEvent,
  RaceFinishResult,
  RivalStandoffHud,
  SafehouseId,
  ShelterHudState,
  WeatherHudState,
  WeatherMode,
} from './types';
import {
  ADJACENCY,
  computeExactRoadRoute,
  EDGE_POLYLINES,
  getBiomeAt,
  getBiomeDisplayName,
  getEscapeBridgeProgress,
  getNearestRoadNode,
  getOutgoingHeadingFromNode,
  getRoadEdgeHalfWidth,
  getStreetNameForEdge,
  NODE_BY_ID,
  projectOntoRoadNetwork,
  ROAD_HALF_WIDTH,
  ROCKPORT_NODES,
  type BiomeId,
  type RoadEdgePolyline,
} from './rockportGraph';
import {
  projectOntoCustomTrack,
  type CustomMapTrack,
} from './customMapParser';
import {
  getAsphaltTexture,
  getCurbStripeTexture,
} from './textures';
import {
  buildRockportWorld,
  constrainToRoadCorridor as constrainToFairhavenCorridor,
  getDistrictAt,
  getRockportGroundHeight,
  type RockportWorld,
  type ShelterBayCollider,
} from './world';
import { RAILWAY_STATION_POS } from './railwaySystem';
import {
  FAIRHAVEN_POLICE_STATIONS,
  getNearestPoliceStation,
  getPoliceStationById,
} from './policeStations';

// Module-level reusable math helpers (zero GC inside animation loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3C = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _camHeadingQuat = new THREE.Quaternion();
const _camOffset = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _colorTmp = new THREE.Color();
const ROUTE_CHEVRON_COUNT = 52;

// Pre-allocated atmosphere color palette (zero GC per frame)
const _skyZenith = new THREE.Color();
const _skyHorizon = new THREE.Color();
const _sunCol = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGnd = new THREE.Color();
const _fogCol = new THREE.Color();
const _waterCol = new THREE.Color();

const _dayZenith = new THREE.Color(0x1e64c8);
const _dayHorizon = new THREE.Color(0x9bd3f7);
const _sunsetZenith = new THREE.Color(0x281954);
const _sunsetHorizon = new THREE.Color(0xf47a4c);
const _nightZenith = new THREE.Color(0x040817);
const _nightHorizon = new THREE.Color(0x111e3d);
const _rainZenith = new THREE.Color(0x182230);
const _rainHorizon = new THREE.Color(0x3a4a5e);
const _rainNightZenith = new THREE.Color(0x050912);
const _rainNightHorizon = new THREE.Color(0x121d2d);

const _sunDayCol = new THREE.Color(0xfff6e5);
const _sunSunsetCol = new THREE.Color(0xff9458);
const _moonCol = new THREE.Color(0x88b4f8);
const _rainLightCol = new THREE.Color(0x9fb5ce);

const _hemiDaySky = new THREE.Color(0x9ad1ff);
const _hemiSunsetSky = new THREE.Color(0xd291d8);
const _hemiNightSky = new THREE.Color(0x2a4578);
const _hemiRainSky = new THREE.Color(0x5d728a);
const _hemiDayGnd = new THREE.Color(0x3b4452);
const _hemiSunsetGnd = new THREE.Color(0x241936);
const _hemiNightGnd = new THREE.Color(0x0a101d);

const _waterDayCol = new THREE.Color(0x1f7db5);
const _waterSunsetCol = new THREE.Color(0x2c4a73);
const _waterNightCol = new THREE.Color(0x081629);
const _waterRainCol = new THREE.Color(0x1b3042);

// Pre-allocated shelter indicator colors (zero GC per frame)
const _shelterEmerald = new THREE.Color(0x10b981);
const _shelterBrightEmerald = new THREE.Color(0x34d399);
const _shelterCrimson = new THREE.Color(0xe62e2d);
const _shelterCyan = new THREE.Color(0x06b6d4);
const _shelterAmber = new THREE.Color(0xf59e0b);
const _shedSpotOn = new THREE.Color(0xfde68a);
const _shedSpotDim = new THREE.Color(0x1c212b);

interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitrous: boolean;
  speedbreaker: boolean;
}

interface AiRacer {
  id: string;
  name: string;
  rig: BuiltCarRig;
  x: number;
  z: number;
  heading: number;
  speed: number; // m/s
  maxSpeed: number;
  accel: number;
  waypointIdx: number;
  lap: number;
  finished: boolean;
  eliminated: boolean;
  speedtrapTotal: number;
  driftScore: number;
  laneOffset: number;
  paintColor: string;
  isBoss: boolean;
  bossRank?: number;
  gapM?: number;
}

interface ActiveRaceBarrierCollider {
  x: number;
  z: number;
  nx: number; // unit normal pointing back into the active race road
  nz: number;
  tx: number; // unit tangent along the barrier wall
  tz: number;
  halfWidth: number;
  routeDirX: number; // active race outgoing forward unit direction (auto-turn guide)
  routeDirZ: number;
}

interface PoliceUnit {
  id: string;
  kind: 'civic' | 'state' | 'corvette' | 'cross' | 'rhino';
  rig: BuiltCarRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
  maxSpeed: number;
  laneOffset: number;
  patrolTargetX: number;
  patrolTargetZ: number;
  patrolTimer: number;
  disabled: boolean;
  disableTimer: number;
  hitCooldown: number;
}

interface RoadblockCruiserBox {
  localX: number;
  halfX: number;
  halfZ: number;
  hitCooldown: number;
}

interface RoadblockEntity {
  id: string;
  x: number;
  z: number;
  heading: number;
  dirX: number;
  dirZ: number;
  roadHalfW: number;
  flankSide: 1 | -1;
  flankGapMinX: number;
  flankGapMaxX: number;
  hasSpikes: boolean;
  hazardMinX: number;
  hazardMaxX: number;
  hazardHalfZ: number;
  cruisers: RoadblockCruiserBox[];
  prevPlayerAlong: number | null;
  passed: boolean;
  hitSpikes: boolean;
  hitCruiser: boolean;
  barricadeSmashed: boolean;
  group: THREE.Group;
  barricadeMesh?: THREE.Mesh;
}

interface TrafficCar {
  rig: BuiltCarRig;
  edge: RoadEdgePolyline;
  reversed: boolean;
  segIdx: number;
  segT: number;
  laneOffset: number;
  speed: number;
  x: number;
  z: number;
  heading: number;
  nearMissCooldown: number;
  spinoutTimer: number;
}

interface AccidentScene {
  id: string;
  x: number;
  z: number;
  heading: number;
  group: THREE.Group;
  copRig: BuiltCarRig;
  hazardMat: THREE.MeshBasicMaterial;
  flareMat: THREE.MeshBasicMaterial;
  smokeTimer: number;
  dodgeCooldown: number;
  hitCooldown: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface RoamingRival {
  rank: number;
  name: string;
  alias: string;
  carLabel: string;
  territory: string;
  rig: BuiltCarRig;
  badgeSprite: THREE.Sprite;
  badgeTexture: THREE.CanvasTexture;
  route: Array<{ x: number; z: number }>;
  segIdx: number;
  segT: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRaceFinish: (result: RaceFinishResult) => void;
  onPursuitEnd: (result: PursuitEndResult) => void;
  onInteractPrompt: (prompt: NonNullable<HudSnapshot['nearbyPrompt']>) => void;
  onSpeedCameraHit: (speedMph: number) => void;
  onOpenPause: () => void;
  onShortcutDiscovered?: (edgeId: string, streetName: string) => void;
  onRepEarned?: (repDelta: number, reason: string) => void;
  onSpeedTrapHit?: (trap: {
    id: string;
    name: string;
    speedMph: number;
    targetMph: number;
    beaten: boolean;
    cashReward: number;
    bountyReward: number;
  }) => void;
  onDriftZoneCleared?: (zone: {
    id: string;
    name: string;
    score: number;
    targetScore: number;
    cashReward: number;
    bountyReward: number;
  }) => void;
  onStuntJumpLanded?: (jumpDistM: number, points: number, airTimeSec?: number, cleanLanding?: boolean) => void;
  onStuntChainBanked?: (chain: {
    points: number;
    multiplier: number;
    tags: string[];
    cashReward: number;
    bountyReward: number;
    repReward: number;
  }) => void;
  onBillboardSmashed?: (bb: {
    id: string;
    label: string;
    cashReward: number;
    bountyReward: number;
    repReward: number;
  }) => void;
  onShelterAutoSave?: (info: {
    kind: 'safehouse' | 'shed';
    id: string;
    safehouseId?: SafehouseId;
    name: string;
    districtName: string;
    x: number;
    z: number;
    heading: number;
    timeOfDay: number;
  }) => void;
}

export type EngineViewMode =
  | 'title'
  | 'playing'
  | 'garage'
  | 'paused'
  | 'prologue'
  | 'cutscene'
  | 'showroom'
  | 'promo'
  | 'victoryShowcase'
  | 'pinkSlipHandover';
export type { Act2CutsceneStage };

const RADIO_LINES = [
  'Dispatch: All units, suspect vehicle spotted exceeding speed limit in Rockport City.',
  'Unit 4: Visual on suspect near Downtown Rockport! Requesting rolling roadblocks ahead.',
  'Dispatch: Heat elevated — deploying Rockport State Pursuit cruisers and Heavy Rhino SUVs.',
  'Sgt. Cross: Box that racer in! Deploy spike strips across the next Rockport arterial!',
  'Air-1 Helicopter: Overhead visual locked on suspect over Rockport Bay. Tracking live.',
  'Dispatch: Federal Corvette interceptors cleared for high-speed Rockport pursuit!',
];

export class MostWantedEngine {
  private container: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private envMapTex: THREE.Texture | null = null;
  private postFx: PostFxPipeline | null = null;
  private postFxEnabled = false;
  private world: RockportWorld;
  public sound: SoundEngine;
  private callbacks: EngineCallbacks;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private hudThrottle = 0;

  private viewMode: EngineViewMode = 'title';
  private difficulty: DifficultyMode = 'cruiser';
  private promoShotIndex = 0;
  private promoClock = 0;
  private activeDriftZoneId: string | null = null;
  private activeDriftZoneLabel: string | null = null;
  private activeDriftZoneScore = 0;
  private activeDriftZoneTarget = 0;
  private activeDriftZoneCleared = false;
  private cameraMode: CameraMode = 'chase';
  private camCornerYaw = 0;
  private camLateralLead = 0;
  private camTrailHeading = getOutgoingHeadingFromNode('rw_safehouse');
  private camTrailQuat = new THREE.Quaternion().setFromAxisAngle(
    _upAxis,
    getOutgoingHeadingFromNode('rw_safehouse') + Math.PI,
  );
  private camTrailQuatInit = false;
  private camRollRad = 0;
  private camVibClock = 0;
  private titleOrbitAngle = 0.6;
  private garageOrbitAngle = 0.85;
  private cinematicAngle = 0;

  // 360° Free-Look Orbit Camera state (mouse drag / right-drag / scroll zoom / Q·E / HUD toggle)
  private freeLookLocked = false;
  private freeLookYaw = getOutgoingHeadingFromNode('rw_safehouse') + Math.PI;
  private freeLookPitch = 0.28;
  private freeLookDist = 6.8;
  private freeLookDragging = false;
  private freeLookPendingDrag = false;
  private freeLookPointerId: number | null = null;
  private freeLookLastX = 0;
  private freeLookLastY = 0;
  private freeLookBlend = 0;
  private freeLookHoldTimer = 0;
  private orbitKeyLeft = false;
  private orbitKeyRight = false;

  // Player vehicle state
  private activeCar: OwnedCar;
  private playerRig!: BuiltCarRig;
  private px = SAFEHOUSE_POS.x;
  private py = 0;
  private pz = SAFEHOUSE_POS.z;
  private pVy = 0;
  private pHeading = getOutgoingHeadingFromNode('rw_safehouse');
  private pSpeed = 0; // m/s (1 m/s ≈ 2.237 mph)
  private pSteerInput = 0;
  private pSteerVisual = 0;
  private pDriftSlip = 0;
  private pDriftSide = 0;
  private pPrevSteerSign = 0;
  private pSteerSnapTimer = 0;
  private pAirPitch = 0;
  private pAirRoll = 0;
  private pChassisPitch = 0;
  private pChassisRoll = 0;
  private pChassisHeave = 0;
  private pChassisHeaveVel = 0;
  private pSmokeTimer = 0;
  private pNitrous = 1.0;
  private pNitrousCapMult = 1.0;
  private pBillboardsSmashedCount = 0;
  private pSpeedbreaker = 1.0;
  private pGear = 1;
  private pRpm = 1150;
  private pShiftTimer = 0;
  private pShiftCooldown = 0;
  private pShiftFlash = 0;
  private pShiftPitchKick = 0;
  private pShiftCamKick = 0;
  private pAirflowIntensity = 0;
  private pAeroForceKn = 0;
  private pTirePunctureSec = 0;
  private pMaxSpeedMs = 68;
  private pAccelMs2 = 16;
  private pHandlingFactor = 1.0;
  private pDriftScore = 0;
  private pDriftMultiplier = 1.0;
  private pDriftComboTimer = 0;
  private readonly pStuntChainMaxTimer = 4.0;
  private pStuntChainTags: string[] = [];
  private pCurrentDriftRegistered = false;
  private pWallCancelFlash = 0;
  private pTotalStuntScore = 0;
  private pStuntCallout: string | null = null;
  private pStuntCalloutPoints = 0;
  private pStuntCalloutTimer = 0;

  // Game feel
  private hitstopSec = 0;
  private shakeIntensity = 0;
  private bannerText: string | null = null;
  private bannerTone: HudSnapshot['bannerTone'] = 'amber';
  private bannerTimer = 0;

  // Dynamic exponential spring-damped camera physics
  private camPos = new THREE.Vector3(SAFEHOUSE_POS.x - 6.2, 2.35, SAFEHOUSE_POS.z - 6.2);
  private camVel = new THREE.Vector3(0, 0, 0);
  private camLook = new THREE.Vector3(SAFEHOUSE_POS.x, 1.1, SAFEHOUSE_POS.z);
  private currentFov = 60;

  // Input state
  private keys: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    handbrake: false,
    nitrous: false,
    speedbreaker: false,
  };

  // Race / Event state
  private currentRace: RaceEvent | null = null;
  private currentChallenge: ChallengeMission | null = null;
  private isFinalEscape = false;
  private raceElapsed = 0;
  private racePeakSpeedMph = 0;
  private raceLap = 1;
  private raceWpIdx = 1;
  private raceTimeRemaining = 0;
  private raceSpeedtrapTotal = 0;
  private raceDriftBanked = 0;
  private raceDriftWallResetFlash = 0;
  private raceSectorIndex = 1;
  private raceSectorDeltaSec: number | null = null;
  private raceDragBlowoutRisk = 0;
  private raceDuelGapM = 0;
  private dragShiftFeedback = '';
  private dragShiftFeedbackTimer = 0;
  private sabotageTriggered = false;
  private sabotageStage: 0 | 1 | 2 | 3 = 0;
  private sabotageTimer = 0;
  private sabotageStalledSec = 0;
  private sabotageWarning: string | null = null;
  private aiRacers: AiRacer[] = [];
  private checkpointGateMesh: THREE.Group;
  private nextChevronWallMesh: THREE.Group;
  private secondChevronWallMesh: THREE.Group;
  private raceSideBarriers: THREE.Group[] = [];
  private activeRaceBarriers: ActiveRaceBarrierCollider[] = [];
  private raceBarrierDissolve = 0; // 1 -> 0 smooth fade-out after race finishes/exits
  private raceBarrierDeflectCooldown = 0;
  private raceBarrierDeflectFlash = 0;
  private raceWrongWay = false;
  private raceWrongWayTimer = 0;
  private raceNearestGapM: number | undefined = undefined;
  private raceNearestRivalName: string | undefined = undefined;
  private raceNearestRivalIsBoss = false;
  private sideBarrierTexture: THREE.CanvasTexture;
  private nodeEdgesMap: Map<string, RoadEdgePolyline[]> = new Map();
  private routeGuideMesh: THREE.InstancedMesh;
  private chevronTexture: THREE.CanvasTexture;
  private headlightGlowMesh: THREE.Mesh;
  private garageTurntable: THREE.Group;
  private garageRingMat!: THREE.MeshBasicMaterial;
  private garageKeyLight!: THREE.PointLight;
  private garageCameraAngle: GarageCameraAngle = 'orbit';
  private garageAutoRotate = true;
  private garageManualOrbit = false;
  private garageTargetOrbitAngle = 0.85;
  private garagePitchOffset = 0;
  private garageCurrentDist = 5.05;
  private garageCurrentCamY = 1.46;
  private garageLookOffset = new THREE.Vector3(0, -0.12, 0);
  private garageBodyPulse = 0;
  private garageAeroPulse = 0;
  private garageWheelShowcase = 0;
  private garagePerfRev = 0;
  private garageUnderglowPulse = 0;
  private garageCarDrop = 0;
  private garageRingAccentColor = new THREE.Color(0x00f0ff);
  private garageBaseRingColor = new THREE.Color(0x00f0ff);
  private garageWheelAngle = 0;
  private garageHeroPanTimer = 0;
  private garageBossZoomTimer = 0;
  private isPreviewingVehicle = false;
  // Obstruction-free enclosed studio stage coordinate for Title, Garage, Blacklist Showcase & Pink-Slip Handover
  private readonly studioStageX = 0;
  private readonly studioStageY = -220;
  private readonly studioStageZ = 0;

  private isStudioShowcaseMode(): boolean {
    return (
      this.viewMode === 'garage' ||
      this.viewMode === 'title' ||
      this.viewMode === 'pinkSlipHandover' ||
      (this.viewMode === 'promo' && this.promoShotIndex === 4)
    );
  }

  // Post-Race 0.3x Finish-Line Slow-Mo -> 45° Power-Slide Hero Pose -> Commercial Showcase Orbit
  private victoryClock = 0;
  private victoryWon = true;
  private victoryOrbitAngle = 0;
  private victorySimScale = 0.3;
  private victoryCruiseSpeed = 30;
  private victoryBackfireCooldown = 0;
  private victoryPoseBaseHeading = 0;
  private victoryIdleSmokeCooldown = 0;

  // Pink-Slip Boss Win Garage Handover Spotlight Cutscene
  private handoverClock = 0;
  private handoverFleetRig: BuiltCarRig | null = null;
  private handoverBaseX = 0;
  private handoverBaseY = 0;
  private handoverBaseZ = 0;
  private handoverBaseHeading = 0;
  private gpsTarget: { x: number; z: number; label: string } | null = null;
  private cachedRoutePoints: Array<{ x: number; z: number }> = [];
  private lastRouteX = Infinity;
  private lastRouteZ = Infinity;
  private customTrack: CustomMapTrack | null = null;
  private customTrackGroup: THREE.Group | null = null;

  // Police Pursuit state
  private pursuitStage: PursuitStage = 'none';
  private heatLevel = 1;
  private heatProgress = 0;
  private pursuitBounty = 0;
  private pursuitCost = 0;
  private pursuitDuration = 0;
  private copsDisabled = 0;
  private roadblocksPassed = 0;
  private spikeStripsEvaded = 0;
  private pursuitBreakersTriggered = 0;
  private infractions = 0;
  private evadeProgress = 0;
  private bustedProgress = 0;
  private cooldownProgress = 0;
  private inHidingSpot = false;
  private isShelteredInside = false;
  private activeShelterKind: 'safehouse' | 'shed' | null = null;
  private activeShelterId: string | null = null;
  private savedShelterVisitId: string | null = null;
  private currentShelterState: ShelterHudState | null = null;
  private radioMessage = '';
  private radioTimer = 0;
  private policeUnits: PoliceUnit[] = [];
  private roadblocks: RoadblockEntity[] = [];
  private roadblockSpawnTimer = 14;
  private lastKnownX = 0;
  private lastKnownZ = 0;
  private helicopter: ReturnType<typeof buildPoliceHelicopter>;
  private heliActive = false;
  private stationDispatchCooldown = 0;
  private racePursuitPhase: 'objective' | 'evade' = 'objective';
  private activeDispatchPrecinctName = '';

  // Civilian traffic, roaming Rockport PD Patrols, Roaming Blacklist Rivals & Live Road Accident Scenes
  private traffic: TrafficCar[] = [];
  private patrolCops: TrafficCar[] = [];
  private roamingRivals: RoamingRival[] = [];
  private defeatedBlacklistRanks: number[] = [];
  private targetBlacklistRank = 15;
  private activeBossSeriesLeg?: number;
  private activeBossSeriesTotal?: number;
  private standoffTimer = 0;
  private standoffDuration = 5.2;
  private standoffLastBeepSec = 4;
  private standoffRival: {
    rank: number;
    name: string;
    alias: string;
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
  } | null = null;
  // AAA Smooth Time-Dilation & Context-Sensitive Cinematic Camera Director
  private timeScale = 1.0;
  private directorCut: {
    kind: CinematicCutKind;
    timer: number;
    duration: number;
    targetTimeScale: number;
    focusX: number;
    focusY: number;
    focusZ: number;
    focusHeading: number;
    label: string;
    subtitle?: string;
    orbitAngle: number;
    tiltRad: number;
    letterbox: boolean;
  } | null = null;
  private directorCutCooldown = 0;
  private directorNearMissTilt = 0;
  private prologueBeat = 0;
  private prologueBeatClock = 0;
  private prologueRevPulse = 0;
  private director!: CutsceneDirector;
  private cutsceneCamTarget = new THREE.Vector3();
  private cutsceneCamLook = new THREE.Vector3();
  private cutsceneCamFov = 48;
  private accidents: AccidentScene[] = [];
  private nearMissStreak = 0;
  private nearMissStreakTimer = 0;

  // Dynamic Biome Atmosphere, Tunnels & Traffic Signals
  private currentBiome: BiomeId = 'rosewood';
  private biomeColorCurrent = new THREE.Color(0x3b1b47);
  private inTunnel = false;
  private nearbySignal: 'red' | 'yellow' | 'green' | null = null;
  private signalByNodeId: Map<string, RockportWorld['trafficSignals'][number]> = new Map();

  // Pooled particle system (sparks + explosion debris)
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private readonly maxParticles = 96;

  // Volumetric soft-billboard tire smoke pool (emits from both rear tire contact patches)
  private tireSmokeTex!: THREE.CanvasTexture;
  private readonly maxTireSmoke = 72;
  private tireSmokePuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    startScale: number;
    endScale: number;
    baseOpacity: number;
  }> = [];

  // Pooled twin glowing rubber skidmark ribbons laid onto Fairhaven asphalt during drifts
  private skidMesh!: THREE.InstancedMesh;
  private skidMat!: THREE.MeshBasicMaterial;
  private readonly maxSkidMarks = 320;
  private skidHead = 0;
  private skidDistAcc = 0;
  private readonly skidDummy = new THREE.Object3D();
  private readonly skidColor = new THREE.Color();

  // Pooled 3D High-Speed Aerodynamic Airflow / Wind Streaks ("Speed Air Force")
  private airflowMesh: THREE.InstancedMesh;
  private airflowMat: THREE.MeshBasicMaterial;
  private readonly maxAirflowStreaks = 48;
  private airflowOffsets: Array<{
    lateral: number;
    height: number;
    phase: number;
    speedMul: number;
    wingtip: boolean;
  }> = [];

  // Key lights, real-time police red/blue strobe PointLight pool & tunnel lighting transition
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private tunnelFillLight: THREE.PointLight;
  private policeStrobePool: Array<{
    red: THREE.PointLight;
    blue: THREE.PointLight;
  }> = [];
  private nitroGlowLight: THREE.PointLight;
  private tunnelFactor = 0;

  // Dynamic Day / Night / Rain Weather Cycle & Shortcut Tracking
  private weatherMode: WeatherMode = 'auto';
  private timeOfDay = 18.45; // 0..24h (starts in iconic Rockport golden-dusk twilight with glowing city lights & wet reflections)
  private targetTimeOfDay: number | null = null;
  private nightCityGlow = 0;
  private sunArcDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
  private autoRainClock = 0;
  private rainIntensity = 0; // smoothly damped 0..1
  private weatherElapsed = 0;
  private activeShortcutId: string | null = null;
  private inBasement = false;
  private activeZoneEdgeId: string | null = null;
  private airTimeSec = 0;
  private airStartX = 0;
  private airStartZ = 0;
  private onRampPitch = 0;
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private rainVelocities!: Float32Array;
  private rainMat!: THREE.LineBasicMaterial;
  private readonly rainCount = 640;

  constructor(container: HTMLDivElement, initialCar: OwnedCar, callbacks: EngineCallbacks) {
    this.container = container;
    this.activeCar = initialCar;
    this.callbacks = callbacks;
    this.sound = new SoundEngine();

    // Detect Software WebGL strictly from renderer string
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    container.appendChild(this.renderer.domElement);

    // WebGL context safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Retro 80s/90s OutRun Twilight Sunset Atmosphere tuned for crisp 10 x 10 km street-view clarity
    this.scene = new THREE.Scene();
    const horizonHex = 0x3b1b47;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, 0.00024);

    // Procedural Dusk-City Environment Map (sodium-orange horizon, deep-blue sky, street-lamp light boxes)
    this.envMapTex = buildDuskCityEnvironment(this.renderer);
    this.scene.environment = this.envMapTex;
    this.scene.environmentIntensity = 1.0;

    // Camera (near 0.6 for sharp depth precision across roads/curbs; far 6200m for distant mountain skyline)
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(
      64,
      initW / initH,
      0.6,
      6200,
    );

    // Post-processing FX: enabled on hardware GPU by default, with ?fx=1 / ?fx=0 URL overrides
    const fxParam = (() => {
      try {
        return new URLSearchParams(window.location.search).get('fx');
      } catch {
        return null;
      }
    })();
    this.postFxEnabled = fxParam === '1' ? true : fxParam === '0' ? false : !this.isSoftwareGl;
    if (this.postFxEnabled) {
      this.postFx = new PostFxPipeline(this.renderer, this.scene, this.camera, initW, initH);
    }

    // Rich Retro Twilight Hemisphere + Warm Sunset Key + Electric Cyan Rim Fill + Tunnel Interior Fill
    this.hemiLight = new THREE.HemisphereLight(0xb886e8, 0x1c1433, 1.18);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xff9b6a, 2.45);
    this.sunLight.position.set(95, 115, 75);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(this.isSoftwareGl ? 1024 : 2048, this.isSoftwareGl ? 1024 : 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 320;
    const sd = 85;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-85, 58, -95);
    this.scene.add(rimLight);

    this.tunnelFillLight = new THREE.PointLight(0xffb86c, 0, 52, 1.35);
    this.scene.add(this.tunnelFillLight);

    // Pooled real-time red & blue PointLight strobes mounted over the closest active Rockport PD cruisers
    for (let i = 0; i < 2; i++) {
      const red = new THREE.PointLight(0xff1e28, 0, 32, 1.55);
      const blue = new THREE.PointLight(0x1e88ff, 0, 32, 1.55);
      this.scene.add(red, blue);
      this.policeStrobePool.push({ red, blue });
    }

    // Dynamic electric-cyan plasma PointLight casting flickering Nitrous exhaust glow onto wet asphalt
    this.nitroGlowLight = new THREE.PointLight(0x22e8ff, 0, 24, 1.4);
    this.scene.add(this.nitroGlowLight);

    // Build Open-World Rockport City + Pooled 3D Weather Rain Streaks
    this.world = buildRockportWorld(this.maxAniso);
    this.scene.add(this.world.root);
    this.initRainSystem();

    // Build Street-Racing Scrolling Neon-Amber Chevron Texture + Side-Street Race Barrier Texture
    this.chevronTexture = this.createChevronTexture();
    this.sideBarrierTexture = this.createSideBarrierTexture();
    for (const edge of EDGE_POLYLINES) {
      if (edge.isEscapeBridge) continue;
      let aList = this.nodeEdgesMap.get(edge.from);
      if (!aList) {
        aList = [];
        this.nodeEdgesMap.set(edge.from, aList);
      }
      aList.push(edge);
      let bList = this.nodeEdgesMap.get(edge.to);
      if (!bList) {
        bList = [];
        this.nodeEdgesMap.set(edge.to, bList);
      }
      bList.push(edge);
    }

    // Build Player Vehicle + Forward Headlight Road Glow Cone + Garage Turntable Stage
    this.headlightGlowMesh = this.createHeadlightGlowMesh();
    this.scene.add(this.headlightGlowMesh);
    this.garageTurntable = this.createGarageTurntable();
    this.garageTurntable.visible = false;
    this.scene.add(this.garageTurntable);
    this.rebuildPlayerCar(initialCar);

    // Build Reusable Street-Racing Holographic Checkpoint Gate & Next-Corner Chevron Barrier
    this.checkpointGateMesh = this.createCheckpointGate();
    this.checkpointGateMesh.visible = false;
    this.scene.add(this.checkpointGateMesh);

    this.nextChevronWallMesh = this.createTurnChevronWall();
    this.nextChevronWallMesh.visible = false;
    this.scene.add(this.nextChevronWallMesh);

    this.secondChevronWallMesh = this.createTurnChevronWall();
    this.secondChevronWallMesh.visible = false;
    this.scene.add(this.secondChevronWallMesh);

    // Reusable pool of 28 diegetic NFS physical + holographic side-street race barriers (zero GC during races)
    for (let i = 0; i < 28; i++) {
      const barrier = this.createRaceSideBarrier();
      barrier.visible = false;
      this.scene.add(barrier);
      this.raceSideBarriers.push(barrier);
    }

    // Dynamic 3D On-Road Glowing Neon GPS / Racing Route Chevrons (1 draw call, zero GC)
    this.routeGuideMesh = this.createRouteGuideInstancedMesh();
    this.routeGuideMesh.visible = false;
    this.scene.add(this.routeGuideMesh);

    // Build Police Helicopter (hidden until Heat 4+)
    this.helicopter = buildPoliceHelicopter();
    this.helicopter.group.visible = false;
    this.scene.add(this.helicopter.group);

    // Index live 3D Traffic Signals by node ID for O(1) AI red-light stopping
    for (const sig of this.world.trafficSignals) {
      this.signalByNodeId.set(sig.nodeId, sig);
    }

    // Build Streaming Civilian Traffic, Free-Roam Police Patrols, Roaming Blacklist Rivals & Accident Scenes!
    this.spawnTraffic();
    this.spawnPatrolCops();
    this.spawnAccidents();
    this.rebuildRoamingRivals();

    // Build Pooled Instanced Particle System
    const pGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        color: new THREE.Color(0xd6d3d1),
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0.01, 0.01, 0.01);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Build Volumetric Soft-Billboard Drift Tire Smoke Pool
    this.tireSmokeTex = this.createVolumetricSmokeTexture();
    for (let i = 0; i < this.maxTireSmoke; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.tireSmokeTex,
        color: 0xe6ebf2,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      this.scene.add(sprite);
      this.tireSmokePuffs.push({
        sprite,
        mat,
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.6,
        endScale: 2.6,
        baseOpacity: 0.55,
      });
    }

    // Build Pooled Twin Rubber Skidmark Ribbons (zero-GC ring buffer on asphalt during drifts)
    const skidGeo = new THREE.PlaneGeometry(0.42, 1.38);
    skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, this.skidMat, this.maxSkidMarks);
    this.skidMesh.frustumCulled = false;
    this.skidDummy.position.set(0, -100, 0);
    this.skidDummy.scale.set(0.001, 0.001, 0.001);
    this.skidDummy.updateMatrix();
    this.skidColor.setHex(0x14161b);
    for (let i = 0; i < this.maxSkidMarks; i++) {
      this.skidMesh.setMatrixAt(i, this.skidDummy.matrix);
      this.skidMesh.setColorAt(i, this.skidColor);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    if (this.skidMesh.instanceColor) this.skidMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.skidMesh);

    // Build Pooled 3D Aerodynamic Speed Airflow Streaks (Slipstream & Wingtip Vortex Ribbons)
    const airGeo = new THREE.BoxGeometry(0.032, 0.024, 1.0);
    this.airflowMat = new THREE.MeshBasicMaterial({
      color: 0xd8f3ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.airflowMesh = new THREE.InstancedMesh(airGeo, this.airflowMat, this.maxAirflowStreaks);
    this.airflowMesh.frustumCulled = false;
    for (let i = 0; i < this.maxAirflowStreaks; i++) {
      const isWingtip = i < 12;
      const side = i % 2 === 0 ? 1 : -1;
      this.airflowOffsets.push({
        lateral: isWingtip
          ? side * (0.98 + (i % 4) * 0.08)
          : side * (1.25 + Math.random() * 5.2),
        height: isWingtip ? 0.65 + (i % 3) * 0.22 : 0.35 + Math.random() * 3.1,
        phase: Math.random(),
        speedMul: isWingtip ? 1.15 : 0.85 + Math.random() * 0.55,
        wingtip: isWingtip,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0.01, 0.01, 0.01);
      _dummy.updateMatrix();
      this.airflowMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.airflowMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.airflowMesh);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    const canvasEl = this.renderer.domElement;
    canvasEl.addEventListener('pointerdown', this.handleCanvasPointerDown);
    canvasEl.addEventListener('pointermove', this.handleCanvasPointerMove);
    canvasEl.addEventListener('pointerup', this.handleCanvasPointerUp);
    canvasEl.addEventListener('pointercancel', this.handleCanvasPointerUp);
    canvasEl.addEventListener('contextmenu', this.handleCanvasContextMenu);
    canvasEl.addEventListener('wheel', this.handleCanvasWheel, { passive: false });

    this.director = new CutsceneDirector(this.scene, {
      emitParticles: (x, y, z, count, color, speed, life) =>
        this.emitParticles(x, y, z, count, color, speed, life),
      sound: this.sound,
      maxAniso: this.maxAniso,
    });

    if (import.meta.env.DEV) {
      (window as unknown as { __mw?: MostWantedEngine }).__mw = this;
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private createChevronTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 128);

    // High-contrast dark-slate to neon-magenta translucent street-racing barrier backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255, 0, 127, 0.04)');
    grad.addColorStop(0.45, 'rgba(255, 0, 127, 0.28)');
    grad.addColorStop(1, 'rgba(255, 0, 127, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Top & bottom crisp neon rail strips
    ctx.fillStyle = '#ff2a92';
    ctx.fillRect(0, 4, 256, 5);
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(0, 118, 256, 6);

    // Crisp NFS-style glowing directional chevrons >>> (mirrored via scale.x for LEFT turns)
    for (let x = 14; x < 256; x += 64) {
      ctx.fillStyle = 'rgba(255, 0, 127, 0.55)';
      ctx.beginPath();
      ctx.moveTo(x - 4, 18);
      ctx.lineTo(x + 30, 64);
      ctx.lineTo(x - 4, 110);
      ctx.lineTo(x + 22, 110);
      ctx.lineTo(x + 56, 64);
      ctx.lineTo(x + 22, 18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x + 2, 24);
      ctx.lineTo(x + 29, 64);
      ctx.lineTo(x + 2, 104);
      ctx.lineTo(x + 17, 104);
      ctx.lineTo(x + 44, 64);
      ctx.lineTo(x + 17, 24);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(3, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createRouteGuideInstancedMesh(): THREE.InstancedMesh {
    // Flat glowing double-chevron pointing toward +Z (Canvas bottom maps to +Z after rotateX(-PI/2))
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    const drawChevron = (yTip: number, alpha: number, widthScale: number) => {
      const hw = 96 * widthScale;
      const h = 76;
      const thick = 30;
      ctx.save();
      ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(128, yTip);
      ctx.lineTo(128 + hw, yTip - h);
      ctx.lineTo(128 + hw, yTip - h - thick);
      ctx.lineTo(128, yTip - thick);
      ctx.lineTo(128 - hw, yTip - h - thick);
      ctx.lineTo(128 - hw, yTip - h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawChevron(232, 0.96, 1.0);
    drawChevron(142, 0.56, 0.84);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.PlaneGeometry(5.6, 5.2);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: tex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, ROUTE_CHEVRON_COUNT);
    mesh.frustumCulled = false;
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    _colorTmp.setHex(0x00f0ff);
    for (let i = 0; i < ROUTE_CHEVRON_COUNT; i++) {
      mesh.setMatrixAt(i, _dummy.matrix);
      mesh.setColorAt(i, _colorTmp);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  private createHeadlightGlowMesh(): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 240, 8, 64, 120, 130);
    grad.addColorStop(0, 'rgba(255, 248, 220, 0.42)');
    grad.addColorStop(0.45, 'rgba(255, 236, 179, 0.16)');
    grad.addColorStop(1, 'rgba(255, 236, 179, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 16), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.09;
    return mesh;
  }

  private createGarageTurntable(): THREE.Group {
    const g = new THREE.Group();

    // Procedural wet-concrete puddle roughness map for commercial studio floor sheen
    const puddleCanvas = document.createElement('canvas');
    puddleCanvas.width = 256;
    puddleCanvas.height = 256;
    const pCtx = puddleCanvas.getContext('2d')!;
    pCtx.fillStyle = '#484848';
    pCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 28; i++) {
      const px = ((i * 73) % 220) + 18;
      const py = ((i * 119) % 220) + 18;
      const rad = 18 + (i % 5) * 14;
      const grad = pCtx.createRadialGradient(px, py, 2, px, py, rad);
      grad.addColorStop(0, i % 2 === 0 ? '#0c0c0c' : '#1e1e1e');
      grad.addColorStop(1, 'rgba(72,72,72,0)');
      pCtx.fillStyle = grad;
      pCtx.beginPath();
      pCtx.arc(px, py, rad, 0, Math.PI * 2);
      pCtx.fill();
    }
    const puddleRoughTex = new THREE.CanvasTexture(puddleCanvas);
    puddleRoughTex.wrapS = THREE.RepeatWrapping;
    puddleRoughTex.wrapT = THREE.RepeatWrapping;
    puddleRoughTex.repeat.set(3, 3);

    // Wide dark wet-reflective underground concrete garage bay floor (13.5m radius)
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: 0x090c12,
      roughness: 0.24,
      roughnessMap: puddleRoughTex,
      metalness: 0.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.055,
      envMapIntensity: 2.15,
    });
    const garageFloor = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 0.08, 48), floorMat);
    garageFloor.position.y = -0.082;
    garageFloor.receiveShadow = true;
    g.add(garageFloor);

    // Center raised brushed-steel & obsidian mirror car turntable
    const deckMat = new THREE.MeshPhysicalMaterial({
      color: 0x070a10,
      roughness: 0.12,
      metalness: 0.86,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.25,
    });
    const baseDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.78, 0.08, 56), deckMat);
    baseDeck.position.y = -0.044;
    baseDeck.receiveShadow = true;
    g.add(baseDeck);

    // Subtle radial turntable degree ticks around perimeter
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
    const tickGeo = new THREE.BoxGeometry(0.035, 0.006, 0.24);
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(Math.cos(ang) * 3.12, -0.002, Math.sin(ang) * 3.12);
      tick.rotation.y = -ang + Math.PI / 2;
      g.add(tick);
    }

    this.garageRingMat = new THREE.MeshBasicMaterial({ color: 0xe62e2d });
    const outerGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.52, 0.036, 12, 64),
      this.garageRingMat,
    );
    outerGlowRing.rotation.x = Math.PI / 2;
    outerGlowRing.position.y = -0.005;
    g.add(outerGlowRing);

    const innerTrimRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.72, 0.018, 8, 56),
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.14,
        metalness: 0.96,
      }),
    );
    innerTrimRing.rotation.x = Math.PI / 2;
    innerTrimRing.position.y = -0.001;
    g.add(innerTrimRing);

    // Commercial Car-Ad Obsidian Studio Columns & Overhead Ceiling Rig (radius 9.4m — clear of orbiting camera)
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x10131a,
      roughness: 0.78,
      metalness: 0.18,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      color: 0xe62e2d,
      emissive: 0xe62e2d,
      emissiveIntensity: 1.15,
      roughness: 0.35,
    });
    const amberCoveMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const columnGeo = new THREE.BoxGeometry(0.95, 5.4, 0.95);
    const stripeGeo = new THREE.BoxGeometry(1.0, 0.18, 1.0);
    const pillarAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const ang of pillarAngles) {
      const cx = Math.cos(ang) * 9.4;
      const cz = Math.sin(ang) * 9.4;
      const col = new THREE.Mesh(columnGeo, concreteMat);
      col.position.set(cx, 2.66, cz);
      g.add(col);
      const band = new THREE.Mesh(stripeGeo, hazardMat);
      band.position.set(cx, 0.72, cz);
      g.add(band);
      // Warm amber architectural vertical rim strip on inner pillar face
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.6, 0.08), amberCoveMat);
      strip.position.set(Math.cos(ang) * 8.85, 2.5, Math.sin(ang) * 8.85);
      g.add(strip);
    }

    // Matte Obsidian Cyclorama Studio Wall & Ceiling for crisp silhouette rim separation
    const wallRing = new THREE.Mesh(
      new THREE.CylinderGeometry(13.4, 13.4, 5.6, 28, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x090b0f,
        roughness: 0.9,
        metalness: 0.1,
        side: THREE.BackSide,
      }),
    );
    wallRing.position.y = 2.75;
    g.add(wallRing);

    const ceilingCap = new THREE.Mesh(
      new THREE.CylinderGeometry(13.4, 13.4, 0.16, 28),
      concreteMat,
    );
    ceilingCap.position.y = 5.45;
    g.add(ceilingCap);

    // Overhead Automotive Commercial White & Amber LED Strip Lightbars
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x171b24, roughness: 0.44, metalness: 0.82 });
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xf8fbff });
    for (const offset of [-5.2, -2.6, 0, 2.6, 5.2]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.2, 0.3), beamMat);
      beam.position.set(0, 5.18, offset);
      g.add(beam);
      if (offset !== 0) {
        const isAmberBar = Math.abs(offset) > 4.0;
        const tube = new THREE.Mesh(
          new THREE.BoxGeometry(isAmberBar ? 8.8 : 7.6, 0.055, 0.14),
          isAmberBar ? amberCoveMat : tubeMat,
        );
        tube.position.set(0, 5.04, offset);
        g.add(tube);
      }
    }

    // Recessed floor light strips framing the showcase turntable (warm amber + crimson edge glow)
    for (const side of [-1, 1]) {
      const floorStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 6.4), amberCoveMat);
      floorStrip.rotation.x = -Math.PI / 2;
      floorStrip.position.set(side * 4.55, -0.032, 0);
      g.add(floorStrip);
    }

    // Main Overhead Automotive Softbox Canopy (elongated studio highlight along hood & roofline)
    const softboxHousing = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 0.08, 5.8),
      new THREE.MeshStandardMaterial({ color: 0x0f1218, roughness: 0.35, metalness: 0.86 }),
    );
    softboxHousing.position.set(0, 4.22, 0);
    g.add(softboxHousing);

    const softboxStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 5.4),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    softboxStrip.rotation.x = Math.PI / 2;
    softboxStrip.position.set(0, 4.16, 0);
    g.add(softboxStrip);

    // Subtle Volumetric Overhead Commercial Spotlight Cone (soft haze over the hero car)
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.042,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const spotCone = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 4.3, 4.15, 32, 1, true), coneMat);
    spotCone.position.set(0, 2.08, 0);
    g.add(spotCone);

    // Hardware-GPU Automotive Commercial RectAreaLight Softboxes (gracefully skipped on Software WebGL)
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topSoftbox = new THREE.RectAreaLight(0xf8fbff, 6.4, 2.8, 5.6);
      topSoftbox.position.set(0, 4.05, 0);
      topSoftbox.lookAt(0, 0.4, 0);
      g.add(topSoftbox);

      const frontThreeQuarterFill = new THREE.RectAreaLight(0xffedd5, 4.5, 3.8, 1.9);
      frontThreeQuarterFill.position.set(3.6, 1.95, 3.9);
      frontThreeQuarterFill.lookAt(0, 0.65, 0.8);
      g.add(frontThreeQuarterFill);

      const rimSoftbox = new THREE.RectAreaLight(0x7dd3fc, 4.4, 4.5, 1.6);
      rimSoftbox.position.set(-4.3, 2.1, -3.7);
      rimSoftbox.lookAt(0, 0.75, 0);
      g.add(rimSoftbox);
    }

    // Balanced 3-Point Commercial Car-Ad Lighting Rig (Warm Key, Cool Cyan Crease Rim, Amber Wheel/Caliper Detail Fill)
    this.garageKeyLight = new THREE.PointLight(0xfff3de, 44, 22, 1.35);
    this.garageKeyLight.position.set(2.9, 3.95, 3.5);
    g.add(this.garageKeyLight);

    const studioRimLight = new THREE.PointLight(0x38bdf8, 30, 20, 1.45);
    studioRimLight.position.set(-4.0, 2.4, -3.9);
    g.add(studioRimLight);

    const studioWheelFill = new THREE.PointLight(0xf59e0b, 22, 16, 1.55);
    studioWheelFill.position.set(3.9, 1.15, -0.9);
    g.add(studioWheelFill);

    return g;
  }

  private createCheckpointGate(): THREE.Group {
    const g = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xff007f,
      emissive: 0xff007f,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    });
    const curtainMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Twin street-racing glowing flare pillars + overhead banner arch aligned flush with road edges
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 12.5, 0.85), pillarMat);
      p.position.set(side * (ROAD_HALF_WIDTH + 0.6), 6.25, 0);
      g.add(p);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 1.5), accentMat);
      base.position.set(side * (ROAD_HALF_WIDTH + 0.6), 0.7, 0);
      g.add(base);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 2.4, 1.05, 1.0), pillarMat);
    bar.position.set(0, 12.2, 0);
    g.add(bar);

    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2 + 0.8, 3.8), curtainMat);
    curtain.position.set(0, 9.8, 0);
    g.add(curtain);

    // Glowing ground checkpoint strip flush on asphalt
    const groundStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 2.4),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    groundStrip.rotation.x = -Math.PI / 2;
    groundStrip.position.y = 0.14;
    g.add(groundStrip);
    return g;
  }

  private createTurnChevronWall(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: this.chevronTexture,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    // Wide glowing neon NFS street-racing directional corner barrier wall
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.6), mat);
    wall.position.set(0, 2.4, 0);
    g.add(wall);

    // Glowing neon end bollards so corner depth is unmistakable at night or speed
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xff007f,
      emissive: 0xff007f,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.9, 0.65), postMat);
      post.position.set(side * 12.1, 2.45, 0);
      g.add(post);
    }
    return g;
  }

  private createSideBarrierTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);

    // Translucent NFS crimson/amber holo barrier field
    const bgGrad = ctx.createLinearGradient(0, 0, 0, c.height);
    bgGrad.addColorStop(0, 'rgba(255, 115, 0, 0.08)');
    bgGrad.addColorStop(0.25, 'rgba(230, 46, 45, 0.42)');
    bgGrad.addColorStop(0.78, 'rgba(255, 130, 0, 0.56)');
    bgGrad.addColorStop(1, 'rgba(255, 180, 30, 0.14)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, c.width, c.height);

    // Top & bottom glowing horizontal laser rails
    ctx.fillStyle = '#ff9d00';
    ctx.fillRect(0, 8, c.width, 5);
    ctx.fillRect(0, c.height - 14, c.width, 6);

    // Bold diagonal street-racing chevrons across the side-street wall
    ctx.fillStyle = '#ffdf70';
    ctx.strokeStyle = '#ff2a3c';
    ctx.lineWidth = 3;
    for (let x = -64; x < c.width + 64; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.lineTo(x + 26, 22);
      ctx.lineTo(x + 48, 64);
      ctx.lineTo(x + 26, 106);
      ctx.lineTo(x, 106);
      ctx.lineTo(x + 22, 64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(2.5, 1);
    return tex;
  }

  private createRaceSideBarrier(): THREE.Group {
    const g = new THREE.Group();
    // Span full road width plus both shoulders so zero side gaps exist at intersections
    const width = ROAD_HALF_WIDTH * 2 + 6.4;
    const mat = new THREE.MeshBasicMaterial({
      map: this.sideBarrierTexture,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, 3.85), mat);
    wall.position.set(0, 2.25, 0);
    g.add(wall);

    // Physical dark-steel / jersey guide-rail curb base locking off the side road
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x151820,
      emissive: 0x6b1414,
      emissiveIntensity: 0.45,
      roughness: 0.42,
      metalness: 0.65,
      transparent: true,
      opacity: 0.96,
    });
    const baseRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.96, 0.72), baseMat);
    baseRail.position.set(0, 0.48, 0);
    g.add(baseRail);

    const railTrimMat = new THREE.MeshBasicMaterial({
      color: 0xff4500,
      transparent: true,
      opacity: 0.95,
    });
    const railTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.16, 0.8), railTrimMat);
    railTrim.position.set(0, 0.92, 0);
    g.add(railTrim);

    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      emissive: 0xff4500,
      emissiveIntensity: 1.65,
      roughness: 0.3,
      metalness: 0.7,
      transparent: true,
      opacity: 1,
    });
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xffae00,
      transparent: true,
      opacity: 1,
    });
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 4.15, 0.62), pylonMat);
      pylon.position.set(side * (width * 0.5 + 0.18), 2.08, 0);
      g.add(pylon);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.26, 0.74), beaconMat);
      cap.position.set(side * (width * 0.5 + 0.18), 4.24, 0);
      g.add(cap);
    }

    const laserMat = new THREE.MeshBasicMaterial({
      color: 0xff5a00,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const groundLaser = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.05), laserMat);
    groundLaser.rotation.x = -Math.PI / 2;
    groundLaser.position.y = 0.12;
    g.add(groundLaser);

    g.userData.barrierMats = { mat, baseMat, railTrimMat, pylonMat, beaconMat, laserMat };
    return g;
  }

  private setRaceBarrierAlpha(barrier: THREE.Group, alpha: number) {
    const clamped = THREE.MathUtils.clamp(alpha, 0, 1);
    const mats = barrier.userData.barrierMats as
      | {
          mat: THREE.MeshBasicMaterial;
          baseMat: THREE.MeshStandardMaterial;
          railTrimMat: THREE.MeshBasicMaterial;
          pylonMat: THREE.MeshStandardMaterial;
          beaconMat: THREE.MeshBasicMaterial;
          laserMat: THREE.MeshBasicMaterial;
        }
      | undefined;
    if (!mats) return;
    mats.mat.opacity = 0.92 * clamped;
    mats.baseMat.opacity = 0.96 * clamped;
    mats.railTrimMat.opacity = 0.95 * clamped;
    mats.pylonMat.opacity = clamped;
    mats.beaconMat.opacity = clamped;
    mats.laserMat.opacity = 0.72 * clamped;
  }

  private getRoadSlopePitch(x: number, z: number, heading: number): number {
    if (this.customTrack) return 0;
    const fx = Math.sin(heading) * 2.4;
    const fz = Math.cos(heading) * 2.4;
    const yAhead = getRockportGroundHeight(x + fx, z + fz);
    const yBehind = getRockportGroundHeight(x - fx, z - fz);
    return THREE.MathUtils.clamp(-Math.atan2(yAhead - yBehind, 4.8), -0.32, 0.32);
  }

  private relocateCruiserNearPlayer(t: TrafficCar, minDist: number, maxDist: number) {
    const candidates = EDGE_POLYLINES.filter((e) => {
      if (e.isEscapeBridge || e.points.length < 4) return false;
      const mid = e.points[Math.floor(e.points.length / 2)];
      const d = Math.hypot(mid.x - this.px, mid.z - this.pz);
      return d >= minDist && d <= maxDist;
    });
    const pool =
      candidates.length > 0
        ? candidates
        : EDGE_POLYLINES.filter((e) => !e.isEscapeBridge && e.points.length >= 4);
    const edge = pool[Math.floor(Math.random() * pool.length)];
    const reversed = Math.random() < 0.5;
    const pts = reversed ? [...edge.points].reverse() : edge.points;
    const segIdx = Math.min(pts.length - 2, Math.max(0, Math.floor((pts.length - 1) * 0.35)));
    const a = pts[segIdx];
    const b = pts[segIdx + 1];
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    t.edge = edge;
    t.reversed = reversed;
    t.segIdx = segIdx;
    t.segT = 0.25;
    t.x = a.x;
    t.z = a.z;
    t.heading = heading;
    t.spinoutTimer = 0;
    t.rig.group.position.set(a.x, 0, a.z);
    t.rig.group.rotation.set(0, heading, 0);
  }

  private spawnTraffic() {
    const civilianColors = [
      '#eab308', // Rockport Yellow Cab
      '#dc2626',
      '#2563eb',
      '#cbd5e1',
      '#16a34a',
      '#f97316',
      '#64748b',
      '#334155',
    ];
    const truckColors = ['#1e3a8a', '#991b1b', '#0f766e', '#334155'];
    const suvColors = ['#0f172a', '#1e293b', '#475569', '#3f3f46', '#1e3a5f'];
    const vanColors = ['#0284c7', '#dc2626', '#15803d', '#d97706'];
    const specIds = ['golf_gti', 'alfa_giulia', 'lexus_is300', 'mustang_gt'];
    const validEdges = EDGE_POLYLINES.filter((e) => !e.isEscapeBridge && e.points.length >= 3);

    for (let i = 0; i < 48; i++) {
      const edge = validEdges[(i * 2) % validEdges.length];
      const reversed = i % 2 === 1;
      const segIdx = Math.min(edge.points.length - 2, Math.floor((edge.points.length - 1) * 0.4));
      let rig: BuiltCarRig;
      let cruiseSpeed = 15 + (i % 4) * 3.4;

      if (i % 10 === 3) {
        // Rockport Transit Metropolitan City Bus
        rig = buildCommercialTrafficRig('bus', i % 20 === 3 ? '#1e3a8a' : '#0f4c81');
        cruiseSpeed = 12.5 + (i % 3) * 1.4;
      } else if (i % 8 === 2) {
        // Rockport Freight Commercial Box Delivery Truck
        rig = buildCommercialTrafficRig('truck', truckColors[i % truckColors.length]);
        cruiseSpeed = 13.5 + (i % 3) * 1.8;
      } else if (i % 6 === 0 || i % 6 === 4) {
        // Iconic Rockport Yellow City Medallion Cab!
        rig = buildCommercialTrafficRig('taxi', '#f5b800');
        cruiseSpeed = 16.5 + (i % 4) * 2.4;
      } else if (i % 7 === 1) {
        // Express Commercial City Delivery Van
        rig = buildCommercialTrafficRig('van', vanColors[i % vanColors.length]);
        cruiseSpeed = 14.5 + (i % 3) * 2.0;
      } else if (i % 5 === 2) {
        // Metropolitan Full-Size Urban SUV
        rig = buildCommercialTrafficRig('suv', suvColors[i % suvColors.length]);
        cruiseSpeed = 15.8 + (i % 3) * 2.2;
      } else {
        const baseSpec = getCarSpec(specIds[i % specIds.length]);
        rig = buildVehicleMesh(
          baseSpec,
          {
            ...baseSpec.defaultVisuals,
            paintColor: civilianColors[i % civilianColors.length],
            spoiler: 'none',
            bodyKit: 'stock',
            vinyl: 'none',
          },
          { maxAniso: this.maxAniso },
        );
      }

      const pts = reversed ? [...edge.points].reverse() : edge.points;
      const a = pts[segIdx];
      const b = pts[segIdx + 1];
      const heading = Math.atan2(b.x - a.x, b.z - a.z);
      rig.group.position.set(a.x, 0, a.z);
      rig.group.rotation.y = heading;
      this.scene.add(rig.group);
      const car: TrafficCar = {
        rig,
        edge,
        reversed,
        segIdx,
        segT: 0.25,
        laneOffset: 5.2,
        speed: cruiseSpeed,
        x: a.x,
        z: a.z,
        heading,
        nearMissCooldown: 0,
        spinoutTimer: 0,
      };
      if (i < 22) {
        this.relocateCruiserNearPlayer(car, 130, 1080);
      }
      this.traffic.push(car);
    }
  }

  private spawnPatrolCops() {
    const baseSpec = getCarSpec('alfa_giulia');
    const validEdges = EDGE_POLYLINES.filter((e) => !e.isEscapeBridge && e.points.length >= 4);
    for (let i = 0; i < 6; i++) {
      const edge = validEdges[(i * 9 + 4) % validEdges.length];
      const reversed = i % 2 === 0;
      const segIdx = Math.min(edge.points.length - 2, 1);
      const rig = buildVehicleMesh(baseSpec, baseSpec.defaultVisuals, {
        policeVariant: 'civic',
        maxAniso: this.maxAniso,
      });
      const pts = reversed ? [...edge.points].reverse() : edge.points;
      const a = pts[segIdx];
      const b = pts[segIdx + 1];
      const heading = Math.atan2(b.x - a.x, b.z - a.z);
      rig.group.position.set(a.x, 0, a.z);
      rig.group.rotation.y = heading;
      this.scene.add(rig.group);
      const cop: TrafficCar = {
        rig,
        edge,
        reversed,
        segIdx,
        segT: 0.3,
        laneOffset: 5.2,
        speed: 20 + i * 2.0,
        x: a.x,
        z: a.z,
        heading,
        nearMissCooldown: 0,
        spinoutTimer: 0,
      };
      if (i < 4) {
        this.relocateCruiserNearPlayer(cop, 220, 1150);
      }
      this.patrolCops.push(cop);
    }
  }

  private placeAccidentNearPlayer(acc: AccidentScene, minDist: number, maxDist: number) {
    const validEdges = EDGE_POLYLINES.filter((e) => {
      if (e.isEscapeBridge || e.isTunnel || e.isBridge || e.points.length < 6) return false;
      const mid = e.points[Math.floor(e.points.length * 0.52)];
      const d = Math.hypot(mid.x - this.px, mid.z - this.pz);
      return d >= minDist && d <= maxDist;
    });
    const fallback = EDGE_POLYLINES.filter(
      (e) => !e.isEscapeBridge && !e.isTunnel && !e.isBridge && e.points.length >= 6,
    );
    const pool = validEdges.length > 0 ? validEdges : fallback;
    const edge = pool[Math.floor(Math.random() * pool.length)];
    const midIdx = Math.floor(edge.points.length * 0.52);
    const pt = edge.points[midIdx];
    const prev = edge.points[Math.max(0, midIdx - 1)];
    const next = edge.points[Math.min(edge.points.length - 1, midIdx + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const rightX = -dz / len;
    const rightZ = dx / len;
    // Place wreck cleanly in the right lane so left/center lane stays drivable to dodge around!
    const ax = pt.x + rightX * 5.8;
    const az = pt.z + rightZ * 5.8;
    const heading = Math.atan2(dx, dz);

    acc.x = ax;
    acc.z = az;
    acc.heading = heading;
    acc.group.position.set(ax, 0, az);
    acc.group.rotation.y = heading;
    acc.dodgeCooldown = 0;
    acc.hitCooldown = 0;
  }

  private spawnAccidents() {
    const wreckSpecA = getCarSpec('golf_gti');
    const wreckSpecB = getCarSpec('lexus_is300');
    const copSpec = getCarSpec('alfa_giulia');
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xff5a00,
      emissive: 0x9a2c00,
      emissiveIntensity: 0.45,
      roughness: 0.45,
    });
    const coneGeo = new THREE.ConeGeometry(0.45, 1.3, 8);
    const flareGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.35, 6);

    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      const hazardMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const flareMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

      // Wrecked Car #1 angled sideways in the right lane
      const wreckA = buildVehicleMesh(
        wreckSpecA,
        { ...wreckSpecA.defaultVisuals, paintColor: i % 2 === 0 ? '#dc2626' : '#eab308', vinyl: 'none', spoiler: 'none' },
        { maxAniso: this.maxAniso },
      );
      wreckA.headlightBeams.visible = false;
      wreckA.group.position.set(0.4, 0, 1.5);
      wreckA.group.rotation.set(0.06, 0.65, -0.09);
      group.add(wreckA.group);

      // Wrecked Car #2 rear-ended & tilted into Car #1
      const wreckB = buildVehicleMesh(
        wreckSpecB,
        { ...wreckSpecB.defaultVisuals, paintColor: i % 2 === 0 ? '#cbd5e1' : '#2563eb', vinyl: 'none', spoiler: 'none' },
        { maxAniso: this.maxAniso },
      );
      wreckB.headlightBeams.visible = false;
      wreckB.group.position.set(-1.3, 0, -2.2);
      wreckB.group.rotation.set(-0.08, -0.45, 0.06);
      group.add(wreckB.group);

      // Blinking amber hazard markers on both wrecked vehicles
      for (const [hx, hz] of [
        [1.1, 3.2],
        [-1.8, -4.1],
      ]) {
        const hzBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 0.28), hazardMat);
        hzBar.position.set(hx, 0.9, hz);
        group.add(hzBar);
      }

      // First-responder Rockport PD cruiser parked diagonally behind crash with flashing lightbar!
      const copRig = buildVehicleMesh(copSpec, copSpec.defaultVisuals, {
        policeVariant: 'civic',
        maxAniso: this.maxAniso,
      });
      copRig.group.position.set(-0.6, 0, -9.2);
      copRig.group.rotation.y = 0.42;
      group.add(copRig.group);

      // Emergency red road flares & orange warning cones warning oncoming racers!
      for (let f = 0; f < 4; f++) {
        const fx = -3.8 + f * 1.4;
        const fz = -14.5 + f * 2.1;
        const flare = new THREE.Mesh(flareGeo, flareMat);
        flare.position.set(fx, 0.18, fz);
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(fx - 1.1, 0.65, fz - 1.5);
        group.add(flare, cone);
      }

      this.scene.add(group);
      const sceneObj: AccidentScene = {
        id: `acc_${i}`,
        x: 0,
        z: 0,
        heading: 0,
        group,
        copRig,
        hazardMat,
        flareMat,
        smokeTimer: i * 0.2,
        dodgeCooldown: 0,
        hitCooldown: 0,
      };
      this.placeAccidentNearPlayer(sceneObj, 260 + i * 240, 1450 + i * 350);
      this.accidents.push(sceneObj);
    }
  }

  public rebuildPlayerCar(car: OwnedCar) {
    this.activeCar = car;
    if (this.playerRig) {
      this.scene.remove(this.playerRig.group);
      disposeCarRig(this.playerRig);
    }
    const spec = getCarSpec(car.specId);
    const stats = getComputedCarStats(spec, car.upgrades);
    this.pMaxSpeedMs = stats.topSpeed / 2.237;
    // Realistic progressive acceleration so gears 1..6 and RPM climb with authentic supercar weight
    this.pAccelMs2 = 9.8 + (stats.accel / 100) * 11.4;
    this.pHandlingFactor = 0.78 + (stats.handling / 100) * 0.55;
    this.pGear = 1;
    this.pShiftTimer = 0;
    this.pShiftCooldown = 0;

    this.playerRig = buildVehicleMesh(spec, car.visuals, {
      maxAniso: this.maxAniso,
      upgrades: car.upgrades,
    });
    this.isPreviewingVehicle = false;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.pHeading;
    this.scene.add(this.playerRig.group);

    // Sync ground headlight glow pool immediately (for driving, garage & title showcase)
    const headFwdX = Math.sin(this.pHeading);
    const headFwdZ = Math.cos(this.pHeading);
    this.headlightGlowMesh.position.set(
      this.px + headFwdX * 9.2,
      this.py + 0.09,
      this.pz + headFwdZ * 9.2,
    );
    this.headlightGlowMesh.rotation.z = -this.pHeading;
  }

  /**
   * Previews any car (unlocked OR locked) live on the 3D Garage turntable
   * without changing the player's actual equipped vehicle.
   */
  public previewVehicle(
    spec: CarSpec,
    visuals: CarVisuals,
    upgrades?: CarUpgrades,
    cue?: GarageFeedbackCue,
  ) {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.group);
      disposeCarRig(this.playerRig);
    }
    this.playerRig = buildVehicleMesh(spec, visuals, {
      maxAniso: this.maxAniso,
      upgrades,
    });
    this.isPreviewingVehicle = true;
    if (this.isStudioShowcaseMode()) {
      this.playerRig.group.position.set(this.studioStageX, this.studioStageY, this.studioStageZ);
    } else {
      this.playerRig.group.position.set(this.px, this.py, this.pz);
    }
    this.playerRig.group.rotation.y = this.pHeading;
    this.scene.add(this.playerRig.group);

    // Match turntable ring to underglow when equipped, else studio cyan
    if (visuals.underglowColor && visuals.underglowColor !== 'none') {
      this.garageBaseRingColor.set(visuals.underglowColor);
    } else {
      this.garageBaseRingColor.setHex(0x00f0ff);
    }
    this.garageBodyPulse = 0;
    this.garageAeroPulse = 0;
    this.garageWheelShowcase = 0;
    this.garagePerfRev = 0;
    if (cue) {
      this.triggerGarageFeedback(cue, visuals.underglowColor || visuals.paintColor);
    }
  }

  public triggerGarageFeedback(cue: GarageFeedbackCue, accentHex?: string) {
    if (accentHex && accentHex !== 'none') {
      try {
        this.garageRingAccentColor.set(accentHex);
      } catch {
        this.garageRingAccentColor.setHex(0x00f0ff);
      }
    } else {
      this.garageRingAccentColor.setHex(0x00f0ff);
    }

    switch (cue) {
      case 'paint':
        this.garageBodyPulse = 1.0;
        break;
      case 'wheels':
        this.garageWheelShowcase = 1.0;
        this.garageManualOrbit = false;
        this.garageCameraAngle = 'wheels';
        break;
      case 'frontAero':
        this.garageAeroPulse = 1.0;
        this.garageManualOrbit = false;
        this.garageCameraAngle = 'front';
        break;
      case 'hood':
        this.garageAeroPulse = 1.0;
        this.garageManualOrbit = false;
        this.garageCameraAngle = 'hood';
        break;
      case 'rearAero':
        this.garageAeroPulse = 1.0;
        this.garageManualOrbit = false;
        this.garageCameraAngle = 'rear';
        break;
      case 'bodyKit':
        this.garageAeroPulse = 1.0;
        this.garageBodyPulse = 0.65;
        this.garageCarDrop = 0.65;
        break;
      case 'underglow':
        this.garageUnderglowPulse = 1.0;
        break;
      case 'performance':
        this.garagePerfRev = 1.0;
        this.garageAeroPulse = 0.5;
        this.garageRingAccentColor.setHex(0xe62e2d);
        break;
      case 'carSwitch':
        this.garageCarDrop = 1.0;
        this.garageBodyPulse = 0;
        break;
    }
  }

  public playUiTick() {
    this.sound.playUiTick();
  }

  public playUiConfirm() {
    this.sound.unlock();
    this.sound.playUiConfirm();
  }

  public playBossUnlock() {
    this.sound.unlock();
    this.sound.playBossUnlock();
  }

  public skipSoundtrackTrack(): NowPlayingTrack {
    this.sound.unlock();
    const next = this.sound.skipTrack();
    this.emitHudSnapshot();
    return next;
  }

  public addCustomSong(file: File): NowPlayingTrack {
    this.sound.unlock();
    const track = this.sound.addCustomSong(file);
    this.showBanner(`NOW PLAYING · ${track.title.toUpperCase()}`, 'amber', 2.8);
    this.emitHudSnapshot();
    return track;
  }

  public selectSoundtrackTrack(id: string): NowPlayingTrack {
    this.sound.unlock();
    const track = this.sound.selectTrack(id);
    this.showBanner(`NOW PLAYING · ${track.title.toUpperCase()}`, 'amber', 2.4);
    this.emitHudSnapshot();
    return track;
  }

  public removeCustomSong(id: string): NowPlayingTrack {
    const track = this.sound.removeCustomSong(id);
    this.emitHudSnapshot();
    return track;
  }

  public getPlaylist(): NowPlayingTrack[] {
    return this.sound.getPlaylist();
  }

  public setMusicMood(mood: MusicMood, forceFreshTrack = false) {
    this.sound.setMusicMood(mood, forceFreshTrack);
    this.emitHudSnapshot();
  }

  public getNowPlaying(): NowPlayingTrack {
    return this.sound.getNowPlaying();
  }

  public setGarageCameraAngle(angle: GarageCameraAngle) {
    this.garageCameraAngle = angle;
    this.garageManualOrbit = false;
    this.garagePitchOffset = 0;
  }

  public setGarageAutoRotate(enabled: boolean) {
    this.garageAutoRotate = enabled;
    if (enabled && this.garageCameraAngle === 'orbit') {
      this.garageManualOrbit = false;
    }
  }

  public orbitGarageBy(deltaYaw: number, deltaPitch = 0) {
    if (!this.garageManualOrbit) {
      this.garageManualOrbit = true;
      this.garageTargetOrbitAngle = this.garageOrbitAngle;
    }
    this.garageTargetOrbitAngle += deltaYaw;
    this.garagePitchOffset = THREE.MathUtils.clamp(
      this.garagePitchOffset + deltaPitch,
      -0.25,
      0.72,
    );
  }

  public setDifficulty(mode: DifficultyMode) {
    this.difficulty = mode;
  }

  public setPromoShot(shotIndex: number) {
    this.promoShotIndex = ((shotIndex % 5) + 5) % 5;
    this.promoClock = 0;
    const shotNodes: Array<{ nodeId: string; weather: WeatherMode }> = [
      { nodeId: 'dt_center', weather: 'night' },
      { nodeId: 'pc_bridge_bay', weather: 'auto' },
      { nodeId: 'pc_docks_mid', weather: 'rain' },
      { nodeId: 'rw_nw_curve', weather: 'night' },
      { nodeId: 'rw_safehouse', weather: 'night' },
    ];
    const cfg = shotNodes[this.promoShotIndex] ?? shotNodes[0];
    const n = NODE_BY_ID[cfg.nodeId];
    if (n) {
      const heading = getOutgoingHeadingFromNode(cfg.nodeId);
      this.teleportTo(n.x, n.z, heading);
    }
    this.setWeatherMode(cfg.weather);
    this.garageTurntable.visible = this.promoShotIndex === 4;
    this.playerRig.group.visible = true;
  }

  public setViewMode(mode: EngineViewMode) {
    const prevMode = this.viewMode;
    this.viewMode = mode;
    this.garageTurntable.visible =
      mode === 'garage' ||
      mode === 'title' ||
      mode === 'pinkSlipHandover' ||
      (mode === 'promo' && this.promoShotIndex === 4);
    if (mode !== 'playing') {
      this.clearKeys();
    }
    if (prevMode === 'pinkSlipHandover' && mode !== 'pinkSlipHandover') {
      this.clearPinkSlipHandover();
    }
    if (prevMode === 'victoryShowcase' && mode !== 'victoryShowcase') {
      if (this.playerRig) {
        this.playerRig.caliperMat.emissive.setHex(0x000000);
        this.playerRig.caliperMat.emissiveIntensity = 0;
        for (const flame of this.playerRig.nitroFlames) {
          flame.visible = false;
        }
      }
      this.timeScale = 1.0;
    }
    if (mode === 'garage' || mode === 'showroom' || mode === 'pinkSlipHandover') {
      this.sound.setMusicMood('garage', prevMode !== mode && mode === 'garage');
    } else if (mode === 'playing' && !this.currentRace && this.pursuitStage === 'none') {
      this.sound.setMusicMood('cruising', false);
    }
    if (mode === 'playing' && this.isPreviewingVehicle) {
      this.rebuildPlayerCar(this.activeCar);
    }
    if (mode === 'playing') {
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.set(0, this.pHeading, 0);
      if (prevMode !== 'playing' && prevMode !== 'prologue') {
        this.freeLookLocked = false;
        this.freeLookHoldTimer = 0;
        this.freeLookBlend = 0;
        this.snapCameraBehindPlayer();
      }
    }
    if (mode === 'garage' || mode === 'title') {
      const sx = this.studioStageX;
      const sy = this.studioStageY;
      const sz = this.studioStageZ;
      this.garageTurntable.visible = true;
      this.garageTurntable.position.set(sx, sy, sz);
      this.garageTurntable.rotation.y = this.pHeading;
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(sx, sy, sz);
      this.playerRig.group.rotation.set(0, this.pHeading, 0);
      const ang = mode === 'title' ? this.titleOrbitAngle : this.garageOrbitAngle;
      const dist = mode === 'title' ? 5.75 : this.garageCurrentDist;
      const camY = mode === 'title' ? 1.56 : this.garageCurrentCamY;
      this.camera.position.set(sx + Math.cos(ang) * dist, sy + camY, sz + Math.sin(ang) * dist);
      this.camera.lookAt(sx, sy + 0.52, sz);
    }
    if (mode !== 'prologue') {
      this.director.endAct1Walkup();
      this.playerRig.setDoorOpen('driver', 0);
      this.playerRig.setDoorOpen('passenger', 0);
    }
    if (mode !== 'garage') {
      this.director.clearRivalStancePreview();
      this.garageHeroPanTimer = 0;
      this.garageBossZoomTimer = 0;
    }
    if (mode !== 'showroom' && mode !== 'cutscene') {
      this.director.endAct3Showroom();
      this.playerRig.group.visible = true;
    }
    if (mode === 'promo' && prevMode !== 'promo') {
      this.setPromoShot(0);
    }
    if (mode === 'prologue' && prevMode !== 'prologue') {
      this.prologueBeatClock = 0;
      this.playerRig.group.visible = true;
      this.camPos.copy(this.camera.position);
      this.camVel.set(0, 0, 0);
      this.director.startAct1Walkup(this.playerRig, this.px, this.py, this.pz, this.pHeading);
    }
    if (mode === 'playing' && prevMode === 'prologue') {
      // Seamless hand-off: inherit exact prologue camera pose & exponentially damp into live chase view!
      this.camPos.copy(this.camera.position);
      this.camVel.set(0, 0, 0);
      this.camTrailHeading = this.pHeading;
      this.camTrailQuat.setFromAxisAngle(_upAxis, this.pHeading + Math.PI);
      this.camTrailQuatInit = true;
      this.pSpeed = 0;
      this.pGear = 1;
      this.playerRig.group.rotation.set(0, this.pHeading, 0);
    }
  }

  public startVictoryShowcase(won: boolean) {
    this.victoryWon = won;
    this.victoryClock = 0;
    this.victorySimScale = 0.3;
    this.victoryCruiseSpeed = Math.max(24, Math.min(44, Math.abs(this.pSpeed) || 34));
    this.victoryOrbitAngle = 0.62; // Start at dramatic low front 3/4 hero angle
    this.victoryBackfireCooldown = 0.08;
    this.victoryPoseBaseHeading = this.pHeading;
    this.victoryIdleSmokeCooldown = 0.35;
    this.directorCut = null;
    this.timeScale = 0.3;
    this.viewMode = 'victoryShowcase';
    this.garageTurntable.visible = false;
    this.py = getRockportGroundHeight(this.px, this.pz);
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.set(0, this.pHeading, 0);

    // Celebratory finish-line flare burst + exhaust pop + hot brake smoke right at crossing
    const fwdX = Math.sin(this.pHeading);
    const fwdZ = Math.cos(this.pHeading);
    const rightX = Math.cos(this.pHeading);
    const rightZ = -Math.sin(this.pHeading);
    const backX = this.px - fwdX * 2.35;
    const backZ = this.pz - fwdZ * 2.35;
    const flareHex = won ? 0xfef08a : 0x38bdf8;
    // Emit celebratory finish-line flares flanking left/right road edges + rear exhaust backfire so windshield stays clear
    this.emitParticles(this.px + rightX * 3.1 - fwdX * 0.8, this.py + 0.55, this.pz + rightZ * 3.1 - fwdZ * 0.8, 10, flareHex, 9.5, 0.72);
    this.emitParticles(this.px - rightX * 3.1 - fwdX * 0.8, this.py + 0.55, this.pz - rightZ * 3.1 - fwdZ * 0.8, 10, won ? 0x10b981 : 0xe62e2d, 9.5, 0.72);
    this.emitParticles(backX, this.py + 0.42, backZ, 12, 0xf97316, 8.8, 0.55);
    this.emitParticles(backX, this.py + 0.22, backZ, 8, 0xd8e0eb, 3.8, 0.95);

    // Immediately snap camera to the low-angle 3/4 front finish-line hero shot so frame 1 is perfectly framed
    const sweepAngle = 0.52;
    const dist = 5.45;
    const initX = this.px + (fwdX * Math.cos(sweepAngle) + rightX * Math.sin(sweepAngle)) * dist;
    const initZ = this.pz + (fwdZ * Math.cos(sweepAngle) + rightZ * Math.sin(sweepAngle)) * dist;
    const initY = Math.max(this.py + 0.94, getRockportGroundHeight(initX, initZ) + 0.88);
    this.camPos.set(initX, initY, initZ);
    this.camLook.set(this.px + fwdX * 0.35, this.py + 0.64, this.pz + fwdZ * 0.35);
    this.currentFov = 50;
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.camLook);
  }

  public startRivalHeroPan() {
    this.garageManualOrbit = false;
    this.garageCameraAngle = 'orbit';
    this.garageAutoRotate = true;
    this.garageHeroPanTimer = 4.6;
  }

  public triggerBossUnlockZoom() {
    this.garageManualOrbit = false;
    this.garageCameraAngle = 'orbit';
    this.garageBossZoomTimer = 2.8;
    this.garageRingAccentColor.setHex(0xe62e2d);
    this.garageKeyLight.intensity = 42;
  }

  public startPinkSlipHandover(rivalSpec: CarSpec, rivalVisuals: CarVisuals, playerCar: OwnedCar) {
    this.clearPinkSlipHandover();
    this.handoverClock = 0;
    this.handoverBaseX = this.studioStageX;
    this.handoverBaseY = this.studioStageY;
    this.handoverBaseZ = this.studioStageZ;
    this.handoverBaseHeading = 0.22;

    this.viewMode = 'pinkSlipHandover';

    // Build the won rival's tuned car as the hero vehicle rolling onto the center turntable
    this.previewVehicle(
      rivalSpec,
      rivalVisuals,
      {
        engine: 2,
        transmission: 2,
        turbo: 2,
        suspension: 2,
        brakes: 2,
        tyres: 2,
        nitrous: 2,
      },
    );

    // Park the player's own fleet car cleanly in the adjacent Safehouse bay slot
    const fleetSpec = getCarSpec(playerCar.specId);
    const fleetRig = buildVehicleMesh(fleetSpec, playerCar.visuals, {
      maxAniso: this.maxAniso,
      upgrades: playerCar.upgrades,
    });
    const fwdX = Math.sin(this.handoverBaseHeading);
    const fwdZ = Math.cos(this.handoverBaseHeading);
    const rightX = Math.cos(this.handoverBaseHeading);
    const rightZ = -Math.sin(this.handoverBaseHeading);
    fleetRig.group.position.set(
      this.handoverBaseX - rightX * 3.45 - fwdX * 2.15,
      this.handoverBaseY,
      this.handoverBaseZ - rightZ * 3.45 - fwdZ * 2.15,
    );
    fleetRig.group.rotation.y = this.handoverBaseHeading + 0.34;
    fleetRig.headlightBeams.visible = true;
    fleetRig.headlightBeams.scale.set(0.55, 0.55, 0.45);
    fleetRig.brakeLights.emissiveIntensity = 0.85;
    this.scene.add(fleetRig.group);
    this.handoverFleetRig = fleetRig;

    this.garageTurntable.visible = true;
    this.garageTurntable.position.set(this.handoverBaseX, this.handoverBaseY, this.handoverBaseZ);
    this.garageTurntable.rotation.y = this.handoverBaseHeading;
    this.garageBaseRingColor.setHex(0x10b981);
    this.garageRingAccentColor.setHex(0xe62e2d);
    this.sound.playChime('victory');

    // Seed camera low inside the garage bay watching the car roll into the spotlight
    this.camPos.set(
      this.handoverBaseX + rightX * 3.8 + fwdX * 4.4,
      this.handoverBaseY + 1.15,
      this.handoverBaseZ + rightZ * 3.8 + fwdZ * 4.4,
    );
    this.camLook.set(this.handoverBaseX, this.handoverBaseY + 0.65, this.handoverBaseZ - fwdZ * 3.0);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  public clearPinkSlipHandover() {
    if (this.handoverFleetRig) {
      this.scene.remove(this.handoverFleetRig.group);
      disposeCarRig(this.handoverFleetRig);
      this.handoverFleetRig = null;
    }
  }

  public setPrologueBeat(beat: number) {
    this.prologueBeat = beat;
    this.prologueBeatClock = 0;
    if (beat === 2) {
      this.prologueRevPulse = 1.0;
      this.sound.playChime('radio');
    } else if (beat === 3) {
      this.sound.playChime('checkpoint');
    }
  }

  public triggerPrologueRev() {
    this.prologueRevPulse = 1.0;
    this.sound.playIgnitionRev();
  }

  public startAct2Cutscene() {
    this.director.endAct1Walkup();
    this.director.endAct2Cutscene();
    this.director.endAct3Showroom();
    this.clearActiveRace();
    this.endPursuitSilently();
    this.clearKeys();
    this.setWeatherMode('night');

    this.pSpeed = 0;
    this.pRpm = 0;
    this.playerRig.group.visible = false;
    this.garageTurntable.visible = false;

    this.director.startAct2Cutscene(this.px, this.pz, this.pHeading);
    this.viewMode = 'cutscene';
  }

  public setAct2CutsceneStage(stage: Act2CutsceneStage) {
    this.director.setAct2Stage(stage, {
      x: SAFEHOUSE_POS.x,
      z: SAFEHOUSE_POS.z,
      heading: getOutgoingHeadingFromNode('rw_safehouse'),
    });
  }

  public endAct2Cutscene() {
    this.director.endAct2Cutscene();
    this.playerRig.group.visible = true;
  }

  public startAct3Showroom() {
    this.director.endAct1Walkup();
    this.director.endAct2Cutscene();
    this.clearActiveRace();
    this.endPursuitSilently();
    this.clearKeys();
    this.setWeatherMode('night');

    const shHeading = getOutgoingHeadingFromNode('rw_safehouse');
    this.teleportTo(SAFEHOUSE_POS.x, SAFEHOUSE_POS.z, shHeading);
    this.playerRig.group.visible = false;
    this.garageTurntable.visible = false;
    this.director.startAct3Showroom(SAFEHOUSE_POS.x, SAFEHOUSE_POS.z, shHeading, true);
    this.viewMode = 'showroom';
  }

  public selectAct3Starter(specId: string) {
    this.director.selectAct3Starter(specId);
  }

  public startAct3StarterBoarding(specId: string) {
    this.director.startAct3StarterBoarding(specId);
  }

  public endAct3Showroom() {
    this.director.endAct3Showroom();
    this.playerRig.group.visible = true;
  }

  public setRivalStancePreview(
    rank: number | null,
    accentColor = '#d2372a',
    secondaryColor = '#181b22',
  ) {
    this.director.setRivalStancePreview(rank, accentColor, secondaryColor, this.playerRig);
  }

  public startSafehouseRollout(
    car: OwnedCar,
    targetX: number,
    targetZ: number,
    targetLabel: string,
  ) {
    this.director.endAct1Walkup();
    this.director.endAct2Cutscene();
    this.director.endAct3Showroom();
    this.director.clearRivalStancePreview();
    this.clearActiveRace();
    this.endPursuitSilently();
    this.playerRig.group.visible = true;
    this.rebuildPlayerCar(car);

    const heading = getOutgoingHeadingFromNode('rw_safehouse');
    this.teleportTo(SAFEHOUSE_POS.x, SAFEHOUSE_POS.z, heading);
    this.setGpsTarget({ x: targetX, z: targetZ, label: targetLabel });
    this.director.spawnRisingGarageShutter(this.px, this.py, this.pz, heading);

    // Start low & close in front-quarter so camera smoothly sweeps behind the car as the garage shutter rises!
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    this.camPos.set(
      this.px + fwdX * 5.6 + rightX * 2.4,
      this.py + 1.45,
      this.pz + fwdZ * 5.6 + rightZ * 2.4,
    );
    this.camLook.set(this.px, this.py + 0.9, this.pz);
    this.camTrailHeading = heading;
    this.pSpeed = 13.5;
    this.pGear = 1;
    this.pRpm = 4000;
    this.viewMode = 'playing';
    this.garageTurntable.visible = false;
    this.sound.playIgnitionRev();
    this.showBanner(`SHUTTER OPEN · TARGET: ${targetLabel.toUpperCase()} — FOLLOW GPS!`, 'amber', 3.4);
  }

  public setGpsTarget(target: { x: number; z: number; label: string } | null) {
    this.gpsTarget = target;
    this.lastRouteX = Infinity;
    this.lastRouteZ = Infinity;
    this.recomputeDynamicRoute();
  }

  private recomputeDynamicRoute() {
    if (this.currentRace) {
      if (this.currentRace.type === 'bountyRun' || this.currentRace.type === 'takedown') {
        this.cachedRoutePoints = [];
        return;
      }
      const pts = this.currentRace.routePoints ?? this.currentRace.waypoints;
      this.cachedRoutePoints = pts.map((w) => ({ x: w.x, z: w.z }));
      return;
    }
    if (this.isFinalEscape) {
      const exact = computeExactRoadRoute(
        this.px,
        this.pz,
        BROKEN_BRIDGE_POS.x,
        BROKEN_BRIDGE_POS.z,
        true,
      );
      this.cachedRoutePoints = exact.points;
      this.lastRouteX = this.px;
      this.lastRouteZ = this.pz;
      return;
    }
    if (this.gpsTarget) {
      const exact = computeExactRoadRoute(
        this.px,
        this.pz,
        this.gpsTarget.x,
        this.gpsTarget.z,
        false,
      );
      this.cachedRoutePoints = exact.points;
      this.lastRouteX = this.px;
      this.lastRouteZ = this.pz;
      return;
    }
    if (this.customTrack && this.customTrack.points.length >= 2) {
      this.cachedRoutePoints = this.customTrack.points;
      return;
    }
    this.cachedRoutePoints = [];
  }

  /**
   * Builds and activates a real drivable 3D racing circuit/sprint matching an uploaded
   * custom map image or route file 1-to-1, or restores the default Rockport world when null.
   */
  public loadCustomTrack(track: CustomMapTrack | null) {
    // Clean up any existing custom 3D track meshes
    if (this.customTrackGroup) {
      this.customTrackGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      this.scene.remove(this.customTrackGroup);
      this.customTrackGroup = null;
    }

    this.clearActiveRace();
    this.endPursuitSilently();

    if (!track || track.points.length < 2) {
      this.customTrack = null;
      this.world.root.visible = true;
      for (const t of this.traffic) t.rig.group.visible = true;
      for (const pc of this.patrolCops) pc.rig.group.visible = true;
      for (const acc of this.accidents) acc.group.visible = true;
      this.teleportTo(
        SAFEHOUSE_POS.x,
        SAFEHOUSE_POS.z,
        getOutgoingHeadingFromNode('rw_safehouse'),
      );
      this.recomputeDynamicRoute();
      return;
    }

    this.customTrack = track;
    this.world.root.visible = false;
    for (const t of this.traffic) t.rig.group.visible = false;
    for (const pc of this.patrolCops) pc.rig.group.visible = false;
    for (const acc of this.accidents) acc.group.visible = false;

    const group = new THREE.Group();
    const pts = track.points;

    // 1. Sleek Dark-Slate Tactical Night Circuit Ground Slab
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0b101b,
      roughness: 0.92,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.18;
    ground.receiveShadow = true;
    group.add(ground);

    // Helper: miter-clamped cross-section frames for smooth custom track curves without corner pinching
    const computeTrackFrames = () => {
      const n = pts.length;
      const frames: Array<{ rx: number; rz: number }> = new Array(n);
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        if (i === 0 || i === n - 1) {
          const other = i === 0 ? pts[Math.min(n - 1, 1)] : pts[Math.max(0, n - 2)];
          let tx = i === 0 ? other.x - p.x : p.x - other.x;
          let tz = i === 0 ? other.z - p.z : p.z - other.z;
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl;
          tz /= tl;
          frames[i] = { rx: -tz, rz: tx };
          continue;
        }
        const prev = pts[i - 1];
        const next = pts[i + 1];
        let inX = p.x - prev.x;
        let inZ = p.z - prev.z;
        const inL = Math.hypot(inX, inZ) || 1;
        inX /= inL;
        inZ /= inL;
        let outX = next.x - p.x;
        let outZ = next.z - p.z;
        const outL = Math.hypot(outX, outZ) || 1;
        outX /= outL;
        outZ /= outL;
        const rInX = -inZ;
        const rInZ = inX;
        const rOutX = -outZ;
        const rOutZ = outX;
        let mx = rInX + rOutX;
        let mz = rInZ + rOutZ;
        const mLen = Math.hypot(mx, mz);
        if (mLen < 1e-4) {
          frames[i] = { rx: rOutX, rz: rOutZ };
        } else {
          mx /= mLen;
          mz /= mLen;
          const dot = mx * rInX + mz * rInZ;
          const scale = Math.min(1.26, 1 / Math.max(0.58, dot));
          frames[i] = { rx: mx * scale, rz: mz * scale };
        }
      }
      return frames;
    };
    const trackFrames = computeTrackFrames();

    // Helper: extruded flat ribbon between [latLeft, latRight] along the exact custom track points
    const buildStripRibbon = (
      latLeft: number,
      latRight: number,
      yOffset: number,
      uvRepeatPerMeter: number,
    ): THREE.BufferGeometry => {
      const n = pts.length;
      const positions = new Float32Array(n * 2 * 3);
      const normals = new Float32Array(n * 2 * 3);
      const uvs = new Float32Array(n * 2 * 2);
      const indices: number[] = [];
      let acc = 0;

      for (let i = 0; i < n; i++) {
        const p = pts[i];
        if (i > 0) acc += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const f = trackFrames[i];

        const vi = i * 2;
        positions[vi * 3 + 0] = p.x + f.rx * latLeft;
        positions[vi * 3 + 1] = yOffset;
        positions[vi * 3 + 2] = p.z + f.rz * latLeft;
        positions[(vi + 1) * 3 + 0] = p.x + f.rx * latRight;
        positions[(vi + 1) * 3 + 1] = yOffset;
        positions[(vi + 1) * 3 + 2] = p.z + f.rz * latRight;

        normals[vi * 3 + 1] = 1;
        normals[(vi + 1) * 3 + 1] = 1;

        const vCoord = acc * uvRepeatPerMeter;
        uvs[vi * 2 + 0] = 0;
        uvs[vi * 2 + 1] = vCoord;
        uvs[(vi + 1) * 2 + 0] = 1;
        uvs[(vi + 1) * 2 + 1] = vCoord;

        if (i < n - 1) {
          if (latRight >= latLeft) {
            indices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
          } else {
            indices.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3);
          }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      return geo;
    };

    const buildSideWall = (
      latOffset: number,
      yBottom: number,
      yTop: number,
    ): THREE.BufferGeometry => {
      const n = pts.length;
      const positions = new Float32Array(n * 2 * 3);
      const uvs = new Float32Array(n * 2 * 2);
      const indices: number[] = [];
      let acc = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        if (i > 0) acc += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const f = trackFrames[i];
        const gx = p.x + f.rx * latOffset;
        const gz = p.z + f.rz * latOffset;

        const vi = i * 2;
        positions[vi * 3 + 0] = gx;
        positions[vi * 3 + 1] = yBottom;
        positions[vi * 3 + 2] = gz;
        positions[(vi + 1) * 3 + 0] = gx;
        positions[(vi + 1) * 3 + 1] = yTop;
        positions[(vi + 1) * 3 + 2] = gz;

        uvs[vi * 2 + 0] = acc * 0.08;
        uvs[vi * 2 + 1] = 0;
        uvs[(vi + 1) * 2 + 0] = acc * 0.08;
        uvs[(vi + 1) * 2 + 1] = 1;

        if (i < n - 1) {
          indices.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3, vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    // 2. Drivable Asphalt Road Deck + Non-Overlapping Outer Concrete Shoulders + Curbs & Guardrails
    const asphaltTex = getAsphaltTexture(this.maxAniso).clone();
    asphaltTex.needsUpdate = true;
    asphaltTex.wrapS = THREE.RepeatWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;

    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.3,
      metalness: 0.25,
    });
    const roadMesh = new THREE.Mesh(buildStripRibbon(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.04, 0.042), roadMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    const shoulderMat = new THREE.MeshStandardMaterial({
      color: 0x1a2234,
      roughness: 0.78,
      metalness: 0.14,
    });
    const shoulderLeft = new THREE.Mesh(
      buildStripRibbon(-(ROAD_HALF_WIDTH + 5.2), -ROAD_HALF_WIDTH, 0.015, 0.05),
      shoulderMat,
    );
    const shoulderRight = new THREE.Mesh(
      buildStripRibbon(ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 5.2, 0.015, 0.05),
      shoulderMat,
    );
    shoulderLeft.receiveShadow = true;
    shoulderRight.receiveShadow = true;
    group.add(shoulderLeft, shoulderRight);

    const curbMat = new THREE.MeshStandardMaterial({
      map: getCurbStripeTexture(this.maxAniso),
      roughness: 0.35,
      emissive: 0x5c0a2c,
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.8,
      side: THREE.DoubleSide,
    });
    const cyanNeonMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.8,
      side: THREE.DoubleSide,
    });
    const magentaNeonMat = new THREE.MeshStandardMaterial({
      color: 0xff007f,
      emissive: 0xff007f,
      emissiveIntensity: 1.7,
      side: THREE.DoubleSide,
    });

    for (const side of [-1, 1]) {
      group.add(new THREE.Mesh(buildSideWall(side * (ROAD_HALF_WIDTH + 0.1), 0.02, 0.42), curbMat));
      group.add(new THREE.Mesh(buildSideWall(side * (ROAD_HALF_WIDTH + 0.48), 0.42, 1.18), railMat));
      group.add(
        new THREE.Mesh(
          buildSideWall(side * (ROAD_HALF_WIDTH + 0.2), 0.76, 0.96),
          side === -1 ? cyanNeonMat : magentaNeonMat,
        ),
      );
    }

    // 3. Start/Finish Gantry & Glowing Trackside Light Pylons along the Custom Track
    const p0 = pts[0];
    const p1 = pts[Math.min(pts.length - 1, 2)];
    const startAngle = Math.atan2(p1.x - p0.x, p1.z - p0.z);

    const gantry = new THREE.Group();
    gantry.position.set(p0.x, 0, p0.z);
    gantry.rotation.y = startAngle;
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12.8, 1.1), cyanNeonMat);
      col.position.set(side * (ROAD_HALF_WIDTH + 0.9), 6.4, 0);
      gantry.add(col);
    }
    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.2, 1.4, 1.2),
      magentaNeonMat,
    );
    crossBar.position.set(0, 12.2, 0);
    gantry.add(crossBar);
    group.add(gantry);

    // Place clean instanced trackside neon light poles every ~110 m
    const polePositions: Array<{ x: number; z: number }> = [];
    let poleAcc = 45;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const seg = Math.hypot(b.x - a.x, b.z - a.z);
      poleAcc += seg;
      if (poleAcc >= 110 && seg > 1) {
        poleAcc = 0;
        const rx = -(b.z - a.z) / seg;
        const rz = (b.x - a.x) / seg;
        polePositions.push({ x: b.x + rx * (ROAD_HALF_WIDTH + 2.2), z: b.z + rz * (ROAD_HALF_WIDTH + 2.2) });
        polePositions.push({ x: b.x - rx * (ROAD_HALF_WIDTH + 2.2), z: b.z - rz * (ROAD_HALF_WIDTH + 2.2) });
      }
    }
    if (polePositions.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.18, 0.24, 9.5, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
      const lampGeo = new THREE.BoxGeometry(0.9, 0.32, 0.9);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
      const poles = new THREE.InstancedMesh(poleGeo, poleMat, polePositions.length);
      const lamps = new THREE.InstancedMesh(lampGeo, lampMat, polePositions.length);
      poles.frustumCulled = false;
      lamps.frustumCulled = false;
      for (let i = 0; i < polePositions.length; i++) {
        _dummy.position.set(polePositions[i].x, 4.75, polePositions[i].z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        poles.setMatrixAt(i, _dummy.matrix);
        _dummy.position.set(polePositions[i].x, 9.6, polePositions[i].z);
        _dummy.updateMatrix();
        lamps.setMatrixAt(i, _dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      lamps.instanceMatrix.needsUpdate = true;
      group.add(poles, lamps);
    }

    this.customTrackGroup = group;
    this.scene.add(group);

    // Teleport player cleanly onto custom track start facing the exact initial tangent
    this.px = p0.x;
    this.pz = p0.z;
    this.py = 0;
    this.pVy = 0;
    this.pHeading = startAngle;
    this.pSpeed = 0;
    this.pSteerInput = 0;
    this.pDriftSlip = 0;
    this.pGear = 1;
    this.pRpm = 1150;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.set(0, this.pHeading, 0);
    this.cachedRoutePoints = pts;
    this.showBanner(`CUSTOM TRACK LOADED: ${track.name.toUpperCase()}`, 'cyan', 2.8);
  }

  public teleportTo(x: number, z: number, heading?: number) {
    if (this.customTrack && this.customTrack.points.length >= 2) {
      const proj = projectOntoCustomTrack(this.customTrack.points, x, z);
      this.px = proj.closestX;
      this.pz = proj.closestZ;
      this.py = 0;
      this.pVy = 0;
      this.pHeading = heading !== undefined ? heading : Math.atan2(proj.dirX, proj.dirZ);
      this.pSpeed = 0;
      this.pSteerInput = 0;
      this.pDriftSlip = 0;
      this.pGear = 1;
      this.pRpm = 1150;
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.set(0, this.pHeading, 0);
      this.snapCameraBehindPlayer();
      this.recomputeDynamicRoute();
      return;
    }
    const proj = projectOntoRoadNetwork(x, z, this.world.isBridgeOpen());
    const useX = proj.dist > ROAD_HALF_WIDTH ? proj.closestX : x;
    const useZ = proj.dist > ROAD_HALF_WIDTH ? proj.closestZ : z;
    this.px = useX;
    this.pz = useZ;
    this.py = getRockportGroundHeight(useX, useZ);
    this.pVy = 0;
    this.pHeading = heading !== undefined ? heading : Math.atan2(proj.dirX, proj.dirZ);
    this.pSpeed = 0;
    this.pSteerInput = 0;
    this.pDriftSlip = 0;
    this.pGear = 1;
    this.pRpm = 1150;
    this.pShiftTimer = 0;
    this.pShiftCooldown = 0;
    this.pShiftFlash = 0;
    this.pAirflowIntensity = 0;
    this.pAeroForceKn = 0;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.set(0, this.pHeading, 0);
    this.snapCameraBehindPlayer();
    if (this.gpsTarget && Math.hypot(this.px - this.gpsTarget.x, this.pz - this.gpsTarget.z) < 40) {
      this.gpsTarget = null;
    }
    this.lastRouteX = Infinity;
    this.lastRouteZ = Infinity;
    this.recomputeDynamicRoute();
  }

  private snapCameraBehindPlayer() {
    // Canonical Three.js -Z forward quaternion aligned strictly with the vehicle's driving heading
    _camHeadingQuat.setFromAxisAngle(_upAxis, this.pHeading + Math.PI);
    this.camTrailQuat.copy(_camHeadingQuat);
    this.camTrailQuatInit = true;
    _camForward.set(0, 0, -1).applyQuaternion(_camHeadingQuat);

    const isHood = this.cameraMode === 'hood';
    const isBumper = this.cameraMode === 'bumper';
    const isWheel = this.cameraMode === 'wheel';
    const back =
      this.cameraMode === 'far'
        ? 7.8
        : this.cameraMode === 'close'
          ? 5.0
          : isHood
            ? -0.78
            : isBumper
              ? -2.05
              : isWheel
                ? 2.35
                : 6.2;
    const h =
      this.cameraMode === 'far'
        ? 2.85
        : this.cameraMode === 'close'
          ? 1.95
          : isHood
            ? 1.24
            : isBumper
              ? 0.58
              : isWheel
                ? 0.62
                : 2.35;
    const lookDist = isHood ? 24.0 : isBumper ? 28.0 : isWheel ? 14.0 : 8.0;
    const lookY = isHood ? 1.05 : isBumper ? 0.62 : isWheel ? 0.65 : 1.1;

    _camOffset.set(isWheel ? -1.72 : 0, h, back).applyQuaternion(_camHeadingQuat);
    const camX = this.px + _camOffset.x;
    const camZ = this.pz + _camOffset.z;
    const camGroundY = this.customTrack ? 0 : getRockportGroundHeight(camX, camZ);
    const carGroundY = this.customTrack ? 0 : getRockportGroundHeight(this.px, this.pz);
    const minGroundClear = isHood ? 0.95 : isBumper ? 0.45 : isWheel ? 0.48 : 1.4;
    const camY = Math.max(this.py + _camOffset.y, Math.max(camGroundY, carGroundY) + minGroundClear);

    this.camPos.set(camX, camY, camZ);
    this.camLook.set(
      this.px + _camForward.x * lookDist,
      this.py + lookY,
      this.pz + _camForward.z * lookDist,
    );
    this.currentFov = isBumper ? 64 : isHood ? 62 : 60;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.camLook);
    this.camVel.set(0, 0, 0);
    this.camTrailHeading = this.pHeading;
    this.camCornerYaw = 0;
    this.camLateralLead = 0;
    this.camRollRad = 0;
  }

  private syncFreeLookFromCamera() {
    const dx = this.camera.position.x - this.px;
    const dy = this.camera.position.y - (this.py + 1.05);
    const dz = this.camera.position.z - this.pz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 1.8) {
      this.freeLookYaw = Math.atan2(dx, dz);
      const horiz = Math.hypot(dx, dz) || 0.001;
      this.freeLookPitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), 0.14, 1.25);
      this.freeLookDist = THREE.MathUtils.clamp(dist, 5.2, 13.5);
    } else {
      this.freeLookYaw = this.pHeading + Math.PI + 0.42;
      this.freeLookPitch = 0.28;
      this.freeLookDist = 6.6;
    }
  }

  public toggleFreeLookLock(): boolean {
    this.freeLookLocked = !this.freeLookLocked;
    if (this.freeLookLocked) {
      if (this.freeLookBlend < 0.08) {
        this.syncFreeLookFromCamera();
      }
      this.freeLookDist = THREE.MathUtils.clamp(this.freeLookDist, 5.6, 10.5);
      this.showBanner('CAMERA · 360° ORBIT VIEW · DRAG / Q·E / SCROLL', 'cyan', 1.8);
    } else {
      this.freeLookHoldTimer = 0;
      this.freeLookBlend = 0;
      this.showBanner('CAMERA · DYNAMIC CHASE', 'cyan', 1.3);
    }
    this.emitHudSnapshot();
    return this.freeLookLocked;
  }

  public setCameraMode(mode: CameraMode): CameraMode {
    this.freeLookLocked = false;
    this.freeLookHoldTimer = 0;
    this.freeLookBlend = 0;
    this.cameraMode = mode;
    const labels: Record<CameraMode, string> = {
      chase: 'CAMERA · DYNAMIC CHASE',
      close: 'CAMERA · CLOSE CHASE',
      hood: 'CAMERA · HOOD / BUMPER CAM',
      bumper: 'CAMERA · LOW BUMPER CAM',
      wheel: 'CAMERA · WHEEL CAM',
      cinematic: 'CAMERA · CINEMATIC',
      far: 'CAMERA · FAR CHASE',
      drift: 'CAMERA · DRIFT CHASE',
    };
    this.showBanner(labels[mode], 'cyan', 1.35);
    this.emitHudSnapshot();
    return this.cameraMode;
  }

  public cycleCameraMode(): CameraMode {
    // Clean [C] toggle cycle: Dynamic Chase -> Close Hood/Bumper Cam -> 360° Orbit View -> Dynamic Chase
    if (this.freeLookLocked || this.freeLookBlend > 0.15) {
      this.freeLookLocked = false;
      this.freeLookHoldTimer = 0;
      this.freeLookBlend = 0;
      return this.setCameraMode('chase');
    }
    if (this.cameraMode === 'hood' || this.cameraMode === 'bumper') {
      this.freeLookLocked = true;
      this.freeLookYaw = this.pHeading + Math.PI + 0.42;
      this.freeLookPitch = 0.28;
      this.freeLookDist = 6.6;
      this.freeLookHoldTimer = 0;
      this.showBanner('CAMERA · 360° ORBIT VIEW · DRAG / Q·E / SCROLL', 'cyan', 1.8);
      this.emitHudSnapshot();
      return this.cameraMode;
    }
    return this.setCameraMode('hood');
  }

  public showBanner(text: string, tone: HudSnapshot['bannerTone'] = 'amber', duration = 2.6) {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  public setWeatherMode(mode: WeatherMode, instant = false) {
    this.weatherMode = mode;
    const snapNow =
      instant ||
      this.viewMode === 'promo' ||
      this.viewMode === 'prologue' ||
      this.viewMode === 'cutscene';
    if (mode === 'day') {
      if (snapNow) {
        this.timeOfDay = 13.5;
        this.targetTimeOfDay = null;
      } else {
        this.targetTimeOfDay = 13.5;
      }
    } else if (mode === 'night') {
      if (snapNow) {
        this.timeOfDay = 23.0;
        this.targetTimeOfDay = null;
      } else {
        this.targetTimeOfDay = 23.0;
      }
    } else if (mode === 'rain') {
      if (snapNow) {
        this.timeOfDay = 18.2;
        this.targetTimeOfDay = null;
      } else {
        this.targetTimeOfDay = 18.2;
      }
    } else {
      this.targetTimeOfDay = null;
    }
    const labels: Record<WeatherMode, { text: string; tone: HudSnapshot['bannerTone'] }> = {
      auto: { text: 'ROCKPORT TIME · REAL-TIME DAY/NIGHT CYCLE', tone: 'cyan' },
      day: { text: 'ROCKPORT TIME · GLIDING TO HIGH NOON', tone: 'amber' },
      night: { text: 'ROCKPORT TIME · GLIDING TO MIDNIGHT', tone: 'cyan' },
      rain: { text: 'ROCKPORT WEATHER · EVENING STORM', tone: 'cyan' },
    };
    this.showBanner(labels[mode].text, labels[mode].tone, 1.8);
    this.emitHudSnapshot();
  }

  public setTimeOfDayHours(hours: number) {
    if (!Number.isFinite(hours)) return;
    this.timeOfDay = ((hours % 24) + 24) % 24;
    this.targetTimeOfDay = null;
    this.emitHudSnapshot();
  }

  private triggerDirectorCut(opts: {
    kind: CinematicCutKind;
    duration: number;
    targetTimeScale: number;
    focusX: number;
    focusY: number;
    focusZ: number;
    focusHeading: number;
    label: string;
    subtitle?: string;
    tiltRad?: number;
    letterbox: boolean;
    priority?: 'high' | 'normal';
  }) {
    if (this.viewMode !== 'playing' || this.standoffTimer > 0) return;
    if (opts.priority !== 'high') {
      if (this.directorCut !== null) return;
      if (this.directorCutCooldown > 0) return;
    } else if (this.directorCut?.kind === 'police_spot' && opts.kind !== 'police_spot') {
      return;
    }

    this.directorCut = {
      kind: opts.kind,
      timer: opts.duration,
      duration: opts.duration,
      targetTimeScale: THREE.MathUtils.clamp(opts.targetTimeScale, 0.25, 1.0),
      focusX: opts.focusX,
      focusY: opts.focusY,
      focusZ: opts.focusZ,
      focusHeading: opts.focusHeading,
      label: opts.label,
      subtitle: opts.subtitle,
      orbitAngle: Math.random() < 0.5 ? -0.55 : 0.55,
      tiltRad: opts.tiltRad ?? 0,
      letterbox: opts.letterbox,
    };
    this.directorCutCooldown = opts.kind === 'nearmiss' ? 2.4 : 1.6;
  }

  public cycleWeatherMode(): WeatherMode {
    const order: WeatherMode[] = ['auto', 'day', 'night', 'rain'];
    const next = order[(order.indexOf(this.weatherMode) + 1) % order.length];
    this.setWeatherMode(next);
    return next;
  }

  private getActiveWeatherPhase(): ActiveWeatherPhase {
    const h = ((this.timeOfDay % 24) + 24) % 24;
    if (h >= 7.5 && h < 17.0) return 'day';
    if ((h >= 5.4 && h < 7.5) || (h >= 17.0 && h < 19.6)) return 'sunset';
    return 'night';
  }

  private getWeatherHudState(): WeatherHudState {
    const hNorm = ((this.timeOfDay % 24) + 24) % 24;
    const hrs = Math.floor(hNorm);
    const mins = Math.floor((hNorm - hrs) * 60);
    return {
      mode: this.weatherMode,
      phase: this.getActiveWeatherPhase(),
      isRaining: this.rainIntensity > 0.2,
      rainIntensity: this.rainIntensity,
      timeOfDay: hNorm,
      clockText: `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`,
    };
  }

  private initRainSystem() {
    const count = this.rainCount;
    this.rainPositions = new Float32Array(count * 6);
    this.rainVelocities = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 110;
      const ry = Math.random() * 42;
      const rz = (Math.random() - 0.5) * 110;
      this.rainVelocities[i] = 34 + Math.random() * 18;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx;
      this.rainPositions[idx + 4] = ry - 2.1;
      this.rainPositions[idx + 5] = rz;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  private updateWeatherAndAtmosphere(rawDt: number) {
    this.weatherElapsed += rawDt;

    // 1. Gradual Real-Time Day-to-Night Cycle (Morning -> High Noon -> Golden Sunset -> Deep Dusk -> Midnight -> Dawn)
    let targetRain = 0;
    if (this.weatherMode === 'auto') {
      // Smooth continuous 24-hour cycle every 210 seconds (~8.75s per game hour, zero snapping)
      this.timeOfDay = (this.timeOfDay + (24 / 210) * rawDt) % 24;
      this.autoRainClock = (this.autoRainClock + rawDt) % 66;
      // Periodic passing rainstorms: dry 44s -> rain 22s
      targetRain = this.autoRainClock >= 44 ? 0.92 : 0;
    } else {
      if (this.targetTimeOfDay !== null) {
        // Shortest circular glide across the 24-hour dial so manual mode changes never snap abruptly
        let delta = ((this.targetTimeOfDay - this.timeOfDay + 36) % 24) - 12;
        if (Math.abs(delta) < 0.03) {
          this.timeOfDay = this.targetTimeOfDay;
          this.targetTimeOfDay = null;
        } else {
          const step = Math.sign(delta) * Math.min(Math.abs(delta), Math.max(1.2, Math.abs(delta) * 0.92) * rawDt * 2.2);
          this.timeOfDay = (this.timeOfDay + step + 24) % 24;
        }
      }
      if (this.weatherMode === 'rain') {
        targetRain = 1.0;
      } else {
        targetRain = 0;
      }
    }

    this.rainIntensity = THREE.MathUtils.damp(this.rainIntensity, targetRain, 1.25, rawDt);

    // 2. Compute smooth solar elevation & Day / Sunset / Night blending weights
    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle); // +1 noon, 0 sunrise/sunset, -1 midnight
    const sunHoriz = Math.cos(sunAngle);

    const dayWeight = THREE.MathUtils.smoothstep(sunElev, -0.05, 0.38);
    const nightWeight = THREE.MathUtils.smoothstep(-sunElev, -0.02, 0.34);
    const sunsetWeight = Math.max(0, 1 - Math.abs(sunElev - 0.05) / 0.32) * (1 - nightWeight * 0.75);
    const rainMix = this.rainIntensity * 0.78;

    // 3. Procedural Sky Dome colors & uniforms
    _skyZenith.copy(_nightZenith).lerp(_dayZenith, dayWeight).lerp(_sunsetZenith, sunsetWeight * 0.65);
    _skyHorizon.copy(_nightHorizon).lerp(_dayHorizon, dayWeight).lerp(_sunsetHorizon, sunsetWeight * 0.88);
    if (rainMix > 0.01) {
      _colorTmp.copy(_rainNightZenith).lerp(_rainZenith, dayWeight);
      _skyZenith.lerp(_colorTmp, rainMix);
      _colorTmp.copy(_rainNightHorizon).lerp(_rainHorizon, dayWeight);
      _skyHorizon.lerp(_colorTmp, rainMix);
    }

    // Active celestial direction (sun by day, moon opposite at night) with authentic lengthening dusk/dawn shadows
    const isNightSky = sunElev < -0.08;
    const bodyElev = isNightSky ? Math.max(0.20, -sunElev) : Math.max(0.10, sunElev);
    const bodyHoriz = isNightSky ? -sunHoriz : sunHoriz;
    _v3A.set(bodyHoriz * 0.88, bodyElev, 0.38).normalize();
    this.sunArcDir.copy(_v3A);

    const uniforms = this.world.skyUniforms;
    uniforms.uZenithColor.value.copy(_skyZenith);
    uniforms.uHorizonColor.value.copy(_skyHorizon);
    uniforms.uSunDir.value.copy(_v3A);
    uniforms.uSunColor.value
      .copy(isNightSky ? _moonCol : _sunDayCol)
      .lerp(_sunSunsetCol, isNightSky ? 0 : sunsetWeight * 0.85);
    uniforms.uSunIntensity.value = (isNightSky ? 0.75 : 1.0) * (1 - this.rainIntensity * 0.78);
    uniforms.uStarIntensity.value = nightWeight * (1 - this.rainIntensity * 0.85);
    uniforms.uOvercast.value = this.rainIntensity;
    uniforms.uTime.value = this.weatherElapsed;

    // 4. Directional Sun/Moon Key Light, Hemisphere Fill, Exposure & Tunnel Override
    this.tunnelFactor = THREE.MathUtils.damp(this.tunnelFactor, this.inTunnel ? 1 : 0, 4.5, rawDt);

    _sunCol.copy(_moonCol).lerp(_sunDayCol, dayWeight).lerp(_sunSunsetCol, sunsetWeight * 0.78);
    _sunCol.lerp(_rainLightCol, this.rainIntensity * 0.55);
    this.sunLight.color.copy(_sunCol);

    const baseSunIntensity =
      THREE.MathUtils.lerp(0.58, 2.8, dayWeight) *
      (1 - this.rainIntensity * 0.44);
    this.sunLight.intensity = THREE.MathUtils.lerp(baseSunIntensity, 0.42, this.tunnelFactor);

    // Keep shadow frustum anchored on player while sun/moon arcs overhead (long shadows at sunrise/sunset, crisp at noon)
    this.sunLight.position.set(
      this.px + this.sunArcDir.x * 135,
      this.py + Math.max(30, this.sunArcDir.y * 145),
      this.pz + this.sunArcDir.z * 135,
    );
    this.sunLight.target.position.set(this.px, this.py, this.pz);

    _hemiSky.copy(_hemiNightSky).lerp(_hemiDaySky, dayWeight).lerp(_hemiSunsetSky, sunsetWeight * 0.6);
    _hemiSky.lerp(_hemiRainSky, this.rainIntensity * 0.5);
    _hemiGnd.copy(_hemiNightGnd).lerp(_hemiDayGnd, dayWeight).lerp(_hemiSunsetGnd, sunsetWeight * 0.5);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGnd);

    const baseHemiIntensity = THREE.MathUtils.lerp(0.62, 1.32, dayWeight) * (1 - this.rainIntensity * 0.22);
    this.hemiLight.intensity = THREE.MathUtils.lerp(baseHemiIntensity, 0.52, this.tunnelFactor);

    this.tunnelFillLight.color.setHex(this.inBasement ? 0xdff6ff : 0xffb86c);
    this.tunnelFillLight.intensity = this.tunnelFactor * (this.inBasement ? 34 : 26);
    this.tunnelFillLight.position.set(this.px, this.py + (this.inBasement ? 5.6 : 7.2), this.pz);

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.96, 1.14, dayWeight),
      0.98,
      this.rainIntensity * 0.65,
    );

    // 5. Dynamic Fog & Background Horizon Continuity
    const liveBiome = getBiomeAt(this.px, this.pz);
    if (!this.customTrack && liveBiome !== this.currentBiome) {
      this.currentBiome = liveBiome;
      if (this.viewMode === 'playing' && !this.currentRace && this.bannerTimer <= 0.2) {
        const tone: HudSnapshot['bannerTone'] =
          liveBiome === 'downtown'
            ? 'cyan'
            : liveBiome === 'camden'
              ? 'emerald'
              : 'amber';
        this.showBanner(`ENTERING ${getBiomeDisplayName(liveBiome).toUpperCase()}`, tone, 2.4);
      }
    }

    if (this.customTrack) {
      _fogCol.setHex(0x0b1020);
    } else if (this.inBasement) {
      _fogCol.setHex(0x0c141d);
    } else if (this.inTunnel) {
      _fogCol.setHex(0x09071a);
    } else {
      _fogCol.copy(_skyHorizon);
    }
    this.biomeColorCurrent.lerp(_fogCol, Math.min(1, rawDt * (this.inTunnel ? 4.5 : 2.2)));
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.biomeColorCurrent);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.biomeColorCurrent);
      if (this.isStudioShowcaseMode()) {
        this.scene.fog.density = 0;
      } else {
        const weatherFog = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.00028, 0.00017, dayWeight),
          0.00046,
          this.rainIntensity,
        );
        this.scene.fog.density = THREE.MathUtils.lerp(weatherFog, 0.00072, this.tunnelFactor);
      }
    }

    // 6. Wet & Twilight Mirror-Reflective Obsidian Asphalt Clearcoat Sheen
    const inHarborDocks = getDistrictAt(this.px, this.pz) === 'camden';
    const asphaltReflect = Math.min(
      1,
      Math.max(
        0.68,
        this.rainIntensity,
        nightWeight * 0.94,
        sunsetWeight * 0.86,
        inHarborDocks ? 0.78 : 0,
      ),
    );
    this.world.roadMat.roughness = THREE.MathUtils.lerp(0.28, 0.032, asphaltReflect);
    this.world.roadMat.metalness = THREE.MathUtils.lerp(0.32, 0.76, asphaltReflect);
    this.world.roadMat.clearcoat = THREE.MathUtils.lerp(0.42, 1.0, asphaltReflect);
    this.world.roadMat.clearcoatRoughness = THREE.MathUtils.lerp(0.32, 0.032, asphaltReflect);
    this.world.roadMat.envMapIntensity = THREE.MathUtils.lerp(1.35, 2.88, asphaltReflect);

    this.world.interMat.roughness = THREE.MathUtils.lerp(0.28, 0.04, asphaltReflect);
    this.world.interMat.metalness = THREE.MathUtils.lerp(0.32, 0.74, asphaltReflect);
    this.world.interMat.clearcoat = THREE.MathUtils.lerp(0.42, 1.0, asphaltReflect);
    this.world.interMat.clearcoatRoughness = THREE.MathUtils.lerp(0.32, 0.04, asphaltReflect);
    this.world.interMat.envMapIntensity = THREE.MathUtils.lerp(1.35, 2.82, asphaltReflect);

    _waterCol.copy(_waterNightCol).lerp(_waterDayCol, dayWeight).lerp(_waterSunsetCol, sunsetWeight * 0.55);
    _waterCol.lerp(_waterRainCol, this.rainIntensity * 0.55);
    this.world.waterMat.color.copy(_waterCol);

    // 7. Progressive City Night-Lighting Fade (streetlamps, skyscraper windows, bridge lights & car headlights)
    this.nightCityGlow = THREE.MathUtils.smoothstep(
      nightWeight + sunsetWeight * 0.68 + this.rainIntensity * 0.28,
      0.04,
      0.82,
    );
    this.world.updateCityNightLighting(this.nightCityGlow);
    // Keep car metallic clearcoat & studio reflections crisp and lustrous across dusk, night & showroom
    this.scene.environmentIntensity = this.isStudioShowcaseMode()
      ? 0.75
      : THREE.MathUtils.lerp(1.32, 0.96, this.nightCityGlow);

    const headlightBoost = Math.max(this.nightCityGlow, this.tunnelFactor);
    const hlMat = this.headlightGlowMesh.material as THREE.MeshBasicMaterial;
    hlMat.opacity = THREE.MathUtils.lerp(0.04, 0.56, headlightBoost);
    if (this.viewMode === 'playing') {
      const beamScale = THREE.MathUtils.lerp(0.28, 0.92, headlightBoost);
      this.playerRig.headlightBeams.visible = headlightBoost > 0.08 || this.standoffTimer > 0;
      this.playerRig.headlightBeams.scale.set(
        beamScale,
        beamScale,
        THREE.MathUtils.lerp(0.32, 0.98, headlightBoost),
      );
      const trafficLightsOn = headlightBoost > 0.14;
      const tBeamScale = THREE.MathUtils.lerp(0.35, 1.05, headlightBoost);
      for (let i = 0; i < this.traffic.length; i++) {
        const rig = this.traffic[i].rig;
        rig.headlightBeams.visible = trafficLightsOn;
        if (trafficLightsOn) rig.headlightBeams.scale.set(tBeamScale, tBeamScale, tBeamScale);
      }
      for (let i = 0; i < this.patrolCops.length; i++) {
        const rig = this.patrolCops[i].rig;
        rig.headlightBeams.visible = trafficLightsOn;
        if (trafficLightsOn) rig.headlightBeams.scale.set(tBeamScale, tBeamScale, tBeamScale);
      }
    }

    // 8. 3D Falling Rain Streaks (single draw call, wraps cleanly around player, pauses inside tunnels/garage)
    const effectiveRain = this.isStudioShowcaseMode()
      ? 0
      : this.rainIntensity * (1 - this.tunnelFactor);
    if (effectiveRain > 0.025) {
      this.rainLines.visible = true;
      this.rainMat.opacity = Math.min(0.62, effectiveRain * 0.56);

      const cx = this.px;
      const cy = this.py;
      const cz = this.pz;
      const halfBox = 55;
      const heightBox = 40;
      const windX = -4.5 - Math.sin(this.pHeading) * Math.min(18, Math.abs(this.pSpeed) * 0.22);
      const windZ = -2.2 - Math.cos(this.pHeading) * Math.min(18, Math.abs(this.pSpeed) * 0.22);
      const streakLen = 1.6 + effectiveRain * 1.4;
      const pos = this.rainPositions;
      const vels = this.rainVelocities;

      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        const vy = vels[i];
        let x = pos[idx] + windX * rawDt;
        let y = pos[idx + 1] - vy * rawDt;
        let z = pos[idx + 2] + windZ * rawDt;

        if (y < cy - 2) {
          y = cy + heightBox * (0.65 + Math.random() * 0.35);
          x = cx + (Math.random() - 0.5) * halfBox * 2;
          z = cz + (Math.random() - 0.5) * halfBox * 2;
        }
        if (x < cx - halfBox) x += halfBox * 2;
        else if (x > cx + halfBox) x -= halfBox * 2;
        if (z < cz - halfBox) z += halfBox * 2;
        else if (z > cz + halfBox) z -= halfBox * 2;

        pos[idx] = x;
        pos[idx + 1] = y;
        pos[idx + 2] = z;
        pos[idx + 3] = x + windX * 0.045;
        pos[idx + 4] = y - streakLen;
        pos[idx + 5] = z + windZ * 0.045;
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }
  }

  public startRaceEvent(
    event: RaceEvent,
    activeCar: OwnedCar,
    seriesInfo?: { leg: number; total: number },
  ) {
    this.clearActiveRace();
    this.endPursuitSilently();
    this.rebuildPlayerCar(activeCar);

    this.currentRace = event;
    this.currentChallenge = null;
    this.isFinalEscape = false;
    this.world.setBridgeOpen(false);
    this.raceElapsed = 0;
    this.racePeakSpeedMph = 0;
    this.raceLap = 1;
    this.raceWpIdx = 1;
    this.raceTimeRemaining = event.startTimeLimit ?? 0;
    this.raceSpeedtrapTotal = 0;
    this.raceDriftBanked = 0;
    this.raceDriftWallResetFlash = 0;
    this.raceSectorIndex = 1;
    this.raceSectorDeltaSec = null;
    this.raceDragBlowoutRisk = 0;
    this.raceDuelGapM = 0;
    this.pDriftScore = 0;
    this.pDriftMultiplier = 1.0;
    this.pDriftComboTimer = 0;
    this.sabotageTriggered = false;
    this.sabotageStage = 0;
    this.sabotageTimer = 0;
    this.sabotageStalledSec = 0;
    this.sabotageWarning = null;
    this.pNitrous = 1.0;
    this.pSpeedbreaker = 1.0;
    this.pTirePunctureSec = 0;
    this.pGear = 1;

    const bossRival = event.bossRank
      ? BLACKLIST_RIVALS.find((r) => r.rank === event.bossRank)
      : event.isPrologueRazor
        ? BLACKLIST_RIVALS.find((r) => r.rank === 1)
        : null;

    if (event.isBossEvent && bossRival) {
      const idxInSeries = bossRival.bossEvents.indexOf(event.id);
      this.activeBossSeriesLeg = seriesInfo?.leg ?? (idxInSeries >= 0 ? idxInSeries + 1 : 1);
      this.activeBossSeriesTotal = seriesInfo?.total ?? bossRival.bossEvents.length;
    } else {
      this.activeBossSeriesLeg = undefined;
      this.activeBossSeriesTotal = undefined;
    }

    const triggerStandoff = Boolean(bossRival && (event.isBossEvent || event.isPrologueRazor));

    const isPursuitRace = event.type === 'bountyRun' || event.type === 'takedown';
    this.racePursuitPhase = 'objective';
    this.activeDispatchPrecinctName = '';

    const startWp = event.waypoints[0];
    const nextWp = event.waypoints[1] ?? event.waypoints[0];
    const stationDef = event.stationId ? getPoliceStationById(event.stationId) : undefined;
    const startHeading = stationDef
      ? stationDef.yaw
      : Math.atan2(nextWp.x - startWp.x, nextWp.z - startWp.z);
    const rightX = Math.cos(startHeading);
    const rightZ = -Math.sin(startHeading);
    const fwdX = Math.sin(startHeading);
    const fwdZ = Math.cos(startHeading);

    // Side-by-side dramatic starting grid for Blacklist Boss Showdowns; street launch outside PD precinct for Bounty Run / Takedown!
    if (isPursuitRace && stationDef) {
      this.teleportTo(
        stationDef.roadX + Math.sin(startHeading) * 18,
        stationDef.roadZ + Math.cos(startHeading) * 18,
        startHeading,
      );
      this.activeDispatchPrecinctName = stationDef.name;
    } else if (triggerStandoff) {
      this.teleportTo(startWp.x - rightX * 2.35, startWp.z - rightZ * 2.35, startHeading);
    } else {
      this.teleportTo(startWp.x, startWp.z, startHeading);
    }

    // Spawn AI opponents
    for (let i = 0; i < event.opponentsCount; i++) {
      const rivalSpec =
        i === 0 && bossRival
          ? getCarSpec(bossRival.carSpecId)
          : CAR_SPECS[Math.min(CAR_SPECS.length - 2, Math.max(0, 17 - event.unlockRank + i))];
      const rivalVisuals =
        i === 0 && bossRival
          ? bossRival.visuals
          : {
              ...rivalSpec.defaultVisuals,
              paintColor: ['#b8252a', '#1d4ea8', '#d98a1b', '#7cb518'][i % 4],
            };

      // Prologue Razor drives a dark Mustang GT while player is in the BMW M3 GTR!
      const usePrologueMustang = event.isPrologueRazor && i === 0;
      const finalSpec = usePrologueMustang ? getCarSpec('mustang_gt') : rivalSpec;
      const finalVis = usePrologueMustang
        ? { ...finalSpec.defaultVisuals, paintColor: '#191b1f', secondaryColor: '#b8252a', vinyl: 'flames' as const }
        : rivalVisuals;

      const rig = buildVehicleMesh(finalSpec, finalVis, { maxAniso: this.maxAniso });
      const laneOff = triggerStandoff && i === 0 ? 2.35 : i % 2 === 0 ? 4.2 : -4.2;
      const backOff = triggerStandoff && i === 0 ? 0 : -7 * (Math.floor(i / 2) + 1);
      const ax = startWp.x + rightX * laneOff + fwdX * backOff;
      const az = startWp.z + rightZ * laneOff + fwdZ * backOff;
      const ay = getRockportGroundHeight(ax, az);
      rig.group.position.set(ax, ay, az);
      rig.group.rotation.y = startHeading;
      this.scene.add(rig.group);

      const playerMax = this.pMaxSpeedMs;
      const diffCfg = getDifficultyConfig(this.difficulty);
      // In Act 1 Prologue, pace Razor slightly behind the player's tuned M3 GTR until sabotage triggers
      const diffScale = event.isPrologueRazor
        ? 0.87
        : (0.78 + event.aiDifficulty * 0.25) * diffCfg.aiPaceMult;
      const isBossAi = i === 0 && !!bossRival;
      this.aiRacers.push({
        id: `ai_${i}`,
        name: isBossAi && bossRival ? bossRival.name : `Street Racer ${i + 1}`,
        rig,
        x: ax,
        z: az,
        heading: startHeading,
        speed: 0,
        maxSpeed: Math.max(46, playerMax * diffScale * (0.97 + i * 0.02)),
        accel: (16 + event.aiDifficulty * 16) * (event.isPrologueRazor ? 1 : diffCfg.aiPaceMult),
        waypointIdx: 1,
        lap: 1,
        finished: false,
        eliminated: false,
        speedtrapTotal: 0,
        driftScore: 0,
        laneOffset: laneOff * 0.7,
        paintColor: isBossAi ? '#E62E2D' : finalVis.paintColor,
        isBoss: isBossAi,
        bossRank: isBossAi && bossRival ? bossRival.rank : undefined,
        gapM: 0,
      });
    }

    // Universal AAA 3-Shot Pre-Race Cinematic Intro Sequence for EVERY Race & Blacklist Boss Battle!
    const eventTypeLabels: Record<RaceEvent['type'], string> = {
      sprint: 'ROCKPORT SPRINT',
      circuit: 'ROCKPORT CIRCUIT',
      drag: 'ROCKPORT DRAG RUN',
      speedtrap: 'SPEED TRAP RUN',
      tollbooth: 'TOLLBOOTH TIME TRIAL',
      knockout: 'LAP KNOCKOUT',
      drift: 'DRIFT SHOWDOWN',
      timeTrial: 'GOLD SECTOR TIME TRIAL',
      endurance: 'ROCKPORT ENDURANCE',
      duel: '1V1 HEAD-TO-HEAD DUEL',
      bountyRun: 'POLICE BOUNTY RUN',
      takedown: 'POLICE TAKEDOWN BLAST',
    };
    const districtLabel =
      event.district === 'downtown'
        ? 'Downtown Rockport'
        : event.district === 'camden'
          ? 'Camden Harbor & Docks'
          : 'Midtown & Rockport Heights';

    this.directorCut = null;
    this.timeScale = 1.0;

    if (!this.customTrack) {
      this.standoffDuration = 5.2;
      this.standoffTimer = this.standoffDuration;
      this.standoffLastBeepSec = 4;
      if (triggerStandoff && bossRival) {
        const spec = event.isPrologueRazor
          ? getCarSpec('mustang_gt')
          : getCarSpec(bossRival.carSpecId);
        const leg = this.activeBossSeriesLeg;
        const total = this.activeBossSeriesTotal;
        const isRazorFinale = bossRival.rank === 1 && !event.isPrologueRazor;
        this.standoffRival = {
          rank: bossRival.rank,
          name: bossRival.name,
          alias: bossRival.alias,
          carLabel: `${spec.brand} ${spec.name}`,
          territory: event.isPrologueRazor
            ? 'Rockport Docks Pink-Slip Run'
            : bossRival.territoryLabel,
          quote: event.isPrologueRazor
            ? 'Nice BMW M3 GTR. Pink-slip rules—winner takes the loser’s ride. Let’s see if your engine lasts the stretch.'
            : bossRival.quote,
          stakesLabel: event.isPrologueRazor
            ? 'PINK-SLIP STAKES · WINNER TAKES THE LOSER’S CAR'
            : isRazorFinale
              ? `5-RACE GRAND FINALE · RACE ${leg ?? 1} OF ${total ?? 5} · RECLAIM YOUR BMW M3 GTR`
              : `BLACKLIST #${bossRival.rank} SHOWDOWN · RACE ${leg ?? 1} OF ${total ?? 2} · ${bossRival.seriesRewardLabel.toUpperCase()}`,
          eventName: event.name,
          eventTypeLabel: event.isPrologueRazor
            ? 'PROLOGUE PINK-SLIP'
            : isRazorFinale
              ? `GRAND FINALE · RACE ${leg ?? 1}/${total ?? 5}`
              : `BOSS SERIES · RACE ${leg ?? 1}/${total ?? 2}`,
          isBossShowdown: true,
          seriesLeg: leg,
          seriesTotal: total,
          seriesRewardLabel: event.isPrologueRazor ? 'BMW M3 GTR Pink Slip' : bossRival.seriesRewardLabel,
        };
      } else {
        const leadRival = this.aiRacers[0];
        const diffCfg = getDifficultyConfig(this.difficulty);
        const purse = Math.round(event.cashReward * diffCfg.rewardMult);
        const bounty = Math.round(event.bountyReward * diffCfg.rewardMult);
        this.standoffRival = {
          rank: event.unlockRank,
          name: leadRival
            ? `${leadRival.name}${event.opponentsCount > 1 ? ` + ${event.opponentsCount - 1} RIVALS` : ''}`
            : 'SOLO TIME ATTACK',
          alias: eventTypeLabels[event.type],
          carLabel:
            event.opponentsCount > 0
              ? `${event.opponentsCount + 1}-CAR STARTING GRID`
              : 'TIMED STREET RUN',
          territory: districtLabel,
          quote:
            event.type === 'drag'
              ? 'Watch the 3-light launch tree and hit [E] inside the green RPM shift window without blowing the engine.'
              : event.type === 'speedtrap'
                ? 'Carry maximum exit velocity through every radar gantry across Rockport.'
                : event.type === 'tollbooth'
                  ? 'Beat the clock to every Rockport checkpoint—every second counts.'
                  : event.type === 'drift'
                    ? 'Pitch the tail wide, chain high-angle multipliers, and bank cleanly—wall hits wipe unbanked points.'
                    : event.type === 'timeTrial'
                      ? 'Solo clock attack across Rockport sectors—keep every split green to beat Gold Target.'
                      : event.type === 'endurance'
                        ? 'Multi-district marathon across Rockport City—manage Nitrous and survive dense highway traffic.'
                          : event.type === 'duel'
                            ? 'One-on-one street outrun—pull clear and break your rival on the Rockport asphalt.'
                            : event.type === 'bountyRun'
                              ? `Scramble units from ${(stationDef?.name ?? 'Rockport PD')}, rack up ${(event.targetBounty ?? 5000).toLocaleString()} Bounty, then evade or dock in a Safehouse!`
                              : event.type === 'takedown'
                                ? `Ram, shunt, or drop Pursuit Breakers onto ${event.targetTakedowns ?? 2} Rockport PD cruisers from ${(stationDef?.name ?? 'Rockport PD')}, then escape before time expires!`
                                : 'Engines live on the Rockport grid. Claim the apex out of turn one.',
          stakesLabel: `$${purse.toLocaleString()} PURSE · +${bounty.toLocaleString()} BOUNTY`,
          eventName: event.name,
          eventTypeLabel: eventTypeLabels[event.type],
          isBossShowdown: false,
        };
      }
    } else {
      this.standoffTimer = 0;
      this.standoffRival = null;
    }

    if (isPursuitRace) {
      // Launch immediately with precinct interceptors scrambling from the nearby Rockport Police Station!
      this.standoffTimer = 0;
      this.standoffRival = null;
      this.raceTimeRemaining = event.startTimeLimit ?? 180;
      this.dispatchPursuitFromStation(event.stationId, event.startHeat ?? 2);
    }

    this.recomputeDynamicRoute();
    this.updateCheckpointGateMesh();
    this.viewMode = 'playing';
    this.sound.unlock();
    this.sound.setMusicMood(isPursuitRace ? 'pursuit' : 'race', true);
    if (this.standoffTimer <= 0 && !isPursuitRace) {
      this.showBanner(
        event.type === 'drag'
          ? 'DRAG RACE — SHIFT UP [E] IN GREEN RPM ZONE'
          : `${event.name.toUpperCase()} — GO!`,
        'amber',
        3.0,
      );
    }
    this.emitHudSnapshot();
  }

  public skipStandoff() {
    if (this.standoffTimer <= 0) return;
    this.standoffTimer = 0;
    this.standoffRival = null;
    // Launch exhaust backfire burst on immediate skip-to-GO
    const bx = this.px - Math.sin(this.pHeading) * 2.35;
    const bz = this.pz - Math.cos(this.pHeading) * 2.35;
    this.emitParticles(bx, this.py + 0.42, bz, 10, 0x38bdf8, 8.5, 0.42);
    this.emitParticles(bx, this.py + 0.45, bz, 8, 0xf97316, 7.2, 0.36);
    this.sound.playChime('checkpoint');
    this.showBanner(
      this.currentRace?.type === 'drag'
        ? 'DRAG RACE — SHIFT UP [E] IN GREEN RPM ZONE!'
        : `${(this.currentRace?.name ?? 'ROCKPORT RACE').toUpperCase()} — GO!`,
      'amber',
      2.4,
    );
    this.emitHudSnapshot();
  }

  public setDefeatedBlacklistRanks(defeatedRanks: number[], targetRank: number) {
    const keyBefore = `${this.targetBlacklistRank}:${this.defeatedBlacklistRanks.join(',')}`;
    const keyAfter = `${targetRank}:${defeatedRanks.join(',')}`;
    if (keyBefore === keyAfter && this.roamingRivals.length > 0) return;
    this.defeatedBlacklistRanks = [...defeatedRanks];
    this.targetBlacklistRank = targetRank;
    this.rebuildRoamingRivals();
  }

  private createRivalBadgeSprite(rank: number, name: string): {
    sprite: THREE.Sprite;
    texture: THREE.CanvasTexture;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 84;
    const ctx = canvas.getContext('2d')!;

    // High-contrast slanted Most Wanted rival callsign tag
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(8, 11, 18, 0.90)';
    ctx.beginPath();
    ctx.moveTo(18, 8);
    ctx.lineTo(310, 8);
    ctx.lineTo(298, 66);
    ctx.lineTo(6, 66);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ff2e4c';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Rank block
    ctx.fillStyle = '#ff2e4c';
    ctx.beginPath();
    ctx.moveTo(18, 8);
    ctx.lineTo(96, 8);
    ctx.lineTo(86, 66);
    ctx.lineTo(6, 66);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 italic 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${rank}`, 50, 38);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 italic 24px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(name.toUpperCase(), 106, 30);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 13px monospace';
    ctx.fillText('BLACKLIST RIVAL · [E]', 106, 53);

    // Downward pointer caret
    ctx.fillStyle = '#ff2e4c';
    ctx.beginPath();
    ctx.moveTo(150, 66);
    ctx.lineTo(170, 66);
    ctx.lineTo(160, 82);
    ctx.closePath();
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(5.4, 1.42, 1);
    sprite.position.set(0, 3.65, 0);
    return { sprite, texture };
  }

  private clearRoamingRivals() {
    for (const r of this.roamingRivals) {
      this.scene.remove(r.rig.group);
      disposeCarRig(r.rig);
      r.badgeTexture.dispose();
      (r.badgeSprite.material as THREE.SpriteMaterial).dispose();
    }
    this.roamingRivals = [];
  }

  private rebuildRoamingRivals() {
    this.clearRoamingRivals();
    const defeated = new Set(this.defeatedBlacklistRanks);

    // Choose up to 3 active unchallenged rivals patrolling their home territories
    const candidateRanks: number[] = [];
    if (this.targetBlacklistRank > 0 && !defeated.has(this.targetBlacklistRank)) {
      candidateRanks.push(this.targetBlacklistRank);
    }
    const showcaseOrder = [10, 6, 4, 1, 8, 5, 2, 12, 14, 15, 9, 7, 3, 11, 13];
    for (const rank of showcaseOrder) {
      if (candidateRanks.length >= 3) break;
      if (!defeated.has(rank) && !candidateRanks.includes(rank)) {
        candidateRanks.push(rank);
      }
    }

    for (const rank of candidateRanks) {
      const rival = BLACKLIST_RIVALS.find((b) => b.rank === rank);
      if (!rival) continue;
      const intel = getRivalIntel(rank);
      const spec = getCarSpec(rival.carSpecId);

      // Build a smooth closed road loop along their home territory nodes
      const route: Array<{ x: number; z: number }> = [];
      const nodes = intel.roamRouteNodes;
      for (let i = 0; i < nodes.length; i++) {
        const nodeA = NODE_BY_ID[nodes[i]];
        const nodeB = NODE_BY_ID[nodes[(i + 1) % nodes.length]];
        if (!nodeA || !nodeB) continue;
        const leg = computeExactRoadRoute(nodeA.x, nodeA.z, nodeB.x, nodeB.z, false);
        for (let k = 0; k < leg.points.length; k++) {
          if (route.length > 0 && k === 0) continue;
          route.push(leg.points[k]);
        }
      }
      if (route.length < 3) continue;

      const rig = buildVehicleMesh(spec, rival.visuals, { maxAniso: this.maxAniso });
      const { sprite, texture } = this.createRivalBadgeSprite(rival.rank, rival.name);
      rig.group.add(sprite);

      const startPt = route[0];
      const nextPt = route[1];
      const heading = Math.atan2(nextPt.x - startPt.x, nextPt.z - startPt.z);
      const gy = getRockportGroundHeight(startPt.x, startPt.z);
      rig.group.position.set(startPt.x, gy, startPt.z);
      rig.group.rotation.y = heading;
      rig.headlightBeams.visible = true;
      rig.headlightBeams.scale.set(0.85, 0.85, 0.72);
      this.scene.add(rig.group);

      this.roamingRivals.push({
        rank: rival.rank,
        name: rival.name,
        alias: rival.alias,
        carLabel: `${spec.brand} ${spec.name}`,
        territory: intel.territoryLabel,
        rig,
        badgeSprite: sprite,
        badgeTexture: texture,
        route,
        segIdx: 0,
        segT: 0,
        x: startPt.x,
        z: startPt.z,
        heading,
        speed: 24 + (16 - rival.rank) * 0.55,
      });
    }
  }

  private updateRoamingRivals(dt: number) {
    const showRoaming =
      !this.currentRace && !this.isFinalEscape && !this.customTrack && this.viewMode === 'playing';
    const timeSec = performance.now() * 0.001;

    for (let i = 0; i < this.roamingRivals.length; i++) {
      const r = this.roamingRivals[i];
      r.rig.group.visible = showRoaming;
      if (!showRoaming || r.route.length < 2) continue;

      let step = r.speed * dt;
      let guard = 0;
      while (step > 0 && guard++ < 8) {
        const a = r.route[r.segIdx % r.route.length];
        const b = r.route[(r.segIdx + 1) % r.route.length];
        const segLen = Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z));
        const rem = (1 - r.segT) * segLen;
        if (step < rem) {
          r.segT += step / segLen;
          step = 0;
        } else {
          step -= rem;
          r.segIdx = (r.segIdx + 1) % r.route.length;
          r.segT = 0;
        }
      }

      const a = r.route[r.segIdx % r.route.length];
      const b = r.route[(r.segIdx + 1) % r.route.length];
      const targetHeading = Math.atan2(b.x - a.x, b.z - a.z);
      // Drive cleanly in the right-hand lane (+2.4m) so oncoming traffic passes smoothly
      const rightX = Math.cos(targetHeading) * 2.4;
      const rightZ = -Math.sin(targetHeading) * 2.4;

      r.x = THREE.MathUtils.lerp(a.x, b.x, r.segT) + rightX;
      r.z = THREE.MathUtils.lerp(a.z, b.z, r.segT) + rightZ;
      let dh = targetHeading - r.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      r.heading += dh * Math.min(1, dt * 8.5);

      const gy = getRockportGroundHeight(r.x, r.z);
      r.rig.group.position.set(r.x, gy, r.z);
      r.rig.group.rotation.y = r.heading;
      const rivalSteer = THREE.MathUtils.clamp(dh * 1.4, -0.46, 0.46);
      r.rig.frontLeftWheel.rotation.y = THREE.MathUtils.damp(r.rig.frontLeftWheel.rotation.y, rivalSteer, 12, dt);
      r.rig.frontRightWheel.rotation.y = THREE.MathUtils.damp(r.rig.frontRightWheel.rotation.y, rivalSteer, 12, dt);
      r.rig.chassisGroup.rotation.z = THREE.MathUtils.damp(
        r.rig.chassisGroup.rotation.z,
        THREE.MathUtils.clamp(-dh * Math.min(0.055, r.speed * 0.0014), -0.055, 0.055),
        10,
        dt,
      );
      for (const wObj of r.rig.wheels) {
        wObj.rotation.x += (r.speed * dt) / Math.max(0.25, r.rig.wheelRadius);
      }

      // Gentle overhead bob + distance-responsive readability for the 3D Rival Badge
      const distPlayer = Math.hypot(this.px - r.x, this.pz - r.z);
      const badgeScale = THREE.MathUtils.clamp(0.95 + distPlayer * 0.011, 1.0, 2.35);
      r.badgeSprite.scale.set(5.2 * badgeScale, 1.38 * badgeScale, 1);
      r.badgeSprite.position.y = 3.55 + Math.sin(timeSec * 3.1 + i * 1.4) * 0.22;
      r.badgeSprite.visible = distPlayer < 260;

      // Prevent player clipping directly through roaming rival chassis
      if (distPlayer < 3.4 && distPlayer > 0.05) {
        const push = (3.4 - distPlayer) * 0.65;
        this.px += ((this.px - r.x) / distPlayer) * push;
        this.pz += ((this.pz - r.z) / distPlayer) * push;
        this.pSpeed *= 0.88;
      }
    }
  }

  public startChallengeMission(mission: ChallengeMission) {
    this.clearActiveRace();
    this.endPursuitSilently();

    const spec = getCarSpec(mission.carSpecId);
    const challengeCar: OwnedCar = {
      instanceId: 'challenge_loaner',
      specId: spec.id,
      upgrades: { engine: 2, transmission: 2, turbo: 2, suspension: 2, brakes: 2, tyres: 2, nitrous: 3 },
      visuals: { ...spec.defaultVisuals },
      impoundStrikes: 0,
      heatLevel: mission.startHeat,
    };
    this.rebuildPlayerCar(challengeCar);

    if (mission.objectiveType === 'tollbooth') {
      const tollEv = RACE_EVENTS.find((e) => e.id === 'ev_rw_toll_1')!;
      this.startRaceEvent(tollEv, challengeCar);
      this.currentChallenge = mission;
      return;
    }

    this.currentChallenge = mission;
    this.isFinalEscape = mission.objectiveType === 'bridgeEscape';
    this.world.setBridgeOpen(this.isFinalEscape);
    this.raceElapsed = 0;

    if (this.isFinalEscape) {
      const startNode = NODE_BY_ID.rw_central;
      this.teleportTo(startNode.x, startNode.z, getOutgoingHeadingFromNode('rw_central'));
      this.gpsTarget = { x: BROKEN_BRIDGE_POS.x, z: BROKEN_BRIDGE_POS.z, label: 'OLD ROCKPORT BROKEN BRIDGE' };
    } else if (mission.district === 'camden') {
      const n = NODE_BY_ID.pc_coast_e;
      this.teleportTo(n.x, n.z, getOutgoingHeadingFromNode('pc_coast_e'));
    } else if (mission.district === 'downtown') {
      const n = NODE_BY_ID.dt_center;
      this.teleportTo(n.x, n.z, getOutgoingHeadingFromNode('dt_center'));
    } else {
      const n = NODE_BY_ID.rw_safehouse;
      this.teleportTo(n.x, n.z, getOutgoingHeadingFromNode('rw_safehouse'));
    }

    this.recomputeDynamicRoute();
    this.triggerPursuit(mission.startHeat);
    this.viewMode = 'playing';
    this.sound.unlock();
    this.showBanner(`CHALLENGE #${mission.number}: ${mission.title.toUpperCase()}`, 'cyan', 3.4);
  }

  public startFinalEscape(m3Car: OwnedCar) {
    this.clearActiveRace();
    this.endPursuitSilently();
    this.rebuildPlayerCar(m3Car);
    this.isFinalEscape = true;
    this.currentChallenge = null;
    this.raceElapsed = 0;
    this.world.setBridgeOpen(true);
    const startNode = NODE_BY_ID.rw_bridge_jct;
    this.teleportTo(startNode.x, startNode.z, getOutgoingHeadingFromNode('rw_bridge_jct'));
    this.gpsTarget = { x: BROKEN_BRIDGE_POS.x, z: BROKEN_BRIDGE_POS.z, label: 'OLD ROCKPORT BROKEN BRIDGE' };
    this.recomputeDynamicRoute();
    this.triggerPursuit(6);
    this.viewMode = 'playing';
    this.sound.unlock();
    this.showBanner('MIA: CITY-WIDE HEAT 5+ LOCKDOWN! JUMP THE OLD ROCKPORT BROKEN BRIDGE!', 'red', 4.8);
  }

  public triggerPursuit(initialHeat = 1) {
    if (this.pursuitStage === 'pursuit') {
      this.heatLevel = Math.max(this.heatLevel, initialHeat);
      return;
    }
    this.pursuitStage = 'pursuit';
    this.heatLevel = Math.max(1, Math.min(6, initialHeat));
    this.heatProgress = 0;
    this.pursuitBounty = 0;
    this.pursuitCost = 0;
    this.pursuitDuration = 0;
    this.copsDisabled = 0;
    this.roadblocksPassed = 0;
    this.spikeStripsEvaded = 0;
    this.pursuitBreakersTriggered = 0;
    this.infractions = 1;
    this.evadeProgress = 0;
    this.bustedProgress = 0;
    this.cooldownProgress = 0;
    this.roadblockSpawnTimer = 11;
    this.lastKnownX = this.px;
    this.lastKnownZ = this.pz;
    this.broadcastRadio(RADIO_LINES[Math.min(RADIO_LINES.length - 1, this.heatLevel - 1)]);
    this.syncPoliceUnitCount();
    this.sound.setMusicMood('pursuit', true);
  }

  public dispatchPursuitFromStation(stationId?: string, initialHeat = 2) {
    const station =
      (stationId ? getPoliceStationById(stationId) : undefined) ??
      getNearestPoliceStation(this.px, this.pz);
    this.activeDispatchPrecinctName = station.name;
    this.triggerPursuit(initialHeat);

    // Position the first two interceptors scrambling right out of the dispatching precinct bay (or nearby road vector)
    const distToStation = Math.hypot(this.px - station.roadX, this.pz - station.roadZ);
    const spawnOriginX = distToStation < 260 ? station.roadX : this.px - Math.sin(this.pHeading) * 62;
    const spawnOriginZ = distToStation < 260 ? station.roadZ : this.pz - Math.cos(this.pHeading) * 62;
    const snap = projectOntoRoadNetwork(spawnOriginX, spawnOriginZ, false);
    const roadH = Math.atan2(snap.dirX, snap.dirZ);
    const rX = Math.cos(roadH);
    const rZ = -Math.sin(roadH);

    for (let i = 0; i < Math.min(2, this.policeUnits.length); i++) {
      const cop = this.policeUnits[i];
      const side = i === 0 ? -3.4 : 3.4;
      const stagger = i === 0 ? -8 : 10;
      cop.x = snap.closestX + rX * side + snap.dirX * stagger;
      cop.z = snap.closestZ + rZ * side + snap.dirZ * stagger;
      cop.heading = Math.atan2(this.px - cop.x, this.pz - cop.z);
      cop.speed = 32;
      const copY = this.customTrack ? 0 : getRockportGroundHeight(cop.x, cop.z);
      cop.rig.group.position.set(cop.x, copY, cop.z);
      cop.rig.group.rotation.set(0, cop.heading, 0);
    }

    const msg = `ROCKPORT PD · ${station.name.toUpperCase()} DISPATCHING INTERCEPTORS!`;
    this.broadcastRadio(msg);
    this.showBanner(msg, 'red', 3.4);
  }

  private triggerPoliceTakedownExplosion(cop: PoliceUnit, copY: number, reasonLabel: string) {
    cop.disabled = true;
    cop.disableTimer = 18;
    cop.speed = 0;
    this.copsDisabled++;
    this.pursuitCost += 3400;
    this.pursuitBounty += 2200 * this.heatLevel;

    // Spin & tilt the blasted cruiser visibly so the impact cam looks explosive
    const spinSign = Math.random() < 0.5 ? 1 : -1;
    cop.heading += spinSign * 1.15;
    cop.rig.group.rotation.y = cop.heading;
    cop.rig.group.rotation.z = spinSign * 0.28;

    // Multi-layered fiery explosion + sparks + blast smoke + red debris
    this.emitParticles(cop.x, copY + 1.05, cop.z, 24, 0xff5500, 14, 0.85);
    this.emitParticles(cop.x, copY + 1.2, cop.z, 22, 0xfef08a, 18, 0.55);
    this.emitParticles(cop.x, copY + 1.5, cop.z, 14, 0x1e293b, 9, 1.15);
    this.emitParticles(cop.x, copY + 0.9, cop.z, 12, 0xef4444, 15, 0.65);

    this.sound.playImpact(1.0);
    this.sound.playBassImpact(1.0);
    this.hitstopSec = 0.055;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.85);
    this.postFx?.triggerImpactFlash(0.92);

    const takedownSub =
      this.currentRace?.type === 'takedown'
        ? `TAKEDOWNS: ${this.copsDisabled} / ${this.currentRace.targetTakedowns ?? 2} · +${(2200 * this.heatLevel).toLocaleString()} BOUNTY`
        : `+${(2200 * this.heatLevel).toLocaleString()} BOUNTY · +$3,400 COST TO STATE`;

    this.triggerDirectorCut({
      kind: 'takedown',
      duration: 1.45,
      targetTimeScale: 0.35,
      focusX: cop.x,
      focusY: copY + 1.05,
      focusZ: cop.z,
      focusHeading: this.pHeading,
      label: reasonLabel,
      subtitle: takedownSub,
      letterbox: true,
      priority: 'high',
    });

    this.showBanner(`${reasonLabel}! ${takedownSub}`, 'amber', 2.4);
  }

  public cancelCurrentActivity() {
    this.clearActiveRace();
    this.endPursuitSilently();
    this.isFinalEscape = false;
    this.world.setBridgeOpen(false);
    this.gpsTarget = null;
  }

  private clearActiveRace() {
    this.currentRace = null;
    this.currentChallenge = null;
    this.standoffTimer = 0;
    this.standoffRival = null;
    this.sabotageTriggered = false;
    this.sabotageStage = 0;
    this.sabotageTimer = 0;
    this.sabotageStalledSec = 0;
    this.sabotageWarning = null;
    this.raceWrongWay = false;
    this.raceWrongWayTimer = 0;
    this.raceNearestGapM = undefined;
    this.raceNearestRivalName = undefined;
    this.raceNearestRivalIsBoss = false;
    this.raceBarrierDeflectFlash = 0;
    this.activeRaceBarriers = [];
    for (const ai of this.aiRacers) {
      this.scene.remove(ai.rig.group);
    }
    this.aiRacers = [];
    this.checkpointGateMesh.visible = false;
    this.nextChevronWallMesh.visible = false;
    this.secondChevronWallMesh.visible = false;
    const anyBarrierVisible = this.raceSideBarriers.some((b) => b.visible);
    if (anyBarrierVisible) {
      // Smoothly dissolve active chevron barriers so Rockport returns cleanly to open-world free roam
      this.raceBarrierDissolve = 1.0;
    } else {
      this.raceBarrierDissolve = 0;
      for (const b of this.raceSideBarriers) b.visible = false;
    }
    this.cachedRoutePoints = [];
  }

  private endPursuitSilently() {
    this.pursuitStage = 'none';
    for (const cop of this.policeUnits) {
      this.scene.remove(cop.rig.group);
    }
    this.policeUnits = [];
    for (const rb of this.roadblocks) {
      this.scene.remove(rb.group);
    }
    this.roadblocks = [];
    this.heliActive = false;
    this.helicopter.group.visible = false;
    this.inHidingSpot = false;
    if (!this.currentRace && this.viewMode === 'playing') {
      this.sound.setMusicMood('cruising', false);
    }
  }

  private broadcastRadio(msg: string) {
    this.radioMessage = msg;
    this.radioTimer = 6.0;
    this.sound.playChime('radio');
  }

  private clearKeys() {
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.handbrake = false;
    this.keys.nitrous = false;
    this.keys.speedbreaker = false;
    this.orbitKeyLeft = false;
    this.orbitKeyRight = false;
    this.freeLookDragging = false;
    this.freeLookPendingDrag = false;
    this.freeLookPointerId = null;
  }

  private handleBlur = () => {
    this.clearKeys();
  };

  private handleCanvasContextMenu = (e: MouseEvent) => {
    if (this.viewMode === 'playing') {
      e.preventDefault();
    }
  };

  private handleCanvasPointerDown = (e: PointerEvent) => {
    if (this.viewMode !== 'playing') return;
    if (e.button !== 0 && e.button !== 2) return;
    this.sound.unlock();
    this.freeLookDragging = false;
    this.freeLookPendingDrag = true;
    this.freeLookPointerId = e.pointerId;
    this.freeLookLastX = e.clientX;
    this.freeLookLastY = e.clientY;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture rejection
    }
  };

  private handleCanvasPointerMove = (e: PointerEvent) => {
    if ((!this.freeLookDragging && !this.freeLookPendingDrag) || this.viewMode !== 'playing') return;
    if (this.freeLookPointerId !== null && e.pointerId !== this.freeLookPointerId) return;
    const dx = e.clientX - this.freeLookLastX;
    const dy = e.clientY - this.freeLookLastY;
    if (this.freeLookPendingDrag) {
      if (Math.hypot(e.clientX - this.freeLookLastX, e.clientY - this.freeLookLastY) < 5) return;
      if (this.freeLookBlend < 0.08) this.syncFreeLookFromCamera();
      this.freeLookPendingDrag = false;
      this.freeLookDragging = true;
    }
    this.freeLookLastX = e.clientX;
    this.freeLookLastY = e.clientY;
    this.freeLookYaw -= dx * 0.0068;
    this.freeLookPitch = THREE.MathUtils.clamp(this.freeLookPitch + dy * 0.0052, 0.06, 1.28);
    this.freeLookHoldTimer = 0.45;
  };

  private handleCanvasPointerUp = (e: PointerEvent) => {
    if (this.freeLookPointerId !== null && e.pointerId !== this.freeLookPointerId) return;
    this.freeLookDragging = false;
    this.freeLookPendingDrag = false;
    if (this.freeLookPointerId !== null) {
      try {
        this.renderer.domElement.releasePointerCapture(this.freeLookPointerId);
      } catch {
        // Ignore if not captured
      }
    }
    this.freeLookPointerId = null;
  };

  private handleCanvasWheel = (e: WheelEvent) => {
    if (this.viewMode !== 'playing') return;
    if (this.freeLookLocked || this.freeLookDragging || this.freeLookBlend > 0.05) {
      e.preventDefault();
      this.freeLookDist = THREE.MathUtils.clamp(this.freeLookDist + e.deltaY * 0.006, 4.0, 16.5);
    }
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postFx?.resize(w, h, this.renderer.getPixelRatio());
  };

  public togglePostFx() {
    this.postFxEnabled = !this.postFxEnabled;
    if (this.postFxEnabled && !this.postFx) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.postFx = new PostFxPipeline(this.renderer, this.scene, this.camera, w, h);
    }
    this.showBanner(
      this.postFxEnabled ? 'POST-FX: CINEMATIC ON [G]' : 'POST-FX: DIRECT RENDER [G]',
      this.postFxEnabled ? 'cyan' : 'amber',
      1.8,
    );
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.viewMode !== 'playing') return;
    this.sound.unlock();

    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') this.keys.forward = true;
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.backward = true;
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = true;
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = true;
    if (code === 'Space') {
      e.preventDefault();
      this.keys.handbrake = true;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.keys.nitrous = true;
    if (code === 'KeyX' || code === 'ControlLeft' || code === 'ControlRight') this.keys.speedbreaker = true;

    // Continuous 360° Free-Look Orbit via Q / E keys (when not in a drag race)
    if (code === 'KeyQ' && this.currentRace?.type !== 'drag') {
      if (!this.orbitKeyLeft && this.freeLookBlend < 0.08) {
        this.syncFreeLookFromCamera();
      }
      this.orbitKeyLeft = true;
    }
    if (code === 'KeyE' && this.currentRace?.type !== 'drag') {
      const prompt = !e.repeat ? this.findNearbyPrompt() : null;
      if (prompt) {
        this.callbacks.onInteractPrompt(prompt);
      } else {
        if (!this.orbitKeyRight && this.freeLookBlend < 0.08) {
          this.syncFreeLookFromCamera();
        }
        this.orbitKeyRight = true;
      }
    }

    // Edge-triggered actions
    if (e.repeat) return;

    if (code === 'KeyN') {
      this.skipSoundtrackTrack();
    }
    if (code === 'KeyC') {
      this.cycleCameraMode();
    }
    if (code === 'KeyT') {
      this.cycleWeatherMode();
    }
    if (code === 'KeyG') {
      this.togglePostFx();
    }
    if (code === 'KeyR') {
      // Quick unstuck reset onto nearest real Rockport road intersection
      const nearest = getNearestRoadNode(this.px, this.pz, this.world.isBridgeOpen());
      this.teleportTo(nearest.x, nearest.z, getOutgoingHeadingFromNode(nearest.id));
      this.showBanner(`RESET ON ${nearest.areaName.toUpperCase()}`, 'cyan', 1.6);
    }
    if (code === 'KeyE' && this.currentRace?.type === 'drag') {
      this.performDragShift(1);
    }
    if (code === 'KeyQ' && this.currentRace?.type === 'drag') {
      this.performDragShift(-1);
    }
    if (code === 'KeyP' && !this.currentRace && this.pursuitStage === 'none') {
      // Instant pursuit trigger in Free Roam for rapid milestone hunting
      this.triggerPursuit(Math.min(6, Math.max(1, this.activeCar.heatLevel)));
      this.showBanner('POLICE PURSUIT INITIATED!', 'red', 2.4);
    }
    if (code === 'Escape') {
      this.callbacks.onOpenPause();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') this.keys.forward = false;
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.backward = false;
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = false;
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = false;
    if (code === 'Space') this.keys.handbrake = false;
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.keys.nitrous = false;
    if (code === 'KeyX' || code === 'ControlLeft' || code === 'ControlRight') this.keys.speedbreaker = false;
    if (code === 'KeyQ') this.orbitKeyLeft = false;
    if (code === 'KeyE') this.orbitKeyRight = false;
  };

  private performDragShift(dir: 1 | -1) {
    if (dir === 1 && this.pGear < 6) {
      if (this.pRpm >= 6200 && this.pRpm <= 7400) {
        this.dragShiftFeedback = 'PERFECT SHIFT! +BOOST';
        this.pSpeed = Math.min(this.pMaxSpeedMs * 1.18, this.pSpeed + 6.5);
        this.raceDragBlowoutRisk = Math.max(0, this.raceDragBlowoutRisk - 0.45);
        this.sound.playChime('shift');
      } else if (this.pRpm >= 5200 && this.pRpm < 6200) {
        this.dragShiftFeedback = 'GOOD SHIFT';
        this.pSpeed += 2.0;
        this.raceDragBlowoutRisk = Math.max(0, this.raceDragBlowoutRisk - 0.35);
      } else if (this.pRpm > 7400) {
        this.dragShiftFeedback = 'OVER-REV!';
        this.pSpeed *= 0.94;
        this.raceDragBlowoutRisk = Math.min(0.95, this.raceDragBlowoutRisk + 0.12);
      } else {
        this.dragShiftFeedback = 'EARLY SHIFT';
        this.raceDragBlowoutRisk = Math.max(0, this.raceDragBlowoutRisk - 0.25);
      }
      this.pGear++;
      this.pRpm = Math.max(2800, this.pRpm - 2500);
      this.pShiftTimer = 0.13;
      this.pShiftFlash = 1.0;
      this.pShiftPitchKick = 0.036;
      this.pShiftCamKick = 0.48;
      this.sound.playGearShift(true, true);
      this.dragShiftFeedbackTimer = 1.25;
    } else if (dir === -1 && this.pGear > 1) {
      this.pGear--;
      this.pRpm = Math.min(7600, this.pRpm + 1900);
      this.pShiftFlash = 0.7;
      this.pShiftPitchKick = -0.02;
      this.sound.playGearShift(false, false);
    }
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    spreadSpeed: number,
    scale = 0.6,
  ) {
    let emitted = 0;
    for (let i = 0; i < this.maxParticles && emitted < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.8;
        p.y = y + Math.random() * 0.4;
        p.z = z + (Math.random() - 0.5) * 0.8;
        p.vx = (Math.random() - 0.5) * spreadSpeed;
        p.vy = 1.4 + Math.random() * spreadSpeed * 0.7;
        p.vz = (Math.random() - 0.5) * spreadSpeed;
        p.life = 0;
        p.maxLife = 0.35 + Math.random() * 0.45;
        p.scale = scale * (0.7 + Math.random() * 0.6);
        p.color.setHex(colorHex);
        emitted++;
      }
    }
  }

  private updateParticles(dt: number) {
    let anyChange = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChange = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0.01, 0.01, 0.01);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 5.2 * dt;
      const t = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(Math.max(0.05, p.scale * t));
      _dummy.rotation.set(p.life * 3, p.life * 2, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyChange) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.updateTireSmoke(dt);
  }

  private createVolumetricSmokeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 128);
    // Multi-lobe soft cloud puffs for realistic volumetric tire smoke (zero hard polygon edges)
    const lobes: Array<[number, number, number, number]> = [
      [64, 64, 54, 0.42],
      [48, 56, 36, 0.34],
      [80, 60, 34, 0.34],
      [62, 46, 32, 0.28],
      [60, 78, 34, 0.3],
    ];
    for (const [cx, cy, r, alpha] of lobes) {
      const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.5, `rgba(236, 240, 246, ${alpha * 0.52})`);
      grad.addColorStop(1, 'rgba(220, 226, 236, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  public syncBillboardProgress(smashedIds: string[]) {
    const smashedSet = new Set(smashedIds);
    this.pBillboardsSmashedCount = smashedSet.size;
    const bonusTiers = Math.floor(this.pBillboardsSmashedCount / 5);
    this.pNitrousCapMult = 1.0 + Math.min(0.5, bonusTiers * 0.1);
    for (const bb of this.world.billboardJumps) {
      const isSmashed = smashedSet.has(bb.id);
      bb.smashed = isSmashed;
      bb.boardMesh.visible = !isSmashed;
      bb.smashTimer = isSmashed ? 4.0 : 0;
      for (const sh of bb.shards) {
        sh.mesh.visible = false;
        if (!isSmashed) {
          sh.mesh.position.copy(sh.homePos);
          sh.mesh.rotation.set(0, 0, 0);
        }
      }
    }
  }

  public resetStuntProgress() {
    this.pDriftScore = 0;
    this.pDriftMultiplier = 1.0;
    this.pDriftComboTimer = 0;
    this.pStuntChainTags = [];
    this.pCurrentDriftRegistered = false;
    this.pWallCancelFlash = 0;
    this.pTotalStuntScore = 0;
    this.pStuntCallout = null;
    this.pStuntCalloutPoints = 0;
    this.pStuntCalloutTimer = 0;
    this.airTimeSec = 0;
    this.pVy = 0;
    this.pNitrous = 1.0;
    this.pSpeedbreaker = 1.0;
  }

  private stampSkidMark(x: number, y: number, z: number, heading: number, hotSlide: boolean) {
    this.skidDummy.position.set(x, y + 0.055, z);
    this.skidDummy.rotation.set(0, heading, 0);
    this.skidDummy.scale.set(1, 1, 1);
    this.skidDummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidHead, this.skidDummy.matrix);
    // Deep burnt rubber with subtle glowing amber friction sheen on extreme >34° drifts
    this.skidColor.setHex(hotSlide ? 0x6b2f10 : 0x12141a);
    this.skidMesh.setColorAt(this.skidHead, this.skidColor);
    this.skidHead = (this.skidHead + 1) % this.maxSkidMarks;
    this.skidMesh.instanceMatrix.needsUpdate = true;
    if (this.skidMesh.instanceColor) this.skidMesh.instanceColor.needsUpdate = true;
  }

  private registerStuntChainEvent(tag: string, points: number, heatEscalation = 0) {
    if (this.pStuntChainTags[this.pStuntChainTags.length - 1] !== tag) {
      this.pStuntChainTags.push(tag);
      if (this.pStuntChainTags.length > 6) {
        this.pStuntChainTags.shift();
      }
    }
    this.pDriftScore += points;
    this.pDriftComboTimer = this.pStuntChainMaxTimer;
    const uniqueLinks = new Set(this.pStuntChainTags).size;
    const scoreSteps = Math.floor(this.pDriftScore / 750) * 0.5;
    const linkBonus = Math.max(0, uniqueLinks - 1) * 0.5 + Math.max(0, this.pStuntChainTags.length - 1) * 0.25;
    this.pDriftMultiplier = Math.min(5.0, Math.round((1.0 + scoreSteps + linkBonus) * 2) / 2);

    if (heatEscalation > 0 && this.pursuitStage !== 'none') {
      this.pursuitBounty += Math.round(heatEscalation * this.pDriftMultiplier);
    }
  }

  private emitTireSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    startScale = 0.62,
    endScale = 2.85,
    baseOpacity = 0.56,
    maxLife = 0.85,
  ) {
    for (let i = 0; i < this.maxTireSmoke; i++) {
      const puff = this.tireSmokePuffs[i];
      if (!puff.active) {
        puff.active = true;
        puff.x = x + (Math.random() - 0.5) * 0.26;
        puff.y = y + Math.random() * 0.14;
        puff.z = z + (Math.random() - 0.5) * 0.26;
        puff.vx = vx + (Math.random() - 0.5) * 1.4;
        puff.vy = vy + 0.55 + Math.random() * 0.75;
        puff.vz = vz + (Math.random() - 0.5) * 1.4;
        puff.life = 0;
        puff.maxLife = maxLife * (0.82 + Math.random() * 0.36);
        puff.startScale = startScale * (0.85 + Math.random() * 0.3);
        puff.endScale = endScale * (0.85 + Math.random() * 0.35);
        puff.baseOpacity = baseOpacity;
        puff.mat.color.setHex(colorHex);
        puff.mat.rotation = Math.random() * Math.PI * 2;
        puff.mat.opacity = 0;
        puff.sprite.position.set(puff.x, puff.y, puff.z);
        puff.sprite.scale.set(puff.startScale, puff.startScale, 1);
        puff.sprite.visible = true;
        return;
      }
    }
  }

  private updateTireSmoke(dt: number) {
    const drag = Math.exp(-2.1 * dt);
    for (let i = 0; i < this.maxTireSmoke; i++) {
      const puff = this.tireSmokePuffs[i];
      if (!puff.active) continue;
      puff.life += dt;
      if (puff.life >= puff.maxLife) {
        puff.active = false;
        puff.sprite.visible = false;
        continue;
      }
      const p = puff.life / puff.maxLife;
      puff.vx *= drag;
      puff.vz *= drag;
      puff.vy = THREE.MathUtils.lerp(puff.vy, 0.85, Math.min(1, dt * 1.8));
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.z += puff.vz * dt;
      const s = THREE.MathUtils.lerp(puff.startScale, puff.endScale, Math.pow(p, 0.65));
      const fadeIn = Math.min(1, p * 6.5);
      const fadeOut = Math.pow(1 - p, 1.35);
      puff.mat.opacity = puff.baseOpacity * fadeIn * fadeOut;
      puff.mat.rotation += dt * (i % 2 === 0 ? 0.55 : -0.55);
      puff.sprite.position.set(puff.x, puff.y, puff.z);
      puff.sprite.scale.set(s, s, 1);
    }
  }

  private updatePoliceStrobeLights(activeInWorld: boolean) {
    if (!activeInWorld || this.policeStrobePool.length === 0) {
      for (const pair of this.policeStrobePool) {
        pair.red.intensity = 0;
        pair.blue.intensity = 0;
      }
      return;
    }

    // Collect nearest active Rockport PD vehicles (pursuit units, accident response cruisers, nearby patrols)
    const candidates: Array<{ x: number; y: number; z: number; heading: number; distSq: number; priority: number }> = [];
    for (const cop of this.policeUnits) {
      if (cop.disabled) continue;
      const dx = cop.x - this.px;
      const dz = cop.z - this.pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < 95 * 95) {
        candidates.push({
          x: cop.x,
          y: cop.rig.group.position.y,
          z: cop.z,
          heading: cop.heading,
          distSq: dSq,
          priority: 0,
        });
      }
    }
    for (const acc of this.accidents) {
      if (!acc.group.visible) continue;
      const dx = acc.x - this.px;
      const dz = acc.z - this.pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < 80 * 80) {
        candidates.push({
          x: acc.x,
          y: acc.group.position.y,
          z: acc.z,
          heading: acc.group.rotation.y,
          distSq: dSq,
          priority: 1,
        });
      }
    }
    if (this.pursuitStage === 'none' && !this.currentRace && !this.isFinalEscape) {
      for (const cop of this.patrolCops) {
        if (!cop.rig.group.visible) continue;
        const dx = cop.x - this.px;
        const dz = cop.z - this.pz;
        const dSq = dx * dx + dz * dz;
        if (dSq < 68 * 68) {
          candidates.push({
            x: cop.x,
            y: cop.rig.group.position.y,
            z: cop.z,
            heading: cop.heading,
            distSq: dSq,
            priority: 2,
          });
        }
      }
    }

    candidates.sort((a, b) => a.priority - b.priority || a.distSq - b.distSq);

    // Crisp emergency LED double-flash alternating pattern (blazing red / electric blue on walls & wet tarmac)
    const nowMs = performance.now();
    const cycle = Math.floor(nowMs / 85) % 8;
    const redFlash = cycle === 0 || cycle === 2;
    const blueFlash = cycle === 4 || cycle === 6;

    for (let i = 0; i < this.policeStrobePool.length; i++) {
      const pair = this.policeStrobePool[i];
      const src = candidates[i];
      if (!src) {
        pair.red.intensity = 0;
        pair.blue.intensity = 0;
        continue;
      }
      const rightX = Math.cos(src.heading);
      const rightZ = -Math.sin(src.heading);
      const barY = src.y + 2.08;
      pair.red.position.set(src.x - rightX * 0.42, barY, src.z - rightZ * 0.42);
      pair.blue.position.set(src.x + rightX * 0.42, barY, src.z + rightZ * 0.42);
      const phaseFlip = i % 2 === 1;
      const distAtten = THREE.MathUtils.clamp(1 - Math.sqrt(src.distSq) / 95, 0.35, 1.0);
      const peak = (this.inTunnel ? 46 : 36) * distAtten;
      pair.red.intensity = (phaseFlip ? blueFlash : redFlash) ? peak : 0;
      pair.blue.intensity = (phaseFlip ? redFlash : blueFlash) ? peak : 0;
    }
  }

  private updateAirflowStreaks(dt: number, active: boolean) {
    const intensity = active ? this.pAirflowIntensity : 0;
    if (intensity < 0.04) {
      if (this.airflowMat.opacity > 0.005) {
        this.airflowMat.opacity = 0;
        this.airflowMesh.visible = false;
      }
      return;
    }

    this.airflowMesh.visible = true;
    const nitrousOn = this.keys.nitrous && this.pNitrous > 0.02 && this.keys.forward;
    this.airflowMat.color.setHex(nitrousOn ? 0xc8ff00 : 0xd8f3ff);
    this.airflowMat.opacity = Math.min(0.62, intensity * (nitrousOn ? 0.62 : 0.44));

    const fwdX = Math.sin(this.pHeading);
    const fwdZ = Math.cos(this.pHeading);
    const rightX = Math.cos(this.pHeading);
    const rightZ = -Math.sin(this.pHeading);
    const speedFlow = Math.max(18, Math.abs(this.pSpeed));

    for (let i = 0; i < this.maxAirflowStreaks; i++) {
      const s = this.airflowOffsets[i];
      s.phase += (dt * speedFlow * s.speedMul) / (s.wingtip ? 14 : 26);
      if (s.phase >= 1) {
        s.phase -= Math.floor(s.phase);
      }

      // Wingtip vortex ribbons stream tightly off the rear fenders/spoiler; ambient slipstreams slice past camera!
      const along = s.wingtip ? 1.2 - s.phase * 13.5 : 14.0 - s.phase * 25.0;
      const lat = s.wingtip
        ? s.lateral + Math.sin(s.phase * Math.PI * 2 + i) * 0.12 * intensity
        : s.lateral;

      _dummy.position.set(
        this.px + fwdX * along + rightX * lat,
        this.py + s.height,
        this.pz + fwdZ * along + rightZ * lat,
      );
      _dummy.rotation.set(0, this.pHeading, 0);
      const streakLen = (s.wingtip ? 2.4 : 3.2) + intensity * (nitrousOn ? 6.5 : 4.6);
      const thickness = s.wingtip ? 0.95 : 0.75 + intensity * 0.5;
      _dummy.scale.set(thickness, thickness, streakLen);
      _dummy.updateMatrix();
      this.airflowMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.airflowMesh.instanceMatrix.needsUpdate = true;
  }

  // Strictly constrains any vehicle to the curved Rockport road corridors (soft guardrail sliding +
  // solid tunnel/basement roofs), while cleanly permitting drive-in Safehouse Garages & Covered Hiding Sheds!
  private constrainToRoadCorridor(
    x: number,
    z: number,
    allowBridgeJump: boolean,
    allowShelters = false,
  ): { x: number; z: number; hit: boolean; dirX: number; dirZ: number; ceilingY: number | null } {
    // When a custom uploaded map track is active, lock road corridor physics 1-to-1 to the custom track
    if (this.customTrack && this.customTrack.points.length >= 2) {
      const cproj = projectOntoCustomTrack(this.customTrack.points, x, z);
      const maxOffset = ROAD_HALF_WIDTH - 1.85;
      if (cproj.dist <= maxOffset) {
        return { x, z, hit: false, dirX: cproj.dirX, dirZ: cproj.dirZ, ceilingY: null };
      }
      const scale = maxOffset / Math.max(0.001, cproj.dist);
      return {
        x: cproj.closestX + (x - cproj.closestX) * scale,
        z: cproj.closestZ + (z - cproj.closestZ) * scale,
        hit: true,
        dirX: cproj.dirX,
        dirZ: cproj.dirZ,
        ceilingY: null,
      };
    }

    let shelters: ShelterBayCollider[] | undefined;
    if (allowShelters) {
      const pursuitLocked = this.pursuitStage === 'pursuit';
      shelters = [];
      for (let i = 0; i < this.world.safehouses.length; i++) {
        const sh = this.world.safehouses[i];
        shelters.push({
          x: sh.x,
          z: sh.z,
          heading: sh.heading,
          bayWidth: sh.bayWidth,
          bayDepth: sh.bayDepth,
          lockedShut: pursuitLocked && this.activeShelterId !== sh.id,
        });
      }
      for (let i = 0; i < this.world.hidingSpots.length; i++) {
        const hs = this.world.hidingSpots[i];
        shelters.push({
          x: hs.x,
          z: hs.z,
          heading: hs.heading,
          bayWidth: hs.bayWidth,
          bayDepth: hs.bayDepth,
          lockedShut: false,
        });
      }
    }

    const res = constrainToFairhavenCorridor(x, z, {
      allowBridgeJump,
      y: this.py,
      shelters,
    });
    return {
      x: res.x,
      z: res.z,
      hit: res.hit,
      dirX: res.dirX,
      dirZ: res.dirZ,
      ceilingY: res.ceilingY,
    };
  }

  private updatePlayerPhysics(dt: number, simDt: number) {
    // Dramatic Starting-Line Boss Standoff: lock launch while both cars rev engines & pop exhaust flames!
    if (this.standoffTimer > 0 && this.standoffRival) {
      this.standoffTimer = Math.max(0, this.standoffTimer - dt);
      const secBucket = Math.ceil(this.standoffTimer);
      if (secBucket < this.standoffLastBeepSec && secBucket >= 1 && secBucket <= 3) {
        this.standoffLastBeepSec = secBucket;
        this.sound.playChime('camera');
      }

      const tNow = this.standoffDuration - this.standoffTimer;
      const revWave = 0.5 + 0.5 * Math.sin(tNow * 8.2);
      this.pSpeed = 0;
      this.pGear = 1;
      this.pRpm = 3100 + revWave * 4100 + (this.keys.forward ? 950 : 0);

      // Subtle chassis torque-rock on both cars + exhaust backfire pops
      const rockPlayer = Math.sin(tNow * 14.5) * 0.012 * (0.4 + revWave * 0.6);
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.set(0, this.pHeading, rockPlayer);
      this.playerRig.headlightBeams.visible = true;
      this.playerRig.headlightBeams.scale.set(1.05, 1.05, 1.0);
      this.playerRig.brakeLights.emissiveIntensity = 2.4;

      if (this.aiRacers.length > 0) {
        const boss = this.aiRacers[0];
        const rockBoss = Math.sin(tNow * 15.8 + 1.2) * 0.014;
        boss.rig.group.rotation.set(0, boss.heading, rockBoss);
        boss.rig.headlightBeams.visible = true;
        boss.rig.headlightBeams.scale.set(1.05, 1.05, 1.0);
        boss.rig.brakeLights.emissiveIntensity = 2.4;
        if (Math.random() < 0.14) {
          const bx = boss.x - Math.sin(boss.heading) * 2.3;
          const bz = boss.z - Math.cos(boss.heading) * 2.3;
          this.emitParticles(bx, getRockportGroundHeight(boss.x, boss.z) + 0.42, bz, 3, 0xf97316, 4.4, 0.35);
        }
      }
      if (Math.random() < 0.14) {
        const pxBack = this.px - Math.sin(this.pHeading) * 2.3;
        const pzBack = this.pz - Math.cos(this.pHeading) * 2.3;
        this.emitParticles(pxBack, this.py + 0.42, pzBack, 3, 0x38bdf8, 4.4, 0.35);
      }

      this.sound.updateContinuous({
        active: true,
        rpm: this.pRpm,
        gear: 1,
        airflow: 0,
        shifting: false,
        inTunnel: this.inTunnel,
        throttle: true,
        nitrous: false,
        drifting: false,
        sirenActive: false,
        isGtr: this.activeCar.specId === 'bmw_m3_gtr',
        speedbreaker: false,
        dt,
      });

      if (this.standoffTimer === 0) {
        this.standoffRival = null;
        // Dramatic launch exhaust backfire burst & FOV kick on GO!
        const bx = this.px - Math.sin(this.pHeading) * 2.35;
        const bz = this.pz - Math.cos(this.pHeading) * 2.35;
        this.emitParticles(bx, this.py + 0.42, bz, 12, 0x38bdf8, 9.2, 0.44);
        this.emitParticles(bx, this.py + 0.45, bz, 9, 0xf97316, 7.6, 0.38);
        this.pShiftCamKick = 0.85;
        this.sound.playChime('checkpoint');
        this.showBanner(
          this.currentRace?.type === 'drag'
            ? 'DRAG RACE — SHIFT UP [E] IN GREEN RPM ZONE!'
            : `${(this.currentRace?.name ?? 'ROCKPORT RACE').toUpperCase()} — GO!`,
          'amber',
          2.4,
        );
      }
      return;
    }

    const speedbreakerOn = this.keys.speedbreaker && this.pSpeedbreaker > 0.04 && Math.abs(this.pSpeed) > 6;
    if (speedbreakerOn) {
      this.pSpeedbreaker = Math.max(0, this.pSpeedbreaker - dt * 0.28);
    } else {
      this.pSpeedbreaker = Math.min(1, this.pSpeedbreaker + dt * 0.09);
    }

    const punctureScale = this.pTirePunctureSec > 0 ? 0.45 : 1.0;
    if (this.pTirePunctureSec > 0) this.pTirePunctureSec = Math.max(0, this.pTirePunctureSec - simDt);

    const nitrousOn = this.keys.nitrous && this.pNitrous > 0.02 && this.keys.forward && !this.sabotageTriggered;
    if (nitrousOn) {
      this.pNitrous = Math.max(0, this.pNitrous - (simDt * 0.25) / this.pNitrousCapMult);
    } else {
      const recharge = 0.035 + this.activeCar.upgrades.nitrous * 0.012;
      this.pNitrous = Math.min(1, this.pNitrous + simDt * recharge);
    }

    // Decay shift pulse, clutch timer & chassis shift kick
    if (this.pShiftTimer > 0) this.pShiftTimer = Math.max(0, this.pShiftTimer - simDt);
    if (this.pShiftCooldown > 0) this.pShiftCooldown = Math.max(0, this.pShiftCooldown - simDt);
    this.pShiftFlash = Math.max(0, this.pShiftFlash - dt * 3.0);
    this.pShiftPitchKick = THREE.MathUtils.damp(this.pShiftPitchKick, 0, 9.5, simDt);
    this.pShiftCamKick = THREE.MathUtils.damp(this.pShiftCamKick, 0, 8.0, simDt);

    const isDrag = this.currentRace?.type === 'drag';
    const maxV = this.pMaxSpeedMs * (nitrousOn ? 1.18 : 1.0) * punctureScale;
    const baseAccel = this.pAccelMs2 * (nitrousOn ? 1.45 : 1.0) * punctureScale;
    // Realistic progressive 6-speed gear bands (1st is punchy; 4th, 5th, 6th stretch longer!)
    const gearMaxFrac = [0, 0.16, 0.30, 0.46, 0.64, 0.83, 1.0];
    const gearTorqueMul = [0, 1.38, 1.08, 0.85, 0.66, 0.50, 0.38];
    const shiftDuration = Math.max(0.105, 0.185 - this.activeCar.upgrades.transmission * 0.018);

    // Quadratic Aerodynamic Air Force (Drag & Downforce build authentically with v^2)
    const absSpeed = Math.abs(this.pSpeed);
    const aeroDragDecel = 0.00052 * absSpeed * absSpeed;

    // Act 1 Prologue Razor Oil-Line Sabotage — realistic 3-stage mechanical breakdown
    // Stage 1: LOW OIL PRESSURE (white-grey steam/smoke) -> Stage 2: ENGINE TEMP CRITICAL -> Stage 3: ENGINE SEIZED (clean coast-to-stop)
    if (this.sabotageTriggered) {
      this.sabotageTimer += simDt;
      const hoodX = this.px + Math.sin(this.pHeading) * 1.72;
      const hoodY = this.py + 0.86;
      const hoodZ = this.pz + Math.cos(this.pHeading) * 1.72;

      if (this.sabotageTimer < 2.4 && this.sabotageStage < 2) {
        // Stage 1: LOW OIL PRESSURE — white-grey smoke begins venting from under the hood, throttle fades
        this.sabotageStage = 1;
        this.sabotageWarning = 'LOW OIL PRESSURE — CHECK GAUGES';
        const capSpeed = this.pMaxSpeedMs * (0.74 - (this.sabotageTimer / 2.4) * 0.28);
        if (this.pSpeed > capSpeed) {
          this.pSpeed = Math.max(capSpeed, this.pSpeed - simDt * 11.5);
        } else if (this.keys.forward) {
          this.pSpeed = Math.min(capSpeed, this.pSpeed + simDt * 3.8);
        } else {
          this.pSpeed = Math.max(0, this.pSpeed - simDt * 5.5);
        }
        const sputter = Math.sin(this.sabotageTimer * 18) * 320;
        this.pRpm = THREE.MathUtils.damp(this.pRpm, Math.max(1900, 4200 + sputter), 5, simDt);
        if (Math.random() < 0.56) {
          this.emitParticles(hoodX, hoodY, hoodZ, 1, 0xd8dee6, 2.4, 0.95);
        }
      } else if (this.sabotageTimer < 4.8 && this.sabotageStage < 3) {
        // Stage 2: ENGINE TEMP CRITICAL — thick white-grey vapor & oil smoke, RPMs drop steadily
        if (this.sabotageStage < 2) {
          this.sabotageStage = 2;
          this.sabotageWarning = 'ENGINE TEMP CRITICAL — RPM DROPPING';
          this.sound.playImpact(0.45);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
          this.showBanner('ENGINE TEMP CRITICAL — LOSS OF OIL PRESSURE!', 'red', 2.6);
        }
        const frac = Math.min(1, (this.sabotageTimer - 2.4) / 2.4);
        const capSpeed = this.pMaxSpeedMs * (0.44 - frac * 0.30);
        this.pSpeed = Math.max(0, Math.min(capSpeed, this.pSpeed - simDt * 9.8));
        const sputter = Math.sin(this.sabotageTimer * 22) * 380;
        this.pRpm = THREE.MathUtils.damp(this.pRpm, Math.max(850, 2500 - frac * 1500 + sputter), 5.5, simDt);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.045);
        if (Math.random() < 0.78) {
          this.emitParticles(hoodX, hoodY, hoodZ, 2, 0xcbd5e1, 3.0, 1.15);
        }
        if (Math.random() < 0.42) {
          this.emitParticles(hoodX, hoodY + 0.06, hoodZ, 1, 0x94a3b8, 2.6, 1.05);
        }
      } else {
        // Stage 3: ENGINE SEIZED — engine cuts out and car coasts cleanly to a stop before the finish line
        if (this.sabotageStage < 3) {
          this.sabotageStage = 3;
          this.sabotageWarning = 'ENGINE SEIZED — COASTING TO A STOP';
          this.sound.playImpact(0.65);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
          this.showBanner('ENGINE SEIZED — RAZOR TAKES THE FINISH LINE', 'red', 3.4);
        }
        this.pSpeed = Math.max(0, this.pSpeed - simDt * 13.5);
        this.pRpm = THREE.MathUtils.damp(this.pRpm, 0, 4.5, simDt);
        if (this.pSpeed < 1.2) {
          this.sabotageStalledSec += simDt;
        }
        if (Math.random() < 0.85) {
          this.emitParticles(hoodX, hoodY, hoodZ, 2, 0xd4dae2, 3.2, 1.25);
        }
        if (Math.random() < 0.45) {
          this.emitParticles(hoodX, hoodY + 0.08, hoodZ, 1, 0x9ba6b5, 2.8, 1.15);
        }
      }
    } else if (isDrag) {
      // Manual transmission gear cap in Drag mode with smooth flywheel RPM climb
      const gearCap = gearMaxFrac[Math.max(1, Math.min(6, this.pGear))] * maxV * 1.12;
      const clutchCut = this.pShiftTimer > 0 ? 0.18 : 1.0;
      if (this.keys.forward) {
        const effAccel =
          this.pSpeed > gearCap
            ? -3.5
            : baseAccel * (gearTorqueMul[this.pGear] ?? 0.55) * clutchCut;
        this.pSpeed = Math.min(maxV * 1.16, Math.max(0, this.pSpeed + (effAccel - aeroDragDecel * 0.45) * simDt));
      } else if (this.keys.backward) {
        this.pSpeed = Math.max(0, this.pSpeed - 28 * simDt);
      } else {
        this.pSpeed = Math.max(0, this.pSpeed - (4.5 + aeroDragDecel) * simDt);
      }
      const gearMin = this.pGear > 1 ? gearMaxFrac[this.pGear - 1] * this.pMaxSpeedMs * 0.62 : 0;
      const inGearRatio = THREE.MathUtils.clamp(
        (this.pSpeed - gearMin) / Math.max(6, gearCap - gearMin),
        0,
        1.08,
      );
      const targetDragRpm = 1150 + inGearRatio * 6950;
      this.pRpm = THREE.MathUtils.damp(this.pRpm, Math.min(8200, targetDragRpm), 8.5, simDt);
    } else {
      // Progressive Automatic 6-Speed Transmission with Flywheel Inertia & Authentic Shift Feel
      if (this.pSpeed < -0.5) {
        this.pGear = 0;
      } else if (this.pGear === 0) {
        this.pGear = 1;
      }

      const activeGear = Math.max(1, Math.min(6, this.pGear));
      const gearTopSpeed = gearMaxFrac[activeGear] * this.pMaxSpeedMs * (activeGear === 6 && nitrousOn ? 1.18 : 1.0);
      const gearBottomSpeed = activeGear > 1 ? gearMaxFrac[activeGear - 1] * this.pMaxSpeedMs * 0.60 : 0;

      // Torque band swells naturally through mid-to-high RPM (4200..7500 RPM)
      const rpmBand = THREE.MathUtils.clamp((this.pRpm - 1100) / 7000, 0, 1);
      const torqueCurve = 0.72 + 0.36 * Math.sin(rpmBand * Math.PI);
      const clutchCut = this.pShiftTimer > 0 ? 0.14 : 1.0;

      if (this.keys.forward) {
        const driveAccel = baseAccel * gearTorqueMul[activeGear] * torqueCurve * clutchCut;
        const netAccel = driveAccel - aeroDragDecel * (nitrousOn ? 0.45 : 0.72) - 1.1;
        this.pSpeed = Math.min(maxV, Math.max(0, this.pSpeed + netAccel * simDt));
      } else if (this.keys.backward) {
        if (this.pSpeed > 1.5) {
          this.pSpeed = Math.max(
            0,
            this.pSpeed - (29 + this.activeCar.upgrades.brakes * 4 + aeroDragDecel) * simDt,
          );
        } else {
          this.pSpeed = Math.max(-18, this.pSpeed - 14 * simDt);
        }
      } else {
        // Authentic coasting: rolling resistance + quadratic air force drag
        const coastDecel = 3.8 + aeroDragDecel * 1.1;
        if (Math.abs(this.pSpeed) < 0.35) this.pSpeed = 0;
        else this.pSpeed += (this.pSpeed > 0 ? -coastDecel : coastDecel) * simDt;
      }

      // Compute mechanical target RPM inside the current gear & apply flywheel damping
      if (this.pSpeed < -0.5) {
        this.pGear = 0;
        const revTarget = 1400 + Math.abs(this.pSpeed) * 240;
        this.pRpm = THREE.MathUtils.damp(this.pRpm, Math.min(6800, revTarget), 7.5, simDt);
      } else {
        const gearProgress = THREE.MathUtils.clamp(
          (this.pSpeed - gearBottomSpeed) / Math.max(5.5, gearTopSpeed - gearBottomSpeed),
          0,
          1.06,
        );
        const idleFloor = this.keys.forward && this.pSpeed < 3 ? 2100 : 1100;
        const gearMinRpm = activeGear === 1 ? idleFloor : 2850;
        const mechanicalRpm = Math.min(
          8150,
          gearMinRpm + gearProgress * (8050 - gearMinRpm),
        );

        // During clutch shift cutout, RPM drops smoothly toward the next gear's lower ratio!
        const dampLambda = this.pShiftTimer > 0 ? 11.5 : this.keys.forward ? 6.2 : 4.2;
        this.pRpm = THREE.MathUtils.damp(this.pRpm, mechanicalRpm, dampLambda, simDt);

        // Hysteresis-guarded Automatic Upshift & Downshift with full audio/visual/physical feedback
        if (this.pShiftCooldown <= 0 && this.pShiftTimer <= 0) {
          const upshiftRpm = nitrousOn ? 7850 : 7550;
          if (
            this.keys.forward &&
            activeGear < 6 &&
            this.pRpm >= upshiftRpm &&
            this.pSpeed >= gearTopSpeed * 0.90
          ) {
            this.pGear = activeGear + 1;
            this.pShiftTimer = shiftDuration;
            this.pShiftCooldown = 0.42;
            this.pShiftFlash = 1.0;
            this.pShiftPitchKick = 0.036; // brief nose dip during clutch disconnect, then torque squat!
            this.pShiftCamKick = 0.48;
            this.sound.playGearShift(true, true);
            // Exhaust backfire pop on high-RPM upshifts
            const backX = this.px - Math.sin(this.pHeading) * 2.4;
            const backZ = this.pz - Math.cos(this.pHeading) * 2.4;
            this.emitParticles(backX, this.py + 0.45, backZ, 6, 0xf97316, 4.8, 0.44);
          } else if (
            activeGear > 1 &&
            this.pSpeed < gearMaxFrac[activeGear - 1] * this.pMaxSpeedMs * 0.72
          ) {
            this.pGear = activeGear - 1;
            this.pShiftCooldown = 0.36;
            this.pShiftFlash = 0.65;
            this.pShiftPitchKick = -0.02;
            // Rev-match blip on downshift!
            this.pRpm = Math.min(7200, this.pRpm + 1450);
            this.sound.playGearShift(false, false);
          }
        }
      }
    }

    // Live Aerodynamic Air Force & Slipstream Rush calculation ("Speed Air Force")
    const speedKmhNow = Math.abs(this.pSpeed) * 3.6;
    const rawAero = THREE.MathUtils.clamp((speedKmhNow - 65) / 225, 0, 1);
    const targetAirflow = Math.min(1, rawAero * rawAero * (nitrousOn ? 1.32 : 1.0));
    this.pAirflowIntensity = THREE.MathUtils.damp(this.pAirflowIntensity, targetAirflow, 5.5, simDt);
    // Physical aerodynamic downforce/wind load (kN): 0.5 * rho(1.225) * A_eff(1.15) * v^2 / 1000
    this.pAeroForceKn = Math.round(((0.5 * 1.225 * 1.15 * this.pSpeed * this.pSpeed) / 1000) * 10) / 10;

    // Analog-style Smoothed Steering + Lateral Grip Budget + Handbrake Drift
    const rawSteer = (this.keys.left ? 1 : 0) - (this.keys.right ? 1 : 0);
    const speedSteerScale = 1 - Math.min(0.42, absSpeed / 125);
    let steerRate: number;
    if (rawSteer === 0) {
      // Quick self-centering when released
      steerRate = 7.5;
    } else if (this.pSteerInput !== 0 && Math.sign(rawSteer) !== Math.sign(this.pSteerInput)) {
      // Fast counter-steer when correcting a slide or switching lock
      steerRate = 9.0;
    } else {
      // Ramp in smoothly over ~0.25s, slightly slower at high highway speeds
      steerRate = 4.0 * speedSteerScale;
    }
    const maxSteerStep = steerRate * simDt;
    const steerDelta = rawSteer - this.pSteerInput;
    if (Math.abs(steerDelta) <= maxSteerStep) {
      this.pSteerInput = rawSteer;
    } else {
      this.pSteerInput += Math.sign(steerDelta) * maxSteerStep;
    }
    this.pSteerInput = THREE.MathUtils.clamp(this.pSteerInput, -1, 1);

    const steerInput = this.pSteerInput;
    // Full ±32° (±0.558 rad) visible front-axle steering + real-time drift counter-steer into the slide!
    const maxWheelRad = THREE.MathUtils.lerp(0.558, 0.38, THREE.MathUtils.clamp(absSpeed / 75, 0, 1));
    const isSlidingNow = (this.keys.handbrake && absSpeed > 12) || Math.abs(this.pDriftSlip) > 0.11;
    const counterSteerTarget = THREE.MathUtils.clamp(
      -this.pDriftSlip * 1.65 + steerInput * 0.28,
      -0.558,
      0.558,
    );
    const wheelSteerTarget = isSlidingNow
      ? THREE.MathUtils.lerp(steerInput * maxWheelRad, counterSteerTarget, 0.72)
      : steerInput * maxWheelRad;
    this.pSteerVisual = THREE.MathUtils.damp(this.pSteerVisual, wheelSteerTarget, 16, simDt);

    const speedRatio = Math.min(1, absSpeed / 14);
    const highSpeedDamp = 1 - Math.min(0.42, absSpeed / 130);
    // Progressive Rear-Slip Drift & Counter-Steer Handling ([Space] Handbrake + Throttle Feathering)
    // Smoothly breaks rear traction into a controllable 15°-55° (0.26..0.96 rad) drift without spinning out
    const steerSignNow = Math.abs(rawSteer) > 0.1 ? Math.sign(rawSteer) : 0;
    if (this.pSteerSnapTimer > 0) this.pSteerSnapTimer = Math.max(0, this.pSteerSnapTimer - simDt);
    if (
      steerSignNow !== 0 &&
      this.pPrevSteerSign !== 0 &&
      steerSignNow !== this.pPrevSteerSign &&
      absSpeed > 22
    ) {
      // Quick steering flick at speed initiates controllable pendulum drift!
      this.pSteerSnapTimer = 0.42;
      this.pDriftSide = steerSignNow;
    }
    if (steerSignNow !== 0) this.pPrevSteerSign = steerSignNow;

    const handbrakeDrift = this.keys.handbrake && absSpeed > 11;
    const snapInitiate =
      this.pSteerSnapTimer > 0 && absSpeed > 22 && this.keys.forward && Math.abs(steerInput) > 0.55;
    const sustainingDrift =
      Math.abs(this.pDriftSlip) > 0.22 &&
      absSpeed > 14 &&
      (this.keys.forward || this.keys.handbrake);
    const driftActive = handbrakeDrift || snapInitiate || sustainingDrift;

    if (handbrakeDrift && steerSignNow !== 0 && Math.abs(this.pDriftSlip) < 0.22) {
      this.pDriftSide = steerSignNow;
    } else if (!driftActive && Math.abs(this.pDriftSlip) < 0.14) {
      this.pDriftSide = 0;
    }

    const turnRate =
      (driftActive ? 2.95 : 2.15) *
      this.pHandlingFactor *
      highSpeedDamp *
      (speedbreakerOn ? 1.58 : 1.0) *
      (isDrag ? 0.55 : 1.0);

    // Physical lateral grip budget (rain cuts grip by ~22%; handbrake unlocks higher yaw rotation)
    const wetGrip = 1 - 0.22 * THREE.MathUtils.clamp(this.rainIntensity, 0, 1);
    const gripAccel =
      17.0 *
      this.pHandlingFactor *
      wetGrip *
      (driftActive ? 1.32 : 1.0) *
      (speedbreakerOn ? 1.48 : 1.0);

    let understeerExcessRatio = 0;
    if (absSpeed > 0.35) {
      const dirSign = this.pSpeed >= 0 ? 1 : -1;
      const demandedYawMag = Math.abs(steerInput) * turnRate * speedRatio;
      const maxYawRate = gripAccel / Math.max(absSpeed, 1.0);
      let actualYawMag = demandedYawMag;

      if (demandedYawMag > maxYawRate) {
        const excessYaw = demandedYawMag - maxYawRate;
        understeerExcessRatio = THREE.MathUtils.clamp(
          excessYaw / Math.max(0.25, demandedYawMag),
          0,
          1,
        );
        actualYawMag = maxYawRate + Math.min(maxYawRate * 0.16, excessYaw * 0.12);

        if (!driftActive && Math.abs(steerInput) > 0.1) {
          const scrubDecel = 6.5 * understeerExcessRatio * (1 + this.rainIntensity * 0.15);
          if (this.pSpeed > 0) {
            this.pSpeed = Math.max(0, this.pSpeed - scrubDecel * simDt);
          } else {
            this.pSpeed = Math.min(0, this.pSpeed + scrubDecel * simDt);
          }
        }
      }

      // During counter-steer, car continues carving smoothly along the drift arc while widening radius
      const effectiveYawDir =
        driftActive && this.pDriftSide !== 0 && steerSignNow === -this.pDriftSide
          ? this.pDriftSide * 0.42
          : Math.sign(steerInput);
      const effectiveYawMag =
        driftActive && this.pDriftSide !== 0 && steerSignNow === -this.pDriftSide
          ? Math.min(maxYawRate * 0.72, turnRate * speedRatio * 0.52)
          : actualYawMag;
      this.pHeading += effectiveYawDir * effectiveYawMag * dirSign * simDt;
    }

    if (driftActive) {
      const wetSlipBoost = 1 + this.rainIntensity * 0.18;
      // Preserve corner speed during throttle-feathered slides; handbrake alone scrubs more speed
      const driftDrag = handbrakeDrift
        ? this.keys.forward
          ? 0.26
          : 0.42
        : 0.16;
      this.pSpeed *= Math.max(0.95, 1 - (driftDrag - this.rainIntensity * 0.04) * simDt);

      const activeSide = this.pDriftSide !== 0 ? this.pDriftSide : steerSignNow !== 0 ? steerSignNow : Math.sign(this.pDriftSlip);
      const isCounterSteering = activeSide !== 0 && steerSignNow === -activeSide;
      const isDeepening = activeSide !== 0 && steerSignNow === activeSide;

      let targetSlip = 0;
      if (activeSide !== 0) {
        if (handbrakeDrift) {
          // Handbrake kicks rear out progressively into 28°–52° (0.49..0.91 rad)
          targetSlip = activeSide * (isDeepening ? 0.88 : isCounterSteering ? 0.56 : 0.68) * wetSlipBoost;
        } else if (isDeepening && this.keys.forward) {
          // Throttle + steering into slide holds crisp 34°–50° drift
          targetSlip = activeSide * 0.82 * wetSlipBoost;
        } else if (isCounterSteering && this.keys.forward) {
          // Counter-steering + throttle stabilizes an iconic wide 22°–36° power-slide
          targetSlip = activeSide * 0.52 * wetSlipBoost;
        } else if (this.keys.forward) {
          // Neutral steering with throttle gradually unwinds out of the apex
          targetSlip = activeSide * 0.18;
        } else {
          // Lifting throttle smoothly recovers traction for a clean exit!
          targetSlip = 0;
        }
      }
      // Hard anti-spin clamp at ±55° (±0.96 rad) so the car never spins out uncontrollably
      targetSlip = THREE.MathUtils.clamp(targetSlip, -0.96, 0.96);
      const slipRate = Math.abs(targetSlip) > Math.abs(this.pDriftSlip) ? 6.8 : 4.6;
      this.pDriftSlip = THREE.MathUtils.damp(this.pDriftSlip, targetSlip, slipRate, simDt);
    } else {
      const wetCornerSlip =
        this.rainIntensity > 0.25 && absSpeed > 22
          ? steerInput * 0.045 * this.rainIntensity
          : 0;
      const understeerSlip =
        understeerExcessRatio > 0.02
          ? Math.sign(steerInput) * Math.min(0.095, understeerExcessRatio * 0.095)
          : 0;
      const targetNonDriftSlip = THREE.MathUtils.clamp(
        understeerSlip + wetCornerSlip,
        -0.115,
        0.115,
      );
      this.pDriftSlip = THREE.MathUtils.damp(this.pDriftSlip, targetNonDriftSlip, 9.5, simDt);
    }

    // Volumetric rear-tire smoke, twin glowing rubber skidmarks & high-speed wet-asphalt wheel wake mist
    const burnoutLaunch = (nitrousOn || (this.keys.forward && this.keys.handbrake)) && absSpeed > 2.5 && absSpeed < 24;
    const smokeDemand = driftActive || Math.abs(this.pDriftSlip) > 0.22 || burnoutLaunch;
    const highSpeedSpray = !smokeDemand && (absSpeed > 34 || (nitrousOn && absSpeed > 18));
    const onGroundNow = this.py < getRockportGroundHeight(this.px, this.pz) + 0.45;
    this.pSmokeTimer = Math.max(0, this.pSmokeTimer - simDt);

    if (smokeDemand && onGroundNow && absSpeed > 4) {
      this.skidDistAcc += absSpeed * simDt;
      if (this.skidDistAcc >= 1.05) {
        this.skidDistAcc = 0;
        const bodyYaw = this.pHeading + this.pDriftSlip * 0.58;
        const carFwdX = Math.sin(bodyYaw);
        const carFwdZ = Math.cos(bodyYaw);
        const carRightX = Math.cos(bodyYaw);
        const carRightZ = -Math.sin(bodyYaw);
        const velYaw = this.pHeading - this.pDriftSlip * 0.36;
        const hotSlide = Math.abs(this.pDriftSlip) > 0.58;
        const groundYHere = getRockportGroundHeight(this.px, this.pz);
        for (const side of [-1, 1]) {
          const sx = this.px - carFwdX * 1.44 + carRightX * (side * 0.88);
          const sz = this.pz - carFwdZ * 1.44 + carRightZ * (side * 0.88);
          this.stampSkidMark(sx, groundYHere, sz, velYaw, hotSlide);
        }
      }
    }

    if ((smokeDemand || highSpeedSpray) && onGroundNow && this.pSmokeTimer <= 0) {
      this.pSmokeTimer = driftActive ? 0.026 : smokeDemand ? 0.042 : 0.036;
      const bodyYaw = this.pHeading + this.pDriftSlip * 0.58;
      const carFwdX = Math.sin(bodyYaw);
      const carFwdZ = Math.cos(bodyYaw);
      const carRightX = Math.cos(bodyYaw);
      const carRightZ = -Math.sin(bodyYaw);
      const smokeHex = highSpeedSpray
        ? nitrousOn
          ? 0xc8ebff
          : 0xd8e4f0
        : this.rainIntensity > 0.35
          ? 0xa3c8e2
          : 0xe6ecf4;
      const rearDist = highSpeedSpray ? 1.65 : 1.44;
      const halfTrack = 0.88;
      for (const side of [-1, 1]) {
        const tx = this.px - carFwdX * rearDist + carRightX * (side * halfTrack);
        const tz = this.pz - carFwdZ * rearDist + carRightZ * (side * halfTrack);
        this.emitTireSmoke(
          tx,
          this.py + (highSpeedSpray ? 0.24 : 0.22),
          tz,
          -carFwdX * Math.min(highSpeedSpray ? 6.5 : 4.2, absSpeed * 0.14) + carRightX * (side * (highSpeedSpray ? 1.1 : 0.68)),
          highSpeedSpray ? 0.55 : 0.48,
          -carFwdZ * Math.min(highSpeedSpray ? 6.5 : 4.2, absSpeed * 0.14) + carRightZ * (side * (highSpeedSpray ? 1.1 : 0.68)),
          smokeHex,
          highSpeedSpray ? 0.48 : driftActive ? 0.78 : 0.56,
          highSpeedSpray ? 2.65 : driftActive ? 3.25 : 2.3,
          highSpeedSpray ? (nitrousOn ? 0.3 : 0.22) : this.rainIntensity > 0.35 ? 0.44 : 0.62,
          highSpeedSpray ? 0.52 : driftActive ? 0.98 : 0.68,
        );
      }
    }

    // Move along velocity vector
    const moveHeading = this.pHeading - this.pDriftSlip * 0.45;
    const vx = Math.sin(moveHeading) * this.pSpeed;
    const vz = Math.cos(moveHeading) * this.pSpeed;

    const nextX = this.px + vx * simDt;
    const nextZ = this.pz + vz * simDt;

    const col = this.constrainToRoadCorridor(nextX, nextZ, this.world.isBridgeOpen(), true);
    this.px = col.x;
    this.pz = col.z;

    if (this.raceBarrierDeflectCooldown > 0) {
      this.raceBarrierDeflectCooldown = Math.max(0, this.raceBarrierDeflectCooldown - simDt);
    }
    if (this.raceBarrierDeflectFlash > 0) {
      this.raceBarrierDeflectFlash = Math.max(0, this.raceBarrierDeflectFlash - simDt * 2.2);
    }

    // Strict Race Route Containment: solid guide-rail deflection & auto-turn redirect on sealed off-route barriers
    const enforceRouteContainment =
      this.currentRace !== null &&
      !this.customTrack &&
      this.currentRace.type !== 'bountyRun' &&
      this.currentRace.type !== 'takedown';

    if (enforceRouteContainment) {
      let barrierDeflected = false;
      for (let bi = 0; bi < this.activeRaceBarriers.length; bi++) {
        const b = this.activeRaceBarriers[bi];
        const dx = this.px - b.x;
        const dz = this.pz - b.z;
        const signedN = dx * b.nx + dz * b.nz;
        const lat = dx * b.tx + dz * b.tz;
        const contactDepth = 2.35;
        if (signedN < contactDepth && signedN > -11.5 && Math.abs(lat) < b.halfWidth + 1.8) {
          const push = contactDepth - signedN;
          this.px += b.nx * push;
          this.pz += b.nz * push;

          // Smooth auto-redirect turn assist: align heading cleanly along the active race exit tangent!
          const targetHeading = Math.atan2(b.routeDirX, b.routeDirZ);
          let hDiff = targetHeading - this.pHeading;
          while (hDiff > Math.PI) hDiff -= Math.PI * 2;
          while (hDiff < -Math.PI) hDiff += Math.PI * 2;
          const steerBlend = Math.min(1, 0.34 + simDt * 12.5);
          this.pHeading += hDiff * steerBlend;

          // Preserve smooth racing flow instead of sticking to the wall
          if (Math.abs(this.pSpeed) > 10) {
            this.pSpeed *= 0.89;
          } else if (this.pSpeed < -2) {
            this.pSpeed *= 0.5;
          }
          barrierDeflected = true;
          break;
        }
      }

      // Secondary active-route corridor safety net: prevent any escape off the official race road
      if (!barrierDeflected && this.cachedRoutePoints.length >= 2) {
        const routeProj = this.projectAlongActiveRoute(this.px, this.pz);
        const maxCorridorDist = ROAD_HALF_WIDTH + 5.6;
        if (routeProj.valid && routeProj.dist > maxCorridorDist) {
          const pullDx = routeProj.closestX - this.px;
          const pullDz = routeProj.closestZ - this.pz;
          const pullLen = Math.hypot(pullDx, pullDz) || 1;
          const excess = routeProj.dist - (ROAD_HALF_WIDTH + 5.1);
          this.px += (pullDx / pullLen) * excess;
          this.pz += (pullDz / pullLen) * excess;

          const targetHeading = Math.atan2(routeProj.tx, routeProj.tz);
          let hDiff = targetHeading - this.pHeading;
          while (hDiff > Math.PI) hDiff -= Math.PI * 2;
          while (hDiff < -Math.PI) hDiff += Math.PI * 2;
          this.pHeading += hDiff * Math.min(1, 0.28 + simDt * 9.5);
          if (Math.abs(this.pSpeed) > 12) {
            this.pSpeed *= 0.91;
          }
          barrierDeflected = true;
        }
      }

      if (barrierDeflected) {
        this.raceBarrierDeflectFlash = 1.0;
        const spdRatio = THREE.MathUtils.clamp(Math.abs(this.pSpeed) / 36, 0.2, 1);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.28 * spdRatio);
        this.emitParticles(this.px, this.py + 0.62, this.pz, 6, 0xff6b00, 9.2, 0.30);
        this.emitParticles(this.px, this.py + 0.55, this.pz, 4, 0xfbbf24, 7.4, 0.24);
        if (this.raceBarrierDeflectCooldown <= 0) {
          this.raceBarrierDeflectCooldown = 0.24;
          this.sound.playImpact(0.26 + spdRatio * 0.22);
        }
      }
    }

    if (col.hit && Math.abs(this.pSpeed) > 10) {
      // Smooth guardrail wall-slide: project speed onto road tangent so car never gets stuck!
      const hx = Math.sin(this.pHeading);
      const hz = Math.cos(this.pHeading);
      const tangentDot = Math.abs(hx * col.dirX + hz * col.dirZ);
      const impactStr = THREE.MathUtils.clamp((1 - tangentDot) * (Math.abs(this.pSpeed) / 48), 0.12, 1);
      // Gently steer heading along the guardrail direction
      const railSign = hx * col.dirX + hz * col.dirZ >= 0 ? 1 : -1;
      const railHeading = Math.atan2(col.dirX * railSign, col.dirZ * railSign);
      let hDiff = railHeading - this.pHeading;
      while (hDiff > Math.PI) hDiff -= Math.PI * 2;
      while (hDiff < -Math.PI) hDiff += Math.PI * 2;
      const diffCfg = getDifficultyConfig(this.difficulty);
      this.pHeading += hDiff * Math.min(1, simDt * 7.5);
      this.pSpeed *= Math.max(0.55, 0.94 - impactStr * 0.24 * diffCfg.damageSensitivityMult);

      if (impactStr > 0.26) {
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.44 * impactStr);
        this.postFx?.triggerImpactFlash(impactStr * 0.58);
        this.sound.playImpact(impactStr * 0.85);
        this.emitParticles(this.px, this.py + 0.65, this.pz, 10, 0xfbbf24, 10.5, 0.32);
        this.emitParticles(this.px, this.py + 0.55, this.pz, 6, 0xff6b00, 9.2, 0.26);
        if (impactStr > 0.30 && this.pDriftScore > 40) {
          // Hard concrete wall impact cancels unbanked drift & stunt chain with spark burst!
          this.pDriftScore = 0;
          this.pDriftMultiplier = 1.0;
          this.pDriftComboTimer = 0;
          this.pStuntChainTags = [];
          this.pCurrentDriftRegistered = false;
          this.pWallCancelFlash = 1.0;
          this.raceDriftWallResetFlash = 1.0;
          this.pStuntCallout = 'WALL IMPACT · COMBO LOST';
          this.pStuntCalloutPoints = 0;
          this.pStuntCalloutTimer = 1.6;
          this.showBanner('WALL IMPACT — UNBANKED DRIFT & STUNT CHAIN LOST!', 'red', 1.8);
        }
        if (this.pursuitStage !== 'none') {
          this.pursuitCost += Math.round(250 + impactStr * 650);
          this.pursuitBounty += Math.round(100 + impactStr * 220);
        }
      }
    }

    if (this.pWallCancelFlash > 0) {
      this.pWallCancelFlash = Math.max(0, this.pWallCancelFlash - dt * 1.9);
    }

    // Live Drift Telemetry, Nitrous Recharge & 5x Adventure Stunt Combo Chain (4.0s Grace Timer)
    const activelyDrifting = (driftActive || Math.abs(this.pDriftSlip) > 0.24) && speedKmhNow > 42 && onGroundNow;
    const highSpeedStreak = speedKmhNow >= 185 && !col.hit && this.currentRace?.type !== 'drift' && this.pDriftScore > 0;
    if (activelyDrifting) {
      const slipDeg = Math.abs(this.pDriftSlip) * (180 / Math.PI);
      const slipBoost = 1 + Math.min(2.4, (slipDeg / 22));
      const driftModeMult = this.currentRace?.type === 'drift' ? 1.55 : 1.0;
      const driftDelta = (165 + speedKmhNow * 2.15) * slipBoost * driftModeMult * simDt;
      if (!this.pCurrentDriftRegistered) {
        this.pCurrentDriftRegistered = true;
        this.registerStuntChainEvent('DRIFT', driftDelta, 25);
      } else {
        this.pDriftScore += driftDelta;
        this.pDriftComboTimer = this.pStuntChainMaxTimer;
        const uniqueLinks = new Set(this.pStuntChainTags).size;
        const scoreSteps = Math.floor(this.pDriftScore / 750) * 0.5;
        const linkBonus = Math.max(0, uniqueLinks - 1) * 0.5 + Math.max(0, this.pStuntChainTags.length - 1) * 0.25;
        this.pDriftMultiplier = Math.min(5.0, Math.round((1.0 + scoreSteps + linkBonus) * 2) / 2);
      }
      // Recharge Nitrous (N2O) smoothly as you hold a clean drift slide!
      if (!nitrousOn) {
        const driftN2oGain = (0.068 + Math.min(0.09, Math.abs(this.pDriftSlip) * 0.11)) * simDt;
        this.pNitrous = Math.min(1, this.pNitrous + driftN2oGain);
      }
    } else {
      this.pCurrentDriftRegistered = false;
      if (highSpeedStreak) {
        this.pDriftScore += (speedKmhNow - 155) * 0.72 * simDt;
        this.pDriftComboTimer = Math.max(this.pDriftComboTimer, 2.2);
      } else if (this.pDriftComboTimer > 0) {
        this.pDriftComboTimer = Math.max(0, this.pDriftComboTimer - simDt);
        if (this.pDriftComboTimer === 0 && this.pDriftScore >= 25) {
          const banked = Math.round(this.pDriftScore * this.pDriftMultiplier);
          const finalMult = this.pDriftMultiplier;
          const chainSnapshot = [...this.pStuntChainTags];
          this.pTotalStuntScore += banked;
          this.sound.playChime(finalMult >= 3.0 ? 'checkpoint' : 'shift');
          if (this.currentRace?.type === 'drift') {
            this.raceDriftBanked += banked;
          }
          const cashReward = Math.min(12000, Math.round(banked * 0.18));
          const bountyReward = Math.min(15000, Math.round(banked * 0.28));
          const repReward = Math.min(2400, Math.round(banked * 0.35));
          if (this.pursuitStage !== 'none') {
            this.pursuitBounty += bountyReward;
          }
          this.pStuntCallout =
            finalMult >= 5.0
              ? `5× APEX STUNT BANKED · +${banked.toLocaleString()} PTS`
              : chainSnapshot.length >= 2
                ? `STUNT CHAIN ×${finalMult.toFixed(1)} BANKED`
                : `DRIFT BANKED · ×${finalMult.toFixed(1)}`;
          this.pStuntCalloutPoints = banked;
          this.pStuntCalloutTimer = 2.4;
          if (banked >= 600) {
            this.showBanner(
              `+${banked.toLocaleString()} PTS BANKED (×${finalMult.toFixed(1)}) · +$${cashReward.toLocaleString()}`,
              finalMult >= 3.5 ? 'amber' : 'emerald',
              1.9,
            );
          }
          if (banked >= 150) {
            this.callbacks.onRepEarned?.(repReward, chainSnapshot.length >= 2 ? 'APEX STUNT CHAIN' : 'DRIFT COMBO');
            this.callbacks.onStuntChainBanked?.({
              points: banked,
              multiplier: finalMult,
              tags: chainSnapshot,
              cashReward,
              bountyReward,
              repReward,
            });
          }
          // Huge 3.5x+ stunt chains escalate Fairhaven PD heat!
          if (finalMult >= 3.5 && banked >= 4500 && this.pursuitStage === 'none' && !this.currentRace) {
            this.heatLevel = Math.min(5, Math.max(this.heatLevel, 2));
            this.triggerPursuit(Math.max(1, this.heatLevel));
          }
          this.pDriftScore = 0;
          this.pDriftMultiplier = 1.0;
          this.pStuntChainTags = [];
        } else if (this.pDriftComboTimer === 0) {
          this.pDriftScore = 0;
          this.pDriftMultiplier = 1.0;
          this.pStuntChainTags = [];
        }
      }
    }
    if (this.pStuntCalloutTimer > 0) {
      this.pStuntCalloutTimer = Math.max(0, this.pStuntCalloutTimer - simDt);
      if (this.pStuntCalloutTimer === 0) {
        this.pStuntCallout = null;
        this.pStuntCalloutPoints = 0;
      }
    }

    // Wet-road high-speed tire rain spray mist when driving fast in the rain
    if (this.rainIntensity > 0.3 && !this.inTunnel && Math.abs(this.pSpeed) > 18 && this.py < 0.35) {
      if (Math.random() < 0.48) {
        const sprayBackX = this.px - Math.sin(this.pHeading) * 2.1 + (Math.random() - 0.5) * 1.4;
        const sprayBackZ = this.pz - Math.cos(this.pHeading) * 2.1 + (Math.random() - 0.5) * 1.4;
        this.emitParticles(sprayBackX, this.py + 0.25, sprayBackZ, 1, 0x94b8d0, 2.8, 0.38);
      }
    }

    // Vertical physics: West Rosewood Broken Bridge + Jumpable Construction Ramps + Air-Time Stunts!
    const baseGroundY = getRockportGroundHeight(this.px, this.pz);
    const bridgeState = getEscapeBridgeProgress(this.px, this.pz);

    let rampSurfaceY = -Infinity;
    let rampSlopePitch = 0;
    let rampLaunchSpeed = 0;
    if (!this.customTrack) {
      for (let i = 0; i < this.world.stuntRamps.length; i++) {
        const r = this.world.stuntRamps[i];
        const dx = this.px - r.x;
        const dz = this.pz - r.z;
        if (dx * dx + dz * dz > 26 * 26) continue;
        const localZ = dx * r.dirX + dz * r.dirZ;
        const localX = dx * -r.dirZ + dz * r.dirX;
        if (Math.abs(localX) <= r.width * 0.5 + 0.85 && localZ >= -r.length * 0.5 - 1.2 && localZ <= r.length * 0.5 + 0.8) {
          const t = THREE.MathUtils.clamp((localZ + r.length * 0.5) / r.length, 0, 1);
          const ry = r.baseY + t * r.height;
          if (ry > rampSurfaceY) {
            rampSurfaceY = ry;
            rampSlopePitch = -Math.atan2(r.height, r.length) * 0.92;
            const alongSpeed = vx * r.dirX + vz * r.dirZ;
            if (t >= 0.78 && alongSpeed > 14 && this.py <= ry + 0.45) {
              rampLaunchSpeed = Math.min(18.5, alongSpeed * 0.27 + 4.4);
            }
          }
        }
      }
    }
    this.onRampPitch = rampSlopePitch;
    const surfaceY = Math.max(baseGroundY, rampSurfaceY);

    if (rampLaunchSpeed > 0 && this.pVy < rampLaunchSpeed) {
      this.pVy = rampLaunchSpeed;
      this.py = Math.max(this.py, surfaceY) + this.pVy * simDt;
      if (this.airTimeSec <= 0.01) {
        this.airStartX = this.px;
        this.airStartZ = this.pz;
        this.pAirPitch = -0.18;
        this.pAirRoll = THREE.MathUtils.clamp(-steerInput * 0.08, -0.14, 0.14);
      }
      this.sound.playChime('checkpoint');
      this.emitParticles(this.px, this.py + 0.2, this.pz, 8, 0xf59e0b, 7.2, 0.35);
      // Predicted air distance (m): trigger cinematic 0.35x slow-motion orbit camera on big 35m+ jumps!
      const predictedAirDist = absSpeed * ((2 * rampLaunchSpeed) / 22);
      if (predictedAirDist >= 35 || rampLaunchSpeed >= 9.0) {
        this.triggerDirectorCut({
          kind: 'jump',
          duration: 2.6,
          targetTimeScale: 0.35,
          focusX: this.px,
          focusY: this.py + 1.5,
          focusZ: this.pz,
          focusHeading: this.pHeading,
          label: 'AIRBORNE STUNT CAM',
          subtitle: predictedAirDist >= 55 ? 'MEGA ROCKPORT SKYLINE LAUNCH' : 'ROCKPORT BIG AIR JUMP',
          letterbox: true,
          priority: 'normal',
        });
      }
    } else if (this.py > surfaceY + 0.08 || this.pVy > 0.1) {
      if (this.airTimeSec <= 0.01) {
        this.airStartX = this.px;
        this.airStartZ = this.pz;
      }
      this.airTimeSec += simDt;
      // Mid-air pitch/roll control with automatic aerodynamic stabilization for clean 4-wheel landings
      const pitchCmd = (this.keys.backward ? 0.22 : 0) - (this.keys.forward ? 0.16 : 0);
      const rollCmd = -steerInput * 0.2;
      this.pAirPitch = THREE.MathUtils.damp(
        this.pAirPitch,
        THREE.MathUtils.clamp(-this.pVy * 0.022 + pitchCmd, -0.34, 0.26),
        4.2,
        simDt,
      );
      this.pAirRoll = THREE.MathUtils.damp(this.pAirRoll, rollCmd, 4.5, simDt);

      this.pVy -= 22 * simDt;
      this.py += this.pVy * simDt;
      if (this.py <= surfaceY && surfaceY > -5) {
        this.py = surfaceY;
        const impactVy = Math.abs(this.pVy);
        this.pVy = 0;
        // Heavy 3D suspension spring compression + 4-corner undercarriage touchdown sparks
        if (impactVy > 2.0) {
          this.pChassisHeaveVel -= Math.min(3.5, impactVy * 0.28);
          this.emitParticles(this.px, this.py + 0.22, this.pz, 12, 0xfbbf24, 9.2, 0.36);
          this.emitParticles(this.px, this.py + 0.18, this.pz, 6, 0xff7b00, 7.5, 0.28);
        }
        // Ramp smoothly back to 1.0x chase cam right as suspension compresses on landing
        if (this.directorCut?.kind === 'jump') {
          this.directorCut.timer = Math.min(this.directorCut.timer, 0.12);
        }
        if (this.airTimeSec > 0.42 && !bridgeState.onBridge) {
          const jumpDist = Math.round(Math.hypot(this.px - this.airStartX, this.pz - this.airStartZ));
          const landedAirSec = Math.round(this.airTimeSec * 10) / 10;
          const clean4Wheel = Math.abs(this.pAirRoll) < 0.19 && Math.abs(this.pAirPitch) < 0.25;
          if (jumpDist >= 14) {
            this.pNitrous = Math.min(1, this.pNitrous + (clean4Wheel ? 0.38 : 0.24));
            this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.48, impactVy * 0.035));
            this.sound.playImpact(Math.min(0.65, impactVy * 0.045));
            if (clean4Wheel) this.sound.playChime('checkpoint');
            const basePts = jumpDist * 30 + Math.round(landedAirSec * 250);
            const jumpPts = clean4Wheel ? Math.round(basePts * 1.5) : basePts;
            this.registerStuntChainEvent(jumpDist >= 35 ? 'MEGA JUMP' : 'STUNT JUMP', jumpPts, jumpDist * 35);
            this.pStuntCallout = clean4Wheel
              ? `CLEAN 4-WHEEL LANDING · ${jumpDist}M · ${landedAirSec.toFixed(1)}S`
              : `AIR JUMP · ${jumpDist}M · ${landedAirSec.toFixed(1)}S`;
            this.pStuntCalloutPoints = jumpPts;
            this.pStuntCalloutTimer = 2.6;
            this.callbacks.onStuntJumpLanded?.(jumpDist, jumpPts, landedAirSec, clean4Wheel);
            this.showBanner(
              clean4Wheel
                ? `CLEAN 4-WHEEL LANDING · ${jumpDist}M (${landedAirSec.toFixed(1)}S) · +50% BONUS!`
                : `ROCKPORT STUNT JUMP · ${jumpDist}M (${landedAirSec.toFixed(1)}S) · +NITRO`,
              clean4Wheel ? 'emerald' : 'amber',
              2.4,
            );
          }
        }
        this.pAirPitch = 0;
        this.pAirRoll = 0;
        this.airTimeSec = 0;
      }
    } else {
      // Launch upward when flying off West Rosewood bridge ramp lip (progress ~ 0.92..0.99)
      if (bridgeState.onBridge && bridgeState.progress > 0.88 && bridgeState.progress < 1.02 && this.pSpeed > 30) {
        this.pVy = Math.max(13.0, this.pSpeed * 0.3);
        this.py += this.pVy * simDt;
        this.triggerDirectorCut({
          kind: 'jump',
          duration: 3.0,
          targetTimeScale: 0.35,
          focusX: this.px,
          focusY: this.py + 2.0,
          focusZ: this.pz,
          focusHeading: this.pHeading,
          label: 'BRIDGE GAP LAUNCH',
          subtitle: 'ROCKPORT BAY ESCAPE JUMP',
          letterbox: true,
          priority: 'high',
        });
      } else {
        this.py = Math.max(0, surfaceY);
        this.pVy = 0;
        this.pAirPitch = 0;
        this.pAirRoll = 0;
        this.airTimeSec = 0;
      }
    }

    // Enforce solid tunnel & basement roof ceiling so airborne vehicles never clip through overhead concrete slabs
    if (col.ceilingY !== null && this.py > col.ceilingY - 1.65) {
      this.py = col.ceilingY - 1.65;
      if (this.pVy > 0) {
        this.pVy = -Math.min(4.0, this.pVy * 0.35);
      }
    }

    // If fell into chasm during bridge attempt, reset onto Rosewood West Bridge entrance!
    if (bridgeState.onBridge && this.py < -3.5) {
      const bStart = NODE_BY_ID.rw_west_jct;
      const bEnd = NODE_BY_ID.old_bridge_end;
      this.teleportTo(bStart.x, bStart.z, Math.atan2(bEnd.x - bStart.x, bEnd.z - bStart.z));
      this.showBanner('NOT ENOUGH SPEED — HIT NITROUS ON THE RAMP!', 'red', 2.8);
    }

    // Check Final Escape Bridge Landing Victory!
    if (this.isFinalEscape && bridgeState.onBridge && bridgeState.progress > 1.24 && this.py >= 2.6) {
      this.isFinalEscape = false;
      this.sound.playChime('victory');
      const wasChallenge = this.currentChallenge;
      this.clearActiveRace();
      this.endPursuitSilently();
      this.world.setBridgeOpen(false);
      this.gpsTarget = null;
      this.callbacks.onRaceFinish({
        won: true,
        eventId: wasChallenge ? wasChallenge.id : 'final_escape',
        eventName: wasChallenge ? wasChallenge.title : 'Chapter 7: The Final Escape',
        eventType: 'sprint',
        position: 1,
        totalRacers: 1,
        elapsedSec: this.raceElapsed,
        cashEarned: 150000,
        bountyEarned: 250000,
        isChallenge: !!wasChallenge,
        challengeId: wasChallenge?.id,
        isFinalEscape: !wasChallenge,
      });
      return;
    }

    // Update 3D player rig visual transforms:
    // - Root group aligns strictly with road surface height, heading & true 3D road/ramp slope (tires always planted!)
    // - Sprung chassisGroup independently pitches (brake nose-dive / N2O squat), rolls (corner Gs), and compresses on springs!
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.order = 'YXZ';
    // Visually swing car tail into the full progressive 15°–55° drift slip angle!
    this.playerRig.group.rotation.y = this.pHeading + this.pDriftSlip * 0.58;
    const roadSlopePitch = this.getRoadSlopePitch(this.px, this.pz, this.pHeading);
    const isAirborneNow = this.py > baseGroundY + 0.45 && this.onRampPitch >= -0.02;
    const targetGroundPitch =
      this.onRampPitch < -0.02
        ? this.onRampPitch
        : isAirborneNow
          ? this.pAirPitch
          : bridgeState.onBridge && bridgeState.progress > 0.42 && bridgeState.progress < 0.96
            ? -0.22
            : roadSlopePitch;
    this.playerRig.group.rotation.x = THREE.MathUtils.damp(
      this.playerRig.group.rotation.x,
      targetGroundPitch,
      12,
      simDt,
    );
    this.playerRig.group.rotation.z = THREE.MathUtils.damp(
      this.playerRig.group.rotation.z,
      isAirborneNow ? this.pAirRoll : 0,
      10,
      simDt,
    );

    const brakingHard = (this.keys.backward && this.pSpeed > 2) || (this.keys.handbrake && absSpeed > 8);
    const targetChassisPitch =
      brakingHard
        ? 0.052 * Math.min(1, absSpeed / 22)
        : this.keys.forward && this.pShiftTimer <= 0
          ? -0.034 * (nitrousOn ? 1.58 : 1.0) * Math.min(1, 0.45 + (1 - absSpeed / Math.max(1, this.pMaxSpeedMs)) * 0.75)
          : 0;
    const lateralG = (steerInput * 0.88 - this.pDriftSlip * 0.72) * Math.min(1.0, absSpeed / 32);
    const targetChassisRoll = THREE.MathUtils.clamp(-lateralG * 0.068, -0.068, 0.068);
    const targetStaticHeave = brakingHard ? -0.026 : nitrousOn ? -0.018 : 0;

    const suspDamp = 1 - Math.exp(-11.5 * simDt);
    this.pChassisPitch += (targetChassisPitch + this.pShiftPitchKick - this.pChassisPitch) * suspDamp;
    this.pChassisRoll += (targetChassisRoll - this.pChassisRoll) * suspDamp;

    // Second-order damped spring for realistic landing compression & rebound
    const springAcc = (targetStaticHeave - this.pChassisHeave) * 68 - this.pChassisHeaveVel * 11;
    this.pChassisHeaveVel += springAcc * simDt;
    this.pChassisHeave = THREE.MathUtils.clamp(this.pChassisHeave + this.pChassisHeaveVel * simDt, -0.14, 0.06);

    this.playerRig.chassisGroup.rotation.x = this.pChassisPitch;
    this.playerRig.chassisGroup.rotation.z = this.pChassisRoll;
    this.playerRig.chassisGroup.position.y = this.pChassisHeave;

    const headFwdX = Math.sin(this.pHeading);
    const headFwdZ = Math.cos(this.pHeading);
    this.headlightGlowMesh.position.set(
      this.px + headFwdX * 9.2,
      this.py + 0.09,
      this.pz + headFwdZ * 9.2,
    );
    this.headlightGlowMesh.rotation.z = -this.pHeading;
    this.headlightGlowMesh.visible = true;
    this.playerRig.headlightBeams.visible = true;
    this.playerRig.headlightBeams.scale.set(1, 1, 1);

    // Real-time wheel spin (angularVelocity = speed / wheelRadius) & front wheel steering
    const angularVelocity = this.pSpeed / Math.max(0.2, this.playerRig.wheelRadius);
    const wheelDelta = angularVelocity * simDt;
    for (const w of this.playerRig.wheels) {
      w.rotation.x += wheelDelta;
    }
    this.playerRig.frontLeftWheel.rotation.y = this.pSteerVisual;
    this.playerRig.frontRightWheel.rotation.y = this.pSteerVisual;

    // Authentic LED brake lights (brighten strongly when braking OR reversing) & glowing molten brake rotors
    const isReversing = this.pSpeed < -0.25 || this.pGear === 0;
    const isBraking =
      (this.keys.backward && this.pSpeed > 0.35) || this.keys.handbrake || isReversing;
    this.playerRig.brakeLights.emissiveIntensity = isBraking ? 4.8 : 1.25;
    this.playerRig.reverseLights.emissiveIntensity = isReversing ? 3.4 : 0.06;
    const rotorHeatTarget =
      (isBraking || driftActive) && Math.abs(this.pSpeed) > 10
        ? Math.min(3.4, (Math.abs(this.pSpeed) / 36) * 2.8)
        : 0;
    this.playerRig.brakeDiscMat.emissiveIntensity = THREE.MathUtils.damp(
      this.playerRig.brakeDiscMat.emissiveIntensity,
      rotorHeatTarget,
      rotorHeatTarget > this.playerRig.brakeDiscMat.emissiveIntensity ? 7.5 : 1.8,
      simDt,
    );

    // Nitrous exhaust flames + real-time flickering cyan plasma ground reflection PointLight
    for (const fl of this.playerRig.nitroFlames) {
      fl.visible = nitrousOn;
      if (nitrousOn) {
        fl.scale.set(
          1.05 + Math.random() * 0.16,
          0.92 + Math.random() * 0.82,
          1.05 + Math.random() * 0.16,
        );
      }
    }
    if (nitrousOn) {
      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      this.nitroGlowLight.position.set(
        this.px - fwdX * 2.55,
        this.py + 0.55,
        this.pz - fwdZ * 2.55,
      );
      this.nitroGlowLight.intensity = 34 + Math.random() * 20;
    } else if (this.nitroGlowLight.intensity > 0.05) {
      this.nitroGlowLight.intensity = THREE.MathUtils.damp(this.nitroGlowLight.intensity, 0, 14, simDt);
    } else {
      this.nitroGlowLight.intensity = 0;
    }

    // Live road-hugging GPS / Final Escape route trimming & arrival detection
    if (!this.currentRace && (this.isFinalEscape || this.gpsTarget)) {
      if (
        this.gpsTarget &&
        !this.isFinalEscape &&
        Math.hypot(this.px - this.gpsTarget.x, this.pz - this.gpsTarget.z) < 34
      ) {
        const arrivedLabel = this.gpsTarget.label;
        this.gpsTarget = null;
        this.cachedRoutePoints = [];
        this.lastRouteX = Infinity;
        this.lastRouteZ = Infinity;
        this.sound.playChime('checkpoint');
        this.showBanner(`ARRIVED: ${arrivedLabel.toUpperCase()}`, 'cyan', 2.4);
      } else if (Math.hypot(this.px - this.lastRouteX, this.pz - this.lastRouteZ) > 18) {
        this.recomputeDynamicRoute();
      }
    }

    // Check Pursuit Breakers collision
    this.updatePursuitBreakers(simDt);

    // Update continuous audio synthesis
    const speedMph = Math.abs(this.pSpeed) * 2.237;
    if (speedMph > 115 && this.pursuitStage === 'none' && !this.currentRace && Math.random() < simDt * 0.05) {
      // Speeding in Free Roam naturally attracts Rockport PD
      this.triggerPursuit(Math.max(1, this.activeCar.heatLevel));
      this.showBanner('ROCKPORT PD SPOTTED YOU SPEEDING!', 'red', 2.4);
    }

    this.sound.updateContinuous({
      active: this.viewMode === 'playing',
      rpm: this.pRpm,
      gear: this.pGear,
      airflow: this.pAirflowIntensity,
      shifting: this.pShiftTimer > 0,
      inTunnel: this.inTunnel,
      throttle: this.keys.forward,
      nitrous: nitrousOn,
      drifting: driftActive,
      sirenActive: this.pursuitStage === 'pursuit',
      isGtr: this.activeCar.specId === 'bmw_m3_gtr',
      speedbreaker: speedbreakerOn,
      dt: simDt,
    });
  }

  private updatePursuitBreakers(dt: number) {
    for (const pb of this.world.pursuitBreakers) {
      if (pb.triggered) {
        pb.fallProgress = Math.min(1, pb.fallProgress + dt * 2.4);
        pb.fallPivot.rotation.z = pb.fallProgress * (Math.PI * 0.48);
        pb.cooldownTimer -= dt;
        if (pb.cooldownTimer <= 0) {
          pb.triggered = false;
          pb.fallProgress = 0;
          pb.fallPivot.rotation.z = 0;
        }
        continue;
      }

      const d = Math.hypot(this.px - pb.x, this.pz - pb.z);
      if (d < pb.radius && Math.abs(this.pSpeed) > 12) {
        pb.triggered = true;
        pb.cooldownTimer = 35;
        this.hitstopSec = 0.06;
        this.shakeIntensity = 0.95;
        this.sound.playChime('breaker');
        this.emitParticles(pb.x, 4, pb.z, 22, 0xf59e0b, 14, 0.95);

        let knockedOut = 0;
        for (const cop of this.policeUnits) {
          if (!cop.disabled && Math.hypot(cop.x - pb.x, cop.z - pb.z) < 48) {
            const cY = this.customTrack ? 0 : getRockportGroundHeight(cop.x, cop.z);
            cop.disabled = true;
            cop.disableTimer = 18;
            cop.speed = 0;
            cop.heading += (knockedOut % 2 === 0 ? 1 : -1) * 1.1;
            cop.rig.group.rotation.y = cop.heading;
            cop.rig.group.rotation.z = (knockedOut % 2 === 0 ? 1 : -1) * 0.25;
            this.emitParticles(cop.x, cY + 1.05, cop.z, 18, 0xff5500, 14, 0.8);
            this.emitParticles(cop.x, cY + 1.2, cop.z, 16, 0xfef08a, 16, 0.5);
            this.copsDisabled++;
            knockedOut++;
          }
        }
        if (knockedOut > 0) this.sound.playBassImpact(1.0);
        this.pursuitBreakersTriggered++;
        this.pursuitCost += 4500 + knockedOut * 3000;
        this.pursuitBounty += 2500 + knockedOut * 2500;
        this.triggerDirectorCut({
          kind: 'breaker',
          duration: 1.25,
          targetTimeScale: 0.35,
          focusX: pb.x,
          focusY: getRockportGroundHeight(pb.x, pb.z) + 3.2,
          focusZ: pb.z,
          focusHeading: this.pHeading,
          label: 'PURSUIT BREAKER',
          subtitle:
            knockedOut > 0
              ? `${knockedOut} ROCKPORT PD UNIT${knockedOut > 1 ? 'S' : ''} DISABLED`
              : 'STRUCTURE COLLAPSED · PURSUIT DISRUPTED',
          letterbox: true,
          priority: 'high',
        });
        this.showBanner(
          knockedOut > 0
            ? `PURSUIT BREAKER! ${knockedOut} POLICE UNIT${knockedOut > 1 ? 'S' : ''} DISABLED`
            : 'PURSUIT BREAKER TRIGGERED! +$4,500 COST TO STATE',
          'amber',
          2.6,
        );
      }
    }
  }

  private updateFairhavenStuntZones(dt: number) {
    if (this.customTrack) return;
    const speedMph = Math.round(Math.abs(this.pSpeed) * 2.237);
    const diffCfg = getDifficultyConfig(this.difficulty);

    // 1. Rockport Speed Trap Radar Gantries
    for (const trap of this.world.speedTrapGates) {
      if (trap.cooldownSec > 0) {
        trap.cooldownSec = Math.max(0, trap.cooldownSec - dt);
        trap.flashMat.color.setHex(trap.cooldownSec > 13.5 ? 0xffffff : 0xf59e0b);
        continue;
      }
      const d = Math.hypot(this.px - trap.x, this.pz - trap.z);
      if (d < 18 && speedMph >= 65) {
        trap.cooldownSec = 14;
        trap.flashMat.color.setHex(0xffffff);
        const beaten = speedMph >= trap.targetMph;
        if (speedMph > trap.bestMph) trap.bestMph = speedMph;
        this.sound.playChime('checkpoint');
        this.callbacks.onSpeedCameraHit(speedMph);
        const cashOut = Math.round((beaten ? trap.cashReward : trap.cashReward * 0.35) * diffCfg.rewardMult);
        const bountyOut = Math.round((beaten ? trap.bountyReward : trap.bountyReward * 0.4) * diffCfg.rewardMult);
        this.callbacks.onSpeedTrapHit?.({
          id: trap.id,
          name: trap.name,
          speedMph,
          targetMph: trap.targetMph,
          beaten,
          cashReward: cashOut,
          bountyReward: bountyOut,
        });
        this.pStuntCallout = beaten ? `SPEED TRAP CLEARED · ${speedMph} MPH` : `SPEED TRAP · ${speedMph} MPH`;
        this.pStuntCalloutPoints = bountyOut;
        this.pStuntCalloutTimer = 2.6;
        this.showBanner(
          beaten
            ? `${trap.name.toUpperCase()} · ${speedMph} MPH (TARGET ${trap.targetMph}) · +$${cashOut.toLocaleString()}`
            : `${trap.name.toUpperCase()} · ${speedMph} MPH · TARGET ${trap.targetMph} MPH`,
          beaten ? 'emerald' : 'amber',
          2.8,
        );
      }
    }

    // 2. Rockport Drift Zones
    let insideZone: (typeof this.world.driftZones)[number] | null = null;
    for (const dz of this.world.driftZones) {
      if (dz.cooldownSec > 0) {
        dz.cooldownSec = Math.max(0, dz.cooldownSec - dt);
      }
      const d = Math.hypot(this.px - dz.x, this.pz - dz.z);
      if (d <= dz.radius) {
        insideZone = dz;
        break;
      }
    }

    if (insideZone) {
      if (this.activeDriftZoneId !== insideZone.id) {
        this.activeDriftZoneId = insideZone.id;
        this.activeDriftZoneLabel = insideZone.name;
        this.activeDriftZoneScore = 0;
        this.activeDriftZoneTarget = insideZone.targetScore;
        this.activeDriftZoneCleared = false;
      }
      const isDriftingNow =
        (this.keys.handbrake && Math.abs(this.pSpeed) > 10) ||
        (Math.abs(this.pDriftSlip) > 0.12 && Math.abs(this.pSpeed) > 12);
      if (isDriftingNow) {
        const gain = (210 + Math.abs(this.pSpeed) * 16) * (1 + Math.min(1.5, Math.abs(this.pDriftSlip) * 3.2)) * dt;
        this.activeDriftZoneScore += gain;
      }
      insideZone.ringMat.color.setHex(
        this.activeDriftZoneScore >= insideZone.targetScore ? 0x10b981 : 0xf59e0b,
      );
      if (
        !this.activeDriftZoneCleared &&
        insideZone.cooldownSec <= 0 &&
        this.activeDriftZoneScore >= insideZone.targetScore
      ) {
        this.activeDriftZoneCleared = true;
        insideZone.cooldownSec = 20;
        const cashOut = Math.round(insideZone.cashReward * diffCfg.rewardMult);
        const bountyOut = Math.round(insideZone.bountyReward * diffCfg.rewardMult);
        this.sound.playChime('checkpoint');
        this.callbacks.onDriftZoneCleared?.({
          id: insideZone.id,
          name: insideZone.name,
          score: Math.round(this.activeDriftZoneScore),
          targetScore: insideZone.targetScore,
          cashReward: cashOut,
          bountyReward: bountyOut,
        });
        this.pStuntCallout = `DRIFT ZONE CLEARED · ${Math.round(this.activeDriftZoneScore).toLocaleString()} PTS`;
        this.pStuntCalloutPoints = bountyOut;
        this.pStuntCalloutTimer = 2.8;
        this.showBanner(
          `${insideZone.name.toUpperCase()} CLEARED · +$${cashOut.toLocaleString()} & +${bountyOut.toLocaleString()} BOUNTY`,
          'emerald',
          3.0,
        );
      }
    } else if (this.activeDriftZoneId !== null) {
      this.activeDriftZoneId = null;
      this.activeDriftZoneLabel = null;
      this.activeDriftZoneScore = 0;
      this.activeDriftZoneTarget = 0;
      this.activeDriftZoneCleared = false;
    }

    // 3. Interactive 24/7 Gas Stations & Drive-Through Auto Service Bays (Instant N2O Refill + Body/Tire Repair!)
    for (const st of this.world.serviceStations) {
      if (st.cooldownSec > 0) {
        st.cooldownSec = Math.max(0, st.cooldownSec - dt);
        st.bayStripMat.color.setHex(st.cooldownSec > 10.5 ? 0xffffff : 0x334155);
        continue;
      }
      st.bayStripMat.color.setHex(0x10b981);
      const d = Math.hypot(this.px - st.x, this.pz - st.z);
      if (d <= st.radius) {
        st.cooldownSec = 12;
        st.bayStripMat.color.setHex(0xffffff);
        this.pNitrous = 1.0;
        this.pSpeedbreaker = Math.max(this.pSpeedbreaker, 0.9);
        this.pTirePunctureSec = 0;
        this.sound.playChime('checkpoint');
        this.emitParticles(this.px, this.py + 0.9, this.pz, 14, 0x10b981, 8.5, 0.45);
        this.emitParticles(this.px, this.py + 1.1, this.pz, 10, 0x00f0ff, 9.2, 0.42);
        this.pStuntCallout = 'AUTO SERVICE · N2O 100% & REPAIRED';
        this.pStuntCalloutPoints = 250;
        this.pStuntCalloutTimer = 2.4;
        this.showBanner(`${st.name.toUpperCase()} · N2O REFILLED & BODY REPAIRED`, 'emerald', 2.6);
      }
    }
  }

  private updateBreakableBarriers(dt: number) {
    if (this.customTrack) return;
    const pFwdX = Math.sin(this.pHeading);
    const pFwdZ = Math.cos(this.pHeading);

    for (let i = 0; i < this.world.breakableBarriers.length; i++) {
      const b = this.world.breakableBarriers[i];
      if (b.smashed) {
        b.respawnTimer -= dt;
        for (let k = 0; k < b.pieces.length; k++) {
          const pc = b.pieces[k];
          if (pc.mesh.position.y > 0.24 || Math.abs(pc.vy) > 0.25 || Math.hypot(pc.vx, pc.vz) > 0.35) {
            pc.vy -= 24 * dt;
            pc.mesh.position.x += pc.vx * dt;
            pc.mesh.position.y += pc.vy * dt;
            pc.mesh.position.z += pc.vz * dt;
            pc.mesh.rotation.x += pc.rvx * dt;
            pc.mesh.rotation.y += pc.rvy * dt;
            pc.mesh.rotation.z += pc.rvz * dt;
            if (pc.mesh.position.y < 0.24) {
              pc.mesh.position.y = 0.24;
              pc.vy = Math.abs(pc.vy) * 0.28;
              pc.vx *= 0.68;
              pc.vz *= 0.68;
              pc.rvx *= 0.6;
              pc.rvy *= 0.6;
              pc.rvz *= 0.6;
            }
          }
        }
        if (b.respawnTimer <= 0 && Math.hypot(this.px - b.x, this.pz - b.z) > 65) {
          b.smashed = false;
          for (let k = 0; k < b.pieces.length; k++) {
            const pc = b.pieces[k];
            pc.mesh.position.copy(pc.homePos);
            pc.mesh.rotation.copy(pc.homeRot);
            pc.vx = 0;
            pc.vy = 0;
            pc.vz = 0;
          }
        }
        continue;
      }

      const dx = this.px - b.x;
      const dz = this.pz - b.z;
      if (dx * dx + dz * dz > 24 * 24) continue;
      const localZ = dx * b.dirX + dz * b.dirZ;
      const localX = dx * -b.dirZ + dz * b.dirX;
      if (Math.abs(localZ) < 2.5 && Math.abs(localX) < b.halfWidth + 1.1 && Math.abs(this.pSpeed) > 4.5) {
        b.smashed = true;
        b.respawnTimer = 24;
        const speedAbs = Math.max(18, Math.abs(this.pSpeed));
        const forwardSign = pFwdX * b.dirX + pFwdZ * b.dirZ >= 0 ? 1 : -1;

        for (let k = 0; k < b.pieces.length; k++) {
          const pc = b.pieces[k];
          pc.vx = (Math.random() - 0.5) * 18 + (k % 2 === 0 ? -4 : 4);
          pc.vy = 6.5 + Math.random() * 8.5;
          pc.vz = forwardSign * (speedAbs * 0.52 + 8 + Math.random() * 10);
          pc.rvx = (Math.random() - 0.5) * 12;
          pc.rvy = (Math.random() - 0.5) * 10;
          pc.rvz = (Math.random() - 0.5) * 12;
        }

        this.pSpeed *= 0.95;
        this.pNitrous = Math.min(1, this.pNitrous + 0.16);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
        this.sound.playImpact(0.68);
        this.emitParticles(b.x, this.py + 1.1, b.z, 14, 0xfbbf24, 12, 0.48);
        if (this.pursuitStage !== 'none') {
          this.pursuitCost += 1200;
          this.pursuitBounty += 1200;
        }
        this.showBanner(`SHORTCUT BARRIER SMASHED · ${b.label.toUpperCase()}`, 'amber', 1.9);
      }
    }
  }

  private updateChaosProps(dt: number) {
    const pFwdX = Math.sin(this.pHeading);
    const pFwdZ = Math.cos(this.pHeading);

    for (const prop of this.world.chaosProps) {
      if (prop.smashed) {
        prop.respawnTimer -= dt;
        // Animate flying & bouncing smashed debris!
        if (prop.y > 0.32 || Math.abs(prop.vy) > 0.3 || Math.hypot(prop.vx, prop.vz) > 0.6) {
          prop.vy -= 21 * dt;
          prop.x += prop.vx * dt;
          prop.y += prop.vy * dt;
          prop.z += prop.vz * dt;
          prop.mesh.rotation.x += prop.rotVx * dt;
          prop.mesh.rotation.z += prop.rotVz * dt;

          if (prop.y <= 0.32) {
            prop.y = 0.32;
            prop.vy = Math.abs(prop.vy) > 3.2 ? -prop.vy * 0.38 : 0;
            prop.vx *= 0.72;
            prop.vz *= 0.72;
            prop.rotVx *= 0.72;
            prop.rotVz *= 0.72;
          }
          prop.mesh.position.set(prop.x, prop.y, prop.z);
        }

        if (prop.respawnTimer <= 0 && Math.hypot(this.px - prop.homeX, this.pz - prop.homeZ) > 58) {
          prop.smashed = false;
          prop.x = prop.homeX;
          prop.y = 0;
          prop.z = prop.homeZ;
          prop.vx = 0;
          prop.vy = 0;
          prop.vz = 0;
          prop.rotVx = 0;
          prop.rotVz = 0;
          prop.mesh.position.set(prop.homeX, 0, prop.homeZ);
          prop.mesh.rotation.set(0, prop.homeRotY, 0);
        }
        continue;
      }

      // Check player car smashing prop
      const d = Math.hypot(this.px - prop.x, this.pz - prop.z);
      if (d < 3.2 && this.py < 1.8 && Math.abs(this.pSpeed) > 4) {
        prop.smashed = true;
        prop.respawnTimer = 26;
        const speedMag = Math.max(18, Math.abs(this.pSpeed) * 1.28);
        const sideKick = (Math.random() - 0.5) * 10;
        prop.vx = pFwdX * speedMag + -pFwdZ * sideKick;
        prop.vz = pFwdZ * speedMag + pFwdX * sideKick;
        prop.vy = 7.5 + Math.min(10, speedMag * 0.22);
        prop.rotVx = (Math.random() - 0.5) * 16;
        prop.rotVz = (Math.random() - 0.5) * 16;

        const debrisColor =
          prop.kind === 'cone' ? 0xff5a00 : prop.kind === 'barrel' ? 0xef4444 : 0xfbbf24;
        this.emitParticles(prop.x, 0.85, prop.z, 8, debrisColor, 11, 0.36);
        this.sound.playImpact(0.36);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.18);
        this.pNitrous = Math.min(1, this.pNitrous + 0.06);

        if (this.pursuitStage !== 'none') {
          this.pursuitCost += 450;
          this.pursuitBounty += 220 * this.heatLevel;
        } else {
          if (prop.kind !== 'cone') {
            this.showBanner('SMASHED! +NITROUS', 'amber', 1.1);
          }
          // Cruising Rockport PD patrols react immediately to reckless property destruction!
          if (!this.currentRace && !this.isFinalEscape) {
            for (const cop of this.patrolCops) {
              if (Math.hypot(this.px - cop.x, this.pz - cop.z) < 85) {
                this.triggerPursuit(Math.max(1, this.activeCar.heatLevel));
                this.showBanner('DESTRUCTION OF PROPERTY — ROCKPORT PD PURSUIT!', 'red', 2.8);
                break;
              }
            }
          }
        }
      }
    }

    // Animate & detect smashable NFS-style Rockport Billboard Jumps!
    for (const bb of this.world.billboardJumps) {
      if (bb.smashed) {
        if (bb.smashTimer < 3.5) {
          bb.smashTimer += dt;
          for (const sh of bb.shards) {
            if (!sh.mesh.visible) continue;
            sh.vy -= 26 * dt;
            sh.mesh.position.x += sh.vx * dt;
            sh.mesh.position.y = Math.max(-4, sh.mesh.position.y + sh.vy * dt);
            sh.mesh.position.z += sh.vz * dt;
            sh.mesh.rotation.x += sh.rx * dt;
            sh.mesh.rotation.y += sh.ry * dt;
            sh.mesh.rotation.z += sh.rz * dt;
            if (bb.smashTimer >= 3.4) sh.mesh.visible = false;
          }
        }
        continue;
      }

      const d2 = Math.hypot(this.px - bb.x, this.pz - bb.z);
      const dy = Math.abs(this.py + 1.1 - bb.boardY);
      if (d2 < 6.4 && dy < 4.2 && Math.abs(this.pSpeed) > 14) {
        bb.smashed = true;
        bb.smashTimer = 0;
        bb.boardMesh.visible = false;
        for (const sh of bb.shards) {
          sh.mesh.visible = true;
        }
        this.hitstopSec = 0.055;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);
        this.sound.playImpact(0.92);
        this.sound.playChime('victory');
        this.emitParticles(bb.x, bb.boardY, bb.z, 22, 0xf59e0b, 18, 0.6);
        this.emitParticles(bb.x, bb.boardY, bb.z, 16, 0xe62e2d, 15, 0.55);
        this.pNitrous = 1.0;
        this.registerStuntChainEvent('BILLBOARD SMASH', 1800, 1500);
        this.pStuntCallout = `BILLBOARD SMASH · ${bb.label.toUpperCase()}`;
        this.pStuntCalloutPoints = 1800;
        this.pStuntCalloutTimer = 2.6;
        this.triggerDirectorCut({
          kind: 'billboard',
          duration: 0.92,
          targetTimeScale: 0.42,
          focusX: bb.x,
          focusY: bb.boardY,
          focusZ: bb.z,
          focusHeading: this.pHeading,
          label: 'BLACKLIST BILLBOARD SMASH',
          subtitle: `${bb.label.toUpperCase()} · +$3,500 · N2O FULL`,
          tiltRad: (Math.random() < 0.5 ? -1 : 1) * THREE.MathUtils.degToRad(5.5),
          letterbox: true,
          priority: 'high',
        });
        this.showBanner(`BILLBOARD SMASHED · ${bb.label.toUpperCase()} (+$3,500)`, 'amber', 3.0);
        this.callbacks.onBillboardSmashed?.({
          id: bb.id,
          label: bb.label,
          cashReward: 3500,
          bountyReward: 2500,
          repReward: 400,
        });
      }
    }
  }

  private updateTrafficSignals(dt: number) {
    const fwdX = Math.sin(this.pHeading);
    const fwdZ = Math.cos(this.pHeading);
    let closestAheadDist = 140;
    let closestAheadState: 'red' | 'yellow' | 'green' | null = null;

    for (const sig of this.world.trafficSignals) {
      if (sig.violationCooldown > 0) {
        sig.violationCooldown = Math.max(0, sig.violationCooldown - dt);
      }
      sig.timer -= dt;
      if (sig.timer <= 0) {
        if (sig.state === 'green') {
          sig.state = 'yellow';
          sig.timer = 2.5;
        } else if (sig.state === 'yellow') {
          sig.state = 'red';
          sig.timer = 9.0;
        } else {
          sig.state = 'green';
          sig.timer = 9.5;
        }
      }

      // Update vivid glowing 3D traffic light LED lenses & luminous glow halos
      sig.redMat.color.setHex(sig.state === 'red' ? 0xff2438 : 0x380c12);
      sig.yellowMat.color.setHex(sig.state === 'yellow' ? 0xffd000 : 0x3b2f08);
      sig.greenMat.color.setHex(sig.state === 'green' ? 0x16f56b : 0x0a2e18);
      if (sig.redGlowMat) sig.redGlowMat.opacity = sig.state === 'red' ? 0.94 : 0.0;
      if (sig.yellowGlowMat) sig.yellowGlowMat.opacity = sig.state === 'yellow' ? 0.9 : 0.0;
      if (sig.greenGlowMat) sig.greenGlowMat.opacity = sig.state === 'green' ? 0.9 : 0.0;

      const dx = sig.x - this.px;
      const dz = sig.z - this.pz;
      const dist = Math.hypot(dx, dz);

      if (dist < closestAheadDist) {
        const dot = (dx * fwdX + dz * fwdZ) / Math.max(1, dist);
        if (dot > 0.2 || dist < 24) {
          closestAheadDist = dist;
          closestAheadState = sig.state;
        }
      }

      // Red-light violation detection when blowing through a red intersection at speed!
      if (
        sig.state === 'red' &&
        dist < 16.5 &&
        Math.abs(this.pSpeed) > 18 &&
        sig.violationCooldown <= 0 &&
        !this.currentRace
      ) {
        sig.violationCooldown = 9.0;
        this.infractions++;
        this.pursuitCost += 500;
        this.pursuitBounty += 450;
        this.sound.playChime('camera');
        this.showBanner('RED LIGHT VIOLATION! +$500 COST TO STATE', 'red', 2.2);

        if (this.pursuitStage === 'none') {
          const nearbyCop = this.patrolCops.some((c) => Math.hypot(c.x - this.px, c.z - this.pz) < 190);
          if (nearbyCop) {
            this.triggerPursuit(Math.max(1, this.activeCar.heatLevel));
            this.showBanner('RED LIGHT VIOLATION — ROCKPORT PD PURSUING!', 'red', 2.6);
          }
        }
      }
    }

    this.nearbySignal = closestAheadState;
  }

  private updateAccidents(dt: number) {
    const showAccidents = !this.currentRace;
    const now = performance.now();
    const strobeOn = Math.floor(now / 180) % 2 === 0;
    const hazardOn = Math.floor(now / 420) % 2 === 0;

    for (const acc of this.accidents) {
      acc.group.visible = showAccidents;
      if (!showAccidents) continue;

      if (acc.dodgeCooldown > 0) acc.dodgeCooldown = Math.max(0, acc.dodgeCooldown - dt);
      if (acc.hitCooldown > 0) acc.hitCooldown = Math.max(0, acc.hitCooldown - dt);

      const d = Math.hypot(this.px - acc.x, this.pz - acc.z);
      // Stream accident scenes across the 10x10 km county so you always encounter fresh road wrecks!
      if (d > 1950) {
        this.placeAccidentNearPlayer(acc, 450, 1150);
        continue;
      }

      // Animate police response lightbar, blinking hazard lights & pulsing red flares
      if (acc.copRig.lightBarRed && acc.copRig.lightBarBlue) {
        acc.copRig.lightBarRed.emissiveIntensity = strobeOn ? 3.4 : 0.2;
        acc.copRig.lightBarBlue.emissiveIntensity = strobeOn ? 0.2 : 3.4;
      }
      acc.hazardMat.color.setHex(hazardOn ? 0xf59e0b : 0x3b2406);
      acc.flareMat.color.setHex(strobeOn ? 0xff3b3b : 0xb91c1c);

      // Rising dark engine smoke visible from 450m down the highway!
      if (d < 450) {
        acc.smokeTimer -= dt;
        if (acc.smokeTimer <= 0) {
          acc.smokeTimer = 0.24;
          this.emitParticles(acc.x, 1.3, acc.z, 1, 0x26292e, 2.2, 1.15);
        }
      }

      // Collision with crash scene vs high-speed clean dodge!
      if (d < 5.4 && this.py < 1.8 && acc.hitCooldown <= 0) {
        acc.hitCooldown = 2.0;
        acc.dodgeCooldown = 5.0;
        const pushX = (this.px - acc.x) / Math.max(0.1, d);
        const pushZ = (this.pz - acc.z) / Math.max(0.1, d);
        this.px += pushX * (5.6 - d);
        this.pz += pushZ * (5.6 - d);
        this.pSpeed *= 0.42;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.85);
        this.hitstopSec = 0.05;
        this.sound.playImpact(0.95);
        this.emitParticles(acc.x, 1.1, acc.z, 14, 0xf97316, 12, 0.45);
        this.infractions++;
        this.pursuitCost += 1800;
        this.pursuitBounty += 900;
        this.showBanner('ACCIDENT PILEUP! +$1,800 COST TO STATE', 'red', 2.4);
        if (this.pursuitStage === 'none' && !this.isFinalEscape) {
          this.triggerPursuit(Math.max(1, this.activeCar.heatLevel));
        }
      } else if (
        d < 15.5 &&
        d > 6.2 &&
        this.py < 1.8 &&
        Math.abs(this.pSpeed) > 26 &&
        acc.dodgeCooldown <= 0
      ) {
        acc.dodgeCooldown = 6.0;
        this.pNitrous = Math.min(1, this.pNitrous + 0.16);
        this.sound.playChime('shift');
        if (this.pursuitStage !== 'none') {
          this.pursuitBounty += 650;
        }
        this.showBanner('ACCIDENT DODGED! +NITROUS', 'cyan', 1.6);
      }
    }
  }

  private advanceRoadCruiser(t: TrafficCar, dt: number, obeySignals = false) {
    const pts = t.reversed ? [...t.edge.points].reverse() : t.edge.points;
    const arrivalNodeId = t.reversed ? t.edge.from : t.edge.to;

    // Realistic red-light stopping for civilian AI traffic approaching signalized intersections!
    if (obeySignals && t.segIdx >= pts.length - 2 && t.segT > 0.32 && t.segT < 0.86) {
      const sig = this.signalByNodeId.get(arrivalNodeId);
      if (sig && sig.state === 'red') {
        t.rig.brakeLights.emissiveIntensity = 3.0;
        return;
      }
    }
    t.rig.brakeLights.emissiveIntensity = 0.55;

    if (t.segIdx >= pts.length - 1) {
      const outgoing = (ADJACENCY[arrivalNodeId] ?? []).filter(
        (l) => !l.edge.isEscapeBridge && l.edge.id !== t.edge.id,
      );
      const choice =
        outgoing.length > 0
          ? outgoing[Math.floor(Math.random() * outgoing.length)]
          : ADJACENCY[arrivalNodeId]?.[0];
      if (choice) {
        t.edge = choice.edge;
        t.reversed = choice.reversed;
        t.segIdx = 0;
        t.segT = 0;
      } else {
        t.reversed = !t.reversed;
        t.segIdx = 0;
        t.segT = 0;
      }
      return;
    }

    const a = pts[t.segIdx];
    const b = pts[t.segIdx + 1];
    const segLen = Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z));
    t.segT += (t.speed * dt) / segLen;
    if (t.segT >= 1) {
      t.segT -= 1;
      t.segIdx++;
      return;
    }

    const dirX = (b.x - a.x) / segLen;
    const dirZ = (b.z - a.z) / segLen;
    const rightX = -dirZ;
    const rightZ = dirX;

    t.x = a.x + (b.x - a.x) * t.segT + rightX * t.laneOffset;
    t.z = a.z + (b.z - a.z) * t.segT + rightZ * t.laneOffset;
    t.heading = Math.atan2(dirX, dirZ);

    const roadY = this.customTrack ? 0 : getRockportGroundHeight(t.x, t.z);
    t.rig.group.position.set(t.x, roadY, t.z);
    t.rig.group.rotation.order = 'YXZ';
    t.rig.group.rotation.y = t.heading;
    t.rig.group.rotation.x = THREE.MathUtils.damp(
      t.rig.group.rotation.x,
      this.getRoadSlopePitch(t.x, t.z, t.heading),
      10,
      dt,
    );
    for (const w of t.rig.wheels) w.rotation.x += (t.speed * dt) / 0.36;
  }

  private updatePatrolCops(dt: number) {
    const showPatrols = this.pursuitStage === 'none' && !this.currentRace && !this.isFinalEscape;
    const strobeOn = Math.floor(performance.now() / 220) % 2 === 0;

    for (const cop of this.patrolCops) {
      cop.rig.group.visible = showPatrols;
      if (!showPatrols) continue;

      // Stream patrol cruisers around the player across the 10 x 10 km map!
      const distPlayer = Math.hypot(this.px - cop.x, this.pz - cop.z);
      if (distPlayer > 1450) {
        this.relocateCruiserNearPlayer(cop, 320, 920);
        continue;
      }

      this.advanceRoadCruiser(cop, dt, false);
      if (cop.rig.lightBarRed && cop.rig.lightBarBlue) {
        cop.rig.lightBarRed.emissiveIntensity = strobeOn ? 2.8 : 0.2;
        cop.rig.lightBarBlue.emissiveIntensity = strobeOn ? 0.2 : 2.8;
      }

      const d = Math.hypot(this.px - cop.x, this.pz - cop.z);
      const speedMph = Math.abs(this.pSpeed) * 2.237;
      const recklessDrift = d < 32 && Math.abs(this.pDriftSlip) > 0.18 && speedMph > 45;
      if ((d < 25 && speedMph > 72) || recklessDrift || d < 4.4) {
        // Swing the spotting Rockport PD interceptor into a U-turn with erupting siren lightbar & tire smoke!
        const copGroundY = this.customTrack ? 0 : getRockportGroundHeight(cop.x, cop.z);
        cop.heading = Math.atan2(this.px - cop.x, this.pz - cop.z);
        cop.rig.group.rotation.y = cop.heading;
        if (cop.rig.lightBarRed && cop.rig.lightBarBlue) {
          cop.rig.lightBarRed.emissiveIntensity = 4.5;
          cop.rig.lightBarBlue.emissiveIntensity = 4.5;
        }
        this.emitParticles(cop.x, copGroundY + 0.35, cop.z, 14, 0xdbeafe, 7.2, 0.55);
        this.triggerPursuit(Math.max(1, this.activeCar.heatLevel));
        this.broadcastRadio('Dispatch, suspect vehicle spotted—initiating pursuit!');
        this.triggerDirectorCut({
          kind: 'police_spot',
          duration: 2.2,
          targetTimeScale: 0.30,
          focusX: cop.x,
          focusY: copGroundY + 1.05,
          focusZ: cop.z,
          focusHeading: cop.heading,
          label: 'POLICE SPOTTED',
          subtitle: 'DISPATCH: SUSPECT VEHICLE SPOTTED — INITIATING PURSUIT!',
          letterbox: true,
          priority: 'high',
        });
        this.showBanner('ROCKPORT PD SPOTTED YOU — PURSUIT INITIATED!', 'red', 2.8);
        break;
      }
    }

    // Rockport Police Station automatic high-speed dispatch trigger!
    if (this.stationDispatchCooldown > 0) {
      this.stationDispatchCooldown = Math.max(0, this.stationDispatchCooldown - dt);
    }
    if (
      showPatrols &&
      !this.customTrack &&
      this.viewMode === 'playing' &&
      this.stationDispatchCooldown <= 0 &&
      Math.abs(this.pSpeed) > 30
    ) {
      for (const st of FAIRHAVEN_POLICE_STATIONS) {
        const dSt = Math.hypot(this.px - st.x, this.pz - st.z);
        if (dSt < st.dispatchRadiusM) {
          this.stationDispatchCooldown = 25;
          this.dispatchPursuitFromStation(st.id, Math.max(1, this.activeCar.heatLevel));
          this.triggerDirectorCut({
            kind: 'police_spot',
            duration: 1.9,
            targetTimeScale: 0.35,
            focusX: st.roadX,
            focusY: getRockportGroundHeight(st.roadX, st.roadZ) + 1.2,
            focusZ: st.roadZ,
            focusHeading: st.yaw,
            label: st.shortName.toUpperCase(),
            subtitle: `HIGH-SPEED VIOLATION NEAR ${st.name.toUpperCase()} — UNITS SCRAMBLING!`,
            letterbox: true,
            priority: 'high',
          });
          break;
        }
      }
    }
  }

  private updateTraffic(dt: number) {
    if (this.nearMissStreakTimer > 0) {
      this.nearMissStreakTimer = Math.max(0, this.nearMissStreakTimer - dt);
      if (this.nearMissStreakTimer === 0) this.nearMissStreak = 0;
    }

    for (const t of this.traffic) {
      if (t.nearMissCooldown > 0) t.nearMissCooldown = Math.max(0, t.nearMissCooldown - dt);

      // Keep civilian traffic densely streamed around the player across all 10 x 10 km!
      const dPre = Math.hypot(this.px - t.x, this.pz - t.z);
      if (dPre > 1350) {
        this.relocateCruiserNearPlayer(t, 260, 880);
        continue;
      }

      // Handle live player-caused traffic crash spinout & smoking wreck!
      if (t.spinoutTimer > 0) {
        t.spinoutTimer = Math.max(0, t.spinoutTimer - dt);
        t.rig.group.rotation.y += dt * 4.8 * (t.spinoutTimer / 5.0);
        t.rig.brakeLights.emissiveIntensity = 3.2;
        if (Math.random() < dt * 7) {
          this.emitParticles(t.x, 1.0, t.z, 1, 0x2a2e35, 2.2, 0.85);
        }
        continue;
      }

      this.advanceRoadCruiser(t, dt, true);

      // Player vs Traffic collision & High-Speed Near-Miss Street Chaos Combo!
      const d = Math.hypot(this.px - t.x, this.pz - t.z);
      const trafficY = this.customTrack ? 0 : getRockportGroundHeight(t.x, t.z);
      if (d < 3.4 && Math.abs(this.py - trafficY) < 1.8) {
        const impactSpeed = Math.abs(this.pSpeed);
        const pushX = (this.px - t.x) / Math.max(0.1, d);
        const pushZ = (this.pz - t.z) / Math.max(0.1, d);
        this.px += pushX * (3.5 - d);
        this.pz += pushZ * (3.5 - d);
        this.pSpeed *= 0.65;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.62);
        this.sound.playImpact(0.75);
        this.emitParticles(t.x, trafficY + 0.85, t.z, 12, 0xf59e0b, 10.5, 0.36);
        t.nearMissCooldown = 3.5;
        this.nearMissStreak = 0;

        if (impactSpeed > 25) {
          t.spinoutTimer = 5.0;
          this.hitstopSec = 0.035;
          this.showBanner('HIGH-SPEED TRAFFIC CRASH!', 'red', 1.8);
        }
        if (this.pursuitStage !== 'none') {
          this.infractions++;
          this.pursuitCost += 1200;
          this.pursuitBounty += 450;
        }
      } else if (d < 6.0 && Math.abs(this.py - trafficY) < 1.8 && Math.abs(this.pSpeed) > 29 && t.nearMissCooldown <= 0) {
        t.nearMissCooldown = 3.5;
        this.nearMissStreak++;
        this.nearMissStreakTimer = 4.5;
        this.pNitrous = Math.min(1, this.pNitrous + 0.13);
        this.sound.playChime('shift');
        if (this.pursuitStage !== 'none') {
          this.pursuitBounty += 350 * this.nearMissStreak;
        }
        const speedKmhNow = Math.round(Math.abs(this.pSpeed) * 3.6);
        const nearMissPts = speedKmhNow >= 220 ? 950 * this.nearMissStreak : 450 * this.nearMissStreak;
        this.registerStuntChainEvent(
          speedKmhNow >= 220 ? 'NEAR MISS 220+' : 'NEAR MISS',
          nearMissPts,
          speedKmhNow >= 220 ? 600 : 250,
        );
        this.pStuntCallout =
          speedKmhNow >= 220
            ? `220+ NEAR MISS · ${speedKmhNow} KM/H`
            : `NEAR MISS · ${speedKmhNow} KM/H`;
        this.pStuntCalloutPoints = nearMissPts;
        this.pStuntCalloutTimer = 1.9;
        if (speedKmhNow >= 215 || (speedKmhNow >= 175 && d < 4.5)) {
          const rightX = Math.cos(this.pHeading);
          const rightZ = -Math.sin(this.pHeading);
          const sideSign = (t.x - this.px) * rightX + (t.z - this.pz) * rightZ >= 0 ? 1 : -1;
          this.directorNearMissTilt = sideSign * THREE.MathUtils.degToRad(5.8);
          this.emitParticles(
            (this.px + t.x) * 0.5,
            this.py + 0.75,
            (this.pz + t.z) * 0.5,
            10,
            0x38bdf8,
            12,
            0.35,
          );
          this.triggerDirectorCut({
            kind: 'nearmiss',
            duration: 0.80,
            targetTimeScale: 0.50,
            focusX: t.x,
            focusY: trafficY + 0.9,
            focusZ: t.z,
            focusHeading: this.pHeading,
            label: speedKmhNow >= 220 ? `220+ NEAR MISS · ${speedKmhNow} KM/H` : `CLOSE NEAR MISS · ${speedKmhNow} KM/H`,
            subtitle: this.nearMissStreak > 1 ? `STREAK x${this.nearMissStreak} · +NITROUS` : '+NITROUS BOOST',
            tiltRad: this.directorNearMissTilt,
            letterbox: false,
            priority: 'normal',
          });
        }
        this.showBanner(
          this.nearMissStreak > 1
            ? `NEAR MISS x${this.nearMissStreak}! +NITROUS`
            : 'NEAR MISS! +NITROUS',
          'cyan',
          1.35,
        );
      }
    }
  }

  private updateCheckpointGateMesh() {
    if (!this.currentRace || this.currentRace.type === 'bountyRun' || this.currentRace.type === 'takedown') {
      this.checkpointGateMesh.visible = false;
      this.nextChevronWallMesh.visible = false;
      this.secondChevronWallMesh.visible = false;
      return;
    }
    const wps = this.currentRace.waypoints;
    const wp = wps[this.raceWpIdx % wps.length];
    const prev = wps[(this.raceWpIdx - 1 + wps.length) % wps.length];

    // Align checkpoint gate squarely perpendicular to the EXACT local road tangent (not coarse waypoint chord!)
    let angle = Math.atan2(wp.x - prev.x, wp.z - prev.z);
    const route = this.cachedRoutePoints;
    if (route.length >= 3) {
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < route.length; i++) {
        const dx = route[i].x - wp.x;
        const dz = route[i].z - wp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      if (bestDistSq < 120 * 120) {
        const i0 = Math.max(0, bestIdx - 1);
        const i1 = Math.min(route.length - 1, bestIdx + 1);
        const tdx = route[i1].x - route[i0].x;
        const tdz = route[i1].z - route[i0].z;
        if (tdx * tdx + tdz * tdz > 1) {
          angle = Math.atan2(tdx, tdz);
        }
      }
    }

    const groundY = getRockportGroundHeight(wp.x, wp.z);
    this.checkpointGateMesh.position.set(wp.x, groundY, wp.z);
    this.checkpointGateMesh.rotation.y = angle;
    this.checkpointGateMesh.visible = true;
  }

  /**
   * Projects any world (x, z) point onto the active race polyline to retrieve route distance,
   * total polyline length, lateral offset distance, closest road point, and forward tangent.
   */
  private projectAlongActiveRoute(x: number, z: number): {
    valid: boolean;
    alongM: number;
    totalLen: number;
    dist: number;
    closestX: number;
    closestZ: number;
    tx: number;
    tz: number;
  } {
    const pts = this.cachedRoutePoints;
    if (pts.length < 2) {
      return { valid: false, alongM: 0, totalLen: 0, dist: Infinity, closestX: x, closestZ: z, tx: 0, tz: 1 };
    }
    let bestDistSq = Infinity;
    let bestAlong = 0;
    let bestCx = pts[0].x;
    let bestCz = pts[0].z;
    let bestTx = 0;
    let bestTz = 1;
    let totalLen = 0;

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const lenSq = vx * vx + vz * vz;
      const len = Math.sqrt(lenSq);
      let t = 0;
      if (lenSq > 1e-4) {
        t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
      }
      const cx = a.x + vx * t;
      const cz = a.z + vz * t;
      const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestAlong = totalLen + len * t;
        bestCx = cx;
        bestCz = cz;
        if (len > 1e-4) {
          bestTx = vx / len;
          bestTz = vz / len;
        }
      }
      totalLen += len;
    }

    return {
      valid: totalLen >= 12,
      alongM: bestAlong,
      totalLen,
      dist: Math.sqrt(bestDistSq),
      closestX: bestCx,
      closestZ: bestCz,
      tx: bestTx,
      tz: bestTz,
    };
  }

  private tickBarrierDissolve(rawDt: number) {
    if (this.raceBarrierDissolve <= 0) return;
    this.raceBarrierDissolve = Math.max(0, this.raceBarrierDissolve - rawDt * 1.35);
    const alpha = this.raceBarrierDissolve;
    const scaleY = 0.08 + 0.92 * alpha;
    for (const b of this.raceSideBarriers) {
      if (!b.visible) continue;
      if (alpha <= 0.01) {
        b.visible = false;
        b.scale.set(1, 1, 1);
        this.setRaceBarrierAlpha(b, 1);
      } else {
        b.scale.y = scaleY;
        this.setRaceBarrierAlpha(b, alpha);
      }
    }
  }

  /**
   * Projects live 3D neon cyan/magenta road-hugging directional chevrons along the upcoming
   * active route (both Races and Free-Roam GPS), anchors corner chevron walls, and seals
   * all non-route cross-streets with physical + holographic NFS turn chevron barriers.
   */
  private updateRouteGuideVisuals(rawDt = 0.016) {
    const pts = this.cachedRoutePoints;
    if (this.viewMode !== 'playing' || pts.length < 2) {
      this.routeGuideMesh.visible = false;
      this.nextChevronWallMesh.visible = false;
      this.secondChevronWallMesh.visible = false;
      this.activeRaceBarriers = [];
      if (this.raceBarrierDissolve > 0 && !this.isStudioShowcaseMode()) {
        this.tickBarrierDissolve(rawDt);
      } else {
        this.raceBarrierDissolve = 0;
        for (const b of this.raceSideBarriers) {
          b.visible = false;
          b.scale.set(1, 1, 1);
          this.setRaceBarrierAlpha(b, 1);
        }
      }
      return;
    }

    const isLoop =
      (this.customTrack !== null && !this.currentRace && this.customTrack.isLoop) ||
      (this.currentRace !== null &&
        (this.currentRace.type === 'circuit' ||
          this.currentRace.type === 'knockout' ||
          this.currentRace.type === 'endurance'));

    // Find closest projection of player onto the active route polyline
    let bestDistSq = Infinity;
    let bestAlong = 0;
    let totalLen = 0;

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const lenSq = vx * vx + vz * vz;
      const len = Math.sqrt(lenSq);
      let t = 0;
      if (lenSq > 1e-4) {
        t = Math.max(0, Math.min(1, ((this.px - a.x) * vx + (this.pz - a.z) * vz) / lenSq));
      }
      const px = a.x + vx * t;
      const pz = a.z + vz * t;
      const dSq = (this.px - px) * (this.px - px) + (this.pz - pz) * (this.pz - pz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestAlong = totalLen + len * t;
      }
      totalLen += len;
    }

    if (totalLen < 12) {
      this.routeGuideMesh.visible = false;
      this.nextChevronWallMesh.visible = false;
      this.secondChevronWallMesh.visible = false;
      this.activeRaceBarriers = [];
      for (const b of this.raceSideBarriers) b.visible = false;
      return;
    }

    // Helper: walk forward from player's route distance by `advanceM` meters
    const sampleAtOffset = (
      advanceM: number,
      outPos: { x: number; z: number; tx: number; tz: number; valid: boolean },
    ) => {
      let targetD = bestAlong + advanceM;
      if (isLoop) {
        targetD = ((targetD % totalLen) + totalLen) % totalLen;
      } else if (targetD < 0 || targetD > totalLen) {
        outPos.valid = false;
        return;
      }
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 1e-4) continue;
        if (acc + segLen >= targetD || i === pts.length - 1) {
          const t = Math.max(0, Math.min(1, (targetD - acc) / segLen));
          outPos.x = a.x + dx * t;
          outPos.z = a.z + dz * t;
          outPos.tx = dx / segLen;
          outPos.tz = dz / segLen;
          outPos.valid = true;
          return;
        }
        acc += segLen;
      }
      outPos.valid = false;
    };

    // Stream 52 glowing on-road directional chevrons every 12.0 m from 10 m out to ~622 m ahead!
    const spacingM = 12.0;
    const sampleCurr = { x: 0, z: 0, tx: 0, tz: 1, valid: false };
    const samplePrev = { x: 0, z: 0, tx: 0, tz: 1, valid: false };
    const sampleNext = { x: 0, z: 0, tx: 0, tz: 1, valid: false };

    const detectedTurns: Array<{
      aheadDist: number;
      x: number;
      z: number;
      u1x: number;
      u1z: number;
      u2x: number;
      u2z: number;
      sign: number;
    }> = [];

    _dummy.rotation.order = 'YXZ';

    for (let i = 0; i < ROUTE_CHEVRON_COUNT; i++) {
      const aheadDist = 10 + i * spacingM;
      sampleAtOffset(aheadDist, sampleCurr);
      if (!sampleCurr.valid) {
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.routeGuideMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      // Compute local turn curvature over +/- 45 m window to light braking/corner chevrons Neon Magenta
      sampleAtOffset(aheadDist - 42, samplePrev);
      sampleAtOffset(aheadDist + 48, sampleNext);

      let localBendRad = 0;
      let turnCross = 0;
      if (samplePrev.valid && sampleNext.valid) {
        const dx1 = sampleCurr.x - samplePrev.x;
        const dz1 = sampleCurr.z - samplePrev.z;
        const dx2 = sampleNext.x - sampleCurr.x;
        const dz2 = sampleNext.z - sampleCurr.z;
        const l1 = Math.hypot(dx1, dz1) || 1;
        const l2 = Math.hypot(dx2, dz2) || 1;
        const u1x = dx1 / l1;
        const u1z = dz1 / l1;
        const u2x = dx2 / l2;
        const u2z = dz2 / l2;
        const dot = Math.max(-1, Math.min(1, u1x * u2x + u1z * u2z));
        localBendRad = Math.acos(dot);
        // Cross product > 0 => RIGHT turn in screen/map & driver POV; < 0 => LEFT turn
        turnCross = u1x * u2z - u1z * u2x;

        // Detect up to 2 upcoming sharp corners from 16 m to 460 m ahead (separated by >= 85 m for chicanes!)
        const lastTurnDist =
          detectedTurns.length > 0 ? detectedTurns[detectedTurns.length - 1].aheadDist : -999;
        if (
          detectedTurns.length < 2 &&
          aheadDist >= 16 &&
          aheadDist <= 460 &&
          aheadDist - lastTurnDist >= 85 &&
          localBendRad >= 0.38
        ) {
          let peakBend = localBendRad;
          let peakDist = aheadDist;
          let peakX = sampleCurr.x;
          let peakZ = sampleCurr.z;
          let peakU1x = u1x;
          let peakU1z = u1z;
          let peakU2x = u2x;
          let peakU2z = u2z;
          let peakCross = turnCross;

          for (let probe = 1; probe <= 5; probe++) {
            const pD = aheadDist + probe * 10;
            sampleAtOffset(pD, sampleCurr);
            sampleAtOffset(pD - 36, samplePrev);
            sampleAtOffset(pD + 36, sampleNext);
            if (!sampleCurr.valid || !samplePrev.valid || !sampleNext.valid) break;
            const pd1x = sampleCurr.x - samplePrev.x;
            const pd1z = sampleCurr.z - samplePrev.z;
            const pd2x = sampleNext.x - sampleCurr.x;
            const pd2z = sampleNext.z - sampleCurr.z;
            const pl1 = Math.hypot(pd1x, pd1z) || 1;
            const pl2 = Math.hypot(pd2x, pd2z) || 1;
            const pu1x = pd1x / pl1;
            const pu1z = pd1z / pl1;
            const pu2x = pd2x / pl2;
            const pu2z = pd2z / pl2;
            const pb = Math.acos(Math.max(-1, Math.min(1, pu1x * pu2x + pu1z * pu2z)));
            if (pb > peakBend) {
              peakBend = pb;
              peakDist = pD;
              peakX = sampleCurr.x;
              peakZ = sampleCurr.z;
              peakU1x = pu1x;
              peakU1z = pu1z;
              peakU2x = pu2x;
              peakU2z = pu2z;
              peakCross = pu1x * pu2z - pu1z * pu2x;
            }
          }
          // Restore sampleCurr for chevron placement
          sampleAtOffset(aheadDist, sampleCurr);
          detectedTurns.push({
            aheadDist: peakDist,
            x: peakX,
            z: peakZ,
            u1x: peakU1x,
            u1z: peakU1z,
            u2x: peakU2x,
            u2z: peakU2z,
            sign: peakCross >= 0 ? 1 : -1,
          });
        }
      }

      const yCenter = this.customTrack ? 0 : getRockportGroundHeight(sampleCurr.x, sampleCurr.z);
      const yBack = this.customTrack
        ? 0
        : getRockportGroundHeight(sampleCurr.x - sampleCurr.tx * 2.2, sampleCurr.z - sampleCurr.tz * 2.2);
      const yFwd = this.customTrack
        ? 0
        : getRockportGroundHeight(sampleCurr.x + sampleCurr.tx * 2.2, sampleCurr.z + sampleCurr.tz * 2.2);
      const pitch = -Math.atan2(yFwd - yBack, 4.4);
      const yaw = Math.atan2(sampleCurr.tx, sampleCurr.tz);

      // Keep distant chevrons bold and legible so curves 400-600 m ahead are unmistakable
      const distFactor = 1.0 - (i / ROUTE_CHEVRON_COUNT) * 0.22;
      _dummy.position.set(sampleCurr.x, yCenter + 0.18, sampleCurr.z);
      _dummy.rotation.set(pitch, yaw, 0);
      _dummy.scale.set(distFactor, 1, distFactor);
      _dummy.updateMatrix();
      this.routeGuideMesh.setMatrixAt(i, _dummy.matrix);

      // Neon Magenta in braking zones / sharp turns, Electric Cyan on straights
      const isCornerChevron = localBendRad >= 0.36 || this.isFinalEscape;
      _colorTmp.setHex(isCornerChevron ? 0xff007f : 0x00f0ff);
      this.routeGuideMesh.setColorAt(i, _colorTmp);
    }

    this.routeGuideMesh.instanceMatrix.needsUpdate = true;
    if (this.routeGuideMesh.instanceColor) {
      this.routeGuideMesh.instanceColor.needsUpdate = true;
    }
    this.routeGuideMesh.visible = true;

    // Place up to 2 glowing 3D Outer Corner Barrier Chevron Walls well ahead along upcoming bends
    const wallMeshes = [this.nextChevronWallMesh, this.secondChevronWallMesh];
    for (let wi = 0; wi < wallMeshes.length; wi++) {
      const wall = wallMeshes[wi];
      const turn = detectedTurns[wi];
      if (!turn) {
        wall.visible = false;
        continue;
      }
      const outX = turn.x + turn.u1x * (ROAD_HALF_WIDTH + 2.8) - turn.u2x * 2.8;
      const outZ = turn.z + turn.u1z * (ROAD_HALF_WIDTH + 2.8) - turn.u2z * 2.8;
      const outY = this.customTrack ? 0 : getRockportGroundHeight(outX, outZ);
      const faceX = -turn.u1x * 0.82 - turn.u2x * 0.42;
      const faceZ = -turn.u1z * 0.82 - turn.u2z * 0.42;
      wall.position.set(outX, outY, outZ);
      wall.rotation.y = Math.atan2(faceX, faceZ);
      wall.scale.set(turn.sign, 1, 1);
      wall.visible = true;
    }

    // Physical + Holographic NFS Turn Chevron Barriers sealing EVERY non-race cross-street, alley & ramp!
    let usedSideBarriers = 0;
    this.activeRaceBarriers = [];
    const sealOffRouteRoads =
      this.currentRace !== null &&
      !this.customTrack &&
      this.currentRace.type !== 'bountyRun' &&
      this.currentRace.type !== 'takedown';

    if (sealOffRouteRoads) {
      this.raceBarrierDissolve = 0;
      const seenNodes = new Set<string>();
      const seenArms = new Set<string>();
      for (let step = -48; step <= 360 && usedSideBarriers < this.raceSideBarriers.length; step += 18) {
        sampleAtOffset(step, sampleCurr);
        if (!sampleCurr.valid) continue;
        // Find nearby intersection node along the active race corridor
        for (const node of ROCKPORT_NODES) {
          if (node.isEscapeBridge || seenNodes.has(node.id)) continue;
          const ndSq = (node.x - sampleCurr.x) ** 2 + (node.z - sampleCurr.z) ** 2;
          if (ndSq > 24 * 24) continue;
          seenNodes.add(node.id);

          const connectedEdges = this.nodeEdgesMap.get(node.id);
          if (!connectedEdges || connectedEdges.length <= 2) continue;

          // Compute incoming and outgoing official race unit directions at this intersection
          sampleAtOffset(step - 26, samplePrev);
          sampleAtOffset(step + 26, sampleNext);
          const inDx = samplePrev.valid ? samplePrev.x - node.x : -sampleCurr.tx;
          const inDz = samplePrev.valid ? samplePrev.z - node.z : -sampleCurr.tz;
          const inLen = Math.hypot(inDx, inDz) || 1;
          const inUx = inDx / inLen;
          const inUz = inDz / inLen;

          const outDx = sampleNext.valid ? sampleNext.x - node.x : sampleCurr.tx;
          const outDz = sampleNext.valid ? sampleNext.z - node.z : sampleCurr.tz;
          const outLen = Math.hypot(outDx, outDz) || 1;
          const outUx = outDx / outLen;
          const outUz = outDz / outLen;

          for (const edge of connectedEdges) {
            if (usedSideBarriers >= this.raceSideBarriers.length) break;
            if (edge.points.length < 2) continue;
            const armKey = `${node.id}:${edge.id}`;
            if (seenArms.has(armKey)) continue;

            const startsAtNode = edge.from === node.id;
            const p0 = startsAtNode ? edge.points[0] : edge.points[edge.points.length - 1];
            const p1 = startsAtNode
              ? edge.points[Math.min(2, edge.points.length - 1)]
              : edge.points[Math.max(0, edge.points.length - 3)];
            const ex = p1.x - p0.x;
            const ez = p1.z - p0.z;
            const eLen = Math.hypot(ex, ez) || 1;
            const eUx = ex / eLen;
            const eUz = ez / eLen;

            // Skip ONLY the incoming and outgoing arms of the active official race route
            const dotIn = eUx * inUx + eUz * inUz;
            const dotOut = eUx * outUx + eUz * outUz;
            if (dotIn > 0.72 || dotOut > 0.72) continue;

            seenArms.add(armKey);
            const offsetDist = ROAD_HALF_WIDTH + 2.2;
            const bx = node.x + eUx * offsetDist;
            const bz = node.z + eUz * offsetDist;
            const by = getRockportGroundHeight(bx, bz);

            const barrier = this.raceSideBarriers[usedSideBarriers++];
            barrier.position.set(bx, by, bz);
            barrier.rotation.y = Math.atan2(-eUx, -eUz);
            // Flip chevron flow so arrows point directly into the active turn exit!
            const turnCross = -eUx * outUz - -eUz * outUx;
            barrier.scale.set(turnCross >= 0 ? 1 : -1, 1, 1);
            this.setRaceBarrierAlpha(barrier, 1);
            barrier.visible = true;

            // Register solid angled guide-rail collider for auto-redirect containment physics
            this.activeRaceBarriers.push({
              x: bx,
              z: bz,
              nx: -eUx,
              nz: -eUz,
              tx: -eUz,
              tz: eUx,
              halfWidth: ROAD_HALF_WIDTH + 4.4,
              routeDirX: outUx,
              routeDirZ: outUz,
            });
          }
        }
      }
      for (let bi = usedSideBarriers; bi < this.raceSideBarriers.length; bi++) {
        this.raceSideBarriers[bi].visible = false;
      }
    } else if (this.raceBarrierDissolve > 0) {
      this.tickBarrierDissolve(rawDt);
    } else {
      for (let bi = 0; bi < this.raceSideBarriers.length; bi++) {
        this.raceSideBarriers[bi].visible = false;
      }
    }
  }

  private updateRace(dt: number) {
    if (this.standoffTimer > 0) return;
    if (this.isFinalEscape) {
      this.raceElapsed += dt;
      return;
    }
    if (!this.currentRace) return;

    this.raceElapsed += dt;
    const liveSpeedMph = Math.abs(this.pSpeed) * 2.237;
    if (liveSpeedMph > this.racePeakSpeedMph) {
      this.racePeakSpeedMph = liveSpeedMph;
    }
    if (this.dragShiftFeedbackTimer > 0) {
      this.dragShiftFeedbackTimer = Math.max(0, this.dragShiftFeedbackTimer - dt);
      if (this.dragShiftFeedbackTimer === 0) this.dragShiftFeedback = '';
    }

    if (this.raceDriftWallResetFlash > 0) {
      this.raceDriftWallResetFlash = Math.max(0, this.raceDriftWallResetFlash - dt * 1.4);
    }

    const ev = this.currentRace;
    const wps = ev.waypoints;

    // Drag over-rev engine blowout risk
    if (ev.type === 'drag') {
      if (this.pRpm > 7450 && this.keys.forward) {
        this.raceDragBlowoutRisk = Math.min(1, this.raceDragBlowoutRisk + dt * 0.34);
        if (this.raceDragBlowoutRisk >= 1) {
          this.emitParticles(this.px, this.py + 0.85, this.pz, 18, 0xf97316, 10, 0.7);
          this.finishRace(false, 'Engine over-revved and blew a head gasket! Shift earlier in the green RPM zone.');
          return;
        }
      } else {
        this.raceDragBlowoutRisk = Math.max(0, this.raceDragBlowoutRisk - dt * 0.16);
      }
    }

    // Precinct-Dispatched Police Bounty Run & Takedown Blast Events!
    if (ev.type === 'bountyRun' || ev.type === 'takedown') {
      this.raceTimeRemaining -= dt;
      if (this.raceTimeRemaining <= 0) {
        this.endPursuitSilently();
        this.finishRace(
          false,
          ev.type === 'bountyRun'
            ? `Time expired! Collected ${Math.round(this.pursuitBounty).toLocaleString()} / ${(ev.targetBounty ?? 5000).toLocaleString()} Bounty.`
            : `Time expired! Disabled ${this.copsDisabled} / ${ev.targetTakedowns ?? 2} Rockport PD cruisers.`,
        );
        return;
      }

      const targetMet =
        ev.type === 'bountyRun'
          ? this.pursuitBounty >= (ev.targetBounty ?? 5000)
          : this.copsDisabled >= (ev.targetTakedowns ?? 2);

      if (targetMet && this.racePursuitPhase === 'objective') {
        this.racePursuitPhase = 'evade';
        this.sound.playChime('victory');
        this.showBanner(
          'OBJECTIVE MET! EVADE ROCKPORT PD OR SLIP INTO A SAFEHOUSE TO BANK & WIN!',
          'emerald',
          4.2,
        );
      }

      if (this.racePursuitPhase === 'objective' && this.pursuitStage === 'none') {
        this.dispatchPursuitFromStation(ev.stationId, ev.startHeat ?? 2);
      }
      return;
    }

    // Tollbooth countdown
    if (ev.type === 'tollbooth') {
      this.raceTimeRemaining -= dt;
      if (this.raceTimeRemaining <= 0) {
        this.finishRace(false, 'Time expired before reaching the final tollbooth.');
        return;
      }
    }

    // Act 1 Prologue Razor oil-line sabotage trigger near the final stretch!
    if (ev.isPrologueRazor && !this.sabotageTriggered && this.raceWpIdx >= Math.max(2, Math.floor(wps.length * 0.58))) {
      this.sabotageTriggered = true;
      this.sabotageStage = 1;
      this.sabotageTimer = 0;
      this.sabotageStalledSec = 0;
      this.sabotageWarning = 'LOW OIL PRESSURE — CHECK GAUGES';
      this.sound.playImpact(0.42);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.12);
      this.showBanner('MIA: "SOMETHING\'S WRONG WITH YOUR RIDE — YOU LEFT A HUGE OIL SLICK AT THE START LINE!"', 'red', 4.2);
    }

    // Guarantee clean coast-to-stop stall right before the finish line
    if (ev.isPrologueRazor && this.sabotageTriggered && this.raceWpIdx >= wps.length - 1) {
      const finWp = wps[wps.length - 1];
      const distToFinish = Math.hypot(this.px - finWp.x, this.pz - finWp.z);
      if (distToFinish < 95 && this.sabotageStage < 3) {
        this.sabotageTimer = 4.9;
        this.sabotageStage = 3;
        this.sabotageWarning = 'ENGINE SEIZED — COASTING TO A STOP';
        this.sound.playImpact(0.6);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.2);
        this.showBanner('ENGINE SEIZED — COASTING TO A STOP SHORT OF THE FINISH', 'red', 3.4);
      }
    }

    // Auto-complete scripted loss cleanly once the M3 rolls to a stop
    if (ev.isPrologueRazor && this.sabotageTriggered && this.sabotageStalledSec >= 2.6) {
      this.finishRace(false, 'Sabotaged oil line starved your BMW M3 GTR short of the finish line. By street rule, Razor claims the pink slip.');
      return;
    }

    // Check player hitting current waypoint gate
    const targetWp = wps[this.raceWpIdx % wps.length];
    const dist = Math.hypot(this.px - targetWp.x, this.pz - targetWp.z);
    if (dist < 18.5 && !(ev.isPrologueRazor && this.sabotageTriggered && this.raceWpIdx >= wps.length - 1)) {
      const speedMph = Math.round(Math.abs(this.pSpeed) * 2.237);
      if (ev.type === 'speedtrap' && targetWp.isSpeedCamera) {
        this.raceSpeedtrapTotal += speedMph;
        this.sound.playChime('camera');
        this.callbacks.onSpeedCameraHit(speedMph);
        this.showBanner(`SPEED CAMERA CLOCKED: ${speedMph} MPH!`, 'cyan', 1.8);
      } else if (ev.type === 'tollbooth' && targetWp.bonusTime) {
        this.raceTimeRemaining += targetWp.bonusTime;
        this.sound.playChime('checkpoint');
        this.showBanner(`TOLLBOOTH CLEARED! +${targetWp.bonusTime}s`, 'emerald', 1.6);
      } else {
        this.sound.playChime('checkpoint');
      }

      const isLoop = ev.type === 'circuit' || ev.type === 'knockout' || ev.type === 'endurance';
      if (ev.type === 'timeTrial') {
        const sectorTotal = Math.max(2, ev.sectorCount ?? 4);
        const targetGold = ev.targetGoldTimeSec ?? 76;
        const progressFrac = Math.min(1, this.raceWpIdx / Math.max(1, wps.length - 1));
        const newSector = Math.min(sectorTotal, Math.max(1, Math.ceil(progressFrac * sectorTotal)));
        if (newSector > this.raceSectorIndex || this.raceWpIdx >= wps.length - 1) {
          const expectedSec = targetGold * progressFrac;
          const delta = Math.round((this.raceElapsed - expectedSec) * 10) / 10;
          this.raceSectorDeltaSec = delta;
          this.raceSectorIndex = newSector;
          this.showBanner(
            `SECTOR S${newSector}/${sectorTotal} · ${delta <= 0 ? '' : '+'}${delta.toFixed(1)}s ${delta <= 0 ? 'AHEAD OF GOLD' : 'BEHIND GOLD'}`,
            delta <= 0 ? 'emerald' : 'red',
            2.0,
          );
        }
      }

      if (isLoop) {
        this.raceWpIdx++;
        if (this.raceWpIdx >= wps.length) {
          this.raceWpIdx = 0;
          if (ev.type === 'knockout') {
            this.handleKnockoutLapElimination();
            if (!this.currentRace) return;
          }
          if (this.raceLap >= ev.laps) {
            const pos = this.computePlayerRacePosition();
            this.finishRace(pos === 1);
            return;
          }
          this.raceLap++;
          this.showBanner(
            ev.type === 'endurance'
              ? `ENDURANCE · LAP ${this.raceLap} / ${ev.laps}`
              : `LAP ${this.raceLap} / ${ev.laps}`,
            'amber',
            1.8,
          );
        }
      } else {
        this.raceWpIdx++;
        if (this.raceWpIdx >= wps.length) {
          if (ev.type === 'speedtrap') {
            const bestAi = Math.max(0, ...this.aiRacers.map((a) => a.speedtrapTotal));
            this.finishRace(this.raceSpeedtrapTotal >= bestAi);
          } else if (ev.type === 'drift') {
            if (this.pDriftScore >= 25) {
              this.raceDriftBanked += Math.round(this.pDriftScore * this.pDriftMultiplier);
              this.pDriftScore = 0;
              this.pDriftMultiplier = 1.0;
            }
            const targetScore = ev.targetDriftScore ?? 18000;
            const bestAiDrift = Math.max(0, ...this.aiRacers.map((a) => Math.round(a.driftScore)));
            const wonDrift = this.raceDriftBanked >= Math.min(targetScore, Math.max(targetScore * 0.75, bestAiDrift));
            this.finishRace(
              wonDrift,
              wonDrift
                ? `Banked ${this.raceDriftBanked.toLocaleString()} PTS to dominate the drift run.`
                : `Banked ${this.raceDriftBanked.toLocaleString()} PTS — needed ${targetScore.toLocaleString()} PTS to win.`,
            );
          } else if (ev.type === 'timeTrial') {
            const targetGold = ev.targetGoldTimeSec ?? 76;
            const wonGold = this.raceElapsed <= targetGold;
            this.finishRace(
              wonGold,
              wonGold
                ? `Beat Gold Target (${targetGold.toFixed(1)}s) in ${this.raceElapsed.toFixed(1)}s!`
                : `Finished in ${this.raceElapsed.toFixed(1)}s — Gold Target was ${targetGold.toFixed(1)}s.`,
            );
          } else {
            const pos = this.computePlayerRacePosition();
            this.finishRace(pos === 1);
          }
          return;
        }
      }
      this.updateCheckpointGateMesh();
    }

    // Update AI Racers
    const isLoop = ev.type === 'circuit' || ev.type === 'knockout' || ev.type === 'endurance';
    for (const ai of this.aiRacers) {
      if (ai.finished || ai.eliminated) continue;
      const wp = wps[ai.waypointIdx % wps.length];
      const dx = wp.x - ai.x;
      const dz = wp.z - ai.z;
      const d = Math.hypot(dx, dz);

      const desiredHeading = Math.atan2(dx, dz);
      let angleDiff = desiredHeading - ai.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      ai.heading += THREE.MathUtils.clamp(angleDiff, -3.4 * dt, 3.4 * dt);
      const cornerSlowdown = Math.max(0.55, 1 - Math.abs(angleDiff) * 0.55);

      // Gentle rubberbanding so races stay thrilling & competitive
      const playerProgress = this.raceLap * 100 + this.raceWpIdx;
      const aiProgress = ai.lap * 100 + ai.waypointIdx;
      const rubber =
        ev.isPrologueRazor && this.sabotageTriggered
          ? 1.52
          : aiProgress < playerProgress - 1
            ? 1.12
            : aiProgress > playerProgress + 1
              ? 0.88
              : 1.0;

      const targetSpeed = ai.maxSpeed * cornerSlowdown * rubber;
      ai.speed = THREE.MathUtils.damp(ai.speed, targetSpeed, 2.6, dt);

      const nextAiX = ai.x + Math.sin(ai.heading) * ai.speed * dt;
      const nextAiZ = ai.z + Math.cos(ai.heading) * ai.speed * dt;
      const aiCol = this.constrainToRoadCorridor(nextAiX, nextAiZ, false);
      ai.x = aiCol.x;
      ai.z = aiCol.z;
      const aiY = this.customTrack ? 0 : getRockportGroundHeight(ai.x, ai.z);
      ai.rig.group.position.set(ai.x, aiY, ai.z);
      ai.rig.group.rotation.order = 'YXZ';
      ai.rig.group.rotation.y = ai.heading;
      ai.rig.group.rotation.x = THREE.MathUtils.damp(
        ai.rig.group.rotation.x,
        this.getRoadSlopePitch(ai.x, ai.z, ai.heading),
        10,
        dt,
      );
      for (const w of ai.rig.wheels) w.rotation.x += (ai.speed * dt) / 0.36;

      if (d < 16) {
        if (ev.type === 'speedtrap' && wp.isSpeedCamera) {
          ai.speedtrapTotal += Math.round(ai.speed * 2.237 * 0.94);
        }
        ai.waypointIdx++;
        if (isLoop) {
          if (ai.waypointIdx >= wps.length) {
            ai.waypointIdx = 0;
            if (ai.lap >= ev.laps) {
              ai.finished = true;
            } else {
              ai.lap++;
            }
          }
        } else if (ai.waypointIdx >= wps.length) {
          ai.finished = true;
          if (ev.isPrologueRazor) {
            this.finishRace(false, 'Sabotaged oil line seized your BMW M3 GTR right before the finish line. Razor claims the pink slip.');
            return;
          }
        }
      }

      // Simulate AI drift scoring through corners in drift showdowns
      if (ev.type === 'drift') {
        const cornerRate = Math.min(1.6, Math.abs(angleDiff) * 2.4 + 0.18);
        const targetDrift = ev.targetDriftScore ?? 18000;
        ai.driftScore += (targetDrift / 68) * cornerRate * dt;
      }

      // Car-to-car bump with player
      const pd = Math.hypot(this.px - ai.x, this.pz - ai.z);
      if (pd < 3.2 && Math.abs(this.py - aiY) < 1.6) {
        const nx = (this.px - ai.x) / Math.max(0.1, pd);
        const nz = (this.pz - ai.z) / Math.max(0.1, pd);
        this.px += nx * (3.3 - pd) * 0.5;
        this.pz += nz * (3.3 - pd) * 0.5;
        ai.x -= nx * (3.3 - pd) * 0.5;
        ai.z -= nz * (3.3 - pd) * 0.5;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
        this.sound.playImpact(0.35);
      }
    }

    // Wrong-way detection along official active race path (routed race modes)
    const playerProj = this.projectAlongActiveRoute(this.px, this.pz);
    if (playerProj.valid) {
      const fwdDot = Math.sin(this.pHeading) * playerProj.tx + Math.cos(this.pHeading) * playerProj.tz;
      if (fwdDot < -0.35 && (Math.abs(this.pSpeed) > 2.2 || this.raceWrongWayTimer > 0.2)) {
        this.raceWrongWayTimer = Math.min(3.0, this.raceWrongWayTimer + dt);
        if (this.raceWrongWayTimer >= 0.25) {
          this.raceWrongWay = true;
        }
      } else if (fwdDot > 0.12) {
        this.raceWrongWayTimer = 0;
        this.raceWrongWay = false;
      } else {
        this.raceWrongWayTimer = Math.max(0, this.raceWrongWayTimer - dt * 1.5);
        if (this.raceWrongWayTimer <= 0.04) this.raceWrongWay = false;
      }
    } else {
      this.raceWrongWay = false;
      this.raceWrongWayTimer = 0;
    }

    // Compute live route split/gap callouts for every active AI opponent (+120M AHEAD / -45M BEHIND)
    const activeRivals = this.aiRacers.filter((a) => !a.eliminated);
    if (activeRivals.length > 0) {
      const pScore = this.getPlayerProgressScore();
      let bestAheadRival: { gap: number; ai: AiRacer } | null = null;
      let bestBehindRival: { gap: number; ai: AiRacer } | null = null;
      const bossRivalAi = activeRivals.find((a) => a.isBoss) ?? null;

      for (const ai of activeRivals) {
        let signedGapM: number;
        if (playerProj && playerProj.valid) {
          const aiProj = this.projectAlongActiveRoute(ai.x, ai.z);
          const lapDeltaM = isLoop ? (this.raceLap - ai.lap) * playerProj.totalLen : 0;
          if (aiProj.valid) {
            signedGapM = Math.round(playerProj.alongM - aiProj.alongM + lapDeltaM);
          } else {
            const dRaw = Math.hypot(this.px - ai.x, this.pz - ai.z);
            signedGapM = Math.round(dRaw * (pScore >= this.getAiProgressScore(ai) ? 1 : -1));
          }
        } else {
          const dRaw = Math.hypot(this.px - ai.x, this.pz - ai.z);
          signedGapM = Math.round(dRaw * (pScore >= this.getAiProgressScore(ai) ? 1 : -1));
        }
        ai.gapM = signedGapM;

        if (signedGapM < 0) {
          if (!bestAheadRival || Math.abs(signedGapM) < Math.abs(bestAheadRival.gap)) {
            bestAheadRival = { gap: signedGapM, ai };
          }
        } else {
          if (!bestBehindRival || signedGapM < bestBehindRival.gap) {
            bestBehindRival = { gap: signedGapM, ai };
          }
        }
      }

      const focus =
        bossRivalAi && ev.opponentsCount === 1
          ? { gap: bossRivalAi.gapM ?? 0, ai: bossRivalAi }
          : bestAheadRival ?? bestBehindRival ?? { gap: activeRivals[0].gapM ?? 0, ai: activeRivals[0] };
      this.raceNearestGapM = focus.gap;
      this.raceNearestRivalName = focus.ai.name;
      this.raceNearestRivalIsBoss = focus.ai.isBoss;

      if (ev.type === 'duel') {
        this.raceDuelGapM = activeRivals[0].gapM ?? 0;
      }
    } else {
      this.raceNearestGapM = undefined;
      this.raceNearestRivalName = undefined;
      this.raceNearestRivalIsBoss = false;
    }
  }

  private handleKnockoutLapElimination() {
    // Eliminate whoever is in last place among non-eliminated racers
    const activeEntries: Array<{ id: string; score: number }> = [
      { id: 'player', score: this.getPlayerProgressScore() },
      ...this.aiRacers
        .filter((a) => !a.eliminated)
        .map((a) => ({ id: a.id, score: this.getAiProgressScore(a) })),
    ];
    activeEntries.sort((a, b) => b.score - a.score);
    const last = activeEntries[activeEntries.length - 1];
    if (last.id === 'player') {
      this.finishRace(false, 'Eliminated in last place on Lap Knockout!');
      return;
    }
    const ai = this.aiRacers.find((a) => a.id === last.id);
    if (ai) {
      ai.eliminated = true;
      ai.rig.group.visible = false;
      this.showBanner(`${ai.name.toUpperCase()} KNOCKED OUT!`, 'cyan', 2.0);
    }
  }

  private getPlayerProgressScore(): number {
    if (!this.currentRace) return 0;
    const wps = this.currentRace.waypoints;
    const nextWp = wps[this.raceWpIdx % wps.length];
    const dist = Math.hypot(this.px - nextWp.x, this.pz - nextWp.z);
    return this.raceLap * 10000 + this.raceWpIdx * 500 - dist;
  }

  private getAiProgressScore(ai: AiRacer): number {
    if (!this.currentRace) return 0;
    if (ai.finished) return 999999;
    const wps = this.currentRace.waypoints;
    const nextWp = wps[ai.waypointIdx % wps.length];
    const dist = Math.hypot(ai.x - nextWp.x, ai.z - nextWp.z);
    return ai.lap * 10000 + ai.waypointIdx * 500 - dist;
  }

  private computePlayerRacePosition(): number {
    if (!this.currentRace) return 1;
    if (this.currentRace.type === 'speedtrap') {
      let pos = 1;
      for (const ai of this.aiRacers) {
        if (ai.speedtrapTotal > this.raceSpeedtrapTotal) pos++;
      }
      return pos;
    }
    if (this.currentRace.type === 'drift') {
      const playerTotal = this.raceDriftBanked + Math.round(this.pDriftScore * this.pDriftMultiplier);
      let pos = 1;
      for (const ai of this.aiRacers) {
        if (ai.driftScore > playerTotal) pos++;
      }
      return pos;
    }
    const pScore = this.getPlayerProgressScore();
    let pos = 1;
    for (const ai of this.aiRacers) {
      if (!ai.eliminated && this.getAiProgressScore(ai) > pScore) pos++;
    }
    return pos;
  }

  private finishRace(won: boolean, reason?: string) {
    if (!this.currentRace) return;
    const ev = this.currentRace;
    const pos = won ? 1 : Math.max(2, this.computePlayerRacePosition());
    const challenge = this.currentChallenge;
    const elapsed = this.raceElapsed;
    const speedScore = ev.type === 'speedtrap' ? this.raceSpeedtrapTotal : undefined;
    const driftScore = ev.type === 'drift' ? this.raceDriftBanked : undefined;
    const goldTimeSec = ev.type === 'timeTrial' ? (ev.targetGoldTimeSec ?? 76) : undefined;
    const duelGapM = ev.type === 'duel' ? this.raceDuelGapM : undefined;

    if (won) this.sound.playChime('victory');
    else this.sound.playImpact(0.75);

    const seriesLeg = this.activeBossSeriesLeg;
    const seriesTotal = this.activeBossSeriesTotal;
    this.activeBossSeriesLeg = undefined;
    this.activeBossSeriesTotal = undefined;
    this.clearActiveRace();
    if (this.pursuitStage === 'none') {
      this.sound.setMusicMood('cruising', false);
    }

    this.callbacks.onRaceFinish({
      won,
      eventId: ev.id,
      eventName: challenge ? challenge.title : ev.name,
      eventType: ev.type,
      position: pos,
      totalRacers: ev.opponentsCount + 1,
      elapsedSec: elapsed,
      topSpeedMph: Math.max(
        Math.round(this.racePeakSpeedMph),
        Math.round(Math.abs(this.pSpeed) * 2.237),
      ),
      cashEarned: won ? ev.cashReward : Math.round(ev.cashReward * 0.2),
      bountyEarned: won ? ev.bountyReward : Math.round(ev.bountyReward * 0.25),
      speedtrapScore: speedScore,
      driftScore,
      goldTimeSec,
      duelGapM,
      isBossEvent: ev.isBossEvent,
      bossRank: ev.bossRank,
      seriesLeg,
      seriesTotal,
      isPrologueRazor: ev.isPrologueRazor,
      isChallenge: !!challenge,
      challengeId: challenge?.id,
      reason,
    });
  }

  private assignCooldownPatrolTarget(cop: PoliceUnit, idx: number) {
    const count = Math.max(1, this.policeUnits.length);
    const baseAngle = (idx / count) * Math.PI * 2;
    const angle = baseAngle + (Math.random() - 0.5) * 1.1;
    const radius = 65 + Math.random() * 115;
    const rawX = this.lastKnownX + Math.cos(angle) * radius;
    const rawZ = this.lastKnownZ + Math.sin(angle) * radius;
    const snap = projectOntoRoadNetwork(rawX, rawZ, false);
    cop.patrolTargetX = snap.closestX;
    cop.patrolTargetZ = snap.closestZ;
    cop.patrolTimer = 6.5 + Math.random() * 3.5;
  }

  private syncPoliceUnitCount() {
    const desired = Math.min(6, 2 + Math.floor(this.heatLevel * 0.75));
    const baseSpec = getCarSpec('alfa_giulia');
    const flankOffsets = [-4.2, 4.2, -2.2, 2.2, -5.2, 5.2];

    while (this.policeUnits.length < desired) {
      const idx = this.policeUnits.length;
      let kind: PoliceUnit['kind'] = 'civic';
      if (this.heatLevel >= 6 && idx === 0) kind = 'cross';
      else if (this.heatLevel >= 5 && idx < 2) kind = 'corvette';
      else if (this.heatLevel >= 4 && idx === desired - 1) kind = 'rhino';
      else if (this.heatLevel >= 3) kind = 'state';

      const rig = buildVehicleMesh(baseSpec, baseSpec.defaultVisuals, {
        policeVariant: kind,
        maxAniso: this.maxAniso,
      });

      const laneOffset = kind === 'rhino' ? 0 : flankOffsets[idx % flankOffsets.length];
      const angle = (idx / desired) * Math.PI * 2 + 0.5;
      const distSpawn = 74 + idx * 14;
      const rawX = this.px + Math.cos(angle) * distSpawn;
      const rawZ = this.pz + Math.sin(angle) * distSpawn;
      const snap = projectOntoRoadNetwork(rawX, rawZ, false);
      const roadH = Math.atan2(snap.dirX, snap.dirZ);
      const rX = Math.cos(roadH);
      const rZ = -Math.sin(roadH);
      const clampedLane = THREE.MathUtils.clamp(
        laneOffset,
        -(snap.edgeHalfWidth - 2.2),
        snap.edgeHalfWidth - 2.2,
      );
      const sx = snap.closestX + rX * clampedLane;
      const sz = snap.closestZ + rZ * clampedLane;
      const sy = this.customTrack ? 0 : getRockportGroundHeight(sx, sz);
      rig.group.position.set(sx, sy, sz);
      this.scene.add(rig.group);

      const maxSpeed =
        kind === 'cross'
          ? 88
          : kind === 'corvette'
            ? 82
            : kind === 'state'
              ? 68
              : kind === 'rhino'
                ? 58
                : 58;

      this.policeUnits.push({
        id: `cop_${Date.now()}_${idx}`,
        kind,
        rig,
        x: sx,
        z: sz,
        heading: Math.atan2(this.px - sx, this.pz - sz),
        speed: 25,
        maxSpeed,
        laneOffset,
        patrolTargetX: sx,
        patrolTargetZ: sz,
        patrolTimer: 0,
        disabled: false,
        disableTimer: 0,
        hitCooldown: 0,
      });
    }
  }

  private spawnRoadblockAhead(forceSpikes?: boolean): RoadblockEntity | null {
    if (this.roadblocks.length >= 2) return null;
    const distAhead = 135;
    const rawX = this.px + Math.sin(this.pHeading) * distAhead;
    const rawZ = this.pz + Math.cos(this.pHeading) * distAhead;
    const snap = projectOntoRoadNetwork(rawX, rawZ, false);
    const rx = snap.closestX;
    const rz = snap.closestZ;
    const ry = this.customTrack ? 0 : getRockportGroundHeight(rx, rz);

    // Orient roadblock forward axis (+Z local) along the player's travel direction
    const pFwdX = Math.sin(this.pHeading);
    const pFwdZ = Math.cos(this.pHeading);
    const dot = snap.dirX * pFwdX + snap.dirZ * pFwdZ;
    const dirX = dot >= 0 ? snap.dirX : -snap.dirX;
    const dirZ = dot >= 0 ? snap.dirZ : -snap.dirZ;
    const rbHeading = Math.atan2(dirX, dirZ);

    // Size layout from actual road width so there is ALWAYS a passable flank gap (~4.4 m)
    const roadHalfW = getRoadEdgeHalfWidth(snap.edgeId);
    const roadW = roadHalfW * 2;
    const flankGapWidth = 4.4;
    const flankSide: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const flankGapMinX = flankSide === 1 ? roadHalfW - flankGapWidth : -roadHalfW;
    const flankGapMaxX = flankSide === 1 ? roadHalfW : -roadHalfW + flankGapWidth;
    const blockedMinX = flankSide === 1 ? -roadHalfW : -roadHalfW + flankGapWidth;
    const blockedMaxX = flankSide === 1 ? roadHalfW - flankGapWidth : roadHalfW;
    const blockedWidth = Math.max(6.0, roadW - flankGapWidth);

    const hasSpikes = forceSpikes ?? this.heatLevel >= 3;
    const group = new THREE.Group();
    group.position.set(rx, ry, rz);
    group.rotation.y = rbHeading;

    const barMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 });
    const baseSpec = getCarSpec('alfa_giulia');

    const cruiserHalfX = 2.25;
    const cruiserHalfZ = 1.05;
    const cruisers: RoadblockCruiserBox[] = [];
    let hazardMinX: number;
    let hazardMaxX: number;

    if (blockedWidth >= 13.0) {
      // Standard avenues & highways: two parked cruisers flanking the center hazard
      const c1X = blockedMinX + cruiserHalfX + 0.2;
      const c2X = blockedMaxX - cruiserHalfX - 0.2;
      cruisers.push(
        { localX: c1X, halfX: cruiserHalfX, halfZ: cruiserHalfZ, hitCooldown: 0 },
        { localX: c2X, halfX: cruiserHalfX, halfZ: cruiserHalfZ, hitCooldown: 0 },
      );
      hazardMinX = c1X + cruiserHalfX;
      hazardMaxX = c2X - cruiserHalfX;
    } else {
      // Narrow shortcuts: one parked cruiser on the far side + hazard next to it, preserving the ~4.4m flank gap
      const c1X =
        flankSide === 1
          ? blockedMinX + cruiserHalfX + 0.2
          : blockedMaxX - cruiserHalfX - 0.2;
      cruisers.push({ localX: c1X, halfX: cruiserHalfX, halfZ: cruiserHalfZ, hitCooldown: 0 });
      if (flankSide === 1) {
        hazardMinX = c1X + cruiserHalfX;
        hazardMaxX = blockedMaxX;
      } else {
        hazardMinX = blockedMinX;
        hazardMaxX = c1X - cruiserHalfX;
      }
    }

    for (const cr of cruisers) {
      const car = buildVehicleMesh(baseSpec, baseSpec.defaultVisuals, {
        policeVariant: this.heatLevel >= 5 ? 'corvette' : 'civic',
        maxAniso: this.maxAniso,
      });
      car.group.position.set(cr.localX, 0, 0);
      car.group.rotation.y = Math.PI * 0.5;
      group.add(car.group);
    }

    const hazardWidth = Math.max(2.6, hazardMaxX - hazardMinX);
    const hazardCenterX = (hazardMinX + hazardMaxX) * 0.5;
    const hazardHalfZ = hasSpikes ? 0.7 : 0.55;

    let barricadeMesh: THREE.Mesh | undefined;
    if (hasSpikes) {
      const spikeMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x991b1b,
        emissiveIntensity: 0.9,
        roughness: 0.4,
      });
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(hazardWidth, 0.24, hazardHalfZ * 2),
        spikeMat,
      );
      strip.position.set(hazardCenterX, 0.13, 0);
      group.add(strip);
    } else {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(hazardWidth, 1.4, hazardHalfZ * 2),
        barMat,
      );
      bar.position.set(hazardCenterX, 0.7, 0);
      group.add(bar);
      barricadeMesh = bar;
    }

    const initialAlong = (this.px - rx) * dirX + (this.pz - rz) * dirZ;
    this.scene.add(group);
    const entity: RoadblockEntity = {
      id: `rb_${Date.now()}`,
      x: rx,
      z: rz,
      heading: rbHeading,
      dirX,
      dirZ,
      roadHalfW,
      flankSide,
      flankGapMinX,
      flankGapMaxX,
      hasSpikes,
      hazardMinX,
      hazardMaxX,
      hazardHalfZ,
      cruisers,
      prevPlayerAlong: initialAlong,
      passed: false,
      hitSpikes: false,
      hitCruiser: false,
      barricadeSmashed: false,
      group,
      barricadeMesh,
    };
    this.roadblocks.push(entity);
    this.broadcastRadio(
      hasSpikes
        ? 'Dispatch: Roadblock & SPIKE STRIP deployed ahead! Watch for the flank gap!'
        : 'Dispatch: Police roadblock established ahead on suspect vector!',
    );
    return entity;
  }

  private updatePursuit(dt: number) {
    if (this.pursuitStage === 'none') return;

    this.pursuitDuration += dt;
    if (this.radioTimer > 0) this.radioTimer = Math.max(0, this.radioTimer - dt);

    // Passive bounty growth while actively pursued
    if (this.pursuitStage === 'pursuit') {
      this.lastKnownX = this.px;
      this.lastKnownZ = this.pz;
      const heatMult = 1 + (this.heatLevel - 1) * 0.75;
      this.pursuitBounty += Math.round(140 * heatMult * dt);

      // Escalate Heat 1 -> 6 over pursuit duration
      if (this.heatLevel < 6) {
        this.heatProgress += dt / (32 + this.heatLevel * 10);
        if (this.heatProgress >= 1) {
          this.heatLevel++;
          this.heatProgress = 0;
          this.broadcastRadio(RADIO_LINES[Math.min(RADIO_LINES.length - 1, this.heatLevel - 1)]);
          this.showBanner(`HEAT LEVEL ${this.heatLevel} REACHED!`, 'red', 2.8);
          this.syncPoliceUnitCount();
        }
      }

      // Spawn roadblocks at Heat 2+
      if (this.heatLevel >= 2) {
        this.roadblockSpawnTimer -= dt;
        if (this.roadblockSpawnTimer <= 0) {
          this.spawnRoadblockAhead();
          this.roadblockSpawnTimer = Math.max(12, 22 - this.heatLevel * 2);
        }
      }
    }

    // Helicopter overhead tracking at Heat 4+ (loses lock immediately when sheltered under a garage or shed!)
    this.heliActive =
      this.heatLevel >= 4 && this.pursuitStage !== 'cooldown' && !this.isShelteredInside;
    this.helicopter.group.visible = this.heliActive;
    if (this.heliActive) {
      const hx = this.px + Math.cos(this.pursuitDuration * 0.55) * 26;
      const hz = this.pz + Math.sin(this.pursuitDuration * 0.55) * 26;
      this.helicopter.group.position.set(hx, 26, hz);
      this.helicopter.group.lookAt(this.px, 0, this.pz);
      this.helicopter.mainRotor.rotation.y += dt * 24;
      this.helicopter.tailRotor.rotation.x += dt * 32;
    }

    // Update Police Units AI
    const strobeOn = Math.floor(performance.now() / 160) % 2 === 0;
    const pRightX = Math.cos(this.pHeading);
    const pRightZ = -Math.sin(this.pHeading);
    let closestCopDist = Infinity;
    let activeCops = 0;

    for (let idx = 0; idx < this.policeUnits.length; idx++) {
      const cop = this.policeUnits[idx];
      if (cop.rig.lightBarRed && cop.rig.lightBarBlue) {
        cop.rig.lightBarRed.emissiveIntensity = strobeOn ? 3.5 : 0.2;
        cop.rig.lightBarBlue.emissiveIntensity = strobeOn ? 0.2 : 3.5;
      }
      if (cop.hitCooldown > 0) cop.hitCooldown -= dt;

      if (cop.disabled) {
        cop.disableTimer -= dt;
        if (cop.disableTimer <= 0) {
          cop.disabled = false;
          // Respawn disabled cop 120-190 m behind the player along the road
          const backDist = 120 + Math.random() * 70;
          const rawX = this.px - Math.sin(this.pHeading) * backDist;
          const rawZ = this.pz - Math.cos(this.pHeading) * backDist;
          const snap = projectOntoRoadNetwork(rawX, rawZ, false);
          const roadH = Math.atan2(snap.dirX, snap.dirZ);
          const rX = Math.cos(roadH);
          const rZ = -Math.sin(roadH);
          const clampedLane = THREE.MathUtils.clamp(
            cop.laneOffset,
            -(snap.edgeHalfWidth - 2.2),
            snap.edgeHalfWidth - 2.2,
          );
          cop.x = snap.closestX + rX * clampedLane;
          cop.z = snap.closestZ + rZ * clampedLane;
          cop.heading = Math.atan2(this.px - cop.x, this.pz - cop.z);
          cop.speed = 24;
          cop.rig.group.rotation.z = 0;
        }
        continue;
      }

      activeCops++;
      const dx = this.px - cop.x;
      const dz = this.pz - cop.z;
      const dist = Math.hypot(dx, dz);

      let targetHeading: number;
      let targetV: number;

      if (this.pursuitStage === 'cooldown') {
        // Cooldown AI: stop homing on player; patrol search waypoints around last known position at slow speed (~26 m/s)
        cop.patrolTimer -= dt;
        const distToPatrol = Math.hypot(cop.patrolTargetX - cop.x, cop.patrolTargetZ - cop.z);
        if (cop.patrolTimer <= 0 || distToPatrol < 18) {
          this.assignCooldownPatrolTarget(cop, idx);
        }
        if (this.isShelteredInside && dist < 52) {
          // Sweep past along the road without snapping onto sheltered car
          const roadP = projectOntoRoadNetwork(cop.x, cop.z, false);
          const dot = Math.sin(cop.heading) * roadP.dirX + Math.cos(cop.heading) * roadP.dirZ;
          const rx = dot >= 0 ? roadP.dirX : -roadP.dirX;
          const rz = dot >= 0 ? roadP.dirZ : -roadP.dirZ;
          targetHeading = Math.atan2(rx, rz);
        } else {
          targetHeading = Math.atan2(cop.patrolTargetX - cop.x, cop.patrolTargetZ - cop.z);
        }
        targetV = Math.min(cop.maxSpeed * 0.65, 26);
      } else {
        // Active pursuit: lead intercept + per-cop flank lane offset so units fan out instead of stacking
        const lead = cop.kind === 'rhino' ? 0.6 : 0.35;
        const flankScale = THREE.MathUtils.clamp(dist / 22, 0.45, 1.0);
        const tx =
          this.px +
          Math.sin(this.pHeading) * this.pSpeed * lead +
          pRightX * cop.laneOffset * flankScale;
        const tz =
          this.pz +
          Math.cos(this.pHeading) * this.pSpeed * lead +
          pRightZ * cop.laneOffset * flankScale;
        targetHeading = Math.atan2(tx - cop.x, tz - cop.z);

        const catchup = dist > 60 ? 1.15 : dist < 16 ? 0.92 : 1.0;
        targetV = Math.min(cop.maxSpeed * catchup, Math.max(36, Math.abs(this.pSpeed) * 1.06 + 8));
      }

      let diff = targetHeading - cop.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cop.heading += THREE.MathUtils.clamp(diff, -3.1 * dt, 3.1 * dt);

      cop.speed = THREE.MathUtils.damp(cop.speed, targetV, 2.0, dt);

      const nx = cop.x + Math.sin(cop.heading) * cop.speed * dt;
      const nz = cop.z + Math.cos(cop.heading) * cop.speed * dt;
      const col = this.constrainToRoadCorridor(nx, nz, false);
      cop.x = col.x;
      cop.z = col.z;
    }

    // Pairwise cop-to-cop separation push (~5.4 m) to prevent overlapping cop blobs
    const sepMin = 5.4;
    for (let i = 0; i < this.policeUnits.length; i++) {
      const copA = this.policeUnits[i];
      if (copA.disabled) continue;
      for (let j = i + 1; j < this.policeUnits.length; j++) {
        const copB = this.policeUnits[j];
        if (copB.disabled) continue;
        const sdx = copB.x - copA.x;
        const sdz = copB.z - copA.z;
        const sDist = Math.hypot(sdx, sdz);
        if (sDist < sepMin) {
          const nx = sDist > 1e-4 ? sdx / sDist : Math.cos(i * 1.7 + j * 0.9);
          const nz = sDist > 1e-4 ? sdz / sDist : Math.sin(i * 1.7 + j * 0.9);
          const push = (sepMin - sDist) * 0.52;
          const colA = this.constrainToRoadCorridor(copA.x - nx * push, copA.z - nz * push, false);
          const colB = this.constrainToRoadCorridor(copB.x + nx * push, copB.z + nz * push, false);
          copA.x = colA.x;
          copA.z = colA.z;
          copB.x = colB.x;
          copB.z = colB.z;
        }
      }
    }

    // Sync separated cop transforms + evaluate cop vs player collisions & closest distance
    for (const cop of this.policeUnits) {
      if (cop.disabled) continue;
      const copY = this.customTrack ? 0 : getRockportGroundHeight(cop.x, cop.z);
      const prevCopHeading = cop.rig.group.rotation.y;
      let copDh = cop.heading - prevCopHeading;
      while (copDh > Math.PI) copDh -= Math.PI * 2;
      while (copDh < -Math.PI) copDh += Math.PI * 2;
      cop.rig.group.position.set(cop.x, copY, cop.z);
      cop.rig.group.rotation.order = 'YXZ';
      cop.rig.group.rotation.y = cop.heading;
      cop.rig.group.rotation.x = THREE.MathUtils.damp(
        cop.rig.group.rotation.x,
        this.getRoadSlopePitch(cop.x, cop.z, cop.heading),
        10,
        dt,
      );
      const copSteerVis = THREE.MathUtils.clamp(copDh * 12, -0.48, 0.48);
      cop.rig.frontLeftWheel.rotation.y = THREE.MathUtils.damp(cop.rig.frontLeftWheel.rotation.y, copSteerVis, 12, dt);
      cop.rig.frontRightWheel.rotation.y = THREE.MathUtils.damp(cop.rig.frontRightWheel.rotation.y, copSteerVis, 12, dt);
      cop.rig.chassisGroup.rotation.z = THREE.MathUtils.damp(
        cop.rig.chassisGroup.rotation.z,
        THREE.MathUtils.clamp(-copSteerVis * Math.min(0.11, cop.speed * 0.003), -0.055, 0.055),
        10,
        dt,
      );
      for (const w of cop.rig.wheels) w.rotation.x += (cop.speed * dt) / Math.max(0.25, cop.rig.wheelRadius);

      const dist = Math.hypot(this.px - cop.x, this.pz - cop.z);
      if (dist < closestCopDist) closestCopDist = dist;

      // Cop vs Player ramming / takedown blast!
      if (dist < 3.85 && Math.abs(this.py - copY) < 1.8 && cop.hitCooldown <= 0) {
        cop.hitCooldown = 0.75;
        const playerSpeedAbs = Math.abs(this.pSpeed);
        const playerFaster = playerSpeedAbs > cop.speed * 0.78;
        const canDisableRhino = cop.kind !== 'rhino' || playerSpeedAbs > 42;
        const nearEdgeShunt =
          playerSpeedAbs > 18 &&
          projectOntoRoadNetwork(cop.x, cop.z, false).dist >
            projectOntoRoadNetwork(cop.x, cop.z, false).edgeHalfWidth - 3.2;

        if ((playerFaster && playerSpeedAbs > 22 && canDisableRhino) || nearEdgeShunt) {
          this.triggerPoliceTakedownExplosion(
            cop,
            copY,
            nearEdgeShunt ? 'WALL SHUNT TAKEDOWN' : 'PD CRUISER BLASTED',
          );
        } else {
          // Cop slams player
          this.sound.playImpact(0.75);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
          this.postFx?.triggerImpactFlash(0.6);
          this.emitParticles((this.px + cop.x) * 0.5, copY + 0.9, (this.pz + cop.z) * 0.5, 9, 0xf59e0b, 10, 0.35);
          this.pSpeed *= 0.78;
          this.pursuitCost += 950;
          this.pursuitBounty += 450;
        }
      }
    }

    // Roadblock & Spike Strip evaluation (solid cruisers, smashable solid barricade, exact spike overlap, road-axis line crossing)
    const carHalfX = 1.05;
    const carHalfZ = 2.15;
    for (let i = this.roadblocks.length - 1; i >= 0; i--) {
      const rb = this.roadblocks[i];
      const cosH = Math.cos(rb.heading);
      const sinH = Math.sin(rb.heading);
      const toLocal = (wx: number, wz: number) => {
        const ddx = wx - rb.x;
        const ddz = wz - rb.z;
        return {
          lx: ddx * cosH - ddz * sinH,
          lz: ddx * sinH + ddz * cosH,
        };
      };

      let { lx: localX, lz: localZ } = toLocal(this.px, this.pz);
      const prevAlong = rb.prevPlayerAlong ?? localZ;
      const dist = Math.hypot(this.px - rb.x, this.pz - rb.z);

      // 1. Solid parked police cruisers: push player out along shallowest local axis + big speed loss + Cost to State
      for (const cr of rb.cruisers) {
        if (cr.hitCooldown > 0) cr.hitCooldown = Math.max(0, cr.hitCooldown - dt);
        const dxBox = localX - cr.localX;
        const dzBox = localZ;
        const overlapX = cr.halfX + carHalfX - Math.abs(dxBox);
        const overlapZ = cr.halfZ + carHalfZ - Math.abs(dzBox);
        if (overlapX > 0 && overlapZ > 0) {
          let pushLX = 0;
          let pushLZ = 0;
          if (overlapX < overlapZ) {
            pushLX = (dxBox >= 0 ? 1 : -1) * (overlapX + 0.08);
          } else {
            pushLZ = (dzBox >= 0 ? 1 : -1) * (overlapZ + 0.08);
          }
          this.px += pushLX * cosH + pushLZ * sinH;
          this.pz += -pushLX * sinH + pushLZ * cosH;
          ({ lx: localX, lz: localZ } = toLocal(this.px, this.pz));
          rb.hitCruiser = true;

          if (cr.hitCooldown <= 0) {
            cr.hitCooldown = 0.65;
            this.pSpeed *= 0.42;
            this.pursuitCost += 1800;
            this.pursuitBounty += 550;
            this.sound.playImpact(0.92);
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);
            this.postFx?.triggerImpactFlash(0.8);
            const hitY = this.customTrack ? 0.9 : getRockportGroundHeight(this.px, this.pz) + 0.9;
            this.emitParticles(this.px, hitY, this.pz, 14, 0xf59e0b, 12, 0.42);
            this.showBanner('ROADBLOCK CRUISER RAMMED!', 'amber', 1.8);
          }
        }
      }

      // 2. Solid barricade (non-spike roadblock): push out along shallowest axis, big speed loss, Cost to State, and smash on contact
      if (!rb.hasSpikes && !rb.barricadeSmashed) {
        const barCenterX = (rb.hazardMinX + rb.hazardMaxX) * 0.5;
        const barHalfX = (rb.hazardMaxX - rb.hazardMinX) * 0.5;
        const dxBox = localX - barCenterX;
        const dzBox = localZ;
        const overlapX = barHalfX + carHalfX - Math.abs(dxBox);
        const overlapZ = rb.hazardHalfZ + carHalfZ - Math.abs(dzBox);
        if (overlapX > 0 && overlapZ > 0) {
          let pushLX = 0;
          let pushLZ = 0;
          if (overlapX < overlapZ) {
            pushLX = (dxBox >= 0 ? 1 : -1) * (overlapX + 0.08);
          } else {
            pushLZ = (dzBox >= 0 ? 1 : -1) * (overlapZ + 0.08);
          }
          this.px += pushLX * cosH + pushLZ * sinH;
          this.pz += -pushLX * sinH + pushLZ * cosH;
          ({ lx: localX, lz: localZ } = toLocal(this.px, this.pz));

          rb.barricadeSmashed = true;
          if (rb.barricadeMesh) rb.barricadeMesh.visible = false;
          this.pSpeed *= 0.52;
          this.pursuitCost += 2200;
          const barWx = rb.x + barCenterX * cosH;
          const barWz = rb.z - barCenterX * sinH;
          const barWy = this.customTrack ? 1.1 : getRockportGroundHeight(barWx, barWz) + 1.1;
          this.emitParticles(barWx, barWy, barWz, 20, 0xfbbf24, 15, 0.55);
          this.sound.playImpact(0.85);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.65);
          this.postFx?.triggerImpactFlash(0.7);
          this.showBanner('BARRICADE SMASHED!', 'amber', 2.0);
        }
      }

      // 3. Spike strip: puncture tyres ONLY when player actually overlaps the spike strip span
      if (rb.hasSpikes && !rb.hitSpikes) {
        const sweptMinZ = Math.min(prevAlong, localZ) - carHalfZ;
        const sweptMaxZ = Math.max(prevAlong, localZ) + carHalfZ;
        const overlapsZ = sweptMaxZ >= -rb.hazardHalfZ && sweptMinZ <= rb.hazardHalfZ;
        const overlapsX =
          localX + carHalfX >= rb.hazardMinX && localX - carHalfX <= rb.hazardMaxX;
        if (overlapsZ && overlapsX) {
          rb.hitSpikes = true;
          this.pTirePunctureSec = 5.5;
          this.pSpeed *= 0.45;
          this.sound.playImpact(0.95);
          this.shakeIntensity = 0.85;
          this.postFx?.triggerImpactFlash(0.9);
          this.showBanner('TIRE PUNCTURED BY SPIKE STRIP!', 'red', 3.0);
        }
      }

      // 4. Detect roadblock line crossing using previous vs current position along the road axis
      const crossedLine = (prevAlong < 0 && localZ >= 0) || (prevAlong > 0 && localZ <= 0);
      if (!rb.passed && crossedLine && Math.abs(localX) <= rb.roadHalfW + 3.5) {
        rb.passed = true;
        // Pay crossing reward ONLY on a clean crossing (no spike puncture, no cruiser/barricade collision)
        const cleanCrossing = !rb.hitSpikes && !rb.hitCruiser && !rb.barricadeSmashed;
        if (cleanCrossing) {
          this.roadblocksPassed++;
          if (rb.hasSpikes) {
            this.spikeStripsEvaded++;
            this.sound.playChime('checkpoint');
          } else {
            this.sound.playChime('breaker');
          }
          this.pursuitCost += 3200;
          this.pursuitBounty += 2200 * this.heatLevel;
          this.registerStuntChainEvent(rb.hasSpikes ? 'SPIKE DODGE' : 'ROADBLOCK DODGE', 1600, 1200);
          this.pStuntCallout = rb.hasSpikes ? 'SPIKE STRIP EVADED' : 'COP ROADBLOCK DODGE';
          this.pStuntCalloutPoints = 1600;
          this.pStuntCalloutTimer = 2.4;
          this.triggerDirectorCut({
            kind: 'roadblock',
            duration: 1.1,
            targetTimeScale: 0.35,
            focusX: rb.x,
            focusY: getRockportGroundHeight(rb.x, rb.z) + 1.1,
            focusZ: rb.z,
            focusHeading: rb.heading,
            label: rb.hasSpikes ? 'SPIKE STRIP EVADED' : 'ROADBLOCK EVADED',
            subtitle: `+$${(3200).toLocaleString()} COST TO STATE · +${(2200 * this.heatLevel).toLocaleString()} BOUNTY`,
            letterbox: true,
            priority: 'high',
          });
          this.showBanner(
            rb.hasSpikes ? 'SPIKE STRIP EVADED! +BOUNTY' : 'ROADBLOCK EVADED! +BOUNTY',
            'cyan',
            2.0,
          );
        }
      }

      rb.prevPlayerAlong = localZ;

      if (dist > 260) {
        this.scene.remove(rb.group);
        this.roadblocks.splice(i, 1);
      }
    }

    // Pursuit Stage Transitions: Pursuit <-> Evade -> Cooldown -> Escaped! OR Busted!
    const playerSpeedMph = Math.abs(this.pSpeed) * 2.237;

    // Busted check (cornered slowly next to cops)
    if (closestCopDist < 13 && playerSpeedMph < 22) {
      const diffCfg = getDifficultyConfig(this.difficulty);
      this.bustedProgress = Math.min(1, this.bustedProgress + dt * 0.34 * diffCfg.policeAggressionMult);
      if (this.bustedProgress >= 1) {
        this.finishPursuit(false);
        return;
      }
    } else {
      this.bustedProgress = Math.max(0, this.bustedProgress - dt * 0.5);
    }

    // Evade & Cooldown logic with Sheltered Hiding Immunity (disabled during Final Escape)
    if (!this.isFinalEscape) {
      if (this.pursuitStage === 'pursuit' || this.pursuitStage === 'evade') {
        // Slipping into a Covered Hiding Shed or Safehouse once line-of-sight is broken immediately enters Cooldown!
        if (this.isShelteredInside && (this.pursuitStage === 'evade' || closestCopDist > 48)) {
          this.pursuitStage = 'cooldown';
          this.evadeProgress = 1;
          this.cooldownProgress = Math.max(this.cooldownProgress, 0.14);
          this.inHidingSpot = true;
          this.lastKnownX = this.px;
          this.lastKnownZ = this.pz;
          for (let ci = 0; ci < this.policeUnits.length; ci++) {
            this.assignCooldownPatrolTarget(this.policeUnits[ci], ci);
          }
          this.broadcastRadio(
            'Air-1: Lost thermal lock under roadside structure! Patrol units sweep the block!',
          );
          this.showBanner(
            'SHELTERED — COOLDOWN ACCELERATED · STAY HIDDEN UNTIL HEAT CLEARS',
            'emerald',
            3.0,
          );
        } else if (closestCopDist > 85) {
          this.pursuitStage = 'evade';
          this.evadeProgress = Math.min(1, this.evadeProgress + dt * 0.22);
          if (this.evadeProgress >= 1) {
            this.pursuitStage = 'cooldown';
            this.cooldownProgress = 0;
            this.lastKnownX = this.px;
            this.lastKnownZ = this.pz;
            for (let ci = 0; ci < this.policeUnits.length; ci++) {
              this.assignCooldownPatrolTarget(this.policeUnits[ci], ci);
            }
            this.broadcastRadio('Dispatch: Visual lost on suspect. Units searching last known district.');
            this.showBanner(
              'COOLDOWN — SLIP INTO A SAFEHOUSE GARAGE OR COVERED SHED TO ESCAPE FAST',
              'cyan',
              3.2,
            );
          }
        } else {
          this.pursuitStage = 'pursuit';
          this.evadeProgress = Math.max(0, this.evadeProgress - dt * 0.35);
        }
      } else if (this.pursuitStage === 'cooldown') {
        // When sheltered inside a Garage or Covered Shed, passing patrol cruisers speed past without spotting you!
        if (closestCopDist < 42 && !this.isShelteredInside) {
          this.pursuitStage = 'pursuit';
          this.evadeProgress = 0;
          this.cooldownProgress = 0;
          this.inHidingSpot = false;
          this.lastKnownX = this.px;
          this.lastKnownZ = this.pz;
          this.broadcastRadio('Unit 2: Suspect re-acquired! Resuming pursuit!');
        } else {
          this.inHidingSpot =
            this.isShelteredInside ||
            this.world.hidingSpots.some(
              (hs) => Math.hypot(this.px - hs.x, this.pz - hs.z) < hs.radius,
            );
          const rate = this.isShelteredInside
            ? this.activeShelterKind === 'safehouse'
              ? 0.56
              : 0.45
            : this.inHidingSpot
              ? 0.34
              : 0.09;
          this.cooldownProgress = Math.min(1, this.cooldownProgress + dt * rate);
          if (this.cooldownProgress >= 1) {
            this.finishPursuit(true);
            return;
          }
        }
      }
    }

    // Check Challenge Series pursuit victory condition (must still escape or complete target)
    if (this.currentChallenge && !this.isFinalEscape && this.currentChallenge.objectiveType !== 'tollbooth') {
      const m = this.currentChallenge;
      const met =
        (m.objectiveType === 'evadeTime' && this.pursuitDuration >= m.targetValue) ||
        (m.objectiveType === 'bounty' && this.pursuitBounty >= m.targetValue) ||
        (m.objectiveType === 'roadblocks' && this.roadblocksPassed >= m.targetValue) ||
        (m.objectiveType === 'costToState' && this.pursuitCost >= m.targetValue);
      if (met && this.pursuitStage === 'cooldown' && this.cooldownProgress > 0.85) {
        this.finishPursuit(true);
      }
    }

    // Keep unit count topped up if Heat increased
    if (activeCops < 2 && this.pursuitStage === 'pursuit') {
      this.syncPoliceUnitCount();
    }
  }

  private finishPursuit(escaped: boolean) {
    const result: PursuitEndResult = {
      escaped,
      bountyEarned: escaped ? Math.round(this.pursuitBounty) : 0,
      costToState: Math.round(this.pursuitCost),
      durationSec: Math.round(this.pursuitDuration),
      copsDisabled: this.copsDisabled,
      roadblocksPassed: this.roadblocksPassed,
      spikeStripsEvaded: this.spikeStripsEvaded,
      breakersTriggered: this.pursuitBreakersTriggered,
      infractions: this.infractions,
      finePaid: escaped ? 0 : 1200 * this.heatLevel,
      strikeAdded: !escaped,
      usedPass: false,
      milestonesCompleted: [],
    };

    const activeRace = this.currentRace;
    const challenge = this.currentChallenge;
    this.endPursuitSilently();

    if (escaped) this.sound.playChime('victory');
    else this.sound.playImpact(1.0);

    // Handle active Bounty Run / Police Takedown Blacklist events cleanly
    if (activeRace && (activeRace.type === 'bountyRun' || activeRace.type === 'takedown')) {
      const metObjective =
        escaped &&
        (activeRace.type === 'bountyRun'
          ? result.bountyEarned >= (activeRace.targetBounty ?? 5000) || this.racePursuitPhase === 'evade'
          : result.copsDisabled >= (activeRace.targetTakedowns ?? 2) || this.racePursuitPhase === 'evade');
      if (!escaped) {
        this.teleportTo(SAFEHOUSE_POS.x, SAFEHOUSE_POS.z, getOutgoingHeadingFromNode('rw_safehouse'));
      }
      // Credit pursuit stats & milestones to career alongside the race victory!
      if (escaped && result.bountyEarned > 0) {
        this.callbacks.onPursuitEnd(result);
      }
      this.finishRace(
        metObjective,
        metObjective
          ? activeRace.type === 'bountyRun'
            ? `Banked ${result.bountyEarned.toLocaleString()} Police Bounty and escaped Rockport PD!`
            : `Blasted ${result.copsDisabled} Rockport PD cruisers and escaped cleanly!`
          : escaped
            ? 'Escaped Rockport PD before completing the pursuit objective!'
            : 'Busted by Rockport PD during pursuit event!',
      );
      return;
    }

    // Check if Challenge Series mission was active
    if (challenge && !this.isFinalEscape) {
      const met =
        escaped &&
        ((challenge.objectiveType === 'evadeTime' && result.durationSec >= challenge.targetValue) ||
          (challenge.objectiveType === 'bounty' && result.bountyEarned >= challenge.targetValue) ||
          (challenge.objectiveType === 'roadblocks' && result.roadblocksPassed >= challenge.targetValue) ||
          (challenge.objectiveType === 'costToState' && result.costToState >= challenge.targetValue));
      this.currentChallenge = null;
      this.callbacks.onRaceFinish({
        won: met,
        eventId: challenge.id,
        eventName: challenge.title,
        eventType: 'sprint',
        position: met ? 1 : 2,
        totalRacers: 1,
        elapsedSec: result.durationSec,
        cashEarned: met ? 18000 : 0,
        bountyEarned: result.bountyEarned,
        isChallenge: true,
        challengeId: challenge.id,
        reason: met ? undefined : escaped ? 'Escaped before completing challenge objective.' : 'Busted by Rockport PD.',
      });
      return;
    }

    if (!escaped) {
      this.teleportTo(SAFEHOUSE_POS.x, SAFEHOUSE_POS.z, getOutgoingHeadingFromNode('rw_safehouse'));
    }
    this.callbacks.onPursuitEnd(result);
  }

  private updateSheltersAndSafehouses(dt: number) {
    const playerSpeedMph = Math.abs(this.pSpeed) * 2.237;
    const isSpottedPursuit = this.pursuitStage === 'pursuit';
    const isCooldownOrEvade = this.pursuitStage === 'evade' || this.pursuitStage === 'cooldown';

    let nextActiveId: string | null = null;
    let nextActiveKind: 'safehouse' | 'shed' | null = null;
    let nextSheltered = false;
    let bestHud: ShelterHudState | null = null;
    let bestPriority = -1;

    // 1. Update all 4 Main Safehouse Garages (Animated Roll-Up Steel Shutters + Auto-Save + Pursuit Lock)
    for (let i = 0; i < this.world.safehouses.length; i++) {
      const sh = this.world.safehouses[i];
      const dx = this.px - sh.x;
      const dz = this.pz - sh.z;
      const distSq = dx * dx + dz * dz;

      const outX = Math.sin(sh.heading);
      const outZ = Math.cos(sh.heading);
      const rightX = Math.cos(sh.heading);
      const rightZ = -Math.sin(sh.heading);
      const localZ = dx * outX + dz * outZ;
      const localX = dx * rightX + dz * rightZ;
      const halfW = sh.bayWidth * 0.5;
      const halfD = sh.bayDepth * 0.5;

      const isInsideBay =
        distSq < 400 &&
        Math.abs(localX) <= halfW - 0.5 &&
        localZ >= -halfD - 0.5 &&
        localZ <= halfD - 0.2;
      const isApproaching =
        distSq < 1600 &&
        Math.abs(localX) <= halfW + 7.0 &&
        localZ >= -halfD &&
        localZ <= halfD + 22.0;

      const lockedByPursuit = isSpottedPursuit && !isInsideBay;
      const parkedInside = isInsideBay && playerSpeedMph < 10.5;

      // Smooth roll-up steel garage door animation
      let targetShutter = 0.28;
      if (lockedByPursuit) {
        targetShutter = 1.0; // Slams shut while police have visual line-of-sight!
      } else if (parkedInside) {
        targetShutter = 1.0; // Automatically lowers steel shutter to shelter the car!
      } else if (isInsideBay || isApproaching) {
        targetShutter = 0.06; // Smoothly rolls open as player drives up or pulls out
      }
      sh.shutterClosed = THREE.MathUtils.damp(
        sh.shutterClosed,
        targetShutter,
        lockedByPursuit ? 8.5 : 5.2,
        dt,
      );
      sh.shutterMesh.scale.y = Math.max(0.05, sh.shutterClosed);

      // Update live status lights & holographic entry zone colors (zero GC)
      if (lockedByPursuit) {
        sh.statusBarMat.color.copy(_shelterCrimson);
        sh.entryRingMat.color.copy(_shelterCrimson);
        sh.beaconBeamMat.color.copy(_shelterCrimson);
        sh.entryPadMat.color.copy(_shelterCrimson);
        sh.interiorLight.intensity = 0.8;
      } else if (isInsideBay && sh.shutterClosed > 0.55) {
        sh.statusBarMat.color.copy(_shelterBrightEmerald);
        sh.entryRingMat.color.copy(_shelterBrightEmerald);
        sh.beaconBeamMat.color.copy(_shelterEmerald);
        sh.entryPadMat.color.setHex(0xffffff);
        sh.interiorLight.intensity = 4.6;
      } else {
        sh.statusBarMat.color.copy(_shelterEmerald);
        sh.entryRingMat.color.copy(_shelterEmerald);
        sh.beaconBeamMat.color.copy(_shelterEmerald);
        sh.entryPadMat.color.setHex(0xffffff);
        sh.interiorLight.intensity = 3.2;
      }

      if (isInsideBay && !lockedByPursuit) {
        nextActiveId = sh.id;
        nextActiveKind = 'safehouse';
        const shelteredNow = parkedInside || sh.shutterClosed > 0.62;
        if (shelteredNow) nextSheltered = true;

        // Auto-repair, refill N2O, and trigger persistent localStorage Auto-Save once parked inside!
        if (shelteredNow && this.savedShelterVisitId !== sh.id) {
          this.savedShelterVisitId = sh.id;
          this.pNitrous = 1.0;
          this.pSpeedbreaker = Math.max(this.pSpeedbreaker, 0.92);
          this.pTirePunctureSec = 0;
          this.sound.playChime('checkpoint');
          this.emitParticles(this.px, this.py + 0.7, this.pz, 14, 0x10b981, 4.4, 0.45);
          this.callbacks.onShelterAutoSave?.({
            kind: 'safehouse',
            id: sh.id,
            safehouseId: sh.id,
            name: sh.name,
            districtName: sh.districtName,
            x: sh.roadX,
            z: sh.roadZ,
            heading: sh.heading,
            timeOfDay: this.timeOfDay,
          });
        }

        bestPriority = 3;
        bestHud = {
          id: sh.id,
          name: sh.name,
          district: sh.districtName,
          kind: 'safehouse',
          nearby: true,
          inside: true,
          sheltered: shelteredNow,
          lockedByPursuit: false,
          shutterClosed: sh.shutterClosed,
          promptText: shelteredNow
            ? this.pursuitStage === 'cooldown'
              ? 'SHELTERED — GARAGE SHUTTER CLOSED · CLEARING HEAT'
              : 'SHELTERED IN SAFEHOUSE · REPAIRED & SAVED'
            : 'SLOW TO A STOP TO CLOSE SHUTTER & AUTO-SAVE',
          subText:
            this.pursuitStage === 'none'
              ? 'Press [E] to enter Garage, Tune & Switch Cars · Drive forward to open shutter'
              : 'Police patrols cannot spot you inside · Wait for Cooldown to complete',
        };
      } else if (isApproaching && bestPriority < 2) {
        bestPriority = 2;
        bestHud = {
          id: sh.id,
          name: sh.name,
          district: sh.districtName,
          kind: 'safehouse',
          nearby: true,
          inside: false,
          sheltered: false,
          lockedByPursuit,
          shutterClosed: sh.shutterClosed,
          promptText: lockedByPursuit
            ? 'LOSE LINE OF SIGHT TO ENTER SAFEHOUSE'
            : 'DRIVE IN TO ENTER SAFEHOUSE & SAVE',
          subText: lockedByPursuit
            ? 'Rockport PD has visual lock — break pursuit line-of-sight first'
            : `${sh.districtName} · Auto-repair, full N2O refill & Garage access`,
        };
      }
    }

    // 2. Update all 8 Tactical Covered Hiding Sheds / Cool-Down Bays
    for (let i = 0; i < this.world.hidingSpots.length; i++) {
      const hs = this.world.hidingSpots[i];
      const dx = this.px - hs.x;
      const dz = this.pz - hs.z;
      const distSq = dx * dx + dz * dz;

      const outX = Math.sin(hs.heading);
      const outZ = Math.cos(hs.heading);
      const rightX = Math.cos(hs.heading);
      const rightZ = -Math.sin(hs.heading);
      const localZ = dx * outX + dz * outZ;
      const localX = dx * rightX + dz * rightZ;
      const halfW = hs.bayWidth * 0.5;
      const halfD = hs.bayDepth * 0.5;

      const isInsideBay =
        distSq < 360 &&
        Math.abs(localX) <= halfW - 0.3 &&
        localZ >= -halfD - 0.5 &&
        localZ <= halfD + 0.1;
      const isApproaching =
        distSq < 1300 &&
        Math.abs(localX) <= halfW + 6.5 &&
        localZ >= -halfD &&
        localZ <= halfD + 18.0;

      const shelteredNow = isInsideBay && playerSpeedMph < 14.0;
      const targetDim = shelteredNow ? 1.0 : 0.0;
      hs.stealthDim = THREE.MathUtils.damp(hs.stealthDim, targetDim, 4.8, dt);

      // Dim exterior floodlights smoothly when sheltered inside!
      _colorTmp.copy(_shedSpotOn).lerp(_shedSpotDim, hs.stealthDim);
      for (let li = 0; li < hs.exteriorLightMats.length; li++) {
        hs.exteriorLightMats[li].color.copy(_colorTmp);
      }
      hs.exteriorLight.intensity = THREE.MathUtils.lerp(2.2, 0.14, hs.stealthDim);

      // Ring marker highlights brightly in Cooldown/Evade or when sheltered
      const ringMat = hs.ringMesh.material as THREE.MeshBasicMaterial;
      if (shelteredNow) {
        ringMat.color.copy(_shelterBrightEmerald);
        ringMat.opacity = 0.85;
      } else if (isCooldownOrEvade) {
        ringMat.color.copy(_shelterCyan);
        ringMat.opacity = 0.88;
      } else {
        ringMat.color.copy(_shelterAmber);
        ringMat.opacity = 0.42;
      }

      if (isInsideBay) {
        nextActiveId = hs.id;
        nextActiveKind = 'shed';
        if (shelteredNow) nextSheltered = true;

        if (shelteredNow && this.savedShelterVisitId !== hs.id) {
          this.savedShelterVisitId = hs.id;
          this.pNitrous = 1.0;
          this.pSpeedbreaker = Math.max(this.pSpeedbreaker, 0.85);
          this.pTirePunctureSec = 0;
          this.sound.playChime('checkpoint');
          this.emitParticles(this.px, this.py + 0.6, this.pz, 12, 0x38bdf8, 4.0, 0.42);
          this.callbacks.onShelterAutoSave?.({
            kind: 'shed',
            id: hs.id,
            name: hs.name,
            districtName: hs.districtName,
            x: hs.roadX,
            z: hs.roadZ,
            heading: hs.heading,
            timeOfDay: this.timeOfDay,
          });
        }

        if (bestPriority < 3) {
          bestPriority = 3;
          bestHud = {
            id: hs.id,
            name: hs.name,
            district: hs.districtName,
            kind: 'shed',
            nearby: true,
            inside: true,
            sheltered: shelteredNow,
            lockedByPursuit: false,
            shutterClosed: hs.stealthDim,
            promptText: shelteredNow
              ? this.pursuitStage === 'cooldown'
                ? 'HIDDEN IN COOLDOWN SHED · LIGHTS DIMMED'
                : 'SHELTERED IN COVERED SHED · REPAIRED & SAVED'
              : 'SLOW TO A STOP TO DIM SPOTLIGHTS & HIDE',
            subText:
              this.pursuitStage === 'none'
                ? 'Car repaired, N2O refilled & Rockport progress auto-saved'
                : 'Overhead helicopter & street patrols lose lock while parked under cover',
          };
        }
      } else if (isApproaching && bestPriority < 1) {
        bestPriority = 1;
        bestHud = {
          id: hs.id,
          name: hs.name,
          district: hs.districtName,
          kind: 'shed',
          nearby: true,
          inside: false,
          sheltered: false,
          lockedByPursuit: false,
          shutterClosed: hs.stealthDim,
          promptText: isCooldownOrEvade
            ? 'DRIVE INTO COOLDOWN SHED TO HIDE FROM PD'
            : 'COVERED HIDING SHED · DRIVE IN TO REPAIR & SAVE',
          subText: hs.subtitle,
        };
      }
    }

    this.activeShelterId = nextActiveId;
    this.activeShelterKind = nextActiveKind;
    this.isShelteredInside = nextSheltered;
    if (!nextActiveId) {
      this.savedShelterVisitId = null;
    }
    this.currentShelterState = bestHud;
  }

  private findNearbyPrompt(): HudSnapshot['nearbyPrompt'] {
    if (this.currentRace || this.isFinalEscape || this.pursuitStage === 'pursuit') return null;

    // Check all 4 Rockport Safehouse Garages first when parked inside or right outside the bay!
    for (const sh of this.world.safehouses) {
      if (Math.hypot(this.px - sh.x, this.pz - sh.z) < 17) {
        return {
          type: 'safehouse',
          id: sh.id,
          title: sh.name,
          subtitle: 'Press E to enter Safehouse Garage, Customize & Switch Cars',
        };
      }
    }

    // Check roaming Blacklist rivals in Free Roam for impromptu street challenges!
    for (const r of this.roamingRivals) {
      if (Math.hypot(this.px - r.x, this.pz - r.z) < 34) {
        return {
          type: 'rival',
          id: `rival_${r.rank}`,
          title: `BLACKLIST #${r.rank} · ${r.name.toUpperCase()}`,
          subtitle: `Press E — Challenge ${r.alias} (${r.carLabel}) to a Street Showdown`,
          rivalRank: r.rank,
        };
      }
    }

    for (const b of this.world.beacons) {
      if (Math.hypot(this.px - b.x, this.pz - b.z) < 16) {
        return {
          type: b.type,
          id: b.id,
          title: b.title,
          subtitle: b.subtitle,
        };
      }
    }
    return null;
  }

  private updateCamera(dt: number) {
    if (this.viewMode === 'title') {
      const clampedDt = Math.min(0.05, dt);
      this.titleOrbitAngle += clampedDt * 0.21;

      // Support live Quick Customize pulses right on the Main Menu underground turntable
      if (this.garageBodyPulse > 0) this.garageBodyPulse = Math.max(0, this.garageBodyPulse - clampedDt * 1.35);
      if (this.garageWheelShowcase > 0) this.garageWheelShowcase = Math.max(0, this.garageWheelShowcase - clampedDt * 0.82);
      if (this.garageUnderglowPulse > 0) this.garageUnderglowPulse = Math.max(0, this.garageUnderglowPulse - clampedDt * 1.15);

      const sx = this.studioStageX;
      const sy = this.studioStageY;
      const sz = this.studioStageZ;

      this.garageTurntable.visible = true;
      this.garageTurntable.position.set(sx, sy, sz);
      this.garageTurntable.rotation.y = this.pHeading;

      const pulsePeak = Math.max(this.garageBodyPulse, this.garageUnderglowPulse);
      if (pulsePeak > 0.01) {
        const wave = Math.sin(pulsePeak * Math.PI);
        _colorTmp.copy(this.garageBaseRingColor).lerp(this.garageRingAccentColor, wave);
        this.garageRingMat.color.copy(_colorTmp);
        this.garageKeyLight.intensity = 6 + wave * 2;
      } else {
        this.garageRingMat.color.copy(this.garageBaseRingColor);
        this.garageKeyLight.intensity = 6;
      }

      if (this.garageWheelShowcase > 0.005) {
        this.garageWheelAngle += clampedDt * (3.2 + this.garageWheelShowcase * 11.5);
        for (const wObj of this.playerRig.wheels) {
          wObj.rotation.x = this.garageWheelAngle;
        }
      }
      if (this.playerRig.underglowMat) {
        const ugWave = this.garageUnderglowPulse > 0 ? Math.sin(this.garageUnderglowPulse * Math.PI) : 0;
        this.playerRig.underglowMat.opacity = 0.18 + ugWave * 0.08;
      }

      const dist = window.innerWidth < 768 ? 6.6 : 5.75;
      const tx = sx + Math.cos(this.titleOrbitAngle) * dist;
      const tz = sz + Math.sin(this.titleOrbitAngle) * dist;
      const camBobY = 1.56 + Math.sin(this.titleOrbitAngle * 1.5) * 0.14;

      this.playerRig.group.position.set(sx, sy, sz);
      this.playerRig.group.rotation.set(0, this.pHeading, 0);
      this.playerRig.frontLeftWheel.rotation.y = 0.26;
      this.playerRig.frontRightWheel.rotation.y = 0.26;
      this.playerRig.brakeLights.emissiveIntensity = 0.9;
      this.playerRig.reverseLights.emissiveIntensity = 0.06;
      this.playerRig.headlightBeams.visible = false;
      this.headlightGlowMesh.visible = false;

      const targetTitleFov = 42;
      if (Math.abs(this.camera.fov - targetTitleFov) > 0.2) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetTitleFov, 6, clampedDt);
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.set(tx, sy + camBobY, tz);
      this.camera.lookAt(sx, sy + 0.52, sz);
      return;
    }

    if (this.viewMode === 'promo') {
      const clampedDt = Math.min(0.05, dt);
      this.promoClock += clampedDt;
      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      const rightX = Math.cos(this.pHeading);
      const rightZ = -Math.sin(this.pHeading);

      if (this.promoShotIndex === 4) {
        // Shot 4: Commercial Studio Rim-Lit Hero Reveal
        const sx = this.studioStageX;
        const sy = this.studioStageY;
        const sz = this.studioStageZ;
        this.garageTurntable.visible = true;
        this.garageTurntable.position.set(sx, sy, sz);
        this.garageTurntable.rotation.y = this.pHeading;
        this.playerRig.group.position.set(sx, sy, sz);
        const ang = this.pHeading + 0.58 + this.promoClock * 0.24;
        const dist = 5.1;
        this.camera.position.set(
          sx + Math.sin(ang) * dist,
          sy + 1.32 + Math.sin(this.promoClock * 0.6) * 0.1,
          sz + Math.cos(ang) * dist,
        );
        this.camera.lookAt(sx, sy + 0.52, sz);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 38, 5, clampedDt);
        this.camera.updateProjectionMatrix();
        return;
      }

      this.garageTurntable.visible = false;
      let camX = this.px;
      let camY = this.py + 1.4;
      let camZ = this.pz;
      let lookX = this.px;
      let lookY = this.py + 0.62;
      let lookZ = this.pz;
      let targetFov = 42;

      if (this.promoShotIndex === 0) {
        // Shot 0: Downtown High-Rises 3/4 Front Commercial Rolling Tracking Shot
        const sweep = THREE.MathUtils.clamp(this.promoClock / 5.5, 0, 1);
        const sideDist = THREE.MathUtils.lerp(4.4, 2.9, sweep);
        const fwdDist = THREE.MathUtils.lerp(6.4, 5.2, sweep);
        camX = this.px + fwdX * fwdDist + rightX * sideDist;
        camZ = this.pz + fwdZ * fwdDist + rightZ * sideDist;
        camY = this.py + THREE.MathUtils.lerp(1.55, 1.05, sweep);
        lookX = this.px + fwdX * 0.6;
        lookY = this.py + 0.64;
        lookZ = this.pz + fwdZ * 0.6;
        targetFov = 40;
      } else if (this.promoShotIndex === 1) {
        // Shot 1: Coastal Suspension Bridge Low-Angle Wheel & Caliper Hero Sweep
        const sweep = THREE.MathUtils.clamp(this.promoClock / 5.5, 0, 1);
        camX = this.px + rightX * 3.15 + fwdX * THREE.MathUtils.lerp(1.8, -1.6, sweep);
        camZ = this.pz + rightZ * 3.15 + fwdZ * THREE.MathUtils.lerp(1.8, -1.6, sweep);
        camY = this.py + 0.68;
        lookX = this.px + fwdX * 0.35;
        lookY = this.py + 0.45;
        lookZ = this.pz + fwdZ * 0.35;
        targetFov = 36;
      } else if (this.promoShotIndex === 2) {
        // Shot 2: Industrial Docks Wet-Asphalt Rear-3/4 Tail & Exhaust Showcase
        const sweep = THREE.MathUtils.clamp(this.promoClock / 5.5, 0, 1);
        camX = this.px - fwdX * 5.4 - rightX * THREE.MathUtils.lerp(3.2, 1.4, sweep);
        camZ = this.pz - fwdZ * 5.4 - rightZ * THREE.MathUtils.lerp(3.2, 1.4, sweep);
        camY = this.py + 1.18;
        lookX = this.px + fwdX * 0.5;
        lookY = this.py + 0.6;
        lookZ = this.pz + fwdZ * 0.5;
        targetFov = 44;
      } else {
        // Shot 3: Hillside Switchbacks Sweeping Elevated Commercial Crane
        const sweep = THREE.MathUtils.clamp(this.promoClock / 5.5, 0, 1);
        camX = this.px - fwdX * THREE.MathUtils.lerp(9.5, 6.2, sweep) + rightX * 4.8;
        camZ = this.pz - fwdZ * THREE.MathUtils.lerp(9.5, 6.2, sweep) + rightZ * 4.8;
        camY = this.py + THREE.MathUtils.lerp(6.8, 2.2, sweep);
        lookX = this.px + fwdX * 2.5;
        lookY = this.py + 0.72;
        lookZ = this.pz + fwdZ * 2.5;
        targetFov = 48;
      }

      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, clampedDt);
      this.camera.updateProjectionMatrix();
      this.sunLight.position.set(this.px + 65, 110, this.pz + 55);
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      return;
    }

    if (this.viewMode === 'prologue') {
      const clampedDt = Math.min(0.05, dt);
      this.prologueBeatClock += clampedDt;
      this.garageTurntable.visible = false;

      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      const rightX = Math.cos(this.pHeading);
      const rightZ = -Math.sin(this.pHeading);

      let targetX = this.px - fwdX * 5.6;
      let targetY = this.py + 2.0;
      let targetZ = this.pz - fwdZ * 5.6;
      let lookX = this.px + fwdX * 10;
      let lookY = this.py + 0.9;
      let lookZ = this.pz + fwdZ * 10;
      let targetFov = 54;
      let dampSpeed = 4.2;

      if (this.prologueBeat === 0) {
        // Beat 0: Identity & Starting Ride showcase directly on the live night/dusk street
        const orbitAng = this.pHeading + 0.72 + Math.sin(this.prologueBeatClock * 0.28) * 0.42;
        const dist = window.innerWidth < 768 ? 6.9 : 5.95;
        targetX = this.px + Math.sin(orbitAng) * dist;
        targetZ = this.pz + Math.cos(orbitAng) * dist;
        targetY = this.py + 1.55 + Math.sin(this.prologueBeatClock * 0.7) * 0.08;
        lookX = this.px;
        lookY = this.py + 0.38;
        lookZ = this.pz;
        targetFov = 45;
        dampSpeed = 4.8;
      } else if (this.prologueBeat === 1) {
        // Beat 1: Sweeping high-altitude dusk/night arrival crane down over city/highways onto the car
        const t = THREE.MathUtils.clamp(this.prologueBeatClock / 3.8, 0, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        const sweepLat = THREE.MathUtils.lerp(18, 5.2, ease);
        const sweepFwd = THREE.MathUtils.lerp(24, 6.2, ease);
        targetX = this.px + rightX * sweepLat + fwdX * sweepFwd;
        targetZ = this.pz + rightZ * sweepLat + fwdZ * sweepFwd;
        targetY = this.py + THREE.MathUtils.lerp(18.5, 2.35, ease);
        lookX = this.px + fwdX * THREE.MathUtils.lerp(14, 1.0, ease);
        lookY = this.py + THREE.MathUtils.lerp(2.2, 0.85, ease);
        lookZ = this.pz + fwdZ * THREE.MathUtils.lerp(14, 1.0, ease);
        targetFov = THREE.MathUtils.lerp(60, 48, ease);
        dampSpeed = 5.0;
      } else if (this.prologueBeat === 2) {
        // Act 1 Pre-Race Walk-Up Cutscene camera choreographed by CutsceneDirector!
        const revVib = this.prologueRevPulse * Math.sin(this.prologueBeatClock * 42) * 0.032;
        targetX = this.cutsceneCamTarget.x + revVib;
        targetY = this.cutsceneCamTarget.y;
        targetZ = this.cutsceneCamTarget.z;
        lookX = this.cutsceneCamLook.x;
        lookY = this.cutsceneCamLook.y;
        lookZ = this.cutsceneCamLook.z;
        targetFov = 46;
        dampSpeed = 5.4;
      } else {
        // Beat 3: Objective Lock — glides cleanly behind the tail into exact live chase framing!
        targetX = this.px - fwdX * 5.65;
        targetZ = this.pz - fwdZ * 5.65;
        targetY = this.py + 2.05;
        lookX = this.px + fwdX * 16;
        lookY = this.py + 1.08;
        lookZ = this.pz + fwdZ * 16;
        targetFov = 62;
        dampSpeed = 5.4;
      }

      this.camPos.set(
        THREE.MathUtils.damp(this.camPos.x, targetX, dampSpeed, clampedDt),
        THREE.MathUtils.damp(this.camPos.y, targetY, dampSpeed, clampedDt),
        THREE.MathUtils.damp(this.camPos.z, targetZ, dampSpeed, clampedDt),
      );
      this.camLook.set(
        THREE.MathUtils.damp(this.camLook.x, lookX, dampSpeed + 1.2, clampedDt),
        THREE.MathUtils.damp(this.camLook.y, lookY, dampSpeed + 1.2, clampedDt),
        THREE.MathUtils.damp(this.camLook.z, lookZ, dampSpeed + 1.2, clampedDt),
      );
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5.5, clampedDt);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.camPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLook);
      this.sunLight.position.set(this.px + 65, 110, this.pz + 55);
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      return;
    }

    if (this.viewMode === 'cutscene' || this.viewMode === 'showroom') {
      const clampedDt = Math.min(0.05, dt);
      const damp = this.viewMode === 'showroom' ? 5.2 : 6.4;
      this.camPos.set(
        THREE.MathUtils.damp(this.camPos.x, this.cutsceneCamTarget.x, damp, clampedDt),
        THREE.MathUtils.damp(this.camPos.y, this.cutsceneCamTarget.y, damp, clampedDt),
        THREE.MathUtils.damp(this.camPos.z, this.cutsceneCamTarget.z, damp, clampedDt),
      );
      this.camLook.set(
        THREE.MathUtils.damp(this.camLook.x, this.cutsceneCamLook.x, damp + 1.4, clampedDt),
        THREE.MathUtils.damp(this.camLook.y, this.cutsceneCamLook.y, damp + 1.4, clampedDt),
        THREE.MathUtils.damp(this.camLook.z, this.cutsceneCamLook.z, damp + 1.4, clampedDt),
      );
      this.currentFov = THREE.MathUtils.damp(this.currentFov, this.cutsceneCamFov, 5.5, clampedDt);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.camPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLook);
      this.sunLight.position.set(this.camLook.x + 65, 110, this.camLook.z + 55);
      this.sunLight.target.position.set(this.camLook.x, this.camLook.y, this.camLook.z);
      return;
    }

    if (this.viewMode === 'victoryShowcase') {
      const clampedDt = Math.min(0.05, dt);
      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      const rightX = Math.cos(this.pHeading);
      const rightZ = -Math.sin(this.pHeading);

      let targetX: number;
      let targetY: number;
      let targetZ: number;
      let lookX: number;
      let lookY: number;
      let lookZ: number;
      let targetFov: number;
      let dampSpeed: number;

      if (this.victoryClock < 1.2) {
        // Phase 1 (0.0s -> 1.2s): 0.3x Finish-Line Low-Angle 3/4 Front Hero Shot
        const p = Math.min(1, this.victoryClock / 1.2);
        const sweepAngle = THREE.MathUtils.lerp(0.50, 0.72, p);
        const dist = THREE.MathUtils.lerp(5.45, 4.9, p);
        const cosA = Math.cos(sweepAngle);
        const sinA = Math.sin(sweepAngle);
        targetX = this.px + (fwdX * cosA + rightX * sinA) * dist;
        targetZ = this.pz + (fwdZ * cosA + rightZ * sinA) * dist;
        targetY = this.py + THREE.MathUtils.lerp(0.84, 0.98, p);
        lookX = this.px + fwdX * 0.35;
        lookY = this.py + 0.62;
        lookZ = this.pz + fwdZ * 0.35;
        targetFov = THREE.MathUtils.lerp(51, 45, p);
        dampSpeed = 6.2;
        this.victoryOrbitAngle = Math.atan2(targetZ - this.pz, targetX - this.px);
      } else if (this.victoryClock < 2.35) {
        // Phase 2 (1.2s -> 2.35s): Dynamic Power-Slide Sweep capturing the 45° hero stop & tire smoke
        const slideP = Math.min(1, (this.victoryClock - 1.2) / 1.15);
        this.victoryOrbitAngle += clampedDt * 0.52;
        const dist = THREE.MathUtils.lerp(4.95, 4.68, slideP);
        targetX = this.px + Math.cos(this.victoryOrbitAngle) * dist;
        targetZ = this.pz + Math.sin(this.victoryOrbitAngle) * dist;
        targetY = this.py + THREE.MathUtils.lerp(0.96, 1.04, slideP);
        lookX = this.px + fwdX * 0.25;
        lookY = this.py + 0.64;
        lookZ = this.pz + fwdZ * 0.25;
        targetFov = THREE.MathUtils.lerp(45, 41.5, slideP);
        dampSpeed = 5.8;
      } else {
        // Phase 3 (2.35s+): Slow, Low-Angle 2.39:1 Commercial Showcase Orbit around the posed 45° hero car
        this.victoryOrbitAngle += clampedDt * 0.44;
        const orbitT = this.victoryClock - 2.35;
        const dist = 4.72 + Math.sin(orbitT * 0.72) * 0.22;
        targetX = this.px + Math.cos(this.victoryOrbitAngle) * dist;
        targetZ = this.pz + Math.sin(this.victoryOrbitAngle) * dist;
        targetY = this.py + 1.04 + Math.sin(orbitT * 0.85) * 0.14;
        lookX = this.px + fwdX * 0.22;
        lookY = this.py + 0.64;
        lookZ = this.pz + fwdZ * 0.22;
        targetFov = this.victoryWon ? 41 : 43.5;
        dampSpeed = 4.8;
      }

      // Clamp victory camera cleanly above local terrain / bridge elevation so hills never occlude the hero car
      const camGroundY = getRockportGroundHeight(targetX, targetZ);
      targetY = Math.max(targetY, camGroundY + 0.88);

      this.camPos.set(
        THREE.MathUtils.damp(this.camPos.x, targetX, dampSpeed, clampedDt),
        THREE.MathUtils.damp(this.camPos.y, targetY, dampSpeed, clampedDt),
        THREE.MathUtils.damp(this.camPos.z, targetZ, dampSpeed, clampedDt),
      );
      const clampedCamGround = getRockportGroundHeight(this.camPos.x, this.camPos.z);
      if (this.camPos.y < clampedCamGround + 0.78) {
        this.camPos.y = clampedCamGround + 0.78;
      }
      this.camLook.set(
        THREE.MathUtils.damp(this.camLook.x, lookX, dampSpeed + 1.6, clampedDt),
        THREE.MathUtils.damp(this.camLook.y, lookY, dampSpeed + 1.6, clampedDt),
        THREE.MathUtils.damp(this.camLook.z, lookZ, dampSpeed + 1.6, clampedDt),
      );
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5.2, clampedDt);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.camPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLook);
      this.sunLight.position.set(this.px + 65, 110, this.pz + 55);
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      return;
    }

    if (this.viewMode === 'pinkSlipHandover') {
      const clampedDt = Math.min(0.05, dt);
      const fwdX = Math.sin(this.handoverBaseHeading);
      const fwdZ = Math.cos(this.handoverBaseHeading);
      const rightX = Math.cos(this.handoverBaseHeading);
      const rightZ = -Math.sin(this.handoverBaseHeading);

      const t = this.handoverClock;
      const rollP = Math.min(1, t / 2.4);
      const easeOut = 1 - Math.pow(1 - rollP, 3);
      const carZOffset = THREE.MathUtils.lerp(-6.4, 0, easeOut);
      const carX = this.handoverBaseX + fwdX * carZOffset;
      const carZ = this.handoverBaseZ + fwdZ * carZOffset;

      let targetX: number;
      let targetY: number;
      let targetZ: number;
      let lookX: number;
      let lookY: number;
      let lookZ: number;
      let targetFov: number;

      if (t < 2.6) {
        // Phase 1: Low spotlight tracking shot watching the won rival car roll onto the turntable
        targetX = this.handoverBaseX + rightX * THREE.MathUtils.lerp(3.6, 4.1, easeOut) + fwdX * THREE.MathUtils.lerp(4.4, 2.8, easeOut);
        targetZ = this.handoverBaseZ + rightZ * THREE.MathUtils.lerp(3.6, 4.1, easeOut) + fwdZ * THREE.MathUtils.lerp(4.4, 2.8, easeOut);
        targetY = this.handoverBaseY + THREE.MathUtils.lerp(0.95, 1.32, easeOut);
        lookX = carX;
        lookY = this.handoverBaseY + 0.62;
        lookZ = carZ;
        targetFov = 45;
      } else {
        // Phase 2: Commercial spotlight orbit framing both the newly claimed rival ride & player's fleet
        const orbitAngle = Math.atan2(
          rightZ * 4.1 + fwdZ * 2.8,
          rightX * 4.1 + fwdX * 2.8,
        ) + (t - 2.6) * 0.34;
        const dist = 5.35;
        targetX = this.handoverBaseX + Math.cos(orbitAngle) * dist;
        targetZ = this.handoverBaseZ + Math.sin(orbitAngle) * dist;
        targetY = this.handoverBaseY + 1.38 + Math.sin((t - 2.6) * 0.7) * 0.14;
        lookX = this.handoverBaseX - rightX * 0.45;
        lookY = this.handoverBaseY + 0.66;
        lookZ = this.handoverBaseZ - rightZ * 0.45;
        targetFov = 46;
      }

      this.camPos.set(
        THREE.MathUtils.damp(this.camPos.x, targetX, 5.2, clampedDt),
        THREE.MathUtils.damp(this.camPos.y, targetY, 5.2, clampedDt),
        THREE.MathUtils.damp(this.camPos.z, targetZ, 5.2, clampedDt),
      );
      this.camLook.set(
        THREE.MathUtils.damp(this.camLook.x, lookX, 6.4, clampedDt),
        THREE.MathUtils.damp(this.camLook.y, lookY, 6.4, clampedDt),
        THREE.MathUtils.damp(this.camLook.z, lookZ, 6.4, clampedDt),
      );
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5.0, clampedDt);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.camPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLook);

      // Spotlight ring shimmer from crimson to emerald once car locks onto turntable
      const lockMix = THREE.MathUtils.clamp((t - 2.0) / 0.8, 0, 1);
      _colorTmp.setHex(0xe62e2d).lerp(this.garageBaseRingColor, lockMix);
      this.garageRingMat.color.copy(_colorTmp);
      this.garageKeyLight.intensity = 28 + Math.sin(t * 2.2) * 5;
      return;
    }

    if (this.viewMode === 'garage') {
      const clampedDt = Math.min(0.05, dt);

      // Decay active live customization & Blacklist reveal feedback timers smoothly
      if (this.garageBodyPulse > 0) this.garageBodyPulse = Math.max(0, this.garageBodyPulse - clampedDt * 1.35);
      if (this.garageAeroPulse > 0) this.garageAeroPulse = Math.max(0, this.garageAeroPulse - clampedDt * 1.2);
      if (this.garageWheelShowcase > 0) this.garageWheelShowcase = Math.max(0, this.garageWheelShowcase - clampedDt * 0.82);
      if (this.garagePerfRev > 0) this.garagePerfRev = Math.max(0, this.garagePerfRev - clampedDt * 0.88);
      if (this.garageUnderglowPulse > 0) this.garageUnderglowPulse = Math.max(0, this.garageUnderglowPulse - clampedDt * 1.15);
      if (this.garageCarDrop > 0) this.garageCarDrop = Math.max(0, this.garageCarDrop - clampedDt * 2.4);
      if (this.garageHeroPanTimer > 0) this.garageHeroPanTimer = Math.max(0, this.garageHeroPanTimer - clampedDt);
      if (this.garageBossZoomTimer > 0) this.garageBossZoomTimer = Math.max(0, this.garageBossZoomTimer - clampedDt);

      const heroPanActive = !this.garageManualOrbit && this.garageHeroPanTimer > 0 && this.garageBossZoomTimer <= 0;
      const bossZoomActive = !this.garageManualOrbit && this.garageBossZoomTimer > 0;

      if (this.garageManualOrbit) {
        this.garageHeroPanTimer = 0;
        this.garageBossZoomTimer = 0;
        this.garageOrbitAngle = THREE.MathUtils.damp(
          this.garageOrbitAngle,
          this.garageTargetOrbitAngle,
          10,
          clampedDt,
        );
      } else if (bossZoomActive) {
        // Dramatic low 3/4 front zoom onto rival's signature car when Boss Duel unlocks
        const targetAngle = Math.PI * 0.5 - this.pHeading - 0.52;
        let diff = targetAngle - this.garageOrbitAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.garageOrbitAngle += diff * (1 - Math.exp(-5.4 * clampedDt));
        this.garagePitchOffset = THREE.MathUtils.damp(this.garagePitchOffset, -0.34, 5.5, clampedDt);
      } else if (heroPanActive) {
        // Slow commercial hero pan across hood -> front wheels -> side livery
        const panProgress = 1 - this.garageHeroPanTimer / 4.6;
        const sweepOffset = THREE.MathUtils.lerp(0.32, 1.85, panProgress);
        const targetAngle = Math.PI * 0.5 - this.pHeading - sweepOffset;
        let diff = targetAngle - this.garageOrbitAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.garageOrbitAngle += diff * (1 - Math.exp(-4.2 * clampedDt));
        const panPitch = Math.sin(panProgress * Math.PI * 2) * -0.22;
        this.garagePitchOffset = THREE.MathUtils.damp(this.garagePitchOffset, panPitch, 4.5, clampedDt);
      } else if (this.garageCameraAngle === 'orbit') {
        if (this.garageAutoRotate) {
          this.garageOrbitAngle += clampedDt * 0.38;
        }
        this.garagePitchOffset = THREE.MathUtils.damp(this.garagePitchOffset, 0, 6, clampedDt);
      } else {
        // Compute desired showroom angle relative to the car's heading
        const presetOffset =
          this.garageCameraAngle === 'front'
            ? 0.44
            : this.garageCameraAngle === 'hood'
              ? 0.34
              : this.garageCameraAngle === 'wheels'
                ? 1.18
                : this.garageCameraAngle === 'side'
                  ? Math.PI * 0.5
                  : this.garageCameraAngle === 'body'
                    ? 0.72
                    : this.garageCameraAngle === 'exhaust'
                      ? Math.PI - 0.28
                      : Math.PI - 0.38;
        const targetAngle = Math.PI * 0.5 - this.pHeading - presetOffset;
        let diff = targetAngle - this.garageOrbitAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.garageOrbitAngle += diff * (1 - Math.exp(-7.2 * clampedDt));
        this.garagePitchOffset = THREE.MathUtils.damp(this.garagePitchOffset, 0, 6, clampedDt);
      }

      const isNarrowViewport = window.innerWidth < 768;
      const distExtra = isNarrowViewport ? 1.15 : 0;
      const desiredDist =
        (bossZoomActive
          ? 3.45
          : heroPanActive
            ? 4.05 + Math.sin((1 - this.garageHeroPanTimer / 4.6) * Math.PI) * 0.45
            : this.garageCameraAngle === 'wheels'
              ? 3.15
              : this.garageCameraAngle === 'hood'
                ? 3.75
                : this.garageCameraAngle === 'exhaust'
                  ? 3.55
                  : this.garageCameraAngle === 'side'
                    ? 5.35
                    : this.garageCameraAngle === 'body'
                      ? 4.85
                      : this.garageCameraAngle === 'front' || this.garageCameraAngle === 'rear'
                        ? 4.65
                        : 5.05) + distExtra;
      const desiredCamY = bossZoomActive
        ? 1.02
        : heroPanActive
          ? 1.12
          : this.garageCameraAngle === 'wheels'
            ? 0.68
            : this.garageCameraAngle === 'hood'
              ? 1.72
              : this.garageCameraAngle === 'exhaust'
                ? 0.76
                : this.garageCameraAngle === 'side'
                  ? 1.18
                  : this.garageCameraAngle === 'rear'
                    ? 1.32
                    : 1.44;
      this.garageCurrentDist = THREE.MathUtils.damp(
        this.garageCurrentDist,
        desiredDist,
        6.5,
        clampedDt,
      );
      this.garageCurrentCamY = THREE.MathUtils.damp(
        this.garageCurrentCamY,
        THREE.MathUtils.clamp(desiredCamY + this.garagePitchOffset, 0.58, 2.45),
        6.5,
        clampedDt,
      );

      // Local-space part focus lookAt offset (rotates smoothly with vehicle heading)
      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      const rightX = Math.cos(this.pHeading);
      const rightZ = -Math.sin(this.pHeading);
      let localRight = 0;
      let localFwd = 0;
      let localY = isNarrowViewport ? -0.14 : -0.1;
      if (!this.garageManualOrbit) {
        if (this.garageCameraAngle === 'wheels') {
          localRight = 0.82;
          localFwd = 1.12;
          localY = 0.24;
        } else if (this.garageCameraAngle === 'hood') {
          localRight = 0.0;
          localFwd = 1.18;
          localY = 0.62;
        } else if (this.garageCameraAngle === 'exhaust') {
          localRight = 0.0;
          localFwd = -1.65;
          localY = 0.26;
        }
      }
      const targetLookX = rightX * localRight + fwdX * localFwd;
      const targetLookZ = rightZ * localRight + fwdZ * localFwd;
      this.garageLookOffset.x = THREE.MathUtils.damp(
        this.garageLookOffset.x,
        targetLookX,
        6.8,
        clampedDt,
      );
      this.garageLookOffset.y = THREE.MathUtils.damp(
        this.garageLookOffset.y,
        localY,
        6.8,
        clampedDt,
      );
      this.garageLookOffset.z = THREE.MathUtils.damp(
        this.garageLookOffset.z,
        targetLookZ,
        6.8,
        clampedDt,
      );

      const sx = this.studioStageX;
      const sy = this.studioStageY;
      const sz = this.studioStageZ;

      const tx =
        sx +
        this.garageLookOffset.x * 0.45 +
        Math.cos(this.garageOrbitAngle) * this.garageCurrentDist;
      const tz =
        sz +
        this.garageLookOffset.z * 0.45 +
        Math.sin(this.garageOrbitAngle) * this.garageCurrentDist;

      // Seat turntable & studio rig cleanly at the obstruction-free obsidian showcase stage
      this.garageTurntable.visible = true;
      this.garageTurntable.position.set(sx, sy, sz);
      this.garageTurntable.rotation.y = this.pHeading;

      // Animate turntable ring color & studio key-light sweep during active cues
      const pulsePeak = Math.max(
        this.garageBodyPulse,
        this.garageAeroPulse,
        this.garageUnderglowPulse,
        this.garagePerfRev,
        Math.min(1, this.garageBossZoomTimer / 2.8),
      );
      if (pulsePeak > 0.01) {
        const wave = Math.sin(pulsePeak * Math.PI);
        _colorTmp.copy(this.garageBaseRingColor).lerp(this.garageRingAccentColor, wave);
        this.garageRingMat.color.copy(_colorTmp);
        this.garageKeyLight.intensity = 24 + wave * 16;
      } else {
        this.garageRingMat.color.copy(this.garageBaseRingColor);
        this.garageKeyLight.intensity = 24;
      }

      // 1. Body Highlight Pulse (Paint & Finish changes)
      const bodyWave = this.garageBodyPulse > 0 ? Math.sin(this.garageBodyPulse * Math.PI) : 0;
      for (const mat of this.playerRig.bodyMaterials) {
        if (bodyWave > 0.005) {
          _colorTmp.setRGB(
            THREE.MathUtils.lerp(this.playerRig.baseBodyEmissive.r, 0.72, bodyWave * 0.55),
            THREE.MathUtils.lerp(this.playerRig.baseBodyEmissive.g, 0.92, bodyWave * 0.55),
            THREE.MathUtils.lerp(this.playerRig.baseBodyEmissive.b, 1.0, bodyWave * 0.55),
          );
          mat.emissive.copy(_colorTmp);
          mat.emissiveIntensity = this.playerRig.baseBodyEmissiveIntensity + bodyWave * 0.42;
        } else {
          mat.emissive.copy(this.playerRig.baseBodyEmissive);
          mat.emissiveIntensity = this.playerRig.baseBodyEmissiveIntensity;
        }
      }

      // 2. Aero Part Highlight Cue (Front Splitter, Wing, Hood, Widebody)
      const aeroWave = this.garageAeroPulse > 0 ? Math.sin(this.garageAeroPulse * Math.PI) : 0;
      if (aeroWave > 0.005) {
        this.playerRig.aeroMat.emissive.setHex(0x00e5ff);
        this.playerRig.aeroMat.emissiveIntensity = aeroWave * 0.65;
      } else {
        this.playerRig.aeroMat.emissive.setHex(0x000000);
        this.playerRig.aeroMat.emissiveIntensity = 0;
      }

      // 3. Wheel Spin & Front Steer Articulation Cue (Rims & Brake Calipers)
      let steerAngle = 0.28;
      if (this.garageWheelShowcase > 0.005) {
        const wEase = this.garageWheelShowcase;
        this.garageWheelAngle += clampedDt * (3.2 + wEase * 12.5);
        steerAngle = 0.28 + Math.sin(wEase * Math.PI * 2) * 0.34;
        const rimWave = Math.sin(wEase * Math.PI);
        this.playerRig.rimMat.emissive.setHex(0x38bdf8);
        this.playerRig.rimMat.emissiveIntensity = rimWave * 0.38;
        this.playerRig.caliperMat.emissive.copy(this.playerRig.caliperMat.color);
        this.playerRig.caliperMat.emissiveIntensity = rimWave * 0.55;
      } else {
        this.playerRig.rimMat.emissive.setHex(0x000000);
        this.playerRig.rimMat.emissiveIntensity = 0;
        this.playerRig.caliperMat.emissive.setHex(0x000000);
        this.playerRig.caliperMat.emissiveIntensity = 0;
      }
      for (const wObj of this.playerRig.wheels) {
        wObj.rotation.x = this.garageWheelAngle;
      }
      this.playerRig.frontLeftWheel.rotation.y = steerAngle;
      this.playerRig.frontRightWheel.rotation.y = steerAngle;

      // 4. Underglow Flare Cue
      if (this.playerRig.underglowMat) {
        const ugWave =
          this.garageUnderglowPulse > 0 ? Math.sin(this.garageUnderglowPulse * Math.PI) : 0;
        this.playerRig.underglowMat.opacity = 0.74 + ugWave * 0.26;
      }

      // 5. Performance Upgrade Exhaust Flame & Engine Rev Rock Cue
      const revActive = this.garagePerfRev > 0.01;
      const revWave = revActive ? Math.sin(this.garagePerfRev * Math.PI) : 0;
      const revRockZ = revActive
        ? Math.sin(this.garagePerfRev * Math.PI * 5) * 0.022 * revWave
        : 0;
      const dropY =
        this.garageCarDrop > 0 ? Math.sin(this.garageCarDrop * Math.PI) * 0.045 : 0;

      for (const flame of this.playerRig.nitroFlames) {
        flame.visible = revActive && this.garagePerfRev > 0.14;
        if (flame.visible) {
          const flicker = 0.85 + Math.sin(performance.now() * 0.045) * 0.22;
          flame.scale.set(
            0.85 + revWave * 0.45,
            0.7 + revWave * 0.95 * flicker,
            0.85 + revWave * 0.45,
          );
        }
      }
      if (this.playerRig.exhaustGlowMat) {
        this.playerRig.exhaustGlowMat.emissiveIntensity = 1.25 + revWave * 2.4;
      }

      // Clean showroom stance with suspension settle + rev rock
      this.playerRig.group.position.set(sx, sy + dropY, sz);
      this.playerRig.group.rotation.set(0, this.pHeading, revRockZ);
      this.playerRig.brakeLights.emissiveIntensity = 1.65 + revWave * 1.9;
      this.playerRig.reverseLights.emissiveIntensity = 0.06;
      this.playerRig.headlightBeams.visible = true;
      this.playerRig.headlightBeams.scale.set(0.72, 0.72, 0.52);
      this.headlightGlowMesh.visible = false;

      // Closer luxury-showroom FOV (42°, tightening to 36° on part close-ups)
      const targetGarageFov =
        this.garageCameraAngle === 'wheels' ||
        this.garageCameraAngle === 'hood' ||
        this.garageCameraAngle === 'exhaust'
          ? 36
          : 42;
      if (Math.abs(this.camera.fov - targetGarageFov) > 0.15) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetGarageFov, 6, clampedDt);
        this.camera.updateProjectionMatrix();
      }

      this.camera.position.set(tx, sy + this.garageCurrentCamY, tz);
      this.camera.lookAt(
        sx + this.garageLookOffset.x,
        sy + this.garageLookOffset.y,
        sz + this.garageLookOffset.z,
      );
      return;
    }

    // AAA 3-Shot Pre-Race Cinematic Intro Sequence (Every Race & Blacklist Boss Battle!)
    if (this.standoffTimer > 0 && this.standoffRival) {
      const p = THREE.MathUtils.clamp(1 - this.standoffTimer / this.standoffDuration, 0, 1);
      const safeDtSt = Math.min(0.05, Math.max(0.001, dt));
      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      const rightX = Math.cos(this.pHeading);
      const rightZ = -Math.sin(this.pHeading);

      const boss = this.aiRacers[0];
      const midX = boss ? (this.px + boss.x) * 0.5 : this.px;
      const midZ = boss ? (this.pz + boss.z) * 0.5 : this.pz;

      if (p < 0.36) {
        // SHOT 1: Low Rolling Wheel, Brake Rotor & Exhaust Pan sweeping tight along the wet asphalt
        const s = p / 0.36;
        const along = THREE.MathUtils.lerp(1.55, -3.65, s);
        const side = THREE.MathUtils.lerp(2.25, 1.48, s);
        const camH = THREE.MathUtils.lerp(0.44, 0.58, s);
        this.camera.position.set(
          this.px + fwdX * along + rightX * side,
          this.py + camH,
          this.pz + fwdZ * along + rightZ * side,
        );
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 38, 8, safeDtSt);
        this.camera.updateProjectionMatrix();
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(
          this.px + fwdX * THREE.MathUtils.lerp(0.65, -2.05, s),
          this.py + 0.42,
          this.pz + fwdZ * THREE.MathUtils.lerp(0.65, -2.05, s),
        );
      } else if (p < 0.74) {
        // SHOT 2: Dramatic Rival & Hero Side-by-Side Face-Off under streetlamps & headlights
        const s = (p - 0.36) / 0.38;
        const lateral = THREE.MathUtils.lerp(5.8, -4.8, s);
        const forward = THREE.MathUtils.lerp(5.0, 6.6, Math.sin(s * Math.PI));
        const height = THREE.MathUtils.lerp(1.08, 1.72, s);
        this.camera.position.set(
          midX + rightX * lateral + fwdX * forward,
          this.py + height,
          midZ + rightZ * lateral + fwdZ * forward,
        );
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 8, safeDtSt);
        this.camera.updateProjectionMatrix();
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(midX, this.py + 0.85, midZ + fwdZ * 0.4);
      } else {
        // SHOT 3: Seamless Launch Whip-Pan behind the rear bumper with widening FOV into GO!
        const s = (p - 0.74) / 0.26;
        const ease = s * s * (3 - 2 * s);
        const startX = midX - rightX * 4.8 + fwdX * 5.0;
        const startZ = midZ - rightZ * 4.8 + fwdZ * 5.0;
        const chaseX = this.px - fwdX * 6.2;
        const chaseZ = this.pz - fwdZ * 6.2;
        const chaseGroundY = this.customTrack ? 0 : getRockportGroundHeight(chaseX, chaseZ);
        const targetChaseY = Math.max(this.py + 2.35, chaseGroundY + 1.4);
        this.camera.position.set(
          THREE.MathUtils.lerp(startX, chaseX, ease),
          THREE.MathUtils.lerp(this.py + 1.72, targetChaseY, ease),
          THREE.MathUtils.lerp(startZ, chaseZ, ease),
        );
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, THREE.MathUtils.lerp(46, 60, ease), 10, safeDtSt);
        this.camera.updateProjectionMatrix();
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(
          THREE.MathUtils.lerp(midX, this.px + fwdX * 8.0, ease),
          this.py + 1.1,
          THREE.MathUtils.lerp(midZ, this.pz + fwdZ * 8.0, ease),
        );
      }
      this.camPos.copy(this.camera.position);
      this.camLook.set(this.px + fwdX * 8.0, this.py + 1.1, this.pz + fwdZ * 8.0);
      this.camTrailHeading = this.pHeading;
      this.camTrailQuat.setFromAxisAngle(_upAxis, this.pHeading + Math.PI);
      this.camTrailQuatInit = true;
      this.sunLight.position.set(
        this.px + this.sunArcDir.x * 135,
        this.py + Math.max(30, this.sunArcDir.y * 145),
        this.pz + this.sunArcDir.z * 135,
      );
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      return;
    }

    // Context-Sensitive Cinematic Director Cutaways (Police Spotted, Airborne Stunt Cam, Roadblock/Breaker Impact)
    if (this.directorCut && this.directorCut.kind !== 'nearmiss') {
      const cut = this.directorCut;
      const safeDtCut = Math.min(0.05, Math.max(0.001, dt));
      const p = THREE.MathUtils.clamp(1 - cut.timer / Math.max(0.01, cut.duration), 0, 1);
      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      const rightX = Math.cos(this.pHeading);
      const rightZ = -Math.sin(this.pHeading);

      let targetCamX = this.px - fwdX * 6;
      let targetCamY = this.py + 2.1;
      let targetCamZ = this.pz - fwdZ * 6;
      let lookX = this.px;
      let lookY = this.py + 1.0;
      let lookZ = this.pz;
      let cutFov = 50;
      let cutRoll = cut.tiltRad;

      if (cut.kind === 'police_spot') {
        // Dramatic low-angle sweep framing the spotting Rockport PD Interceptor erupting into pursuit!
        const cFwdX = Math.sin(cut.focusHeading);
        const cFwdZ = Math.cos(cut.focusHeading);
        const cRightX = Math.cos(cut.focusHeading);
        const cRightZ = -Math.sin(cut.focusHeading);
        const sweep = THREE.MathUtils.lerp(-2.8, 2.4, p);
        targetCamX = cut.focusX + cFwdX * 6.4 + cRightX * sweep;
        targetCamY = cut.focusY + THREE.MathUtils.lerp(0.15, 0.95, p);
        targetCamZ = cut.focusZ + cFwdZ * 6.4 + cRightZ * sweep;
        lookX = THREE.MathUtils.lerp(cut.focusX, this.px, p * 0.28);
        lookY = cut.focusY + 0.15;
        lookZ = THREE.MathUtils.lerp(cut.focusZ, this.pz, p * 0.28);
        cutFov = THREE.MathUtils.lerp(38, 46, p);
        cutRoll = THREE.MathUtils.degToRad(-4.5 * (1 - p));
      } else if (cut.kind === 'jump') {
        // Smooth orbiting Airborne Stunt Cam framing the mid-air car against the Rockport skyline!
        const ang = cut.orbitAngle + p * 0.95;
        const radius = 8.4;
        targetCamX = this.px + Math.sin(this.pHeading + Math.PI * 0.5 + ang) * radius;
        targetCamZ = this.pz + Math.cos(this.pHeading + Math.PI * 0.5 + ang) * radius;
        const groundUnderCam = this.customTrack ? 0 : getRockportGroundHeight(targetCamX, targetCamZ);
        targetCamY = Math.max(this.py - 0.65, groundUnderCam + 1.4);
        lookX = this.px + fwdX * 2.2;
        lookY = this.py + 0.85;
        lookZ = this.pz + fwdZ * 2.2;
        cutFov = 54;
        cutRoll = THREE.MathUtils.degToRad(3.2 * Math.sin(p * Math.PI));
      } else if (cut.kind === 'takedown') {
        // Dramatic low-angle 0.35x slow-mo Takedown Impact Cam orbiting the exploding PD cruiser!
        const sideSign = cut.orbitAngle >= 0 ? 1 : -1;
        const orbit = sideSign * THREE.MathUtils.lerp(0.65, 1.35, p);
        targetCamX = cut.focusX + Math.sin(cut.focusHeading + orbit) * 7.6;
        targetCamY = cut.focusY + THREE.MathUtils.lerp(0.7, 1.45, p);
        targetCamZ = cut.focusZ + Math.cos(cut.focusHeading + orbit) * 7.6;
        lookX = THREE.MathUtils.lerp(cut.focusX, this.px, p * 0.32);
        lookY = cut.focusY + 0.25;
        lookZ = THREE.MathUtils.lerp(cut.focusZ, this.pz, p * 0.32);
        cutFov = THREE.MathUtils.lerp(42, 50, p);
        cutRoll = sideSign * THREE.MathUtils.degToRad(6.2 * (1 - p * 0.55));
      } else if (cut.kind === 'breaker' || cut.kind === 'roadblock' || cut.kind === 'billboard') {
        // Low angled dynamic impact cam framing the player blasting through the obstacle & flying debris!
        const sideSign = cut.orbitAngle >= 0 ? 1 : -1;
        targetCamX = this.px - fwdX * 4.6 + rightX * (4.4 * sideSign);
        targetCamY = this.py + 1.15;
        targetCamZ = this.pz - fwdZ * 4.6 + rightZ * (4.4 * sideSign);
        lookX = THREE.MathUtils.lerp(cut.focusX, this.px + fwdX * 5, p);
        lookY = THREE.MathUtils.lerp(cut.focusY, this.py + 1.0, p);
        lookZ = THREE.MathUtils.lerp(cut.focusZ, this.pz + fwdZ * 5, p);
        cutFov = 48;
        cutRoll = sideSign * THREE.MathUtils.degToRad(4.8 * (1 - p * 0.5));
      }

      // Smoothly blend back to normal chase camera during the final 22% of the cut so transitions are seamless
      const blendBack = p > 0.78 ? (p - 0.78) / 0.22 : 0;
      const chaseX = this.px - fwdX * 6.2;
      const chaseZ = this.pz - fwdZ * 6.2;
      const chaseGroundY = this.customTrack ? 0 : getRockportGroundHeight(chaseX, chaseZ);
      const chaseY = Math.max(this.py + 2.35, chaseGroundY + 1.4);
      const fx = THREE.MathUtils.lerp(targetCamX, chaseX, blendBack * blendBack);
      const fy = THREE.MathUtils.lerp(targetCamY, chaseY, blendBack * blendBack);
      const fz = THREE.MathUtils.lerp(targetCamZ, chaseZ, blendBack * blendBack);

      const dampRate = cut.kind === 'police_spot' && p < 0.12 ? 22 : 10.5;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, fx, dampRate, safeDtCut);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, fy, dampRate, safeDtCut);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, fz, dampRate, safeDtCut);
      const cutGroundY = this.customTrack ? 0 : getRockportGroundHeight(this.camPos.x, this.camPos.z);
      this.camPos.y = Math.max(this.camPos.y, cutGroundY + 0.9);
      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, lookX, 14, safeDtCut);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, lookY, 14, safeDtCut);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, lookZ, 14, safeDtCut);

      this.currentFov = THREE.MathUtils.damp(this.currentFov, THREE.MathUtils.lerp(cutFov, 60, blendBack), 8, safeDtCut);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.camPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLook);
      if (Math.abs(cutRoll) > 0.001) {
        this.camera.rotateZ(cutRoll * (1 - blendBack));
      }
      this.camTrailHeading = this.pHeading;
      this.camTrailQuat.setFromAxisAngle(_upAxis, this.pHeading + Math.PI);
      this.camTrailQuatInit = true;
      this.sunLight.position.set(
        this.px + this.sunArcDir.x * 135,
        this.py + Math.max(30, this.sunArcDir.y * 145),
        this.pz + this.sunArcDir.z * 135,
      );
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      return;
    }

    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.camVibClock += safeDt;

    const isClose = this.cameraMode === 'close';
    const isHood = this.cameraMode === 'hood';
    const isBumper = this.cameraMode === 'bumper';
    const isWheel = this.cameraMode === 'wheel';
    const isCinematic = this.cameraMode === 'cinematic';
    const isFar = this.cameraMode === 'far';
    const isDrift = this.cameraMode === 'drift';
    const isLockedToCar = isHood || isBumper || isWheel;
    if (isCinematic) {
      this.cinematicAngle += safeDt * 0.36;
    }

    // 1. Dynamic Speed & Nitrous FOV (60° at rest smoothly widening up to 78° at top speed / N2O)
    const speedRatio = Math.min(1, Math.abs(this.pSpeed) / Math.max(56, this.pMaxSpeedMs));
    const nitrousActive =
      this.keys.nitrous && this.pNitrous > 0.04 && this.keys.forward && !this.sabotageTriggered;
    const nitrousFovBoost = nitrousActive ? 6.0 : 0;
    const tunnelFovBoost = this.tunnelFactor * 2.0;
    const shiftFovKick = this.pShiftCamKick * 1.1;
    const baseFov = isBumper
      ? 64
      : isHood
        ? 62
        : isClose
          ? 61
          : isWheel
            ? 56
            : isCinematic
              ? 54
              : isFar
                ? 60
                : isDrift
                  ? 61
                  : 60;
    const maxFov = isWheel ? 72 : isCinematic ? 70 : 78;
    const speedbreakerActiveCam =
      this.keys.speedbreaker && this.pSpeedbreaker > 0.04 && Math.abs(this.pSpeed) > 6;
    const speedbreakerFovPull = speedbreakerActiveCam ? -5.0 : 0;
    const targetFov = THREE.MathUtils.clamp(
      baseFov + speedRatio * 12.0 + nitrousFovBoost + tunnelFovBoost + shiftFovKick + speedbreakerFovPull,
      52,
      maxFov,
    );
    const fovAlpha = 1 - Math.exp(-7.0 * safeDt);
    this.currentFov += (targetFov - this.currentFov) * fovAlpha;
    if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // 2. Canonical Three.js -Z Forward Heading Quaternion + Frame-Rate-Independent Slerp Follow
    // Aligns local -Z strictly with car forward (+sin(pHeading), 0, +cos(pHeading)) so rear bumper/taillights always face the camera
    _camHeadingQuat.setFromAxisAngle(_upAxis, this.pHeading + Math.PI);
    if (!this.camTrailQuatInit) {
      this.camTrailQuat.copy(_camHeadingQuat);
      this.camTrailQuatInit = true;
    }

    let headingDiff = this.pHeading - this.camTrailHeading;
    while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
    while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    const rotStiffness = isLockedToCar
      ? 32.0
      : isCinematic
        ? 5.0
        : isDrift
          ? 6.8
          : isClose
            ? 11.5
            : isFar
              ? 9.8
              : 10.5;
    const rotAlpha = 1 - Math.exp(-rotStiffness * safeDt);
    this.camTrailHeading += headingDiff * rotAlpha;

    // 3. Subtle Cornering Anticipation (tightly bounded so the car stays dead-center in lower-center third!)
    let routeTurnBias = 0;
    if (this.cachedRoutePoints.length >= 3 && Math.abs(this.pSpeed) > 5) {
      const pts = this.cachedRoutePoints;
      let nearestIdx = 0;
      let nearestDSq = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const dx = pts[i].x - this.px;
        const dz = pts[i].z - this.pz;
        const dSq = dx * dx + dz * dz;
        if (dSq < nearestDSq) {
          nearestDSq = dSq;
          nearestIdx = i;
        }
      }
      if (nearestDSq < 72 * 72) {
        const lookAheadM = 40 + speedRatio * 34;
        let accum = 0;
        let lookIdx = nearestIdx;
        while (lookIdx + 1 < pts.length && accum < lookAheadM) {
          accum += Math.hypot(
            pts[lookIdx + 1].x - pts[lookIdx].x,
            pts[lookIdx + 1].z - pts[lookIdx].z,
          );
          lookIdx++;
        }
        const targetPt = pts[lookIdx];
        const toTargetAngle = Math.atan2(targetPt.x - this.px, targetPt.z - this.pz);
        let rel = toTargetAngle - this.pHeading;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        if (Math.abs(rel) < 1.35) {
          routeTurnBias = Math.max(-1, Math.min(1, rel * 1.1));
        }
      }
    }

    const steerBias = Math.max(-1, Math.min(1, this.pSteerVisual * 1.5));
    const driftBias = Math.max(-1, Math.min(1, this.pDriftSlip * 1.8));
    const combinedTurnBias = Math.max(
      -1,
      Math.min(1, steerBias * 0.5 + driftBias * 0.35 + routeTurnBias * 0.35),
    );

    const swingScale = isLockedToCar
      ? 0
      : isCinematic
        ? 1.25
        : isDrift
          ? 1.35
          : isClose
            ? 0.9
            : isFar
              ? 0.8
              : 0.85;
    const targetCornerYaw = combinedTurnBias * 0.048 * swingScale;
    const targetLateralLead = combinedTurnBias * 0.85 * swingScale;
    const turnAlpha = 1 - Math.exp(-6.5 * safeDt);
    this.camCornerYaw += (targetCornerYaw - this.camCornerYaw) * turnAlpha;
    this.camLateralLead += (targetLateralLead - this.camLateralLead) * turnAlpha;

    // Slerp trail quaternion toward car heading + subtle corner swing (+ gentle hero sweep in Cinematic)
    const cinematicSweep = isCinematic ? Math.sin(this.cinematicAngle) * 0.52 : 0;
    _camHeadingQuat.setFromAxisAngle(
      _upAxis,
      this.pHeading + Math.PI + this.camCornerYaw + cinematicSweep,
    );
    this.camTrailQuat.slerp(_camHeadingQuat, rotAlpha);

    // Re-lock _camHeadingQuat strictly to true vehicle forward for look-ahead & hood/bumper mounts
    _camHeadingQuat.setFromAxisAngle(_upAxis, this.pHeading + Math.PI);
    _camForward.set(0, 0, -1).applyQuaternion(_camHeadingQuat);
    _camRight.set(1, 0, 0).applyQuaternion(_camHeadingQuat);

    // 4. Subtle Horizon Roll / Bank scaling with cornering force & speed
    const maxRollDeg = isDrift
      ? 3.2
      : isCinematic
        ? 2.8
        : isClose
          ? 2.6
          : isWheel
            ? 1.2
            : isBumper
              ? 1.8
              : isHood
                ? 1.6
                : isFar
                  ? 2.0
                  : 2.4;
    const speedRollGate = 0.22 + speedRatio * 0.78;
    const nearMissTiltRad =
      this.directorCut?.kind === 'nearmiss'
        ? this.directorCut.tiltRad * (this.directorCut.timer / Math.max(0.01, this.directorCut.duration))
        : 0;
    const targetRollRad =
      -combinedTurnBias * THREE.MathUtils.degToRad(maxRollDeg) * speedRollGate + nearMissTiltRad;
    this.camRollRad += (targetRollRad - this.camRollRad) * (1 - Math.exp(-7.5 * safeDt));

    // 5. Local-to-World Chase & Hood/Bumper Offset (Chase default: offset (0, 2.35, 6.2) -> lookTarget +forward*8.0 +up*1.1)
    const baseBackDist = isBumper
      ? -2.05
      : isHood
        ? -0.78
        : isClose
          ? 5.0
          : isWheel
            ? 2.35
            : isCinematic
              ? 6.4
              : isFar
                ? 7.8
                : isDrift
                  ? 6.3
                  : 10.2;
    const speedStretch = isLockedToCar
      ? 0
      : speedRatio * 0.65 +
        (nitrousActive ? 0.55 : 0) +
        (speedbreakerActiveCam ? -0.65 : 0) +
        this.pShiftCamKick * 0.25;
    const backDist = baseBackDist + speedStretch;
    const height = isBumper
      ? 0.58
      : isHood
        ? 1.24
        : isClose
          ? 1.95
          : isWheel
            ? 0.62
            : isCinematic
              ? 1.65 + Math.sin(this.cinematicAngle * 0.7) * 0.22
              : isFar
                ? 3.35
                : isDrift
                  ? 2.2
                  : 3.55;
    const lookDist = isBumper
      ? 28.0
      : isHood
        ? 24.0
        : isClose
          ? 8.5
          : isWheel
            ? 14.0
            : isCinematic
              ? 8.0
              : isFar
                ? 11.5
                : isDrift
                  ? 8.5
                : 14.0;
    const lookHeight = isBumper
      ? 0.62
      : isHood
        ? 1.05
        : isClose
          ? 1.08
          : isWheel
            ? 0.65
            : isCinematic
              ? 1.05
              : isFar
                ? 1.3
                : isDrift
                  ? 1.12
                : 0.9;

    // Rotate local offset by heading quaternion (exact local-to-world chase transform)
    _camOffset.set(isWheel ? -1.72 : 0, height, backDist);
    _camOffset.applyQuaternion(isLockedToCar ? _camHeadingQuat : this.camTrailQuat);

    let desiredCamX = this.px + _camOffset.x;
    let desiredCamZ = this.pz + _camOffset.z;
    const carGroundY = this.customTrack ? 0 : getRockportGroundHeight(this.px, this.pz);
    const maxInteriorCamY = this.inBasement
      ? this.py + 8.6
      : this.inTunnel
        ? this.py + 9.4
        : Infinity;

    // Prevent chase camera from clipping outside interior walls of tunnels, multi-level basements & narrow alleys
    const clampCameraInsideCorridor = (cx: number, cz: number): [number, number] => {
      if (this.customTrack) return [cx, cz];
      const confined = this.inTunnel || this.inBasement || this.activeShortcutId !== null;
      if (!confined) return [cx, cz];
      const cProj = projectOntoRoadNetwork(cx, cz, true);
      const maxWall = cProj.edgeHalfWidth + (this.inBasement ? 1.15 : 0.45);
      if (cProj.dist > maxWall) {
        const s = maxWall / Math.max(0.001, cProj.dist);
        return [
          cProj.closestX + (cx - cProj.closestX) * s,
          cProj.closestZ + (cz - cProj.closestZ) * s,
        ];
      }
      return [cx, cz];
    };

    [desiredCamX, desiredCamZ] = clampCameraInsideCorridor(desiredCamX, desiredCamZ);
    const desiredGroundY = this.customTrack ? 0 : getRockportGroundHeight(desiredCamX, desiredCamZ);
    const minGroundClearance = isBumper ? 0.45 : isWheel ? 0.48 : isHood ? 0.95 : 1.4;
    const desiredMinY = Math.max(desiredGroundY, carGroundY) + minGroundClearance;
    const desiredCamY = isLockedToCar
      ? Math.max(this.py + _camOffset.y, desiredMinY)
      : Math.min(Math.max(desiredMinY, maxInteriorCamY), Math.max(this.py + _camOffset.y, desiredMinY));

    // Look smoothly ahead of the hood (car.position + forward * 8.0 + up * 1.1) with road-slope awareness
    const lookWorldX = this.px + _camForward.x * lookDist + _camRight.x * (isWheel ? -0.45 : -this.camLateralLead);
    const lookWorldZ = this.pz + _camForward.z * lookDist + _camRight.z * (isWheel ? -0.45 : -this.camLateralLead);
    const roadAheadY = this.customTrack ? this.py : getRockportGroundHeight(lookWorldX, lookWorldZ);
    const lookSlopeY = this.customTrack
      ? this.py
      : THREE.MathUtils.lerp(this.py, roadAheadY, isLockedToCar ? 0.48 : 0.35);

    _v3A.set(desiredCamX, desiredCamY, desiredCamZ);
    _v3B.set(lookWorldX, lookSlopeY + lookHeight, lookWorldZ);

    // 6. Frame-Rate-Independent Exponential Spring Follow (1 - Math.exp(-stiffness * dt))
    if (isLockedToCar) {
      this.camPos.copy(_v3A);
      this.camVel.set(0, 0, 0);
      this.camLook.copy(_v3B);
    } else {
      const posStiffness = isDrift ? 9.0 : isClose ? 14.0 : isFar ? 10.5 : 12.5;
      const posAlpha = 1 - Math.exp(-posStiffness * safeDt);
      this.camPos.lerp(_v3A, posAlpha);
      this.camVel.set(0, 0, 0);

      // Keep car framed inside the lower-center third even during explosive high-speed N2O acceleration
      const lagDx = this.camPos.x - _v3A.x;
      const lagDz = this.camPos.z - _v3A.z;
      const lagHoriz = Math.hypot(lagDx, lagDz);
      const maxAllowedLag = isDrift ? 2.4 : 1.75;
      if (lagHoriz > 28) {
        this.camPos.copy(_v3A);
      } else if (lagHoriz > maxAllowedLag) {
        const s = maxAllowedLag / lagHoriz;
        this.camPos.x = _v3A.x + lagDx * s;
        this.camPos.z = _v3A.z + lagDz * s;
      }

      const [clx, clz] = clampCameraInsideCorridor(this.camPos.x, this.camPos.z);
      this.camPos.x = clx;
      this.camPos.z = clz;

      // Strict Elevation Ground Clearance Clamp AFTER damping so hills, bridges, & tunnels never clip asphalt
      const actualGroundY = this.customTrack ? 0 : getRockportGroundHeight(this.camPos.x, this.camPos.z);
      const safeMinY = Math.max(actualGroundY, carGroundY) + 1.4;
      this.camPos.y = Math.min(Math.max(safeMinY, maxInteriorCamY), Math.max(this.camPos.y, safeMinY));

      const lookAlpha = 1 - Math.exp(-15.5 * safeDt);
      this.camLook.lerp(_v3B, lookAlpha);
    }

    // 7. Tactile High-Speed + High-RPM Road Micro-Vibration + Impact Shake (re-clamped above groundY)
    const rpmVib = this.pRpm > 6200 ? ((this.pRpm - 6200) / 2200) * 0.01 : 0;
    const camVibMult = isBumper ? 1.25 : isClose ? 1.1 : 1.0;
    const roadVibAmp =
      ((speedRatio > 0.25 ? (speedRatio - 0.25) * 0.024 : 0) +
        (nitrousActive ? 0.028 : 0) +
        rpmVib) *
      camVibMult;
    const roadVibX = Math.sin(this.camVibClock * 41.0) * roadVibAmp * 0.7;
    const roadVibY = Math.cos(this.camVibClock * 63.0) * roadVibAmp;

    if (this.shakeIntensity > 0.01) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - safeDt * 2.4);
    }
    const impactShake = this.shakeIntensity;
    if (impactShake > 0.01 || roadVibAmp > 0.002) {
      _v3C.set(
        roadVibX + (Math.random() - 0.5) * impactShake,
        roadVibY + (Math.random() - 0.5) * impactShake * 0.65,
        (Math.random() - 0.5) * impactShake,
      );
      this.camera.position.copy(this.camPos).add(_v3C);
    } else {
      this.camera.position.copy(this.camPos);
    }

    // Final hard ground-clearance guard after shake/vibration
    const finalCamGroundY = this.customTrack
      ? 0
      : getRockportGroundHeight(this.camera.position.x, this.camera.position.z);
    const finalMinY = Math.max(finalCamGroundY, carGroundY) + minGroundClearance;
    if (this.camera.position.y < finalMinY) {
      this.camera.position.y = finalMinY;
    }

    // 8. FULL 360° FREE-LOOK ORBIT CAMERA BLEND & SMOOTH SPRING-BACK TO CHASE CAM!
    if (this.orbitKeyLeft) {
      this.freeLookYaw += safeDt * 1.95;
      this.freeLookHoldTimer = 0.45;
    }
    if (this.orbitKeyRight) {
      this.freeLookYaw -= safeDt * 1.95;
      this.freeLookHoldTimer = 0.45;
    }

    const activelyOrbiting =
      this.freeLookDragging || this.orbitKeyLeft || this.orbitKeyRight || this.freeLookLocked;
    const isMovingFast = Math.abs(this.pSpeed) > 2.4;

    if (activelyOrbiting) {
      this.freeLookBlend += (1 - this.freeLookBlend) * (1 - Math.exp(-11.5 * safeDt));
    } else if (!isMovingFast && this.freeLookBlend > 0.05) {
      // Stay cleanly inspecting the parked car from 360° until player drives or presses C / 360°
      this.freeLookBlend += (1 - this.freeLookBlend) * (1 - Math.exp(-8.5 * safeDt));
    } else {
      if (this.freeLookHoldTimer > 0) {
        this.freeLookHoldTimer = Math.max(0, this.freeLookHoldTimer - safeDt);
      } else {
        this.freeLookBlend += (0 - this.freeLookBlend) * (1 - Math.exp(-5.8 * safeDt));
        if (this.freeLookBlend < 0.002) this.freeLookBlend = 0;
      }
    }

    if (this.freeLookBlend > 0.001) {
      const b = this.freeLookBlend;
      const smoothB = b * b * (3 - 2 * b);
      const horizR = Math.cos(this.freeLookPitch) * this.freeLookDist;
      const [orbitX, orbitZ] = clampCameraInsideCorridor(
        this.px + Math.sin(this.freeLookYaw) * horizR,
        this.pz + Math.cos(this.freeLookYaw) * horizR,
      );
      const orbitGroundY = this.customTrack ? 0 : getRockportGroundHeight(orbitX, orbitZ);
      const orbitMinY = Math.max(orbitGroundY, carGroundY) + 1.4;
      const orbitY = Math.min(
        Math.max(orbitMinY, maxInteriorCamY),
        Math.max(this.py + 1.05 + Math.sin(this.freeLookPitch) * this.freeLookDist, orbitMinY),
      );

      this.camera.position.set(
        THREE.MathUtils.lerp(this.camera.position.x, orbitX, smoothB),
        Math.max(
          orbitMinY,
          Math.min(
            Math.max(orbitMinY, maxInteriorCamY),
            THREE.MathUtils.lerp(this.camera.position.y, orbitY, smoothB),
          ),
        ),
        THREE.MathUtils.lerp(this.camera.position.z, orbitZ, smoothB),
      );

      _v3B.set(
        THREE.MathUtils.lerp(this.camLook.x, this.px, smoothB),
        THREE.MathUtils.lerp(this.camLook.y, this.py + 1.05, smoothB),
        THREE.MathUtils.lerp(this.camLook.z, this.pz, smoothB),
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(_v3B);
      const rollNow = this.camRollRad * (1 - smoothB);
      if (Math.abs(rollNow) > 0.0004) {
        this.camera.rotateZ(rollNow);
      }
    } else {
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLook);
      if (Math.abs(this.camRollRad) > 0.0004) {
        this.camera.rotateZ(this.camRollRad);
      }
    }

    // Keep tight directional shadow frustum aligned with the live solar/lunar arc!
    this.sunLight.position.set(
      this.px + this.sunArcDir.x * 135,
      this.py + Math.max(30, this.sunArcDir.y * 145),
      this.pz + this.sunArcDir.z * 135,
    );
    this.sunLight.target.position.set(this.px, this.py, this.pz);
  }

  private emitHudSnapshot() {
    const minimap: MinimapEntity[] = [];
    for (const b of this.world.beacons) {
      minimap.push({
        x: b.x,
        z: b.z,
        heading: 0,
        kind: b.type === 'safehouse' ? 'safehouse' : 'event',
        label: b.title,
      });
    }
    for (const sh of this.world.safehouses) {
      minimap.push({
        x: sh.x,
        z: sh.z,
        heading: sh.heading,
        kind: 'safehouse',
        label: sh.shortLabel,
      });
    }
    for (const hs of this.world.hidingSpots) {
      minimap.push({
        x: hs.x,
        z: hs.z,
        heading: hs.heading,
        kind: 'hide',
        label: hs.name,
      });
    }
    for (const pb of this.world.pursuitBreakers) {
      if (!pb.triggered) {
        minimap.push({ x: pb.x, z: pb.z, heading: 0, kind: 'breaker' });
      }
    }
    for (const ai of this.aiRacers) {
      if (!ai.eliminated) {
        minimap.push({
          x: ai.x,
          z: ai.z,
          heading: ai.heading,
          kind: 'racer',
          label: ai.name,
          color: ai.paintColor,
          isBoss: ai.isBoss,
          rank: ai.bossRank,
          gapM: ai.gapM,
        });
      }
    }
    for (const cop of this.policeUnits) {
      if (!cop.disabled) {
        minimap.push({
          x: cop.x,
          z: cop.z,
          heading: cop.heading,
          kind: cop.kind === 'rhino' ? 'rhino' : 'cop',
        });
      }
    }
    if (this.pursuitStage === 'none' && !this.currentRace && !this.isFinalEscape) {
      for (const pc of this.patrolCops) {
        minimap.push({ x: pc.x, z: pc.z, heading: pc.heading, kind: 'cop' });
      }
    }
    if (!this.currentRace) {
      for (const acc of this.accidents) {
        minimap.push({ x: acc.x, z: acc.z, heading: acc.heading, kind: 'accident' });
      }
      if (!this.isFinalEscape && !this.customTrack) {
        for (const r of this.roamingRivals) {
          minimap.push({
            x: r.x,
            z: r.z,
            heading: r.heading,
            kind: 'rival',
            rank: r.rank,
            label: r.name,
          });
        }
      }
    }
    if (this.currentRace) {
      const wp = this.currentRace.waypoints[this.raceWpIdx % this.currentRace.waypoints.length];
      minimap.push({ x: wp.x, z: wp.z, heading: 0, kind: 'checkpoint' });
    }
    if (!this.customTrack) {
      minimap.push({
        x: RAILWAY_STATION_POS.x,
        z: RAILWAY_STATION_POS.z,
        heading: 0,
        kind: 'station',
        label: 'Rockport Metro Hub',
      });
      for (const trap of this.world.speedTrapGates) {
        minimap.push({
          x: trap.x,
          z: trap.z,
          heading: 0,
          kind: 'speedtrap',
          label: trap.name,
        });
      }
      for (const dz of this.world.driftZones) {
        minimap.push({
          x: dz.x,
          z: dz.z,
          heading: 0,
          kind: 'driftzone',
          label: dz.name,
        });
      }
      for (const bj of this.world.billboardJumps) {
        if (!bj.smashed) {
          minimap.push({
            x: bj.x,
            z: bj.z,
            heading: bj.yaw,
            kind: 'billboard',
            label: bj.label,
          });
        }
      }
      for (const st of this.world.serviceStations) {
        minimap.push({
          x: st.x,
          z: st.z,
          heading: st.yaw,
          kind: 'gas',
          label: st.name,
        });
      }
      for (const tm of this.world.railway.getTrainMarkers()) {
        minimap.push({
          x: tm.x,
          z: tm.z,
          heading: tm.heading,
          kind: 'train',
          label: tm.label,
        });
      }
      for (const pd of FAIRHAVEN_POLICE_STATIONS) {
        minimap.push({
          x: pd.x,
          z: pd.z,
          heading: pd.yaw,
          kind: 'police_station',
          label: pd.shortName,
        });
      }
    }
    if (this.isFinalEscape) {
      minimap.push({ x: BROKEN_BRIDGE_POS.x, z: BROKEN_BRIDGE_POS.z, heading: 0, kind: 'bridge' });
    } else if (this.gpsTarget && !this.currentRace) {
      minimap.push({
        x: this.gpsTarget.x,
        z: this.gpsTarget.z,
        heading: 0,
        kind: 'gps',
        label: this.gpsTarget.label,
      });
    }

    let raceHud: ActiveRaceHud | null = null;
    if (this.currentRace || this.currentChallenge || this.isFinalEscape) {
      const ev = this.currentRace;
      const wp = ev ? ev.waypoints[this.raceWpIdx % ev.waypoints.length] : BROKEN_BRIDGE_POS;
      const distGoal = Math.round(Math.hypot(this.px - wp.x, this.pz - wp.z));
      const dragZone: ActiveRaceHud['dragShiftZone'] =
        this.pRpm > 7400 ? 'overrev' : this.pRpm >= 6200 ? 'perfect' : this.pRpm >= 5200 ? 'good' : 'low';

      let challengeObj = '';
      let challengeProg = '';
      if (this.currentChallenge) {
        const m = this.currentChallenge;
        challengeObj = m.description;
        if (m.objectiveType === 'evadeTime') {
          challengeProg = `${Math.floor(this.pursuitDuration)}s / ${m.targetValue}s`;
        } else if (m.objectiveType === 'bounty') {
          challengeProg = `${Math.floor(this.pursuitBounty).toLocaleString()} / ${m.targetValue.toLocaleString()} Bounty`;
        } else if (m.objectiveType === 'roadblocks') {
          challengeProg = `${this.roadblocksPassed} / ${m.targetValue} Roadblocks`;
        } else if (m.objectiveType === 'costToState') {
          challengeProg = `$${Math.floor(this.pursuitCost).toLocaleString()} / $${m.targetValue.toLocaleString()}`;
        } else if (m.objectiveType === 'bridgeEscape') {
          challengeProg = `${distGoal}m to Broken Bridge`;
        }
      }

      const dragLightStage: 0 | 1 | 2 | 3 =
        ev?.type !== 'drag'
          ? 3
          : this.standoffTimer > 2.4
            ? 0
            : this.standoffTimer > 1.3
              ? 1
              : this.standoffTimer > 0.2
                ? 2
                : 3;
      const totalEnduranceSteps = ev ? Math.max(1, ev.laps * ev.waypoints.length) : 1;
      const doneEnduranceSteps = ev ? (this.raceLap - 1) * ev.waypoints.length + this.raceWpIdx : 0;

      raceHud = {
        eventId: ev ? ev.id : this.currentChallenge ? this.currentChallenge.id : 'final_escape',
        eventName: ev ? ev.name : this.currentChallenge ? this.currentChallenge.title : 'Chapter 7: The Final Escape',
        type: ev ? ev.type : 'sprint',
        position: ev ? this.computePlayerRacePosition() : 1,
        totalRacers: ev ? ev.opponentsCount + 1 : 1,
        lap: this.raceLap,
        totalLaps: ev ? ev.laps : 1,
        checkpointIndex: this.raceWpIdx,
        totalCheckpoints: ev ? ev.waypoints.length : 1,
        elapsedSec: this.raceElapsed,
        timeRemainingSec: Math.max(0, this.raceTimeRemaining),
        speedtrapTotalMph: this.raceSpeedtrapTotal,
        bestSpeedtrapRivalMph: Math.max(0, ...this.aiRacers.map((a) => a.speedtrapTotal)),
        dragShiftZone: dragZone,
        dragShiftFeedback: this.dragShiftFeedback,
        dragLightStage,
        dragBlowoutRisk: ev?.type === 'drag' ? this.raceDragBlowoutRisk : 0,
        driftBankedScore: ev?.type === 'drift' ? this.raceDriftBanked : undefined,
        driftTargetScore: ev?.type === 'drift' ? (ev.targetDriftScore ?? 18000) : undefined,
        driftRivalScore:
          ev?.type === 'drift'
            ? Math.max(0, ...this.aiRacers.map((a) => Math.round(a.driftScore)))
            : undefined,
        driftWallResetFlash: ev?.type === 'drift' ? this.raceDriftWallResetFlash : 0,
        sectorIndex: ev?.type === 'timeTrial' ? this.raceSectorIndex : undefined,
        sectorTotal: ev?.type === 'timeTrial' ? (ev.sectorCount ?? 4) : undefined,
        sectorDeltaSec: ev?.type === 'timeTrial' ? this.raceSectorDeltaSec : undefined,
        targetGoldTimeSec: ev?.type === 'timeTrial' ? (ev.targetGoldTimeSec ?? 76) : undefined,
        duelGapM: ev?.type === 'duel' ? this.raceDuelGapM : undefined,
        enduranceProgressPct:
          ev?.type === 'endurance'
            ? Math.min(100, Math.round((doneEnduranceSteps / totalEnduranceSteps) * 100))
            : undefined,
        eliminatedCount: this.aiRacers.filter((a) => a.eliminated).length,
        isPrologueSabotage: !!ev?.isPrologueRazor,
        sabotageTriggered: this.sabotageTriggered,
        sabotageStage: this.sabotageStage,
        sabotageWarning: this.sabotageWarning,
        sabotageEngineTemp: this.sabotageTriggered
          ? Math.min(100, Math.round(45 + this.sabotageTimer * 12.5))
          : 0,
        isChallenge: !!this.currentChallenge,
        challengeObjectiveText: challengeObj,
        challengeProgressText: challengeProg,
        isFinalEscape: this.isFinalEscape,
        distanceToGoalM: distGoal,
        bossSeriesLeg: this.activeBossSeriesLeg,
        bossSeriesTotal: this.activeBossSeriesTotal,
        bossRivalRank: ev?.bossRank,
        bossRivalName: ev?.bossRank
          ? BLACKLIST_RIVALS.find((r) => r.rank === ev.bossRank)?.name
          : undefined,
        bountyTarget: ev?.type === 'bountyRun' ? (ev.targetBounty ?? 5000) : undefined,
        bountyCurrent: ev?.type === 'bountyRun' ? Math.round(this.pursuitBounty) : undefined,
        takedownsDone: ev?.type === 'takedown' ? this.copsDisabled : undefined,
        takedownsTarget: ev?.type === 'takedown' ? (ev.targetTakedowns ?? 2) : undefined,
        pursuitEventPhase:
          ev?.type === 'bountyRun' || ev?.type === 'takedown'
            ? this.racePursuitPhase
            : undefined,
        dispatchPrecinctName:
          ev?.type === 'bountyRun' || ev?.type === 'takedown'
            ? this.activeDispatchPrecinctName ||
              (ev.stationId ? getPoliceStationById(ev.stationId)?.name : undefined)
            : undefined,
        wrongWay: this.raceWrongWay,
        nearestGapM: this.raceNearestGapM,
        nearestRivalName: this.raceNearestRivalName,
        nearestRivalIsBoss: this.raceNearestRivalIsBoss,
        barrierDeflectFlash: this.raceBarrierDeflectFlash,
      };
    }

    const pursuitHud: ActivePursuitHud = {
      stage: this.pursuitStage,
      heatLevel: this.heatLevel,
      heatProgress: this.heatProgress,
      bounty: Math.round(this.pursuitBounty),
      costToState: Math.round(this.pursuitCost),
      durationSec: Math.floor(this.pursuitDuration),
      activeCops: this.policeUnits.filter((c) => !c.disabled).length,
      copsDisabled: this.copsDisabled,
      roadblocksPassed: this.roadblocksPassed,
      spikeStripsEvaded: this.spikeStripsEvaded,
      infractions: this.infractions,
      evadeProgress: this.evadeProgress,
      bustedProgress: this.bustedProgress,
      cooldownProgress: this.cooldownProgress,
      inHidingSpot: this.inHidingSpot,
      helicopterActive: this.heliActive,
      radioMessage: this.radioTimer > 0 ? this.radioMessage : '',
      tirePuncturedSec: this.pTirePunctureSec,
    };

    let minCopDist = Infinity;
    for (const cop of this.policeUnits) {
      if (!cop.disabled) {
        const d = Math.hypot(this.px - cop.x, this.pz - cop.z);
        if (d < minCopDist) minCopDist = d;
      }
    }
    if (this.pursuitStage === 'none' && !this.currentRace && !this.isFinalEscape) {
      for (const pc of this.patrolCops) {
        const d = Math.hypot(this.px - pc.x, this.pz - pc.z);
        if (d < minCopDist) minCopDist = d;
      }
    }
    const radarProximity =
      minCopDist < 150
        ? THREE.MathUtils.clamp(1 - (minCopDist - 12) / 138, 0.12, 1)
        : 0;

    const liveBiome = getBiomeAt(this.px, this.pz);
    const liveDistrict = getDistrictAt(this.px, this.pz);
    const nearestNode = getNearestRoadNode(this.px, this.pz, this.world.isBridgeOpen());
    const roadProjNow = projectOntoRoadNetwork(this.px, this.pz, this.world.isBridgeOpen());
    const liveStreetName = getStreetNameForEdge(roadProjNow.edgeId);

    let currentZoneLabel = this.customTrack ? this.customTrack.name : getBiomeDisplayName(liveBiome);
    if (!this.customTrack) {
      if (this.inBasement) {
        currentZoneLabel = 'Metro Underpass';
      } else if (this.activeShortcutId !== null) {
        currentZoneLabel = 'Metro Alley Shortcut';
      } else if (this.inTunnel) {
        currentZoneLabel = 'Rockport Tunnel Corridor';
      } else if (this.world.industrialEdgeIds.has(roadProjNow.edgeId) && roadProjNow.dist < roadProjNow.edgeHalfWidth + 14) {
        currentZoneLabel = 'Point Camden Freight Terminal';
      } else if (liveDistrict === 'downtown') {
        currentZoneLabel = this.py > 2.2 ? 'Downtown Rockport Overpass' : 'Downtown Rockport High-Rises';
      } else if (liveDistrict === 'camden') {
        currentZoneLabel = getBiomeDisplayName(liveBiome);
      } else {
        currentZoneLabel = getBiomeDisplayName(liveBiome);
      }
    }

    this.callbacks.onHudUpdate({
      speedMph: Math.round(Math.abs(this.pSpeed) * 2.237),
      speedKmh: Math.round(Math.abs(this.pSpeed) * 3.6),
      radarProximity,
      rpm: Math.round(this.pRpm),
      gear: this.pGear,
      shiftFlash: this.pShiftFlash,
      isShifting: this.pShiftTimer > 0,
      airflowIntensity: this.pAirflowIntensity,
      aeroForceKn: this.pAeroForceKn,
      nitrous: this.pNitrous,
      nitrousActive:
        this.keys.nitrous && this.pNitrous > 0.03 && this.keys.forward && !this.sabotageTriggered,
      speedbreaker: this.pSpeedbreaker,
      speedbreakerActive: this.keys.speedbreaker && this.pSpeedbreaker > 0.04 && Math.abs(this.pSpeed) > 6,
      drifting: (this.keys.handbrake && Math.abs(this.pSpeed) > 11) || (Math.abs(this.pDriftSlip) > 0.22 && Math.abs(this.pSpeed) > 12),
      driftScore: Math.round(this.pDriftScore),
      driftMultiplier: Math.round(this.pDriftMultiplier * 10) / 10,
      driftAngleDeg: Math.round(Math.abs(this.pDriftSlip) * (180 / Math.PI)),
      stuntChainTags: [...this.pStuntChainTags],
      stuntChainTimer: Math.round(this.pDriftComboTimer * 10) / 10,
      stuntChainMaxTimer: this.pStuntChainMaxTimer,
      wallCancelFlash: this.pWallCancelFlash,
      airTimeSec: Math.round(this.airTimeSec * 10) / 10,
      airDistanceM:
        this.airTimeSec > 0.08
          ? Math.round(Math.hypot(this.px - this.airStartX, this.pz - this.airStartZ))
          : 0,
      billboardsSmashedCount: this.pBillboardsSmashedCount,
      billboardsTotalCount: this.world.billboardJumps.length,
      nitrousCapacityBonusPct: Math.round((this.pNitrousCapMult - 1) * 100),
      stuntCallout: this.pStuntCallout,
      stuntCalloutPoints: this.pStuntCalloutPoints,
      totalStuntScore: this.pTotalStuntScore,
      activeDriftZoneLabel: this.activeDriftZoneLabel,
      activeDriftZoneScore: Math.round(this.activeDriftZoneScore),
      activeDriftZoneTarget: this.activeDriftZoneTarget,
      difficulty: this.difficulty,
      onShoulder: !this.customTrack && roadProjNow.dist > roadProjNow.edgeHalfWidth + 0.3,
      district: liveDistrict,
      districtName: this.customTrack ? 'Custom Track' : getBiomeDisplayName(liveBiome),
      currentZoneLabel,
      areaName: this.customTrack ? this.customTrack.sourceSummary : nearestNode.areaName,
      streetName: this.customTrack ? this.customTrack.name : liveStreetName,
      inTunnel: this.customTrack ? false : this.inTunnel,
      nearbySignal: this.customTrack ? null : this.nearbySignal,
      cameraMode: this.cameraMode,
      freeLookActive: this.freeLookLocked || this.freeLookBlend > 0.08,
      freeLookLocked: this.freeLookLocked,
      nearbyPrompt: this.customTrack ? null : this.findNearbyPrompt(),
      shelterState: this.customTrack ? null : this.currentShelterState,
      pursuit: pursuitHud,
      race: raceHud,
      minimap: this.customTrack
        ? minimap.filter((m) => m.kind === 'racer' || m.kind === 'checkpoint' || m.kind === 'gps')
        : minimap,
      playerX: this.px,
      playerZ: this.pz,
      playerHeading: this.pHeading,
      gpsTarget: this.gpsTarget,
      activeRoutePoints: this.cachedRoutePoints,
      bannerText: this.bannerTimer > 0 ? this.bannerText : null,
      bannerTone: this.bannerTone,
      nowPlaying: this.sound.getNowPlaying(),
      weather: this.getWeatherHudState(),
      timeScale: this.timeScale,
      cinematicCut:
        this.directorCut && this.directorCut.timer > 0
          ? ({
              active: true,
              kind: this.directorCut.kind,
              label: this.directorCut.label,
              subtitle: this.directorCut.subtitle,
              letterbox: this.directorCut.letterbox,
            } satisfies CinematicCutHud)
          : null,
      standoff:
        this.standoffTimer > 0 && this.standoffRival
          ? (() => {
              const prog = THREE.MathUtils.clamp(
                1 - this.standoffTimer / this.standoffDuration,
                0,
                1,
              );
              const shotIndex: 1 | 2 | 3 = prog < 0.36 ? 1 : prog < 0.74 ? 2 : 3;
              return {
                active: true,
                rivalRank: this.standoffRival.rank,
                rivalName: this.standoffRival.name,
                rivalAlias: this.standoffRival.alias,
                carLabel: this.standoffRival.carLabel,
                territory: this.standoffRival.territory,
                quote: this.standoffRival.quote,
                stakesLabel: this.standoffRival.stakesLabel,
                eventName: this.standoffRival.eventName,
                eventTypeLabel: this.standoffRival.eventTypeLabel,
                isBossShowdown: this.standoffRival.isBossShowdown,
                seriesLeg: this.standoffRival.seriesLeg,
                seriesTotal: this.standoffRival.seriesTotal,
                seriesRewardLabel: this.standoffRival.seriesRewardLabel,
                shotIndex,
                progress: prog,
                countdownText:
                  this.standoffTimer > 3.2
                    ? 'ENGINES LIVE'
                    : this.standoffTimer > 2.2
                      ? '3'
                      : this.standoffTimer > 1.2
                        ? '2'
                        : this.standoffTimer > 0.3
                          ? '1'
                          : 'GO!',
              } satisfies RivalStandoffHud;
            })()
          : null,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);
    }

    if (this.viewMode !== 'playing') {
      this.updatePoliceStrobeLights(false);
      this.nitroGlowLight.intensity = 0;
    }

    if (this.viewMode === 'playing') {
      if (this.directorCutCooldown > 0) {
        this.directorCutCooldown = Math.max(0, this.directorCutCooldown - rawDt);
      }
      if (this.directorCut) {
        this.directorCut.timer -= rawDt;
        if (this.directorCut.timer <= 0) {
          this.directorCut = null;
        }
      }

      if (this.hitstopSec > 0) {
        this.hitstopSec = Math.max(0, this.hitstopSec - rawDt);
      } else {
        const speedbreakerOn =
          this.keys.speedbreaker && this.pSpeedbreaker > 0.04 && Math.abs(this.pSpeed) > 6;
        const targetScale = this.directorCut
          ? this.directorCut.targetTimeScale
          : speedbreakerOn
            ? 0.30
            : 1.0;
        const dampSpeed = targetScale < this.timeScale ? 11.5 : 5.8;
        this.timeScale = THREE.MathUtils.clamp(
          THREE.MathUtils.damp(this.timeScale, targetScale, dampSpeed, rawDt),
          0.25,
          1.0,
        );
        const simDt = rawDt * this.timeScale;
        this.updatePlayerPhysics(rawDt, simDt);
        if (!this.customTrack) {
          this.updateTrafficSignals(simDt);
          this.updateAccidents(simDt);
          this.updateBreakableBarriers(simDt);
          this.updateChaosProps(simDt);
          this.updateTraffic(simDt);
          this.updatePatrolCops(simDt);
          this.updateRoamingRivals(simDt);
          this.updateFairhavenStuntZones(simDt);
          this.updateSheltersAndSafehouses(rawDt);
        }
        this.updateRace(simDt);
        this.updatePursuit(simDt);
        this.updatePoliceStrobeLights(true);
        this.updateParticles(simDt);
        this.updateAirflowStreaks(simDt, true);
        this.director.syncSeatedDriver(this.playerRig, true, this.pSteerVisual, rawDt, now * 0.001);
        this.director.updateGarageShutter(rawDt);
      }
    } else if (this.viewMode === 'promo') {
      // Live 3D Commercial Promo Rolling Shots across Rockport City!
      if (this.promoShotIndex < 4) {
        const cruiseSpeed = this.promoShotIndex === 1 ? 38 : this.promoShotIndex === 2 ? 26 : 32;
        const proj = projectOntoRoadNetwork(this.px, this.pz, false);
        const dirDot =
          Math.sin(this.pHeading) * proj.dirX + Math.cos(this.pHeading) * proj.dirZ;
        const tx = dirDot >= 0 ? proj.dirX : -proj.dirX;
        const tz = dirDot >= 0 ? proj.dirZ : -proj.dirZ;
        const targetHeading = Math.atan2(tx, tz);
        const hDiff = Math.atan2(
          Math.sin(targetHeading - this.pHeading),
          Math.cos(targetHeading - this.pHeading),
        );
        this.pHeading += hDiff * Math.min(1, rawDt * 3.8);
        this.px += Math.sin(this.pHeading) * cruiseSpeed * rawDt;
        this.pz += Math.cos(this.pHeading) * cruiseSpeed * rawDt;
        this.py = getRockportGroundHeight(this.px, this.pz);
        this.pSpeed = cruiseSpeed;
        for (const wObj of this.playerRig.wheels) {
          wObj.rotation.x += (cruiseSpeed / Math.max(0.3, this.playerRig.wheelRadius)) * rawDt;
        }
        this.playerRig.group.position.set(this.px, this.py, this.pz);
        this.playerRig.group.rotation.set(0, this.pHeading, this.promoShotIndex === 2 ? 0.04 : 0);
        this.playerRig.headlightBeams.visible = true;
        this.playerRig.headlightBeams.scale.set(1.05, 1.05, 1.0);
        this.playerRig.brakeLights.emissiveIntensity = 1.65;
        if (!this.customTrack) {
          this.updateTrafficSignals(rawDt);
          this.updateTraffic(rawDt);
        }
      } else {
        this.playerRig.group.position.set(this.studioStageX, this.studioStageY, this.studioStageZ);
        this.playerRig.group.rotation.set(0, this.pHeading, 0);
        this.playerRig.frontLeftWheel.rotation.y = 0.25;
        this.playerRig.frontRightWheel.rotation.y = 0.25;
        this.playerRig.headlightBeams.visible = true;
        this.playerRig.headlightBeams.scale.set(0.7, 0.7, 0.55);
      }
      this.updateParticles(rawDt);
      this.updateAirflowStreaks(rawDt, this.promoShotIndex < 4);
      this.director.syncSeatedDriver(this.playerRig, this.promoShotIndex < 4, 0, rawDt, now * 0.001);
    } else if (this.viewMode === 'prologue') {
      // Act 1 Street Meet: Live 3D Player walks up, swings M3 door open, gets in, grips wheel & revs V8!
      this.director.syncSeatedDriver(this.playerRig, false, 0, rawDt, now * 0.001);
      if (!this.customTrack) {
        this.updateTrafficSignals(rawDt);
        this.updateTraffic(rawDt);
      }
      this.updateParticles(rawDt);
      this.updateAirflowStreaks(rawDt, false);

      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.set(0, this.pHeading, 0);
      this.playerRig.headlightBeams.visible = true;
      this.playerRig.headlightBeams.scale.set(1.05, 1.05, 0.95);

      const walkup = this.director.updateAct1Walkup(
        this.playerRig,
        rawDt,
        this.cutsceneCamTarget,
        this.cutsceneCamLook,
      );

      this.prologueRevPulse = Math.max(0, this.prologueRevPulse - rawDt * 0.45);
      const revAmount = Math.max(walkup.revving ? 0.85 : 0, this.prologueRevPulse);
      const targetRpm = 1350 + revAmount * 5200 + Math.sin(this.prologueBeatClock * 3.0) * 120;
      this.pRpm = THREE.MathUtils.damp(this.pRpm, targetRpm, 7.5, rawDt);
      this.playerRig.group.rotation.z = Math.sin(this.prologueBeatClock * 16) * 0.011 * revAmount;
      this.playerRig.brakeLights.emissiveIntensity = revAmount > 0.35 ? 2.4 : 1.5;

      if (revAmount > 0.62 && Math.random() < 0.22) {
        const backX = this.px - Math.sin(this.pHeading) * 2.35;
        const backZ = this.pz - Math.cos(this.pHeading) * 2.35;
        this.emitParticles(backX, this.py + 0.42, backZ, 3, 0x38bdf8, 4.6, 0.36);
      }

      this.sound.updateContinuous({
        active: revAmount > 0.2,
        rpm: this.pRpm,
        gear: 1,
        airflow: 0,
        shifting: false,
        inTunnel: this.inTunnel,
        throttle: revAmount > 0.35,
        nitrous: false,
        drifting: false,
        sirenActive: false,
        isGtr: this.activeCar.specId === 'bmw_m3_gtr',
        speedbreaker: false,
        dt: rawDt,
      });
    } else if (this.viewMode === 'cutscene') {
      this.director.syncSeatedDriver(this.playerRig, false, 0, rawDt, now * 0.001);
      this.updateParticles(rawDt);
      const res = this.director.updateAct2Cutscene(
        rawDt,
        this.cutsceneCamTarget,
        this.cutsceneCamLook,
        {
          x: SAFEHOUSE_POS.x,
          z: SAFEHOUSE_POS.z,
          heading: getOutgoingHeadingFromNode('rw_safehouse'),
        },
      );
      this.cutsceneCamFov = res.fov;
      this.updateAirflowStreaks(rawDt, false);
      this.sound.updateContinuous({
        active: res.engineActive || res.sirensOn,
        rpm: res.rpm,
        gear: 2,
        airflow: 0,
        shifting: false,
        inTunnel: false,
        throttle: res.throttle,
        nitrous: res.nitrous,
        drifting: res.drifting,
        sirenActive: res.sirensOn,
        isGtr: this.director.act2Stage === 'pink_slip_handover',
        speedbreaker: false,
        dt: rawDt,
      });
    } else if (this.viewMode === 'showroom') {
      this.director.syncSeatedDriver(this.playerRig, false, 0, rawDt, now * 0.001);
      this.updateParticles(rawDt);
      this.updateAirflowStreaks(rawDt, false);
      this.cutsceneCamFov = 46;
      this.director.updateAct3Showroom(
        rawDt,
        now * 0.001,
        this.cutsceneCamTarget,
        this.cutsceneCamLook,
      );
      this.sound.updateContinuous({
        active: false,
        rpm: 1000,
        gear: 1,
        airflow: 0,
        shifting: false,
        inTunnel: false,
        throttle: false,
        nitrous: false,
        drifting: false,
        sirenActive: false,
        isGtr: false,
        speedbreaker: false,
        dt: rawDt,
      });
    } else if (this.viewMode === 'victoryShowcase') {
      // Phase 1 (0..1.2s): 0.3x Finish-Line Slow-Mo -> Phase 2 (1.2..2.35s): 45° Power-Slide Stop -> Phase 3 (2.35s+): Locked Hero Pose Commercial Orbit
      this.victoryClock += rawDt;
      const inSlowMoHero = this.victoryClock < 1.2;
      const inPowerSlide = this.victoryClock >= 1.2 && this.victoryClock < 2.35;
      const inHeroPose = this.victoryClock >= 2.35;

      const targetScale = inSlowMoHero ? 0.30 : inPowerSlide ? 0.86 : 1.0;
      this.victorySimScale = THREE.MathUtils.damp(this.victorySimScale, targetScale, 5.2, rawDt);
      const simDt = rawDt * this.victorySimScale;

      let pitchRad = 0;
      let rollRad = 0;
      let frontWheelSteer = 0;

      if (inSlowMoHero) {
        // Phase 1: Blasting cleanly past the finish banner in 0.3x time-dilation
        this.pSpeed = THREE.MathUtils.damp(this.pSpeed, this.victoryCruiseSpeed, 3.0, rawDt);
        const proj = projectOntoRoadNetwork(this.px, this.pz, false);
        const dirDot = Math.sin(this.pHeading) * proj.dirX + Math.cos(this.pHeading) * proj.dirZ;
        const tx = dirDot >= 0 ? proj.dirX : -proj.dirX;
        const tz = dirDot >= 0 ? proj.dirZ : -proj.dirZ;
        const targetHeading = Math.atan2(tx, tz);
        const hDiff = Math.atan2(
          Math.sin(targetHeading - this.pHeading),
          Math.cos(targetHeading - this.pHeading),
        );
        this.pHeading += hDiff * Math.min(1, simDt * 4.5);
        this.victoryPoseBaseHeading = this.pHeading;
        this.px += (proj.closestX - this.px) * Math.min(1, simDt * 1.6) + Math.sin(this.pHeading) * this.pSpeed * simDt;
        this.pz += (proj.closestZ - this.pz) * Math.min(1, simDt * 1.6) + Math.cos(this.pHeading) * this.pSpeed * simDt;
        frontWheelSteer = THREE.MathUtils.clamp(hDiff * 0.65, -0.32, 0.32);
        rollRad = THREE.MathUtils.clamp(-hDiff * 0.08, -0.04, 0.04);
      } else if (inPowerSlide) {
        // Phase 2: Dramatic angled 45° power-slide stop right past the finish arch!
        const slideP = THREE.MathUtils.clamp((this.victoryClock - 1.2) / 1.15, 0, 1);
        const easeOut = 1 - Math.pow(1 - slideP, 3);
        const travelSpeed = (1 - easeOut) * (this.victoryCruiseSpeed * 0.68);
        this.pSpeed = travelSpeed;

        const baseFwdX = Math.sin(this.victoryPoseBaseHeading);
        const baseFwdZ = Math.cos(this.victoryPoseBaseHeading);
        const proj = projectOntoRoadNetwork(this.px, this.pz, false);
        this.px += (proj.closestX - this.px) * Math.min(1, simDt * 2.2) + baseFwdX * travelSpeed * simDt;
        this.pz += (proj.closestZ - this.pz) * Math.min(1, simDt * 2.2) + baseFwdZ * travelSpeed * simDt;

        // Whip chassis smoothly into iconic 45° (0.7854 rad) three-quarter hero stance
        this.pHeading = this.victoryPoseBaseHeading + easeOut * 0.7854;
        // Counter-steer front wheels sharply toward the camera so alloy rims & calipers gleam
        frontWheelSteer = THREE.MathUtils.lerp(0.12, 0.44, easeOut);
        // Tactile brake nose-dive & lateral power-slide body roll
        pitchRad = Math.sin(slideP * Math.PI) * 0.038;
        rollRad = Math.sin(slideP * Math.PI) * -0.068;
      } else {
        // Phase 3: Stationary locked 45° Hero Stance with turned front wheels, idle rev pulse & blazing headlights
        this.pSpeed = 0;
        this.pHeading = this.victoryPoseBaseHeading + 0.7854;
        frontWheelSteer = 0.44;
        const idleT = this.victoryClock - 2.35;
        const revWave = Math.max(0, Math.sin(idleT * 2.35));
        const revPulse = revWave * revWave * revWave;
        pitchRad = -revPulse * 0.009;
        rollRad = Math.sin(this.victoryClock * 26) * 0.0028 + revPulse * 0.011;
      }

      this.py = getRockportGroundHeight(this.px, this.pz);

      for (const wObj of this.playerRig.wheels) {
        wObj.rotation.x += (this.pSpeed / Math.max(0.3, this.playerRig.wheelRadius)) * simDt;
      }
      this.playerRig.frontLeftWheel.rotation.y = frontWheelSteer;
      this.playerRig.frontRightWheel.rotation.y = frontWheelSteer;
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.order = 'YXZ';
      this.playerRig.group.rotation.set(pitchRad, this.pHeading, rollRad);

      // Headlights cutting vividly through Rockport street haze & wet-asphalt reflections
      this.playerRig.headlightBeams.visible = true;
      this.playerRig.headlightBeams.scale.set(1.22, 1.18, 1.24);

      // Glowing hot brake calipers & vivid brake lights during slow-mo, power-slide stop, and hero stance
      const rotorHeat = inHeroPose
        ? Math.max(0.45, 1.0 - (this.victoryClock - 2.35) * 0.14)
        : 1.0;
      this.playerRig.caliperMat.emissive.setHex(0xff5500);
      this.playerRig.caliperMat.emissiveIntensity = rotorHeat * (inPowerSlide ? 3.8 : 2.6);
      this.playerRig.brakeLights.emissiveIntensity = inPowerSlide ? 4.2 : inSlowMoHero ? 3.4 : 2.8;

      // Exhaust backfire flames during slow-mo & heavy rear tire smoke plumes during 45° power-slide
      this.victoryBackfireCooldown -= rawDt;
      this.victoryIdleSmokeCooldown -= rawDt;
      const fwdX = Math.sin(this.pHeading);
      const fwdZ = Math.cos(this.pHeading);
      const rightX = Math.cos(this.pHeading);
      const rightZ = -Math.sin(this.pHeading);
      const backX = this.px - fwdX * 2.25;
      const backZ = this.pz - fwdZ * 2.25;

      const idleRevBurst = inHeroPose && Math.sin((this.victoryClock - 2.35) * 2.35) > 0.86;
      for (const flame of this.playerRig.nitroFlames) {
        flame.visible = (inSlowMoHero && Math.sin(this.victoryClock * 26) > 0.1) || idleRevBurst;
        if (flame.visible) {
          flame.scale.set(inSlowMoHero ? 1.15 : 0.72, inSlowMoHero ? 1.15 : 0.72, inSlowMoHero ? 1.35 + Math.random() * 0.45 : 0.65 + Math.random() * 0.25);
        }
      }
      if (inSlowMoHero && this.victoryBackfireCooldown <= 0) {
        this.victoryBackfireCooldown = 0.24;
        this.emitParticles(backX, this.py + 0.42, backZ, 8, 0xf97316, 7.6, 0.46);
        this.emitParticles(backX, this.py + 0.36, backZ, 5, 0x38bdf8, 8.2, 0.35);
      }

      if (inPowerSlide && Math.random() < 0.88) {
        // Thick dramatic twin rear-wheel smoke clouds billowing around the 45° power-slide stop!
        for (const side of [-0.9, 0.9]) {
          const sx = this.px - fwdX * 1.48 + rightX * side;
          const sz = this.pz - fwdZ * 1.48 + rightZ * side;
          this.emitParticles(sx, this.py + 0.2, sz, 2, 0xe2e8f0, 2.8, 1.25);
        }
      } else if (inSlowMoHero && Math.random() < 0.55) {
        const side = Math.random() > 0.5 ? 0.85 : -0.85;
        const sx = this.px - fwdX * 1.45 + rightX * side;
        const sz = this.pz - fwdZ * 1.45 + rightZ * side;
        this.emitParticles(sx, this.py + 0.18, sz, 2, 0xdce4ee, 2.2, 0.95);
      } else if (inHeroPose && this.victoryIdleSmokeCooldown <= 0) {
        // Subtle atmospheric exhaust idle vapor pulse while posed
        this.victoryIdleSmokeCooldown = 0.28;
        this.emitParticles(backX, this.py + 0.28, backZ, 1, 0xcbd5e1, 1.2, 0.85);
      }

      if (!this.customTrack) {
        this.updateTrafficSignals(simDt);
        this.updateTraffic(simDt);
      }
      this.updateParticles(simDt);
      this.updateAirflowStreaks(simDt, inSlowMoHero);
      this.director.syncSeatedDriver(this.playerRig, !inHeroPose, frontWheelSteer, rawDt, now * 0.001);
      const idleRevRpm = inHeroPose
        ? 1250 + Math.pow(Math.max(0, Math.sin((this.victoryClock - 2.35) * 2.35)), 3) * 2100
        : inPowerSlide
          ? 4200
          : 6400;
      this.sound.updateContinuous({
        active: true,
        rpm: idleRevRpm,
        gear: inSlowMoHero ? 5 : inPowerSlide ? 2 : 1,
        airflow: Math.min(1, this.pSpeed / 40),
        shifting: false,
        inTunnel: false,
        throttle: inSlowMoHero || idleRevBurst,
        nitrous: inSlowMoHero,
        drifting: inPowerSlide,
        sirenActive: false,
        isGtr: this.activeCar.specId === 'bmw_m3_gtr',
        speedbreaker: inSlowMoHero,
        dt: rawDt,
      });
    } else if (this.viewMode === 'pinkSlipHandover') {
      // Pink-Slip Garage Handover Spotlight Cutscene: roll newly won rival car onto center turntable
      this.handoverClock += rawDt;
      const rollP = Math.min(1, this.handoverClock / 2.4);
      const easeOut = 1 - Math.pow(1 - rollP, 3);
      const prevRollP = Math.min(1, Math.max(0, this.handoverClock - rawDt) / 2.4);
      const prevEaseOut = 1 - Math.pow(1 - prevRollP, 3);
      const deltaDist = (easeOut - prevEaseOut) * 6.4;

      const fwdX = Math.sin(this.handoverBaseHeading);
      const fwdZ = Math.cos(this.handoverBaseHeading);
      const carZOffset = THREE.MathUtils.lerp(-6.4, 0, easeOut);
      const brakeDip = this.handoverClock > 2.0 && this.handoverClock < 2.75
        ? Math.sin(((this.handoverClock - 2.0) / 0.75) * Math.PI) * 0.022
        : 0;

      this.playerRig.group.position.set(
        this.handoverBaseX + fwdX * carZOffset,
        this.handoverBaseY,
        this.handoverBaseZ + fwdZ * carZOffset,
      );
      this.playerRig.group.rotation.set(brakeDip, this.handoverBaseHeading, 0);
      for (const wObj of this.playerRig.wheels) {
        wObj.rotation.x += deltaDist / Math.max(0.3, this.playerRig.wheelRadius);
      }
      const settledSteer = rollP >= 0.98 ? 0.24 : 0;
      this.playerRig.frontLeftWheel.rotation.y = THREE.MathUtils.damp(
        this.playerRig.frontLeftWheel.rotation.y,
        settledSteer,
        6,
        rawDt,
      );
      this.playerRig.frontRightWheel.rotation.y = THREE.MathUtils.damp(
        this.playerRig.frontRightWheel.rotation.y,
        settledSteer,
        6,
        rawDt,
      );
      this.playerRig.headlightBeams.visible = true;
      this.playerRig.headlightBeams.scale.set(0.85, 0.85, 0.75);
      this.playerRig.brakeLights.emissiveIntensity = this.handoverClock > 1.85 && this.handoverClock < 2.75 ? 3.2 : 1.2;

      this.director.syncSeatedDriver(this.playerRig, false, 0, rawDt, now * 0.001);
      this.updateParticles(rawDt);
      this.updateAirflowStreaks(rawDt, false);
      this.sound.updateContinuous({
        active: this.handoverClock < 2.6,
        rpm: this.handoverClock < 2.2 ? 2400 : 1100,
        gear: 1,
        airflow: 0,
        shifting: false,
        inTunnel: false,
        throttle: this.handoverClock < 1.9,
        nitrous: false,
        drifting: false,
        sirenActive: false,
        isGtr: false,
        speedbreaker: false,
        dt: rawDt,
      });
    } else {
      if (this.viewMode === 'garage') {
        this.director.positionRivalStance(this.playerRig, rawDt);
      }
      this.director.syncSeatedDriver(this.playerRig, false, 0, rawDt, now * 0.001);
      this.updateAirflowStreaks(rawDt, false);
      this.sound.updateContinuous({
        active: false,
        rpm: 1000,
        gear: 1,
        airflow: 0,
        shifting: false,
        inTunnel: false,
        throttle: false,
        nitrous: false,
        drifting: false,
        sirenActive: false,
        isGtr: false,
        speedbreaker: false,
        dt: rawDt,
      });
    }

    // Animate glowing street-racing chevron & side-street barriers, shimmering water, trains, steam vents & beacons
    this.chevronTexture.offset.x -= rawDt * 1.45;
    this.sideBarrierTexture.offset.x += rawDt * 1.15;
    this.world.waterTexture.offset.x = (this.world.waterTexture.offset.x + rawDt * 0.042) % 1;
    this.world.waterTexture.offset.y = (this.world.waterTexture.offset.y + rawDt * 0.028) % 1;
    if (!this.customTrack && this.viewMode !== 'paused') {
      const railDt = this.viewMode === 'playing' ? rawDt * this.timeScale : rawDt * 0.65;
      this.world.railway.update(railDt);
      this.world.updateSteamVents(railDt);
    }
    this.world.lighthouseBeam.rotation.y += rawDt * 0.72;
    for (const b of this.world.beacons) {
      b.mesh.rotation.y += rawDt * 0.65;
    }

    // Detect if player is driving inside an underground building basement, tunnel, industrial zone, or shortcut
    const roadProj = projectOntoRoadNetwork(this.px, this.pz, this.world.isBridgeOpen());
    this.inBasement =
      !this.customTrack &&
      this.world.basementEdgeIds.has(roadProj.edgeId) &&
      roadProj.dist < roadProj.edgeHalfWidth + 6;
    this.inTunnel =
      !this.customTrack &&
      (this.world.tunnelEdgeIds.has(roadProj.edgeId) || this.inBasement);

    const onShortcut =
      !this.customTrack &&
      this.viewMode === 'playing' &&
      this.world.shortcutEdgeIds.has(roadProj.edgeId) &&
      roadProj.dist < roadProj.edgeHalfWidth + 4;
    if (onShortcut) {
      if (this.activeShortcutId !== roadProj.edgeId) {
        this.activeShortcutId = roadProj.edgeId;
        const shortcutStreet = getStreetNameForEdge(roadProj.edgeId);
        this.showBanner(`SHORTCUT · ${shortcutStreet.toUpperCase()}`, 'amber', 2.0);
        this.callbacks.onShortcutDiscovered?.(roadProj.edgeId, shortcutStreet);
      }
    } else if (this.activeShortcutId !== null) {
      this.activeShortcutId = null;
    }

    const onIndustrial =
      !this.customTrack &&
      this.viewMode === 'playing' &&
      this.world.industrialEdgeIds.has(roadProj.edgeId) &&
      roadProj.dist < roadProj.edgeHalfWidth + 5;
    const onSpecialZone = (this.inBasement && this.viewMode === 'playing') || onIndustrial;
    if (onSpecialZone && !onShortcut) {
      if (this.activeZoneEdgeId !== roadProj.edgeId && this.bannerTimer <= 0.15) {
        this.activeZoneEdgeId = roadProj.edgeId;
        const zonePrefix = this.inBasement ? 'UNDERGROUND BASEMENT' : 'INDUSTRIAL ZONE';
        this.showBanner(
          `${zonePrefix} · ${getStreetNameForEdge(roadProj.edgeId).toUpperCase()}`,
          this.inBasement ? 'cyan' : 'amber',
          2.0,
        );
      }
    } else if (!onSpecialZone && this.activeZoneEdgeId !== null) {
      this.activeZoneEdgeId = null;
    }

    // Dynamic Day / Night / Rain Weather Cycle, Sky Uniforms, Lighting, Wet Roads & 3D Rain Streaks
    this.updateWeatherAndAtmosphere(rawDt);

    this.updateRouteGuideVisuals(rawDt);
    this.updateCamera(rawDt);

    // Cull outer 10km city world while inside the enclosed obsidian studio bay for instant, crisp showcase rendering
    const inStudio = this.isStudioShowcaseMode();
    this.world.root.visible = !inStudio && !this.customTrack;
    if (inStudio) {
      this.routeGuideMesh.visible = false;
      this.rainLines.visible = false;
      this.particleMesh.visible = false;
      this.airflowMesh.visible = false;
    } else {
      this.particleMesh.visible = true;
      this.airflowMesh.visible = true;
    }

    if (this.postFxEnabled && this.postFx) {
      const nitrousActive =
        this.viewMode === 'playing' &&
        this.keys.nitrous &&
        this.pNitrous > 0.02 &&
        this.keys.forward &&
        !this.sabotageTriggered;
      this.postFx.update({
        dt: rawDt,
        speedKmh: this.viewMode === 'playing' ? Math.abs(this.pSpeed) * 3.6 : 0,
        nitroActive: nitrousActive,
        nightFactor: Math.max(this.nightCityGlow, this.tunnelFactor * 0.7),
      });
      this.postFx.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Smooth ~31 Hz React HUD sync so GPS minimap locks 1-to-1 with 3D road turns in real time
    this.hudThrottle += rawDt;
    if (this.hudThrottle >= 0.032) {
      this.hudThrottle = 0;
      this.emitHudSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    if (import.meta.env.DEV) {
      const w = window as unknown as { __mw?: MostWantedEngine };
      if (w.__mw === this) delete w.__mw;
    }
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    const canvasEl = this.renderer.domElement;
    canvasEl.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    canvasEl.removeEventListener('pointermove', this.handleCanvasPointerMove);
    canvasEl.removeEventListener('pointerup', this.handleCanvasPointerUp);
    canvasEl.removeEventListener('pointercancel', this.handleCanvasPointerUp);
    canvasEl.removeEventListener('contextmenu', this.handleCanvasContextMenu);
    canvasEl.removeEventListener('wheel', this.handleCanvasWheel);
    this.director.dispose();
    this.clearPinkSlipHandover();
    this.clearRoamingRivals();
    this.airflowMesh.geometry.dispose();
    this.airflowMat.dispose();
    this.skidMesh.geometry.dispose();
    this.skidMat.dispose();
    for (const puff of this.tireSmokePuffs) {
      puff.mat.dispose();
    }
    this.tireSmokeTex?.dispose();
    this.rainLines.geometry.dispose();
    this.rainMat.dispose();
    this.postFx?.dispose();
    this.envMapTex?.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { CHALLENGE_SERIES };

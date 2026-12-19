import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PauseModal,
  PursuitSummaryModal,
  RaceSummaryModal,
  RewardMarkersModal,
  StarterCarPickerModal,
  StoryBeatModal,
} from './components/CareerOverlays';
import { Act2CutsceneOverlay } from './components/Act2CutsceneOverlay';
import { BlacklistDashboardModal } from './components/BlacklistDashboardModal';
import { BlacklistRevealOverlay } from './components/BlacklistRevealOverlay';
import { GameHud } from './components/GameHud';
import { LoadingScreen } from './components/LoadingScreen';
import { PinkSlipHandoverOverlay } from './components/PinkSlipHandoverOverlay';
import { PostRaceVictoryOverlay } from './components/PostRaceVictoryOverlay';
import { PromoTrailerOverlay } from './components/PromoTrailerOverlay';
import { RivalStandoffOverlay } from './components/RivalStandoffOverlay';
import { SafehouseModal, type SafehouseTab } from './components/SafehouseModal';
import { StoryIntroModal } from './components/StoryIntroModal';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import { getRivalIntel, getRivalMapPosition } from './game/blacklistIntel';
import {
  createOwnedCar,
  generateRewardMarkers,
  getActiveCar,
  getCurrentRival,
  getDifficultyConfig,
  getRivalProgress,
  loadCareer,
  normalizeCarVisuals,
  resetCareer,
  saveCareer,
} from './game/career';
import {
  BLACKLIST_RIVALS,
  DEFAULT_UPGRADES,
  FAIRHAVEN_SAFEHOUSES,
  getCarSpec,
  getCarUnlockBounty,
  RACE_EVENTS,
  SAFEHOUSE_POS,
  STORY_BEATS,
  UPGRADE_COSTS,
} from './game/data';
import { parseUploadedMapFile, type CustomMapTrack } from './game/customMapParser';
import { MostWantedEngine, type Act2CutsceneStage } from './game/engine';
import { getOutgoingHeadingFromNode } from './game/rockportGraph';
import type {
  ActiveBossSeries,
  BlacklistRival,
  CareerState,
  CarSpec,
  CarUpgrades,
  CarVisuals,
  ChallengeMission,
  DifficultyMode,
  GarageCameraAngle,
  GarageFeedbackCue,
  HudSnapshot,
  NowPlayingTrack,
  OpeningMissionProgress,
  OwnedCar,
  PostRaceRevealContext,
  PursuitEndResult,
  RaceEvent,
  RaceFinishResult,
  RewardMarkerOption,
  StoryChapterId,
  UpgradeCategory,
  WeatherMode,
} from './game/types';

type OverlayState =
  | { kind: 'loading' }
  | { kind: 'promo' }
  | { kind: 'title' }
  | { kind: 'storyIntro'; nextAction: 'career' | 'title' }
  | { kind: 'act2Cutscene' }
  | { kind: 'blacklistReveal'; starterCarName: string }
  | {
      kind: 'blacklist';
      returnTo: 'title' | 'playing';
      postRaceReveal?: PostRaceRevealContext | null;
    }
  | { kind: 'playing' }
  | { kind: 'pause' }
  | { kind: 'map' }
  | { kind: 'safehouse'; tab: SafehouseTab }
  | { kind: 'story'; chapter: StoryChapterId }
  | { kind: 'starterPick' }
  | { kind: 'rewards'; rival: BlacklistRival; markers: RewardMarkerOption[] }
  | {
      kind: 'victoryShowcase';
      result: RaceFinishResult;
      revealContext: PostRaceRevealContext;
      bossRewards?: { rival: BlacklistRival; markers: RewardMarkerOption[] };
      nextBossLeg?: {
        rivalName: string;
        rivalRank: number;
        nextLeg: number;
        totalLegs: number;
        nextEventName: string;
      };
      triggerMiaFinale?: boolean;
    }
  | {
      kind: 'pinkSlipHandover';
      rival: BlacklistRival;
      wonCar: OwnedCar;
      nextRank: number;
    }
  | { kind: 'raceResult'; result: RaceFinishResult }
  | { kind: 'pursuitResult'; result: PursuitEndResult };

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MostWantedEngine | null>(null);

  const [career, setCareer] = useState<CareerState>(() => loadCareer());
  const careerRef = useRef<CareerState>(career);
  careerRef.current = career;

  const [overlay, setOverlay] = useState<OverlayState>(() =>
    career.storyIntroSeen ? { kind: 'title' } : { kind: 'loading' },
  );
  const overlayRef = useRef<OverlayState>(overlay);
  overlayRef.current = overlay;

  const [weatherMode, setWeatherMode] = useState<WeatherMode>('auto');
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const mapModalOpenRef = useRef(false);
  mapModalOpenRef.current = mapModalOpen;

  const [customTrack, setCustomTrack] = useState<CustomMapTrack | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const customMapUrlRef = useRef<string | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [muted, setMuted] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlayingTrack | null>(null);
  const [playlist, setPlaylist] = useState<NowPlayingTrack[]>([]);
  const [openingMission, setOpeningMission] = useState<OpeningMissionProgress | null>(null);
  const [activeBossSeries, setActiveBossSeries] = useState<ActiveBossSeries | null>(null);
  const activeBossSeriesRef = useRef<ActiveBossSeries | null>(null);
  activeBossSeriesRef.current = activeBossSeries;
  const lastEventRef = useRef<RaceEvent | null>(null);
  const lastChallengeRef = useRef<ChallengeMission | null>(null);
  const preRaceSnapshotRef = useRef<{
    completedEventIds: string[];
    bounty: number;
    milestonesDone: number;
    qualifyingDone: number;
    canChallenge: boolean;
    targetRank: number;
  } | null>(null);

  const capturePreRaceSnapshot = useCallback(() => {
    const c = careerRef.current;
    const targetRank = c.currentTargetRank > 0 ? c.currentTargetRank : 1;
    const rival = BLACKLIST_RIVALS.find((r) => r.rank === targetRank);
    const prog = rival ? getRivalProgress(c, rival) : null;
    preRaceSnapshotRef.current = {
      completedEventIds: [...c.completedEventIds],
      bounty: c.bounty,
      milestonesDone: prog?.milestonesDone ?? 0,
      qualifyingDone: prog?.qualifyingDone ?? 0,
      canChallenge: prog?.canChallenge ?? false,
      targetRank,
    };
  }, []);

  const handleUploadMap = useCallback(async (file: File) => {
    setUploadError(null);
    try {
      const track = await parseUploadedMapFile(file);
      if (customMapUrlRef.current && customMapUrlRef.current !== track.imageUrl) {
        URL.revokeObjectURL(customMapUrlRef.current);
      }
      customMapUrlRef.current = track.imageUrl;
      setCustomTrack(track);
      engineRef.current?.loadCustomTrack(track);
      setMapModalOpen(true);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not read map file. Try PNG, JPG, GPX, KML, GeoJSON, or JSON.',
      );
      setMapModalOpen(true);
    }
  }, []);

  const handleUpdateCustomTrack = useCallback((track: CustomMapTrack) => {
    setUploadError(null);
    setCustomTrack(track);
    engineRef.current?.loadCustomTrack(track);
  }, []);

  const handleResetCustomMap = useCallback(() => {
    if (customMapUrlRef.current) {
      URL.revokeObjectURL(customMapUrlRef.current);
      customMapUrlRef.current = null;
    }
    setUploadError(null);
    setCustomTrack(null);
    engineRef.current?.loadCustomTrack(null);
  }, []);

  useEffect(() => {
    return () => {
      if (customMapUrlRef.current) {
        URL.revokeObjectURL(customMapUrlRef.current);
      }
    };
  }, []);

  const commitCareer = useCallback((updater: (prev: CareerState) => CareerState) => {
    setCareer((prev) => {
      const next = updater(prev);
      saveCareer(next);
      return next;
    });
  }, []);

  // Sync engine view mode whenever React overlay or floating Map HUD pop-up changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (mapModalOpen) {
      eng.setViewMode(
        overlay.kind === 'title' || overlay.kind === 'loading'
          ? 'title'
          : overlay.kind === 'storyIntro'
            ? 'prologue'
            : 'paused',
      );
      return;
    }
    if (overlay.kind === 'title' || overlay.kind === 'loading') {
      eng.setViewMode('title');
    } else if (overlay.kind === 'promo') {
      eng.setViewMode('promo');
    } else if (overlay.kind === 'storyIntro') {
      eng.setViewMode('prologue');
    } else if (overlay.kind === 'act2Cutscene') {
      eng.setViewMode('cutscene');
    } else if (overlay.kind === 'starterPick') {
      eng.setViewMode('showroom');
    } else if (overlay.kind === 'playing') {
      eng.setViewMode('playing');
    } else if (overlay.kind === 'victoryShowcase') {
      eng.setViewMode('victoryShowcase');
    } else if (overlay.kind === 'pinkSlipHandover') {
      eng.setViewMode('pinkSlipHandover');
    } else if (
      overlay.kind === 'safehouse' ||
      overlay.kind === 'blacklist' ||
      overlay.kind === 'blacklistReveal'
    ) {
      eng.setViewMode('garage');
    } else {
      eng.setViewMode('paused');
    }
  }, [overlay.kind, mapModalOpen]);

  // Evaluate Blacklist pursuit & stunt milestones whenever a pursuit, speed trap, drift zone, or jump completes
  const evaluateMilestones = useCallback(
    (
      c: CareerState,
      stats: {
        bountySingle?: number;
        pursuitDuration?: number;
        costToState?: number;
        copsRammed?: number;
        roadblocks?: number;
        infractions?: number;
        spikeStrips?: number;
        speedCamera?: number;
        driftZone?: number;
        stuntJump?: number;
        pursuitBreakers?: number;
      },
    ): { updatedIds: string[]; bonusBounty: number; newlyCompletedLabels: string[] } => {
      const currentTarget = c.currentTargetRank > 0 ? c.currentTargetRank : 1;
      const eligibleRivals = BLACKLIST_RIVALS.filter((r) => r.rank >= currentTarget);
      if (eligibleRivals.length === 0) {
        return { updatedIds: c.completedMilestoneIds, bonusBounty: 0, newlyCompletedLabels: [] };
      }
      const nextIds = [...c.completedMilestoneIds];
      let bonusBounty = 0;
      const newlyCompletedLabels: string[] = [];

      for (const rival of eligibleRivals) {
        for (const m of rival.milestones) {
          if (nextIds.includes(m.id)) continue;
          const val = stats[m.metric] ?? 0;
          if (val >= m.target) {
            nextIds.push(m.id);
            bonusBounty += m.bountyReward;
            newlyCompletedLabels.push(`${m.label} (+${m.bountyReward.toLocaleString()} BTY)`);
          }
        }
      }
      return { updatedIds: nextIds, bonusBounty, newlyCompletedLabels };
    },
    [],
  );

  // Mount Three.js engine once in isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialCar = getActiveCar(careerRef.current);
    const engine = new MostWantedEngine(mount, initialCar, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        // Track top recorded speed silently on Rap Sheet & Blacklist Milestones
        if (
          snapshot.speedMph > careerRef.current.rapSheet.topSpeedMph ||
          snapshot.speedKmh > careerRef.current.topSpeedKmh
        ) {
          setCareer((prev) => {
            if (
              snapshot.speedMph <= prev.rapSheet.topSpeedMph &&
              snapshot.speedKmh <= prev.topSpeedKmh
            ) {
              return prev;
            }
            const next = {
              ...prev,
              topSpeedKmh: Math.max(prev.topSpeedKmh, snapshot.speedKmh),
              rapSheet: {
                ...prev.rapSheet,
                topSpeedMph: Math.max(prev.rapSheet.topSpeedMph, snapshot.speedMph),
              },
            };
            saveCareer(next);
            return next;
          });
        }
      },
      onShortcutDiscovered: (edgeId, streetName) => {
        commitCareer((prev) => {
          if (prev.discoveredShortcuts.includes(edgeId)) return prev;
          engineRef.current?.showBanner(
            `NEW SHORTCUT DISCOVERED · ${streetName.toUpperCase()} (+850 REP)`,
            'cyan',
            2.8,
          );
          return {
            ...prev,
            rep: prev.rep + 850,
            discoveredShortcuts: [...prev.discoveredShortcuts, edgeId],
          };
        });
      },
      onRepEarned: (repDelta) => {
        if (repDelta <= 0) return;
        commitCareer((prev) => ({
          ...prev,
          rep: prev.rep + repDelta,
        }));
      },
      onSpeedCameraHit: (speedMph) => {
        commitCareer((prev) => {
          const mult = getDifficultyConfig(prev.difficulty).rewardMult;
          const ev = evaluateMilestones(prev, { speedCamera: speedMph });
          const speedRep = Math.round(speedMph * 4 * mult);
          const bonusBounty = Math.round(ev.bonusBounty * mult);
          return {
            ...prev,
            rep: prev.rep + speedRep,
            bounty: prev.bounty + bonusBounty,
            completedMilestoneIds: ev.updatedIds,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + bonusBounty,
            },
          };
        });
      },
      onSpeedTrapHit: (trap) => {
        commitCareer((prev) => {
          const mult = getDifficultyConfig(prev.difficulty).rewardMult;
          const ev = evaluateMilestones(prev, { speedCamera: trap.speedMph });
          const cashGain = Math.round(trap.cashReward * mult);
          const bountyGain = Math.round((trap.bountyReward + ev.bonusBounty) * mult);
          const repGain = Math.round((trap.beaten ? 1200 : 400) * mult);
          const prevCleared = prev.speedTrapsCleared ?? [];
          const nextCleared =
            trap.beaten && !prevCleared.includes(trap.id)
              ? [...prevCleared, trap.id]
              : prevCleared;
          if (ev.newlyCompletedLabels.length > 0) {
            engineRef.current?.showBanner(
              `MILESTONE CLEARED · ${ev.newlyCompletedLabels[0].toUpperCase()}`,
              'emerald',
              3.0,
            );
          }
          return {
            ...prev,
            cash: prev.cash + cashGain,
            bounty: prev.bounty + bountyGain,
            rep: prev.rep + repGain,
            speedTrapsCleared: nextCleared,
            completedMilestoneIds: ev.updatedIds,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + bountyGain,
            },
          };
        });
      },
      onDriftZoneCleared: (zone) => {
        commitCareer((prev) => {
          const mult = getDifficultyConfig(prev.difficulty).rewardMult;
          const ev = evaluateMilestones(prev, { driftZone: zone.score });
          const cashGain = Math.round(zone.cashReward * mult);
          const bountyGain = Math.round((zone.bountyReward + ev.bonusBounty) * mult);
          const repGain = Math.round(1500 * mult);
          const prevCleared = prev.driftZonesCleared ?? [];
          const nextCleared = prevCleared.includes(zone.id)
            ? prevCleared
            : [...prevCleared, zone.id];
          if (ev.newlyCompletedLabels.length > 0) {
            engineRef.current?.showBanner(
              `MILESTONE CLEARED · ${ev.newlyCompletedLabels[0].toUpperCase()}`,
              'emerald',
              3.0,
            );
          }
          return {
            ...prev,
            cash: prev.cash + cashGain,
            bounty: prev.bounty + bountyGain,
            rep: prev.rep + repGain,
            driftZonesCleared: nextCleared,
            bestDriftScore: Math.max(prev.bestDriftScore ?? 0, zone.score),
            completedMilestoneIds: ev.updatedIds,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + bountyGain,
            },
          };
        });
      },
      onStuntJumpLanded: (jumpDistM, points, _airTimeSec, cleanLanding) => {
        commitCareer((prev) => {
          const mult = getDifficultyConfig(prev.difficulty).rewardMult;
          const ev = evaluateMilestones(prev, { stuntJump: jumpDistM });
          const cleanMult = cleanLanding ? 1.5 : 1.0;
          const cashGain = Math.round(Math.max(400, jumpDistM * 35) * mult * cleanMult);
          const bountyGain = Math.round((Math.max(500, points) + ev.bonusBounty) * mult);
          const repGain = Math.round(Math.max(350, Math.round(jumpDistM * 18)) * mult * cleanMult);
          if (ev.newlyCompletedLabels.length > 0) {
            engineRef.current?.showBanner(
              `MILESTONE CLEARED · ${ev.newlyCompletedLabels[0].toUpperCase()}`,
              'emerald',
              3.0,
            );
          }
          return {
            ...prev,
            cash: prev.cash + cashGain,
            bounty: prev.bounty + bountyGain,
            rep: prev.rep + repGain,
            stuntJumpsCompleted: (prev.stuntJumpsCompleted ?? 0) + 1,
            completedMilestoneIds: ev.updatedIds,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + bountyGain,
            },
          };
        });
      },
      onStuntChainBanked: (chain) => {
        commitCareer((prev) => {
          const mult = getDifficultyConfig(prev.difficulty).rewardMult;
          const cashGain = Math.round(chain.cashReward * mult);
          const bountyGain = Math.round(chain.bountyReward * mult);
          const repGain = Math.round(chain.repReward * mult);
          return {
            ...prev,
            cash: prev.cash + cashGain,
            bounty: prev.bounty + bountyGain,
            rep: prev.rep + repGain,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + bountyGain,
            },
          };
        });
      },
      onBillboardSmashed: (bb) => {
        commitCareer((prev) => {
          const mult = getDifficultyConfig(prev.difficulty).rewardMult;
          const prevList = prev.billboardsSmashed ?? [];
          const isNew = !prevList.includes(bb.id);
          const nextList = isNew ? [...prevList, bb.id] : prevList;
          engineRef.current?.syncBillboardProgress(nextList);
          const prevTier = Math.floor(prevList.length / 5);
          const nextTier = Math.floor(nextList.length / 5);
          if (isNew && nextTier > prevTier) {
            engineRef.current?.showBanner(
              `BLACKLIST BILLBOARDS ${nextList.length}/25 · +10% N2O TANK CAPACITY UNLOCKED!`,
              'cyan',
              3.4,
            );
          }
          const ev = evaluateMilestones(prev, { stuntJump: 28 });
          const cashGain = Math.round(bb.cashReward * mult);
          const bountyGain = Math.round((bb.bountyReward + ev.bonusBounty) * mult);
          const repGain = Math.round(bb.repReward * mult);
          return {
            ...prev,
            cash: prev.cash + cashGain,
            bounty: prev.bounty + bountyGain,
            rep: prev.rep + repGain,
            billboardsSmashed: nextList,
            stuntJumpsCompleted: (prev.stuntJumpsCompleted ?? 0) + 1,
            completedMilestoneIds: ev.updatedIds,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + bountyGain,
            },
          };
        });
      },
      onInteractPrompt: (prompt) => {
        if (prompt.type === 'rival' && prompt.rivalRank) {
          const curTarget = careerRef.current.currentTargetRank;
          const alreadyBeaten = careerRef.current.defeatedRanks.includes(prompt.rivalRank);
          if (!alreadyBeaten && curTarget > 0 && prompt.rivalRank < curTarget) {
            engineRef.current?.showBanner(
              `BLACKLIST #${prompt.rivalRank} LOCKED — DEFEAT #${curTarget} FIRST!`,
              'red',
              2.8,
            );
            setOverlay({ kind: 'blacklist', returnTo: 'playing' });
            return;
          }
          const rival = BLACKLIST_RIVALS.find((r) => r.rank === prompt.rivalRank);
          if (rival) {
            const prog = getRivalProgress(careerRef.current, rival);
            if (!alreadyBeaten && !prog.canChallenge) {
              engineRef.current?.showBanner(
                `MEET #${rival.rank} ${rival.name.toUpperCase()}'S 3 PILLARS (WINS · MILESTONES · BOUNTY) TO CHALLENGE!`,
                'amber',
                3.2,
              );
              setOverlay({ kind: 'blacklist', returnTo: 'playing' });
              return;
            }
            const firstEv =
              RACE_EVENTS.find((e) => e.id === rival.bossEvents[0]) ??
              RACE_EVENTS.find((e) => e.bossRank === rival.rank);
            if (firstEv) {
              const series: ActiveBossSeries = {
                rivalRank: rival.rank,
                rivalName: rival.name,
                eventIds: rival.bossEvents,
                currentLegIndex: 0,
                wins: 0,
                totalLegs: rival.bossEvents.length,
              };
              setActiveBossSeries(series);
              activeBossSeriesRef.current = series;
              lastEventRef.current = firstEv;
              lastChallengeRef.current = null;
              engineRef.current?.startRaceEvent(firstEv, getActiveCar(careerRef.current), {
                leg: 1,
                total: series.totalLegs,
              });
              setOverlay({ kind: 'playing' });
            }
          }
          return;
        }
        if (prompt.id === 'safehouse') setOverlay({ kind: 'safehouse', tab: 'garage' });
        else if (prompt.id === 'dealership') setOverlay({ kind: 'safehouse', tab: 'dealership' });
        else if (prompt.id === 'performance') setOverlay({ kind: 'safehouse', tab: 'performance' });
        else if (prompt.id === 'bodyshop') setOverlay({ kind: 'safehouse', tab: 'body' });
      },
      onShelterAutoSave: (info) => {
        commitCareer((prev) => {
          const curUnlocked = prev.unlockedSafehouses ?? ['rosewood_garage', 'downtown_vault'];
          const unlocked =
            info.safehouseId && !curUnlocked.includes(info.safehouseId)
              ? [...curUnlocked, info.safehouseId]
              : curUnlocked;
          const ownedCars =
            info.kind === 'safehouse'
              ? prev.ownedCars.map((c) =>
                  c.instanceId === prev.activeCarId ? { ...c, heatLevel: 1 } : c,
                )
              : prev.ownedCars;
          return {
            ...prev,
            homeSafehouseId: info.safehouseId ?? prev.homeSafehouseId,
            unlockedSafehouses: unlocked,
            ownedCars,
            lastSavedPos: {
              x: info.x,
              z: info.z,
              heading: info.heading,
              districtName: info.districtName,
              shelterName: info.name,
              savedAt: Date.now(),
            },
            savedTimeOfDay: info.timeOfDay,
          };
        });
      },
      onOpenPause: () => {
        if (overlayRef.current.kind === 'playing') {
          setOverlay({ kind: 'pause' });
        }
      },
      onRaceFinish: (result) => {
        // Act 1 Finale: Sabotaged BMW M3 GTR stalls -> Launch live 3D Act 2 Cutscene
        if (result.isPrologueRazor) {
          commitCareer((prev) => ({
            ...prev,
            started: true,
            storyIntroSeen: true,
            cash: Math.max(25000, prev.cash),
            storyChapter: 'ch2_betrayal',
          }));
          engineRef.current?.startAct2Cutscene();
          setOverlay({ kind: 'act2Cutscene' });
          return;
        }

        // Handle Chapter 7 Final Escape Victory -> Epilogue!
        if (result.isFinalEscape && result.won) {
          commitCareer((prev) => ({
            ...prev,
            finalEscapeActive: false,
            finalEscapeDone: true,
            storyChapter: 'epilogue',
            cash: prev.cash + result.cashEarned,
            bounty: prev.bounty + result.bountyEarned,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + result.bountyEarned,
            },
          }));
          setOverlay({ kind: 'story', chapter: 'epilogue' });
          return;
        }

        // Build pre-race -> post-race reveal snapshot for animated Blacklist progress check-off
        const prevSnap = preRaceSnapshotRef.current;
        const beforeCareer = careerRef.current;
        const targetRankForReveal =
          prevSnap?.targetRank ??
          (beforeCareer.currentTargetRank > 0 ? beforeCareer.currentTargetRank : 1);
        const beforeRival = BLACKLIST_RIVALS.find((r) => r.rank === targetRankForReveal);
        const beforeProg = beforeRival ? getRivalProgress(beforeCareer, beforeRival) : null;

        // Update Career stats (scaled by active Fairhaven difficulty mode)
        const diffMult = getDifficultyConfig(careerRef.current.difficulty).rewardMult;
        const scaledCash = Math.round(result.cashEarned * diffMult);
        const scaledBounty = Math.round(result.bountyEarned * diffMult);
        const scaledResult: RaceFinishResult = {
          ...result,
          cashEarned: scaledCash,
          bountyEarned: scaledBounty,
        };

        const revealContext: PostRaceRevealContext = {
          result: scaledResult,
          previousCompletedEventIds: prevSnap?.completedEventIds ?? [...beforeCareer.completedEventIds],
          previousBounty: prevSnap?.bounty ?? beforeCareer.bounty,
          previousMilestonesDone: prevSnap?.milestonesDone ?? beforeProg?.milestonesDone ?? 0,
          previousQualifyingDone: prevSnap?.qualifyingDone ?? beforeProg?.qualifyingDone ?? 0,
          previousCanChallenge: prevSnap?.canChallenge ?? beforeProg?.canChallenge ?? false,
          targetRank: targetRankForReveal,
        };
        preRaceSnapshotRef.current = null;

        commitCareer((prev) => {
          const completedEventIds =
            result.won && !prev.completedEventIds.includes(result.eventId)
              ? [...prev.completedEventIds, result.eventId]
              : prev.completedEventIds;
          const completedChallengeIds =
            result.isChallenge &&
            result.won &&
            result.challengeId &&
            !prev.completedChallengeIds.includes(result.challengeId)
              ? [...prev.completedChallengeIds, result.challengeId]
              : prev.completedChallengeIds;

          const bossRep =
            result.isBossEvent && result.won && result.bossRank
              ? getRivalIntel(result.bossRank).winRepReward
              : 0;
          const raceRep = Math.round((bossRep > 0 ? bossRep : result.won ? 2400 : 450) * diffMult);

          return {
            ...prev,
            cash: prev.cash + scaledCash,
            bounty: prev.bounty + scaledBounty,
            rep: prev.rep + raceRep,
            completedEventIds,
            completedChallengeIds,
            rapSheet: {
              ...prev.rapSheet,
              racesEntered: prev.rapSheet.racesEntered + 1,
              racesWon: prev.rapSheet.racesWon + (result.won ? 1 : 0),
              totalBounty: prev.rapSheet.totalBounty + scaledBounty,
            },
          };
        });

        // Immediately engage 0.3x Finish-Line Slow-Mo + 3.5s Rolling Victory Orbit in 3D!
        engineRef.current?.startVictoryShowcase(result.won);

        // Multi-Race Blacklist Boss Showdown Series progression!
        if (result.isBossEvent && result.bossRank) {
          const rival = BLACKLIST_RIVALS.find((r) => r.rank === result.bossRank);
          const curSeries = activeBossSeriesRef.current;
          if (rival && result.won) {
            const eventIds =
              curSeries && curSeries.rivalRank === rival.rank
                ? curSeries.eventIds
                : rival.bossEvents;
            const currentIdx =
              curSeries && curSeries.rivalRank === rival.rank
                ? curSeries.currentLegIndex
                : Math.max(0, eventIds.indexOf(result.eventId));
            const nextIdx = currentIdx + 1;

            // Still more races left in this boss showdown series!
            if (nextIdx < eventIds.length) {
              const updatedSeries: ActiveBossSeries = {
                rivalRank: rival.rank,
                rivalName: rival.name,
                eventIds,
                currentLegIndex: nextIdx,
                wins: (curSeries?.wins ?? 0) + 1,
                totalLegs: eventIds.length,
              };
              setActiveBossSeries(updatedSeries);
              activeBossSeriesRef.current = updatedSeries;
              const nextEv = RACE_EVENTS.find((e) => e.id === eventIds[nextIdx]);
              setOverlay({
                kind: 'victoryShowcase',
                result: {
                  ...scaledResult,
                  seriesLeg: currentIdx + 1,
                  seriesTotal: eventIds.length,
                },
                revealContext,
                nextBossLeg: {
                  rivalName: rival.name,
                  rivalRank: rival.rank,
                  nextLeg: nextIdx + 1,
                  totalLegs: eventIds.length,
                  nextEventName: nextEv?.name ?? 'Next Showdown Leg',
                },
              });
              return;
            }

            // All legs in the Boss Showdown series conquered!
            setActiveBossSeries(null);
            activeBossSeriesRef.current = null;

            if (rival.rank === 1) {
              // Conquered Razor's 5-Race Grand Finale! Reclaim BMW M3 GTR -> Victory Orbit -> Chapter 6 Mia's Secret
              commitCareer((prev) => {
                const hasM3 = prev.ownedCars.some((c) => c.specId === 'bmw_m3_gtr');
                const m3 = hasM3
                  ? prev.ownedCars.find((c) => c.specId === 'bmw_m3_gtr')!
                  : createOwnedCar('bmw_m3_gtr', undefined, true);
                const ownedCars = hasM3 ? prev.ownedCars : [...prev.ownedCars, m3];
                const defeatedRanks = prev.defeatedRanks.includes(1)
                  ? prev.defeatedRanks
                  : [...prev.defeatedRanks, 1];
                return {
                  ...prev,
                  ownedCars,
                  activeCarId: m3.instanceId,
                  defeatedRanks,
                  currentTargetRank: 0,
                  finalEscapeActive: true,
                  storyChapter: 'ch6_mia',
                };
              });
              setOverlay({
                kind: 'victoryShowcase',
                result: scaledResult,
                revealContext,
                triggerMiaFinale: true,
              });
              return;
            }

            if (!careerRef.current.defeatedRanks.includes(rival.rank)) {
              const markers = generateRewardMarkers(rival);
              setOverlay({
                kind: 'victoryShowcase',
                result: scaledResult,
                revealContext,
                bossRewards: { rival, markers },
              });
              return;
            }
          }
        }

        setOverlay({
          kind: 'victoryShowcase',
          result: scaledResult,
          revealContext,
        });
      },
      onPursuitEnd: (rawResult) => {
        let finalResult = { ...rawResult };
        commitCareer((prev) => {
          const diffMult = getDifficultyConfig(prev.difficulty).rewardMult;
          const active = getActiveCar(prev);
          let cash = prev.cash;
          let passes = prev.getOutOfJailPasses;
          let usedPass = false;
          let strikeAdded = false;

          if (!rawResult.escaped) {
            if (passes > 0) {
              passes -= 1;
              usedPass = true;
            } else {
              cash = Math.max(0, cash - rawResult.finePaid);
              strikeAdded = true;
            }
          }

          const totalBreakers =
            (prev.rapSheet.pursuitBreakersUsed ?? 0) + (rawResult.breakersTriggered ?? 0);

          const evalM = rawResult.escaped
            ? evaluateMilestones(prev, {
                bountySingle: rawResult.bountyEarned,
                pursuitDuration: rawResult.durationSec,
                costToState: rawResult.costToState,
                copsRammed: rawResult.copsDisabled,
                roadblocks: rawResult.roadblocksPassed,
                infractions: rawResult.infractions,
                spikeStrips: rawResult.spikeStripsEvaded,
                pursuitBreakers: totalBreakers,
              })
            : { updatedIds: prev.completedMilestoneIds, bonusBounty: 0, newlyCompletedLabels: [] };

          const scaledPursuitBounty = Math.round(
            (rawResult.bountyEarned + evalM.bonusBounty) * diffMult,
          );

          finalResult = {
            ...rawResult,
            usedPass,
            strikeAdded,
            bountyEarned: scaledPursuitBounty,
            milestonesCompleted: evalM.newlyCompletedLabels,
          };

          const updatedCars = prev.ownedCars.map((c) => {
            if (c.instanceId !== active.instanceId) return c;
            const strikes = strikeAdded ? (c.impoundStrikes + 1) % 3 : c.impoundStrikes;
            const nextHeat = rawResult.escaped
              ? Math.min(6, Math.max(1, c.heatLevel + (rawResult.durationSec > 45 ? 1 : 0)))
              : 1;
            return { ...c, impoundStrikes: strikes, heatLevel: nextHeat };
          });

          return {
            ...prev,
            cash,
            bounty: prev.bounty + finalResult.bountyEarned,
            getOutOfJailPasses: passes,
            ownedCars: updatedCars,
            completedMilestoneIds: evalM.updatedIds,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + finalResult.bountyEarned,
              highestSingleBounty: Math.max(
                prev.rapSheet.highestSingleBounty,
                finalResult.bountyEarned,
              ),
              totalCostToState: prev.rapSheet.totalCostToState + rawResult.costToState,
              totalInfractions: prev.rapSheet.totalInfractions + rawResult.infractions,
              pursuitsEvaded: prev.rapSheet.pursuitsEvaded + (rawResult.escaped ? 1 : 0),
              timesBusted: prev.rapSheet.timesBusted + (rawResult.escaped ? 0 : 1),
              copsDisabled: prev.rapSheet.copsDisabled + rawResult.copsDisabled,
              roadblocksDodged: prev.rapSheet.roadblocksDodged + rawResult.roadblocksPassed,
              spikeStripsEvaded: prev.rapSheet.spikeStripsEvaded + rawResult.spikeStripsEvaded,
              pursuitBreakersUsed: totalBreakers,
              longestPursuitSec: Math.max(
                prev.rapSheet.longestPursuitSec,
                rawResult.durationSec,
              ),
            },
          };
        });

        setOverlay({ kind: 'pursuitResult', result: finalResult });
      },
    });

    engineRef.current = engine;
    engine.syncBillboardProgress(careerRef.current.billboardsSmashed ?? []);
    setNowPlaying(engine.getNowPlaying());
    setPlaylist(engine.getPlaylist());
    const unsubTrack = engine.sound.onTrackChange((track) => {
      setNowPlaying(track);
      setPlaylist(engine.getPlaylist());
    });
    const unlockAudio = () => {
      engine.sound.unlock();
      if (engine.sound.isRunning()) {
        window.removeEventListener('pointerdown', unlockAudio);
        window.removeEventListener('click', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      unsubTrack();
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitCareer, evaluateMilestones]);

  // Keep 3D active vehicle mesh synced whenever active car or overlay exits garage/lot/prologue/cutscene preview
  const activeCar = getActiveCar(career);
  useEffect(() => {
    if (
      overlay.kind !== 'safehouse' &&
      overlay.kind !== 'blacklist' &&
      overlay.kind !== 'storyIntro' &&
      overlay.kind !== 'starterPick' &&
      overlay.kind !== 'act2Cutscene' &&
      overlay.kind !== 'blacklistReveal' &&
      overlay.kind !== 'promo' &&
      overlay.kind !== 'victoryShowcase' &&
      overlay.kind !== 'pinkSlipHandover'
    ) {
      engineRef.current?.rebuildPlayerCar(activeCar);
    }
  }, [activeCar, overlay.kind]);

  // Keep in-world roaming Blacklist rivals synced with defeated progress
  useEffect(() => {
    engineRef.current?.setDefeatedBlacklistRanks(career.defeatedRanks, career.currentTargetRank);
  }, [career.defeatedRanks, career.currentTargetRank]);

  // Keep engine difficulty synced with career setting
  useEffect(() => {
    engineRef.current?.setDifficulty(career.difficulty ?? 'cruiser');
  }, [career.difficulty]);

  // Play crisp metallic unlock sound & alert the moment the current target rival hits 100% requirements
  const prevTargetUnlockStateRef = useRef<{ rank: number; unlocked: boolean }>({
    rank: career.currentTargetRank,
    unlocked: (() => {
      const r = getCurrentRival(career);
      return r ? getRivalProgress(career, r).canChallenge : false;
    })(),
  });
  useEffect(() => {
    const targetRival = getCurrentRival(career);
    if (!targetRival) {
      prevTargetUnlockStateRef.current = { rank: 0, unlocked: false };
      return;
    }
    const unlockedNow = getRivalProgress(career, targetRival).canChallenge;
    const prev = prevTargetUnlockStateRef.current;
    if (prev.rank === targetRival.rank && !prev.unlocked && unlockedNow) {
      engineRef.current?.playBossUnlock();
      engineRef.current?.showBanner(
        `DIRECT BOSS RACE UNLOCKED · CHALLENGE #${String(targetRival.rank).padStart(2, '0')} ${targetRival.name.toUpperCase()} ON THE BLACKLIST`,
        'emerald',
        4.2,
      );
    }
    prevTargetUnlockStateRef.current = { rank: targetRival.rank, unlocked: unlockedNow };
  }, [career]);

  const handleSetDifficulty = useCallback(
    (mode: DifficultyMode) => {
      engineRef.current?.setDifficulty(mode);
      commitCareer((prev) => ({
        ...prev,
        difficulty: mode,
      }));
    },
    [commitCareer],
  );

  // Track Opening Shakedown Mission objectives live while driving
  useEffect(() => {
    if (!hud || !openingMission?.active || overlay.kind !== 'playing' || hud.race || hud.pursuit.stage !== 'none') {
      return;
    }
    const speedHit = openingMission.speedRunDone || hud.speedKmh >= 150;
    const stuntHit = openingMission.stuntDone || hud.driftScore >= 350 || hud.totalStuntScore >= 350;
    const distToWp = Math.hypot(hud.playerX - openingMission.waypointX, hud.playerZ - openingMission.waypointZ);
    const wpHit = openingMission.waypointDone || distToWp < 48;

    if (
      speedHit === openingMission.speedRunDone &&
      stuntHit === openingMission.stuntDone &&
      wpHit === openingMission.waypointDone
    ) {
      return;
    }

    if (speedHit && !openingMission.speedRunDone) {
      engineRef.current?.sound.playChime('checkpoint');
      engineRef.current?.showBanner('SHAKEDOWN: 150 KM/H SPEED RUN CLEARED!', 'cyan', 2.2);
    } else if (stuntHit && !openingMission.stuntDone) {
      engineRef.current?.sound.playChime('checkpoint');
      engineRef.current?.showBanner('SHAKEDOWN: FIRST STREET DRIFT / STUNT CLEARED!', 'amber', 2.2);
    } else if (wpHit && !openingMission.waypointDone) {
      engineRef.current?.sound.playChime('checkpoint');
      engineRef.current?.setGpsTarget(null);
      engineRef.current?.showBanner(`WAYPOINT REACHED · ${openingMission.waypointLabel.toUpperCase()}!`, 'emerald', 2.4);
    }

    const allDone = speedHit && stuntHit && wpHit;
    if (allDone) {
      setOpeningMission({
        ...openingMission,
        speedRunDone: true,
        stuntDone: true,
        waypointDone: true,
        active: false,
      });
      commitCareer((prev) => ({
        ...prev,
        openingMissionDone: true,
        cash: prev.cash + 10000,
        rep: prev.rep + 2500,
      }));
      engineRef.current?.showBanner(
        `SHAKEDOWN COMPLETE · +$10,000 & +2,500 REP — WELCOME, ${careerRef.current.driverCallsign}!`,
        'emerald',
        3.6,
      );
    } else {
      setOpeningMission({
        ...openingMission,
        speedRunDone: speedHit,
        stuntDone: stuntHit,
        waypointDone: wpHit,
      });
    }
  }, [hud, openingMission, overlay.kind, commitCareer]);

  // Global keyboard shortcuts: M to mute audio, B for Blacklist 15 Dossier, Tab to toggle Fairhaven World Map
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat && engineRef.current) {
        setMuted(engineRef.current.sound.toggleMute());
      }
      if (
        e.code === 'KeyN' &&
        !e.repeat &&
        engineRef.current &&
        overlayRef.current.kind !== 'playing' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        engineRef.current.skipSoundtrackTrack();
      }
      if (e.code === 'KeyB' && !e.repeat && !mapModalOpenRef.current) {
        if (overlayRef.current.kind === 'playing') {
          e.preventDefault();
          setOverlay({ kind: 'blacklist', returnTo: 'playing' });
        } else if (overlayRef.current.kind === 'blacklist') {
          e.preventDefault();
          engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
          setOverlay({ kind: overlayRef.current.returnTo });
        }
      }
      if (e.code === 'Tab' && !e.repeat) {
        if (mapModalOpenRef.current) {
          e.preventDefault();
          setMapModalOpen(false);
        } else if (overlayRef.current.kind === 'playing' || overlayRef.current.kind === 'title') {
          e.preventDefault();
          setMapModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.sound.toggleMute());
  }, []);

  const handleSkipTrack = useCallback(() => {
    const next = engineRef.current?.skipSoundtrackTrack();
    if (next) setNowPlaying(next);
  }, []);

  const handleUploadSong = useCallback((file: File) => {
    const track = engineRef.current?.addCustomSong(file);
    if (track) setNowPlaying(track);
    if (engineRef.current) setPlaylist(engineRef.current.getPlaylist());
  }, []);

  const handleSelectTrack = useCallback((id: string) => {
    const track = engineRef.current?.selectSoundtrackTrack(id);
    if (track) setNowPlaying(track);
    if (engineRef.current) setPlaylist(engineRef.current.getPlaylist());
  }, []);

  const handleRemoveCustomSong = useCallback((id: string) => {
    const track = engineRef.current?.removeCustomSong(id);
    if (track) setNowPlaying(track);
    if (engineRef.current) setPlaylist(engineRef.current.getPlaylist());
  }, []);

  const handleOpenPrologue = useCallback((nextAction: 'career' | 'title') => {
    const eng = engineRef.current;
    eng?.sound.unlock();
    setWeatherMode('night');
    eng?.setWeatherMode('night');
    const m3Spec = getCarSpec('bmw_m3_gtr');
    eng?.previewVehicle(m3Spec, m3Spec.defaultVisuals, {
      engine: 4,
      transmission: 4,
      turbo: 4,
      suspension: 4,
      brakes: 4,
      tyres: 4,
      nitrous: 4,
    });
    const prologueEv = RACE_EVENTS.find((e) => e.id === 'prologue_razor');
    if (prologueEv && prologueEv.waypoints.length >= 2) {
      const s0 = prologueEv.waypoints[0];
      const s1 = prologueEv.waypoints[1];
      eng?.teleportTo(s0.x, s0.z, Math.atan2(s1.x - s0.x, s1.z - s0.z));
    }
    setOverlay({ kind: 'storyIntro', nextAction });
  }, []);

  const handleOpenStarterCarLot = useCallback(() => {
    engineRef.current?.startAct3Showroom();
    setOverlay({ kind: 'starterPick' });
  }, []);

  const handleStartCareer = useCallback(() => {
    engineRef.current?.sound.unlock();
    if (!career.prologueDone && !career.storyIntroSeen) {
      handleOpenPrologue('career');
    } else if (career.finalEscapeActive && !career.finalEscapeDone) {
      setOverlay({ kind: 'story', chapter: 'ch7_escape' });
    } else {
      if (!career.prologueDone || !career.started) {
        commitCareer((prev) => ({
          ...prev,
          started: true,
          prologueDone: true,
          storyIntroSeen: true,
          promoSeen: true,
          storyChapter: prev.storyChapter === 'ch1_arrival' ? 'ch4_climb' : prev.storyChapter,
        }));
      }
      setOverlay({ kind: 'playing' });
    }
  }, [
    career.prologueDone,
    career.storyIntroSeen,
    career.started,
    career.finalEscapeActive,
    career.finalEscapeDone,
    commitCareer,
    handleOpenPrologue,
  ]);

  const handlePrologueBeatChange = useCallback((beat: number) => {
    engineRef.current?.setPrologueBeat(beat);
  }, []);

  const handleStartPinkSlipRace = useCallback(
    (callsign: string) => {
      const eng = engineRef.current;
      eng?.sound.unlock();
      const existingM3 = careerRef.current.ownedCars.find((c) => c.specId === 'bmw_m3_gtr');
      const heroM3 = existingM3 ?? createOwnedCar('bmw_m3_gtr', undefined, true);
      commitCareer((prev) => ({
        ...prev,
        started: true,
        storyIntroSeen: true,
        driverCallsign: callsign,
        cash: prev.prologueDone ? prev.cash : 25000,
        ownedCars: existingM3 ? prev.ownedCars : [heroM3, ...prev.ownedCars],
        activeCarId: heroM3.instanceId,
      }));
      const prologueEv = RACE_EVENTS.find((e) => e.id === 'prologue_razor')!;
      lastEventRef.current = prologueEv;
      lastChallengeRef.current = null;
      eng?.startRaceEvent(prologueEv, heroM3);
      setOverlay({ kind: 'playing' });
    },
    [commitCareer],
  );

  const handleSkipPrologue = useCallback(
    (callsign?: string) => {
      const eng = engineRef.current;
      eng?.sound.unlock();
      eng?.endAct2Cutscene();
      eng?.endAct3Showroom();
      eng?.cancelCurrentActivity();
      const wasTitleReplay =
        overlayRef.current.kind === 'storyIntro' && overlayRef.current.nextAction === 'title';
      commitCareer((prev) => ({
        ...prev,
        started: true,
        storyIntroSeen: true,
        promoSeen: true,
        driverCallsign: callsign ?? prev.driverCallsign,
        cash: prev.prologueDone ? prev.cash : Math.max(25000, prev.cash),
      }));
      if (wasTitleReplay) {
        eng?.rebuildPlayerCar(getActiveCar(careerRef.current));
        setOverlay({ kind: 'title' });
      } else if (careerRef.current.prologueDone) {
        setOverlay({ kind: 'title' });
      } else {
        handleOpenStarterCarLot();
      }
    },
    [commitCareer, handleOpenStarterCarLot],
  );

  const handleAct2StageChange = useCallback((stage: Act2CutsceneStage) => {
    engineRef.current?.setAct2CutsceneStage(stage);
  }, []);

  const handleCompleteAct2Cutscene = useCallback(() => {
    engineRef.current?.endAct2Cutscene();
    handleOpenStarterCarLot();
  }, [handleOpenStarterCarLot]);

  const handleRollOutToTarget15 = useCallback((overrideCar?: ReturnType<typeof createOwnedCar>) => {
    const eng = engineRef.current;
    eng?.sound.unlock();
    const car = overrideCar ?? getActiveCar(careerRef.current);
    const pos = getRivalMapPosition(15);
    const intel = getRivalIntel(15);
    eng?.startSafehouseRollout(car, pos.x, pos.z, `#15 Sonny · ${intel.territoryLabel}`);
    setOverlay({ kind: 'playing' });
  }, []);

  const handleQuickStartFromShowroom = useCallback(() => {
    const spec = getCarSpec('golf_gti');
    const starter = createOwnedCar('golf_gti');
    commitCareer((prev) => ({
      ...prev,
      started: true,
      prologueDone: true,
      storyIntroSeen: true,
      storyChapter: 'ch4_climb',
      currentTargetRank: 15,
      cash: Math.max(3000, prev.cash - spec.price),
      ownedCars: [starter],
      activeCarId: starter.instanceId,
    }));
    handleRollOutToTarget15(starter);
  }, [commitCareer, handleRollOutToTarget15]);

  const handleEnterFreeRoam = useCallback(() => {
    engineRef.current?.sound.unlock();
    if (!career.prologueDone && !career.storyIntroSeen) {
      handleOpenStarterCarLot();
    } else {
      if (!career.prologueDone || !career.started) {
        commitCareer((prev) => ({
          ...prev,
          started: true,
          prologueDone: true,
          storyIntroSeen: true,
          promoSeen: true,
          storyChapter: prev.storyChapter === 'ch1_arrival' ? 'ch4_climb' : prev.storyChapter,
        }));
      }
      setOverlay({ kind: 'playing' });
    }
  }, [career.prologueDone, career.storyIntroSeen, career.started, commitCareer, handleOpenStarterCarLot]);

  const handleStoryContinue = useCallback(
    (chapter: StoryChapterId) => {
      engineRef.current?.sound.unlock();
      if (chapter === 'ch1_arrival') {
        handleStartPinkSlipRace(careerRef.current.driverCallsign);
      } else if (chapter === 'ch2_betrayal' || chapter === 'ch3_restart') {
        handleOpenStarterCarLot();
      } else if (chapter === 'ch4_climb') {
        const curSpec = getCarSpec(getActiveCar(careerRef.current).specId);
        setOverlay({ kind: 'blacklistReveal', starterCarName: `${curSpec.brand} ${curSpec.name}` });
      } else if (chapter === 'ch6_mia') {
        setOverlay({ kind: 'story', chapter: 'ch7_escape' });
      } else if (chapter === 'ch7_escape') {
        const m3 =
          careerRef.current.ownedCars.find((c) => c.specId === 'bmw_m3_gtr') ||
          createOwnedCar('bmw_m3_gtr', undefined, true);
        engineRef.current?.startFinalEscape(m3);
        setOverlay({ kind: 'playing' });
      } else {
        setOverlay({ kind: 'playing' });
      }
    },
    [handleOpenStarterCarLot, handleStartPinkSlipRace],
  );

  const handlePickStarterCar = useCallback(
    (specId: string) => {
      const spec = getCarSpec(specId);
      const starter = createOwnedCar(specId);
      commitCareer((prev) => ({
        ...prev,
        started: true,
        prologueDone: true,
        storyIntroSeen: true,
        storyChapter: 'ch4_climb',
        currentTargetRank: 15,
        cash: Math.max(3000, prev.cash - spec.price),
        ownedCars: [starter],
        activeCarId: starter.instanceId,
      }));
      engineRef.current?.rebuildPlayerCar(starter);
      engineRef.current?.teleportTo(
        SAFEHOUSE_POS.x,
        SAFEHOUSE_POS.z,
        getOutgoingHeadingFromNode('rw_safehouse'),
      );
      setOverlay({
        kind: 'blacklistReveal',
        starterCarName: `${spec.brand} ${spec.name}`,
      });
    },
    [commitCareer],
  );

  const handleClaimRewardMarkers = useCallback(
    (rival: BlacklistRival, picked: RewardMarkerOption[]) => {
      const nextRank = rival.rank - 1;
      const nextRival = BLACKLIST_RIVALS.find((r) => r.rank === nextRank);
      const prevActiveCar = getActiveCar(careerRef.current);
      const hasPinkSlip = picked.some((p) => p.type === 'pinkSlip');
      const claimedRivalCar: OwnedCar | null = hasPinkSlip
        ? (() => {
            const c = createOwnedCar(rival.carSpecId, rival.visuals, false);
            c.upgrades = {
              engine: 2,
              transmission: 2,
              turbo: 2,
              suspension: 2,
              brakes: 2,
              tyres: 2,
              nitrous: 2,
            };
            return c;
          })()
        : null;

      commitCareer((prev) => {
        let cash = prev.cash;
        let passes = prev.getOutOfJailPasses;
        let tokens = prev.uniquePerfTokens;
        let ownedCars = [...prev.ownedCars];

        if (claimedRivalCar) {
          ownedCars.push(claimedRivalCar);
        }

        for (const p of picked) {
          if (p.type === 'pinkSlip') {
            continue;
          } else if (p.type === 'cash' || p.type === 'uniqueVisual') {
            cash += p.cashAmount ?? 8500;
          } else if (p.type === 'uniquePerf') {
            tokens += 1;
          } else if (p.type === 'outOfJail') {
            passes += 1;
          } else if (p.type === 'impoundPass') {
            cash += p.cashAmount ?? 6000;
            ownedCars = ownedCars.map((c) =>
              c.instanceId === prev.activeCarId
                ? { ...c, impoundStrikes: 0, heatLevel: 1 }
                : c,
            );
          }
        }

        const defeatedRanks = prev.defeatedRanks.includes(rival.rank)
          ? prev.defeatedRanks
          : [...prev.defeatedRanks, rival.rank];

        // Unlock new Safehouses as player advances up Fairhaven's districts
        const unlockedSafehouses = [
          ...(prev.unlockedSafehouses ?? ['rosewood_garage', 'downtown_vault']),
        ];
        if (nextRank <= 13 && !unlockedSafehouses.includes('camden_docks')) {
          unlockedSafehouses.push('camden_docks');
        }
        if (nextRank <= 11 && !unlockedSafehouses.includes('coastal_overlook')) {
          unlockedSafehouses.push('coastal_overlook');
        }

        const homeSh =
          FAIRHAVEN_SAFEHOUSES.find((s) => s.id === prev.homeSafehouseId) ?? FAIRHAVEN_SAFEHOUSES[0];

        return {
          ...prev,
          cash,
          getOutOfJailPasses: passes,
          uniquePerfTokens: tokens,
          ownedCars,
          defeatedRanks,
          unlockedSafehouses,
          currentTargetRank: Math.max(1, nextRank),
          storyChapter: nextRank === 1 ? 'ch5_razor' : 'ch4_climb',
          lastSavedPos: {
            x: homeSh.roadX,
            z: homeSh.roadZ,
            heading: homeSh.heading,
            districtName: homeSh.districtName,
            shelterName: homeSh.name,
            savedAt: Date.now(),
          },
        };
      });

      engineRef.current?.showBanner(
        nextRival
          ? `BLACKLIST #${rival.rank} DEFEATED · #${nextRival.rank} ${nextRival.name.toUpperCase()} UNLOCKED · SAFEHOUSE AUTO-SAVED`
          : `BLACKLIST #${rival.rank} DEFEATED · SAFEHOUSE AUTO-SAVED`,
        'emerald',
        3.8,
      );

      // Pink-Slip Boss Win Garage Handover Spotlight Cutscene!
      if (claimedRivalCar) {
        const rivalSpec = getCarSpec(rival.carSpecId);
        const rivalVisuals = normalizeCarVisuals(rival.visuals, rival.carSpecId);
        engineRef.current?.startPinkSlipHandover(rivalSpec, rivalVisuals, prevActiveCar);
        setOverlay({
          kind: 'pinkSlipHandover',
          rival,
          wonCar: claimedRivalCar,
          nextRank: Math.max(1, nextRank),
        });
        return;
      }

      if (nextRank === 1) {
        setOverlay({ kind: 'story', chapter: 'ch5_razor' });
      } else {
        setOverlay({ kind: 'blacklist', returnTo: 'playing' });
      }
    },
    [commitCareer],
  );

  const handleSelectCar = useCallback(
    (instanceId: string) => {
      commitCareer((prev) => {
        if (!prev.ownedCars.some((c) => c.instanceId === instanceId)) return prev;
        return { ...prev, activeCarId: instanceId };
      });
    },
    [commitCareer],
  );

  const handleBuyCar = useCallback(
    (specId: string, freeTestUnlock = false) => {
      const spec = getCarSpec(specId);
      const reqBounty = getCarUnlockBounty(spec);
      commitCareer((prev) => {
        const existing = prev.ownedCars.find((c) => c.specId === specId);
        if (existing) {
          return { ...prev, activeCarId: existing.instanceId };
        }
        if (!freeTestUnlock) {
          const rankOrBountyMet =
            spec.unlockRank >= prev.currentTargetRank ||
            prev.currentTargetRank === 0 ||
            prev.bounty >= reqBounty;
          if (!rankOrBountyMet || prev.cash < spec.price) return prev;
        }
        const car = createOwnedCar(specId);
        return {
          ...prev,
          cash: freeTestUnlock ? prev.cash : prev.cash - spec.price,
          ownedCars: [...prev.ownedCars, car],
          activeCarId: car.instanceId,
        };
      });
    },
    [commitCareer],
  );

  const handleUpgradeCar = useCallback(
    (
      instanceId: string,
      category: UpgradeCategory,
      mode: 'cash' | 'token' | 'set',
      targetLevel?: number,
    ) => {
      commitCareer((prev) => {
        const target = prev.ownedCars.find((c) => c.instanceId === instanceId);
        if (!target) return prev;
        const level = target.upgrades[category];

        if (mode === 'set' && typeof targetLevel === 'number') {
          const clamped = Math.max(0, Math.min(level, targetLevel));
          return {
            ...prev,
            ownedCars: prev.ownedCars.map((c) =>
              c.instanceId === instanceId
                ? { ...c, upgrades: { ...c.upgrades, [category]: clamped } }
                : c,
            ),
          };
        }

        if (level >= 4) return prev;
        const cost = UPGRADE_COSTS[level + 1];
        const useToken = mode === 'token';
        if (useToken) {
          if (prev.uniquePerfTokens <= 0) return prev;
        } else if (prev.cash < cost) {
          return prev;
        }
        const nextLevel = useToken ? Math.min(4, level + 2) : level + 1;
        return {
          ...prev,
          cash: useToken ? prev.cash : prev.cash - cost,
          uniquePerfTokens: useToken ? prev.uniquePerfTokens - 1 : prev.uniquePerfTokens,
          ownedCars: prev.ownedCars.map((c) =>
            c.instanceId === instanceId
              ? { ...c, upgrades: { ...c.upgrades, [category]: nextLevel } }
              : c,
          ),
        };
      });
    },
    [commitCareer],
  );

  const handleUpdateVisuals = useCallback(
    (instanceId: string, patch: Partial<CarVisuals>) => {
      commitCareer((prev) => ({
        ...prev,
        ownedCars: prev.ownedCars.map((c) =>
          c.instanceId === instanceId
            ? { ...c, visuals: normalizeCarVisuals({ ...c.visuals, ...patch }, c.specId) }
            : c,
        ),
      }));
    },
    [commitCareer],
  );

  const handleResetCarBuild = useCallback(
    (instanceId: string) => {
      commitCareer((prev) => ({
        ...prev,
        ownedCars: prev.ownedCars.map((c) => {
          if (c.instanceId !== instanceId) return c;
          const spec = getCarSpec(c.specId);
          return {
            ...c,
            visuals: normalizeCarVisuals(spec.defaultVisuals, c.specId),
            upgrades: { ...DEFAULT_UPGRADES },
          };
        }),
      }));
    },
    [commitCareer],
  );

  const handlePreviewCar = useCallback(
    (spec: CarSpec, visuals: CarVisuals, upgrades?: CarUpgrades, cue?: GarageFeedbackCue) => {
      engineRef.current?.previewVehicle(spec, visuals, upgrades, cue);
    },
    [],
  );

  const handleSetGarageCamera = useCallback((angle: GarageCameraAngle) => {
    engineRef.current?.setGarageCameraAngle(angle);
  }, []);

  const handleSetGarageAutoRotate = useCallback((enabled: boolean) => {
    engineRef.current?.setGarageAutoRotate(enabled);
  }, []);

  const handleOrbitGarage = useCallback((deltaYaw: number, deltaPitch: number) => {
    engineRef.current?.orbitGarageBy(deltaYaw, deltaPitch);
  }, []);

  const handleStartBossSeries = useCallback(
    (rival: BlacklistRival) => {
      const firstEv =
        RACE_EVENTS.find((e) => e.id === rival.bossEvents[0]) ??
        RACE_EVENTS.find((e) => e.bossRank === rival.rank);
      if (!firstEv) return;
      capturePreRaceSnapshot();
      const series: ActiveBossSeries = {
        rivalRank: rival.rank,
        rivalName: rival.name,
        eventIds: rival.bossEvents,
        currentLegIndex: 0,
        wins: 0,
        totalLegs: rival.bossEvents.length,
      };
      setActiveBossSeries(series);
      activeBossSeriesRef.current = series;
      lastEventRef.current = firstEv;
      lastChallengeRef.current = null;
      engineRef.current?.startRaceEvent(firstEv, getActiveCar(careerRef.current), {
        leg: 1,
        total: series.totalLegs,
      });
      setOverlay({ kind: 'playing' });
    },
    [capturePreRaceSnapshot],
  );

  const handleLaunchNextBossLeg = useCallback(() => {
    const series = activeBossSeriesRef.current;
    if (!series) return;
    const nextEventId = series.eventIds[series.currentLegIndex];
    const nextEv = RACE_EVENTS.find((e) => e.id === nextEventId);
    if (!nextEv) return;
    capturePreRaceSnapshot();
    lastEventRef.current = nextEv;
    lastChallengeRef.current = null;
    engineRef.current?.startRaceEvent(nextEv, getActiveCar(careerRef.current), {
      leg: series.currentLegIndex + 1,
      total: series.totalLegs,
    });
    setOverlay({ kind: 'playing' });
  }, [capturePreRaceSnapshot]);

  const handleLaunchEvent = useCallback(
    (ev: RaceEvent) => {
      capturePreRaceSnapshot();
      if (ev.isBossEvent && ev.bossRank) {
        const rival = BLACKLIST_RIVALS.find((r) => r.rank === ev.bossRank);
        const curSeries = activeBossSeriesRef.current;
        if (rival && (!curSeries || curSeries.rivalRank !== rival.rank)) {
          handleStartBossSeries(rival);
          return;
        }
        if (curSeries) {
          lastEventRef.current = ev;
          lastChallengeRef.current = null;
          engineRef.current?.startRaceEvent(ev, getActiveCar(careerRef.current), {
            leg: curSeries.currentLegIndex + 1,
            total: curSeries.totalLegs,
          });
          setOverlay({ kind: 'playing' });
          return;
        }
      }
      setActiveBossSeries(null);
      activeBossSeriesRef.current = null;
      lastEventRef.current = ev;
      lastChallengeRef.current = null;
      engineRef.current?.startRaceEvent(ev, getActiveCar(careerRef.current));
      setOverlay({ kind: 'playing' });
    },
    [handleStartBossSeries, capturePreRaceSnapshot],
  );

  const handleChallengeRivalByRank = useCallback(
    (rank: number) => {
      const curTarget = careerRef.current.currentTargetRank;
      const alreadyBeaten = careerRef.current.defeatedRanks.includes(rank);
      if (!alreadyBeaten && curTarget > 0 && rank < curTarget) {
        engineRef.current?.showBanner(
          `BLACKLIST #${rank} LOCKED — DEFEAT #${curTarget} FIRST!`,
          'red',
          2.8,
        );
        setOverlay({ kind: 'blacklist', returnTo: 'playing' });
        return;
      }
      const rival = BLACKLIST_RIVALS.find((r) => r.rank === rank);
      if (!rival) return;
      const prog = getRivalProgress(careerRef.current, rival);
      if (!alreadyBeaten && !prog.canChallenge) {
        engineRef.current?.showBanner(
          `COMPLETE #${rival.rank} ${rival.name.toUpperCase()}'S 3 PILLARS TO UNLOCK BOSS SHOWDOWN!`,
          'amber',
          3.2,
        );
        setOverlay({ kind: 'blacklist', returnTo: 'playing' });
        return;
      }
      handleStartBossSeries(rival);
    },
    [handleStartBossSeries],
  );

  const handleLaunchChallenge = useCallback((ch: ChallengeMission) => {
    lastChallengeRef.current = ch;
    lastEventRef.current = null;
    engineRef.current?.startChallengeMission(ch);
    setOverlay({ kind: 'playing' });
  }, []);

  const handleStartPursuit = useCallback(() => {
    setOverlay({ kind: 'playing' });
    engineRef.current?.sound.unlock();
    engineRef.current?.dispatchPursuitFromStation(
      undefined,
      Math.max(1, getActiveCar(careerRef.current).heatLevel),
    );
  }, []);

  const handleResetCareer = useCallback(() => {
    const fresh = resetCareer();
    setCareer(fresh);
    setActiveBossSeries(null);
    activeBossSeriesRef.current = null;
    lastEventRef.current = null;
    lastChallengeRef.current = null;
    setOpeningMission(null);
    engineRef.current?.cancelCurrentActivity();
    engineRef.current?.syncBillboardProgress([]);
    engineRef.current?.resetStuntProgress();
    engineRef.current?.rebuildPlayerCar(getActiveCar(fresh));
    engineRef.current?.teleportTo(
      SAFEHOUSE_POS.x,
      SAFEHOUSE_POS.z,
      getOutgoingHeadingFromNode('rw_safehouse'),
    );
    setOverlay({ kind: 'title' });
  }, []);

  const handleSetWeatherMode = useCallback((mode: WeatherMode) => {
    setWeatherMode(mode);
    engineRef.current?.setWeatherMode(mode);
  }, []);

  const handleLoadingComplete = useCallback(() => {
    if (!careerRef.current.storyIntroSeen) {
      // Mark first-time intro as seen immediately so subsequent launches go straight to the Lobby Pod
      commitCareer((prev) => ({
        ...prev,
        storyIntroSeen: true,
        promoSeen: true,
      }));
      handleOpenPrologue('career');
    } else {
      setOverlay({ kind: 'title' });
    }
  }, [commitCareer, handleOpenPrologue]);

  const activeSpec = getCarSpec(activeCar.specId);
  const liveWeatherMode = hud?.weather?.mode ?? weatherMode;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B0C0E]">
      {/* Isolated WebGL Canvas Mount — React state updates never re-create the canvas */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {overlay.kind === 'loading' && (
        <LoadingScreen
          onComplete={handleLoadingComplete}
          onUnlockAudio={() => engineRef.current?.sound.unlock()}
        />
      )}

      {overlay.kind === 'promo' && (
        <PromoTrailerOverlay
          activeSpec={activeSpec}
          onChangeShot={(shotIndex) => {
            engineRef.current?.setPromoShot(shotIndex);
          }}
          onPlayNow={() => {
            commitCareer((prev) => ({ ...prev, promoSeen: true }));
            handleStartCareer();
          }}
          onSkip={() => {
            commitCareer((prev) => ({ ...prev, promoSeen: true }));
            setOverlay({ kind: 'title' });
          }}
        />
      )}

      {overlay.kind === 'title' && (
        <TitleScreen
          career={career}
          activeSpec={activeSpec}
          weatherMode={liveWeatherMode}
          difficulty={career.difficulty ?? 'cruiser'}
          onSetDifficulty={handleSetDifficulty}
          onSetWeatherMode={handleSetWeatherMode}
          onWatchPromo={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'promo' });
          }}
          onContinueCareer={handleStartCareer}
          onNewCareer={() => {
            handleResetCareer();
            setOpeningMission(null);
            commitCareer((prev) => ({
              ...prev,
              storyIntroSeen: true,
              promoSeen: true,
            }));
            setOverlay({ kind: 'title' });
          }}
          onFreeRoam={handleEnterFreeRoam}
          onOpenGarage={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'safehouse', tab: 'garage' });
          }}
          onOpenCarLot={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'safehouse', tab: 'dealership' });
          }}
          onOpenBlacklist={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'blacklist', returnTo: 'title' });
          }}
          onOpenStoryIntro={() => {
            handleOpenPrologue('title');
          }}
          onOpenChallenges={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'safehouse', tab: 'challenges' });
          }}
          onOpenMap={() => setMapModalOpen(true)}
          nowPlaying={nowPlaying ?? hud?.nowPlaying ?? null}
          playlist={playlist}
          muted={muted}
          onToggleMute={handleToggleMute}
          onSkipTrack={handleSkipTrack}
          onSelectTrack={handleSelectTrack}
          onRemoveCustomSong={handleRemoveCustomSong}
          onUploadSong={handleUploadSong}
          onUiHover={() => engineRef.current?.playUiTick()}
          onUiConfirm={() => engineRef.current?.playUiConfirm()}
        />
      )}

      {overlay.kind === 'storyIntro' && (
        <StoryIntroModal
          initialCallsign={career.driverCallsign}
          onBeatChange={handlePrologueBeatChange}
          onRevEngine={() => {
            engineRef.current?.sound.unlock();
            engineRef.current?.triggerPrologueRev();
          }}
          onStartPinkSlipRace={handleStartPinkSlipRace}
          onSkipPrologue={handleSkipPrologue}
        />
      )}

      {overlay.kind === 'act2Cutscene' && (
        <Act2CutsceneOverlay
          onStageChange={handleAct2StageChange}
          onComplete={handleCompleteAct2Cutscene}
          onSkipIntro={() => handleSkipPrologue()}
        />
      )}

      {overlay.kind === 'blacklistReveal' && (
        <BlacklistRevealOverlay
          starterCarName={overlay.starterCarName}
          onBassHit={(intensity) => {
            engineRef.current?.sound.unlock();
            engineRef.current?.sound.playBassImpact(intensity);
          }}
          onMetalSlam={() => {
            engineRef.current?.sound.unlock();
            engineRef.current?.sound.playMetalSlam();
          }}
          onPreviewRivalCar={(spec, visuals, rank) => {
            engineRef.current?.previewVehicle(spec, visuals);
            engineRef.current?.setRivalStancePreview(rank, visuals.paintColor, visuals.secondaryColor);
          }}
          onRollOut={() => handleRollOutToTarget15()}
          onEnterLobby={() => {
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            setOverlay({ kind: 'title' });
          }}
          onOpenFullBoard={() => setOverlay({ kind: 'blacklist', returnTo: 'title' })}
        />
      )}

      {overlay.kind === 'blacklist' && (
        <BlacklistDashboardModal
          career={career}
          postRaceReveal={overlay.postRaceReveal}
          onClose={() => {
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            setOverlay({ kind: overlay.returnTo });
          }}
          onChallengeRival={(rival) => {
            handleStartBossSeries(rival);
          }}
          onLaunchQualifyingRace={(ev) => {
            handleLaunchEvent(ev);
          }}
          onSetEventGps={(ev) => {
            const startWp = ev.waypoints[0];
            if (!startWp) return;
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            engineRef.current?.setGpsTarget({
              x: startWp.x,
              z: startWp.z,
              label: ev.name,
            });
            engineRef.current?.showBanner(
              `GPS WAYPOINT SET · ${ev.name.toUpperCase()}`,
              'cyan',
              2.6,
            );
            setOverlay({ kind: 'playing' });
            setMapModalOpen(true);
          }}
          onStartPursuit={() => {
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            handleStartPursuit();
          }}
          onTrackRivalGps={(rival, x, z, label) => {
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            engineRef.current?.setGpsTarget({ x, z, label: `#${rival.rank} ${rival.name} · ${label}` });
            engineRef.current?.showBanner(
              `TRACKING BLACKLIST #${rival.rank} ${rival.name.toUpperCase()} — ${label.toUpperCase()}`,
              'amber',
              2.8,
            );
            setOverlay({ kind: 'playing' });
          }}
          onPreviewRivalCar={(spec, visuals) => {
            engineRef.current?.previewVehicle(spec, visuals, undefined, 'carSwitch');
            engineRef.current?.setGarageCameraAngle('orbit');
            engineRef.current?.setGarageAutoRotate(true);
          }}
          onOrbitShowcase={(deltaYaw, deltaPitch) => {
            engineRef.current?.orbitGarageBy(deltaYaw, deltaPitch);
          }}
          onResetShowcaseOrbit={() => {
            engineRef.current?.setGarageCameraAngle('orbit');
            engineRef.current?.setGarageAutoRotate(true);
          }}
          onStartHeroPan={() => {
            engineRef.current?.startRivalHeroPan();
          }}
          onBossUnlockZoom={() => {
            engineRef.current?.triggerBossUnlockZoom();
          }}
          onClearReveal={() => {
            setOverlay((prev) =>
              prev.kind === 'blacklist' ? { ...prev, postRaceReveal: null } : prev,
            );
          }}
          onBossUnlockedSound={() => engineRef.current?.playBossUnlock()}
          onUiHover={() => engineRef.current?.playUiTick()}
          onUiConfirm={() => engineRef.current?.playUiConfirm()}
        />
      )}

      {overlay.kind === 'playing' && hud && hud.standoff?.active && (
        <RivalStandoffOverlay
          standoff={hud.standoff}
          onSkip={() => engineRef.current?.skipStandoff()}
        />
      )}

      {overlay.kind === 'playing' && hud && !hud.standoff?.active && (
        <GameHud
          hud={hud}
          career={career}
          muted={muted}
          customTrack={customTrack}
          onToggleMute={handleToggleMute}
          onSkipTrack={handleSkipTrack}
          onUploadSong={handleUploadSong}
          onCycleCamera={() => engineRef.current?.cycleCameraMode()}
          onSetCameraMode={(mode) => engineRef.current?.setCameraMode(mode)}
          onToggleFreeLook={() => engineRef.current?.toggleFreeLookLock()}
          onSetWeatherMode={handleSetWeatherMode}
          onOpenPause={() => setOverlay({ kind: 'pause' })}
          onOpenMap={() => setMapModalOpen(true)}
          onUploadMap={handleUploadMap}
          onOpenSafehouse={(tab) => setOverlay({ kind: 'safehouse', tab })}
          onOpenBlacklist={() => setOverlay({ kind: 'blacklist', returnTo: 'playing' })}
          onTriggerPursuit={handleStartPursuit}
          onInteractPrompt={(prompt) => {
            if (prompt.type === 'rival' && prompt.rivalRank) {
              handleChallengeRivalByRank(prompt.rivalRank);
              return;
            }
            if (prompt.id === 'safehouse') setOverlay({ kind: 'safehouse', tab: 'garage' });
            else if (prompt.id === 'dealership') setOverlay({ kind: 'safehouse', tab: 'dealership' });
            else if (prompt.id === 'performance') setOverlay({ kind: 'safehouse', tab: 'performance' });
            else if (prompt.id === 'bodyshop') setOverlay({ kind: 'safehouse', tab: 'body' });
          }}
          onCancelActivity={() => {
            engineRef.current?.cancelCurrentActivity();
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
          }}
          onSkipPrologue={() => handleSkipPrologue()}
          openingMission={openingMission}
          onDismissOpeningMission={() =>
            setOpeningMission((prev) => (prev ? { ...prev, active: false } : null))
          }
        />
      )}

      {mapModalOpen && (
        <WorldMapModal
          career={career}
          hud={hud}
          customTrack={customTrack}
          uploadError={uploadError}
          onUploadMap={handleUploadMap}
          onUpdateCustomTrack={handleUpdateCustomTrack}
          onResetCustomMap={handleResetCustomMap}
          onDriveCustomTrack={() => {
            engineRef.current?.sound.unlock();
            setMapModalOpen(false);
            setOverlay({ kind: 'playing' });
          }}
          closeLabel={overlay.kind === 'playing' ? 'Drive' : 'Close'}
          onClose={() => setMapModalOpen(false)}
          onLaunchEvent={(ev) => {
            setMapModalOpen(false);
            handleLaunchEvent(ev);
          }}
          onChallengeBoss={(rival) => {
            setMapModalOpen(false);
            handleStartBossSeries(rival);
          }}
          onTeleport={(x, z, label) => {
            engineRef.current?.teleportTo(x, z);
            engineRef.current?.showBanner(`ARRIVED IN ${label.toUpperCase()}`, 'amber', 2.2);
            setMapModalOpen(false);
            setOverlay({ kind: 'playing' });
          }}
          onSetGps={(x, z, label) => {
            engineRef.current?.setGpsTarget({ x, z, label });
            engineRef.current?.showBanner(`GPS SET: ${label.toUpperCase()}`, 'cyan', 2.2);
          }}
          onClearGps={() => {
            engineRef.current?.setGpsTarget(null);
          }}
          onOpenSafehouseTab={(tab) => {
            setMapModalOpen(false);
            setOverlay({ kind: 'safehouse', tab });
          }}
        />
      )}

      {overlay.kind === 'safehouse' && (
        <SafehouseModal
          career={career}
          initialTab={overlay.tab}
          onClose={() => {
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            if (!career.prologueDone) {
              setOverlay({ kind: 'title' });
            } else {
              setOverlay({ kind: 'playing' });
            }
          }}
          onSelectCar={handleSelectCar}
          onBuyCar={handleBuyCar}
          onUpgradeCar={handleUpgradeCar}
          onUpdateVisuals={handleUpdateVisuals}
          onResetCarBuild={handleResetCarBuild}
          onPreviewCar={handlePreviewCar}
          onSetGarageCamera={handleSetGarageCamera}
          onSetGarageAutoRotate={handleSetGarageAutoRotate}
          onOrbitGarage={handleOrbitGarage}
          onLaunchEvent={handleLaunchEvent}
          onLaunchChallenge={handleLaunchChallenge}
          onStartPursuit={handleStartPursuit}
          onLaunchFinalEscape={() => handleStoryContinue('ch7_escape')}
          onUiHover={() => engineRef.current?.playUiTick()}
          onUiConfirm={() => engineRef.current?.playUiConfirm()}
        />
      )}

      {overlay.kind === 'story' && (
        <StoryBeatModal
          beat={STORY_BEATS[overlay.chapter]}
          onContinue={() => handleStoryContinue(overlay.chapter)}
          onSkipToFreeRoam={
            overlay.chapter === 'ch1_arrival' ? () => handleSkipPrologue() : undefined
          }
          secondaryCta={
            overlay.chapter === 'ch4_climb'
              ? {
                  label: 'Open Safehouse Garage',
                  onClick: () => setOverlay({ kind: 'safehouse', tab: 'garage' }),
                }
              : undefined
          }
        />
      )}

      {overlay.kind === 'starterPick' && (
        <StarterCarPickerModal
          cash={career.cash}
          onPick={handlePickStarterCar}
          onPreviewSpec={(specId) => {
            engineRef.current?.selectAct3Starter(specId);
          }}
          onIgnitionRev={(specId) => {
            engineRef.current?.sound.unlock();
            engineRef.current?.startAct3StarterBoarding(specId);
          }}
          onSkipIntro={handleQuickStartFromShowroom}
        />
      )}

      {overlay.kind === 'victoryShowcase' && (
        <PostRaceVictoryOverlay
          result={overlay.result}
          playerCarLabel={(() => {
            const c = getActiveCar(career);
            const s = getCarSpec(c.specId);
            return `${s.brand} ${s.name}`;
          })()}
          primaryCtaLabel={
            overlay.triggerMiaFinale
              ? 'Reclaim BMW M3 GTR'
              : overlay.bossRewards
                ? 'Claim 2 Pink-Slip Markers'
                : overlay.nextBossLeg
                  ? `Next Boss Leg (${overlay.nextBossLeg.nextLeg}/${overlay.nextBossLeg.totalLegs})`
                  : 'Blacklist Progress Reveal'
          }
          secondaryNote={
            overlay.bossRewards
              ? `BOSS DEFEATED · SELECT 2 REWARD MARKERS FOR #${String(overlay.bossRewards.rival.rank).padStart(2, '0')} ${overlay.bossRewards.rival.name.toUpperCase()}`
              : overlay.nextBossLeg
                ? `NEXT SHOWDOWN LEG: ${overlay.nextBossLeg.nextEventName.toUpperCase()}`
                : `TRANSITIONING TO BLACKLIST #${String(overlay.revealContext.targetRank).padStart(2, '0')} SHOWCASE`
          }
          onContinue={() => {
            engineRef.current?.playUiConfirm();
            if (overlay.triggerMiaFinale) {
              setOverlay({ kind: 'story', chapter: 'ch6_mia' });
              return;
            }
            if (overlay.bossRewards) {
              setOverlay({
                kind: 'rewards',
                rival: overlay.bossRewards.rival,
                markers: overlay.bossRewards.markers,
              });
              return;
            }
            if (overlay.nextBossLeg) {
              handleLaunchNextBossLeg();
              return;
            }
            setOverlay({
              kind: 'blacklist',
              returnTo: 'playing',
              postRaceReveal: overlay.revealContext,
            });
          }}
          onRetry={
            lastEventRef.current
              ? () => handleLaunchEvent(lastEventRef.current!)
              : lastChallengeRef.current
                ? () => handleLaunchChallenge(lastChallengeRef.current!)
                : undefined
          }
          onFreeRoam={() => {
            setActiveBossSeries(null);
            activeBossSeriesRef.current = null;
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            setOverlay({ kind: 'playing' });
          }}
        />
      )}

      {overlay.kind === 'pinkSlipHandover' && (
        <PinkSlipHandoverOverlay
          rival={overlay.rival}
          wonCar={overlay.wonCar}
          fleetCount={career.ownedCars.length}
          nextRivalLabel={(() => {
            const nr = BLACKLIST_RIVALS.find((r) => r.rank === overlay.nextRank);
            return nr
              ? `Next Target · #${String(nr.rank).padStart(2, '0')} ${nr.name}`
              : 'Open Blacklist 15';
          })()}
          onDriveWonCar={() => {
            engineRef.current?.playUiConfirm();
            engineRef.current?.clearPinkSlipHandover();
            commitCareer((prev) => ({
              ...prev,
              activeCarId: overlay.wonCar.instanceId,
            }));
            engineRef.current?.rebuildPlayerCar(overlay.wonCar);
            setOverlay({ kind: 'playing' });
          }}
          onOpenNextBlacklist={() => {
            engineRef.current?.playUiConfirm();
            engineRef.current?.clearPinkSlipHandover();
            if (overlay.nextRank === 1) {
              setOverlay({ kind: 'story', chapter: 'ch5_razor' });
            } else {
              setOverlay({ kind: 'blacklist', returnTo: 'playing' });
            }
          }}
        />
      )}

      {overlay.kind === 'rewards' && (
        <RewardMarkersModal
          rival={overlay.rival}
          markers={overlay.markers}
          onConfirmPicks={(picked) => handleClaimRewardMarkers(overlay.rival, picked)}
        />
      )}

      {overlay.kind === 'raceResult' && (
        <RaceSummaryModal
          result={overlay.result}
          bossSeriesNext={(() => {
            if (
              !activeBossSeries ||
              !overlay.result.won ||
              !overlay.result.isBossEvent ||
              overlay.result.bossRank !== activeBossSeries.rivalRank
            ) {
              return undefined;
            }
            const nextEv = RACE_EVENTS.find(
              (e) => e.id === activeBossSeries.eventIds[activeBossSeries.currentLegIndex],
            );
            if (!nextEv) return undefined;
            return {
              rivalName: activeBossSeries.rivalName,
              rivalRank: activeBossSeries.rivalRank,
              nextLeg: activeBossSeries.currentLegIndex + 1,
              totalLegs: activeBossSeries.totalLegs,
              nextEventName: nextEv.name,
              nextEventType: nextEv.type,
              onLaunchNextLeg: handleLaunchNextBossLeg,
            };
          })()}
          onContinue={() => {
            setActiveBossSeries(null);
            activeBossSeriesRef.current = null;
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            setOverlay({ kind: 'playing' });
          }}
          onRetry={
            lastEventRef.current
              ? () => handleLaunchEvent(lastEventRef.current!)
              : lastChallengeRef.current
                ? () => handleLaunchChallenge(lastChallengeRef.current!)
                : undefined
          }
          onOpenSafehouse={() => {
            setActiveBossSeries(null);
            activeBossSeriesRef.current = null;
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            setOverlay({ kind: 'blacklist', returnTo: 'playing' });
          }}
        />
      )}

      {overlay.kind === 'pursuitResult' && (
        <PursuitSummaryModal
          result={overlay.result}
          onContinue={() => setOverlay({ kind: 'playing' })}
          onOpenSafehouse={() => setOverlay({ kind: 'safehouse', tab: 'blacklist' })}
        />
      )}

      {overlay.kind === 'pause' && (
        <PauseModal
          muted={muted}
          difficulty={career.difficulty ?? 'cruiser'}
          nowPlaying={nowPlaying ?? hud?.nowPlaying ?? null}
          playlist={playlist}
          onSetDifficulty={handleSetDifficulty}
          onResume={() => setOverlay({ kind: 'playing' })}
          onToggleMute={handleToggleMute}
          onSkipTrack={handleSkipTrack}
          onSelectTrack={handleSelectTrack}
          onRemoveCustomSong={handleRemoveCustomSong}
          onUploadSong={handleUploadSong}
          onOpenSafehouse={() => setOverlay({ kind: 'safehouse', tab: 'blacklist' })}
          onReturnTitle={() => {
            engineRef.current?.cancelCurrentActivity();
            setOverlay({ kind: 'title' });
          }}
          onResetCareer={handleResetCareer}
        />
      )}
    </div>
  );
}

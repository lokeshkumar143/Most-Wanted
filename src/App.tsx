import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PauseModal,
  PursuitSummaryModal,
  RaceSummaryModal,
  RewardMarkersModal,
  StarterCarPickerModal,
  StoryBeatModal,
} from './components/CareerOverlays';
import { BlacklistDashboardModal } from './components/BlacklistDashboardModal';
import { GameHud } from './components/GameHud';
import { LoadingScreen } from './components/LoadingScreen';
import { RivalStandoffOverlay } from './components/RivalStandoffOverlay';
import { SafehouseModal, type SafehouseTab } from './components/SafehouseModal';
import { StoryIntroModal } from './components/StoryIntroModal';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import { getRivalIntel } from './game/blacklistIntel';
import {
  createOwnedCar,
  generateRewardMarkers,
  getActiveCar,
  getCurrentRival,
  loadCareer,
  normalizeCarVisuals,
  resetCareer,
  saveCareer,
} from './game/career';
import {
  BLACKLIST_RIVALS,
  DEFAULT_UPGRADES,
  getCarSpec,
  getCarUnlockBounty,
  RACE_EVENTS,
  SAFEHOUSE_POS,
  STORY_BEATS,
  UPGRADE_COSTS,
} from './game/data';
import { parseUploadedMapFile, type CustomMapTrack } from './game/customMapParser';
import { MostWantedEngine } from './game/engine';
import { getOutgoingHeadingFromNode } from './game/rockportGraph';
import type {
  BlacklistRival,
  CareerState,
  CarSpec,
  CarUpgrades,
  CarVisuals,
  ChallengeMission,
  GarageCameraAngle,
  GarageFeedbackCue,
  HudSnapshot,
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
  | { kind: 'title' }
  | { kind: 'storyIntro'; nextAction: 'career' | 'title' }
  | { kind: 'blacklist'; returnTo: 'title' | 'playing' }
  | { kind: 'playing' }
  | { kind: 'pause' }
  | { kind: 'map' }
  | { kind: 'safehouse'; tab: SafehouseTab }
  | { kind: 'story'; chapter: StoryChapterId }
  | { kind: 'starterPick' }
  | { kind: 'rewards'; rival: BlacklistRival; markers: RewardMarkerOption[] }
  | { kind: 'raceResult'; result: RaceFinishResult }
  | { kind: 'pursuitResult'; result: PursuitEndResult };

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MostWantedEngine | null>(null);

  const [career, setCareer] = useState<CareerState>(() => loadCareer());
  const careerRef = useRef<CareerState>(career);
  careerRef.current = career;

  const [overlay, setOverlay] = useState<OverlayState>({ kind: 'loading' });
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
  const lastEventRef = useRef<RaceEvent | null>(null);
  const lastChallengeRef = useRef<ChallengeMission | null>(null);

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
        overlay.kind === 'title' || overlay.kind === 'loading' || overlay.kind === 'storyIntro'
          ? 'title'
          : 'paused',
      );
      return;
    }
    if (overlay.kind === 'title' || overlay.kind === 'loading' || overlay.kind === 'storyIntro') {
      eng.setViewMode('title');
    } else if (overlay.kind === 'playing') {
      eng.setViewMode('playing');
    } else if (overlay.kind === 'safehouse' || overlay.kind === 'blacklist') {
      eng.setViewMode('garage');
    } else {
      eng.setViewMode('paused');
    }
  }, [overlay.kind, mapModalOpen]);

  // Evaluate Blacklist pursuit milestones whenever a pursuit ends or speed camera triggers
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
      },
    ): { updatedIds: string[]; bonusBounty: number; newlyCompletedLabels: string[] } => {
      const rival = getCurrentRival(c);
      if (!rival) return { updatedIds: c.completedMilestoneIds, bonusBounty: 0, newlyCompletedLabels: [] };
      const nextIds = [...c.completedMilestoneIds];
      let bonusBounty = 0;
      const newlyCompletedLabels: string[] = [];

      for (const m of rival.milestones) {
        if (nextIds.includes(m.id)) continue;
        const val = stats[m.metric] ?? 0;
        if (val >= m.target) {
          nextIds.push(m.id);
          bonusBounty += m.bountyReward;
          newlyCompletedLabels.push(`${m.label} (+${m.bountyReward.toLocaleString()} BTY)`);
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
          const ev = evaluateMilestones(prev, { speedCamera: speedMph });
          const speedRep = Math.round(speedMph * 4);
          return {
            ...prev,
            rep: prev.rep + speedRep,
            bounty: prev.bounty + ev.bonusBounty,
            completedMilestoneIds: ev.updatedIds,
            rapSheet: {
              ...prev.rapSheet,
              totalBounty: prev.rapSheet.totalBounty + ev.bonusBounty,
            },
          };
        });
      },
      onInteractPrompt: (prompt) => {
        if (prompt.type === 'rival' && prompt.rivalRank) {
          const rival = BLACKLIST_RIVALS.find((r) => r.rank === prompt.rivalRank);
          const bossEv =
            RACE_EVENTS.find((e) => e.bossRank === prompt.rivalRank) ??
            RACE_EVENTS.find((e) => e.isBossEvent);
          if (rival && bossEv) {
            lastEventRef.current = bossEv;
            lastChallengeRef.current = null;
            engineRef.current?.startRaceEvent(bossEv, getActiveCar(careerRef.current));
            setOverlay({ kind: 'playing' });
          }
          return;
        }
        if (prompt.id === 'safehouse') setOverlay({ kind: 'safehouse', tab: 'garage' });
        else if (prompt.id === 'dealership') setOverlay({ kind: 'safehouse', tab: 'dealership' });
        else if (prompt.id === 'performance') setOverlay({ kind: 'safehouse', tab: 'performance' });
        else if (prompt.id === 'bodyshop') setOverlay({ kind: 'safehouse', tab: 'body' });
      },
      onOpenPause: () => {
        if (overlayRef.current.kind === 'playing') {
          setOverlay({ kind: 'pause' });
        }
      },
      onRaceFinish: (result) => {
        // Handle Prologue Razor Sabotage sequence -> Chapter 2 Betrayal!
        if (result.isPrologueRazor) {
          commitCareer((prev) => ({
            ...prev,
            started: true,
            storyChapter: 'ch2_betrayal',
          }));
          setOverlay({ kind: 'story', chapter: 'ch2_betrayal' });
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

        // Update Career stats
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
          const raceRep = bossRep > 0 ? bossRep : result.won ? 2400 : 450;

          return {
            ...prev,
            cash: prev.cash + result.cashEarned,
            bounty: prev.bounty + result.bountyEarned,
            rep: prev.rep + raceRep,
            completedEventIds,
            completedChallengeIds,
            rapSheet: {
              ...prev.rapSheet,
              racesEntered: prev.rapSheet.racesEntered + 1,
              racesWon: prev.rapSheet.racesWon + (result.won ? 1 : 0),
              totalBounty: prev.rapSheet.totalBounty + result.bountyEarned,
            },
          };
        });

        // If Boss Showdown WON, trigger 2-of-6 Hidden Reward Markers (or Chapter 6 Mia's Secret if Razor #1!)
        if (result.isBossEvent && result.won && result.bossRank) {
          const rival = BLACKLIST_RIVALS.find((r) => r.rank === result.bossRank);
          if (rival) {
            if (rival.rank === 1) {
              // Beat Razor! Reclaim BMW M3 GTR -> Chapter 6 Mia's Secret!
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
              setOverlay({ kind: 'story', chapter: 'ch6_mia' });
              return;
            }

            if (!careerRef.current.defeatedRanks.includes(rival.rank)) {
              const markers = generateRewardMarkers(rival);
              setOverlay({ kind: 'rewards', rival, markers });
              return;
            }
          }
        }

        setOverlay({ kind: 'raceResult', result });
      },
      onPursuitEnd: (rawResult) => {
        let finalResult = { ...rawResult };
        commitCareer((prev) => {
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

          const evalM = rawResult.escaped
            ? evaluateMilestones(prev, {
                bountySingle: rawResult.bountyEarned,
                pursuitDuration: rawResult.durationSec,
                costToState: rawResult.costToState,
                copsRammed: rawResult.copsDisabled,
                roadblocks: rawResult.roadblocksPassed,
                infractions: rawResult.infractions,
                spikeStrips: rawResult.spikeStripsEvaded,
              })
            : { updatedIds: prev.completedMilestoneIds, bonusBounty: 0, newlyCompletedLabels: [] };

          finalResult = {
            ...rawResult,
            usedPass,
            strikeAdded,
            bountyEarned: rawResult.bountyEarned + evalM.bonusBounty,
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
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitCareer, evaluateMilestones]);

  // Keep 3D active vehicle mesh synced whenever active car or overlay exits garage preview
  const activeCar = getActiveCar(career);
  useEffect(() => {
    if (overlay.kind !== 'safehouse' && overlay.kind !== 'blacklist') {
      engineRef.current?.rebuildPlayerCar(activeCar);
    }
  }, [activeCar, overlay.kind]);

  // Keep in-world roaming Blacklist rivals synced with defeated progress
  useEffect(() => {
    engineRef.current?.setDefeatedBlacklistRanks(career.defeatedRanks, career.currentTargetRank);
  }, [career.defeatedRanks, career.currentTargetRank]);

  // Global keyboard shortcuts: M to mute audio, Tab to toggle Rockport World Map
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat && engineRef.current) {
        setMuted(engineRef.current.sound.toggleMute());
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

  const handleStartCareer = useCallback(() => {
    engineRef.current?.sound.unlock();
    if (!career.storyIntroSeen && !career.prologueDone) {
      setOverlay({ kind: 'storyIntro', nextAction: 'career' });
    } else if (!career.prologueDone) {
      setOverlay({ kind: 'story', chapter: 'ch1_arrival' });
    } else if (career.finalEscapeActive && !career.finalEscapeDone) {
      setOverlay({ kind: 'story', chapter: 'ch7_escape' });
    } else {
      setOverlay({ kind: 'playing' });
    }
  }, [career.storyIntroSeen, career.prologueDone, career.finalEscapeActive, career.finalEscapeDone]);

  const handleCompleteStoryIntro = useCallback(
    (nextAction: 'career' | 'title') => {
      commitCareer((prev) => (prev.storyIntroSeen ? prev : { ...prev, storyIntroSeen: true }));
      if (nextAction === 'career') {
        if (!careerRef.current.prologueDone) {
          setOverlay({ kind: 'story', chapter: 'ch1_arrival' });
        } else {
          setOverlay({ kind: 'playing' });
        }
      } else {
        setOverlay({ kind: 'title' });
      }
    },
    [commitCareer],
  );

  const handleEnterFreeRoam = useCallback(() => {
    engineRef.current?.sound.unlock();
    if (!career.prologueDone) {
      setOverlay({ kind: 'starterPick' });
    } else {
      setOverlay({ kind: 'playing' });
    }
  }, [career.prologueDone]);

  const handleStoryContinue = useCallback(
    (chapter: StoryChapterId) => {
      engineRef.current?.sound.unlock();
      if (chapter === 'ch1_arrival') {
        // Launch Prologue Razor race in the BMW M3 GTR!
        const prologueEv = RACE_EVENTS.find((e) => e.id === 'prologue_razor')!;
        lastEventRef.current = prologueEv;
        engineRef.current?.startRaceEvent(prologueEv, getActiveCar(careerRef.current));
        setOverlay({ kind: 'playing' });
      } else if (chapter === 'ch2_betrayal') {
        setOverlay({ kind: 'story', chapter: 'ch3_restart' });
      } else if (chapter === 'ch3_restart') {
        setOverlay({ kind: 'starterPick' });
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
    [],
  );

  const handlePickStarterCar = useCallback(
    (specId: string) => {
      const spec = getCarSpec(specId);
      const starter = createOwnedCar(specId);
      commitCareer((prev) => ({
        ...prev,
        started: true,
        prologueDone: true,
        storyChapter: 'ch4_climb',
        cash: Math.max(5000, prev.cash - spec.price),
        ownedCars: [starter],
        activeCarId: starter.instanceId,
      }));
      engineRef.current?.rebuildPlayerCar(starter);
      engineRef.current?.teleportTo(
        SAFEHOUSE_POS.x,
        SAFEHOUSE_POS.z,
        getOutgoingHeadingFromNode('rw_safehouse'),
      );
      setOverlay({ kind: 'story', chapter: 'ch4_climb' });
    },
    [commitCareer],
  );

  const handleClaimRewardMarkers = useCallback(
    (rival: BlacklistRival, picked: RewardMarkerOption[]) => {
      const nextRank = rival.rank - 1;
      commitCareer((prev) => {
        let cash = prev.cash;
        let passes = prev.getOutOfJailPasses;
        let tokens = prev.uniquePerfTokens;
        let ownedCars = [...prev.ownedCars];

        for (const p of picked) {
          if (p.type === 'pinkSlip') {
            const wonCar = createOwnedCar(rival.carSpecId, rival.visuals, false);
            wonCar.upgrades = {
              engine: 2,
              transmission: 2,
              turbo: 2,
              suspension: 2,
              brakes: 2,
              tyres: 2,
              nitrous: 2,
            };
            ownedCars.push(wonCar);
          } else if (p.type === 'cash' || p.type === 'uniqueVisual') {
            cash += p.cashAmount ?? 8000;
          } else if (p.type === 'uniquePerf') {
            tokens += 1;
          } else if (p.type === 'outOfJail') {
            passes += 1;
          } else if (p.type === 'impoundPass') {
            cash += p.cashAmount ?? 5000;
            ownedCars = ownedCars.map((c) =>
              c.instanceId === prev.activeCarId ? { ...c, impoundStrikes: 0 } : c,
            );
          }
        }

        const defeatedRanks = prev.defeatedRanks.includes(rival.rank)
          ? prev.defeatedRanks
          : [...prev.defeatedRanks, rival.rank];

        return {
          ...prev,
          cash,
          getOutOfJailPasses: passes,
          uniquePerfTokens: tokens,
          ownedCars,
          defeatedRanks,
          currentTargetRank: Math.max(1, nextRank),
          storyChapter: nextRank === 1 ? 'ch5_razor' : 'ch4_climb',
        };
      });

      if (nextRank === 1) {
        setOverlay({ kind: 'story', chapter: 'ch5_razor' });
      } else {
        setOverlay({ kind: 'safehouse', tab: 'blacklist' });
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

  const handleLaunchEvent = useCallback((ev: RaceEvent) => {
    lastEventRef.current = ev;
    lastChallengeRef.current = null;
    engineRef.current?.startRaceEvent(ev, getActiveCar(careerRef.current));
    setOverlay({ kind: 'playing' });
  }, []);

  const handleChallengeRivalByRank = useCallback(
    (rank: number) => {
      const bossEv =
        RACE_EVENTS.find((e) => e.bossRank === rank) ??
        RACE_EVENTS.find((e) => e.isBossEvent);
      if (bossEv) {
        handleLaunchEvent(bossEv);
      }
    },
    [handleLaunchEvent],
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
    engineRef.current?.triggerPursuit(Math.max(1, getActiveCar(careerRef.current).heatLevel));
    engineRef.current?.showBanner('POLICE PURSUIT INITIATED!', 'red', 2.4);
  }, []);

  const handleResetCareer = useCallback(() => {
    const fresh = resetCareer();
    setCareer(fresh);
    engineRef.current?.cancelCurrentActivity();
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
    setOverlay({ kind: 'title' });
  }, []);

  const activeSpec = getCarSpec(activeCar.specId);
  const liveWeatherMode = hud?.weather?.mode ?? weatherMode;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#07090e]">
      {/* Isolated WebGL Canvas Mount — React state updates never re-create the canvas */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {overlay.kind === 'loading' && (
        <LoadingScreen onComplete={handleLoadingComplete} />
      )}

      {overlay.kind === 'title' && (
        <TitleScreen
          career={career}
          activeSpec={activeSpec}
          weatherMode={liveWeatherMode}
          onSetWeatherMode={handleSetWeatherMode}
          onContinueCareer={handleStartCareer}
          onNewCareer={() => {
            handleResetCareer();
            setOverlay({ kind: 'storyIntro', nextAction: 'career' });
          }}
          onFreeRoam={handleEnterFreeRoam}
          onOpenGarage={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'safehouse', tab: 'garage' });
          }}
          onOpenBlacklist={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'blacklist', returnTo: 'title' });
          }}
          onOpenStoryIntro={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'storyIntro', nextAction: 'title' });
          }}
          onOpenChallenges={() => {
            engineRef.current?.sound.unlock();
            setOverlay({ kind: 'safehouse', tab: 'challenges' });
          }}
          onOpenMap={() => setMapModalOpen(true)}
        />
      )}

      {overlay.kind === 'storyIntro' && (
        <StoryIntroModal
          onComplete={() => handleCompleteStoryIntro(overlay.nextAction)}
          onSkip={() => handleCompleteStoryIntro(overlay.nextAction)}
        />
      )}

      {overlay.kind === 'blacklist' && (
        <BlacklistDashboardModal
          career={career}
          onClose={() => {
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            setOverlay({ kind: overlay.returnTo });
          }}
          onChallengeRival={(_rival, ev) => {
            handleLaunchEvent(ev);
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
            engineRef.current?.previewVehicle(spec, visuals);
          }}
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
        />
      )}

      {overlay.kind === 'story' && (
        <StoryBeatModal
          beat={STORY_BEATS[overlay.chapter]}
          onContinue={() => handleStoryContinue(overlay.chapter)}
          onSkipToFreeRoam={
            overlay.chapter === 'ch1_arrival'
              ? () => setOverlay({ kind: 'starterPick' })
              : undefined
          }
        />
      )}

      {overlay.kind === 'starterPick' && (
        <StarterCarPickerModal cash={career.cash} onPick={handlePickStarterCar} />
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
          onContinue={() => {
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
            engineRef.current?.rebuildPlayerCar(getActiveCar(careerRef.current));
            setOverlay({ kind: 'safehouse', tab: 'blacklist' });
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
          onResume={() => setOverlay({ kind: 'playing' })}
          onToggleMute={handleToggleMute}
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

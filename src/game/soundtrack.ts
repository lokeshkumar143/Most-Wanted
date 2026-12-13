// Dynamic 28-Track Mood-Tagged Fairhaven Soundtrack Engine
// Synthesizes 28 distinct procedural motorsport tracks across 4 moods (race, pursuit, cruising, garage)
// mapped across a 98-minute (1h 38m) playlist with zero-repeat cycling, 1.2s dual-deck crossfade,
// [N] skip support, and Speedbreaker low-pass bass-drop filtering — zero external MP3 404s.

import type { MusicMood, NowPlayingTrack } from './types';

export interface SoundtrackEntry extends NowPlayingTrack {
  rootHz: number;
  scale: number[]; // semitone offsets
  bassPattern: number[]; // 16-step scale indices (-1 = rest)
  arpPattern: number[]; // 16-step scale indices (-1 = rest)
  kickPattern: number[]; // 16-step 0/1
  snarePattern: number[]; // 16-step 0/1
  hatDensity: number; // 0.25..1
  energy: number; // 0.35..1
}

function fmtDur(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface RawTrackSeed {
  title: string;
  artist: string;
  mood: MusicMood;
  bpm: number;
  rootHz: number;
  durSec: number;
  variant: number;
}

const RAW_TRACKS: RawTrackSeed[] = [
  // RACE (9 high-energy street-racing anthems)
  { title: 'Nine Thou (Fairhaven Mix)', artist: 'Styles of Beyond', mood: 'race', bpm: 132, rootHz: 55.0, durSec: 218, variant: 0 },
  { title: 'Redline Apex', artist: 'Hyperdrive Syndicate', mood: 'race', bpm: 142, rootHz: 61.74, durSec: 204, variant: 1 },
  { title: 'Midnight Overpass', artist: 'Celldweller X', mood: 'race', bpm: 138, rootHz: 49.0, durSec: 215, variant: 2 },
  { title: 'Twin Turbo Ignition', artist: 'Bulletproof Shift', mood: 'race', bpm: 148, rootHz: 58.27, durSec: 196, variant: 3 },
  { title: 'Shapeshifter Drift', artist: 'Kaze Collective', mood: 'race', bpm: 136, rootHz: 65.41, durSec: 222, variant: 4 },
  { title: 'Nitrous Boulevard', artist: 'Valkyrie Noise', mood: 'race', bpm: 156, rootHz: 51.91, durSec: 205, variant: 5 },
  { title: 'Suspension Span Velocity', artist: 'Fairhaven Underground', mood: 'race', bpm: 164, rootHz: 55.0, durSec: 214, variant: 6 },
  { title: 'Grand Central Rush', artist: 'Static Overdrive', mood: 'race', bpm: 144, rootHz: 69.3, durSec: 208, variant: 7 },
  { title: 'Blacklist Crown', artist: 'Apex Zero', mood: 'race', bpm: 152, rootHz: 46.25, durSec: 225, variant: 8 },

  // PURSUIT (7 high-tension police chase breakbeat & industrial tracks)
  { title: 'Heat Level Six', artist: 'Crossline Tactical', mood: 'pursuit', bpm: 146, rootHz: 46.25, durSec: 212, variant: 1 },
  { title: 'Interceptor Lockdown', artist: 'Fairhaven Dispatch', mood: 'pursuit', bpm: 154, rootHz: 49.0, durSec: 206, variant: 2 },
  { title: 'Roadblock Breaker', artist: 'Iron Rhino', mood: 'pursuit', bpm: 160, rootHz: 43.65, durSec: 218, variant: 3 },
  { title: 'Chopper Spotlight', artist: 'Signal Breach', mood: 'pursuit', bpm: 140, rootHz: 51.91, durSec: 202, variant: 4 },
  { title: 'Spike Strip Evasion', artist: 'Nightwatch Pulse', mood: 'pursuit', bpm: 158, rootHz: 55.0, durSec: 216, variant: 5 },
  { title: 'Federal Corvette Unit', artist: 'Blackout Protocol', mood: 'pursuit', bpm: 166, rootHz: 46.25, durSec: 224, variant: 6 },
  { title: 'Broken Bridge Escape', artist: 'Most Wanted Unit', mood: 'pursuit', bpm: 170, rootHz: 49.0, durSec: 230, variant: 0 },

  // CRUISING (6 open-world nocturnal / sunset Fairhaven cruising tracks)
  { title: 'Hillside Sunset Cruise', artist: 'Rosewood Tape', mood: 'cruising', bpm: 108, rootHz: 65.41, durSec: 210, variant: 0 },
  { title: 'Bayfront Neon Haze', artist: 'Coastal FM', mood: 'cruising', bpm: 112, rootHz: 58.27, durSec: 218, variant: 1 },
  { title: 'Metro Viaduct Echoes', artist: 'Subway Drift', mood: 'cruising', bpm: 104, rootHz: 55.0, durSec: 204, variant: 2 },
  { title: 'Downtown Wet Asphalt', artist: 'Skyline Analog', mood: 'cruising', bpm: 116, rootHz: 61.74, durSec: 215, variant: 3 },
  { title: 'Freight Yard Midnight', artist: 'Dockside Chrome', mood: 'cruising', bpm: 102, rootHz: 49.0, durSec: 208, variant: 4 },
  { title: 'Observatory Horizon', artist: 'Nightfall Stereo', mood: 'cruising', bpm: 114, rootHz: 69.3, durSec: 214, variant: 5 },

  // GARAGE (6 deep safehouse showroom & tuning bay tracks)
  { title: 'Safehouse Vault 01', artist: 'Torque Studio', mood: 'garage', bpm: 92, rootHz: 55.0, durSec: 202, variant: 0 },
  { title: 'Carbon Fiber Spec', artist: 'Brembo Nocturne', mood: 'garage', bpm: 96, rootHz: 49.0, durSec: 198, variant: 1 },
  { title: 'Dyno Calibration', artist: 'ECU Lab', mood: 'garage', bpm: 90, rootHz: 51.91, durSec: 210, variant: 2 },
  { title: 'Showroom Turntable', artist: 'Silver M3', mood: 'garage', bpm: 98, rootHz: 61.74, durSec: 206, variant: 3 },
  { title: 'Hydraulics & Chrome', artist: 'Fairhaven Garage', mood: 'garage', bpm: 88, rootHz: 46.25, durSec: 200, variant: 4 },
  { title: 'Blacklist Dossier', artist: 'Underground Intel', mood: 'garage', bpm: 94, rootHz: 58.27, durSec: 212, variant: 5 },
];

const SCALES: Record<MusicMood, number[]> = {
  race: [0, 3, 5, 7, 10, 12, 15], // Minor pentatonic + octave punch
  pursuit: [0, 1, 3, 6, 7, 10, 12], // Tense Phrygian / diminished bite
  cruising: [0, 2, 3, 7, 9, 12, 14], // Smooth Dorian night vibe
  garage: [0, 3, 5, 7, 10, 12, 14], // Deep showroom minor
};

const BASS_BANK: number[][] = [
  [0, -1, 0, -1, 3, -1, 2, -1, 0, -1, 0, 4, 3, -1, 2, -1],
  [0, 0, -1, 0, -1, 2, 3, -1, 0, -1, 4, -1, 3, 2, 0, -1],
  [0, -1, -1, 0, 2, -1, 3, -1, 4, -1, 3, -1, 2, -1, 1, -1],
  [0, 0, 3, -1, 0, -1, 4, 3, 0, 0, 2, -1, 4, -1, 3, 2],
  [0, -1, 2, -1, -1, 3, -1, 2, 0, -1, 4, -1, 3, -1, 0, -1],
];

const ARP_BANK: number[][] = [
  [0, 2, 4, 5, 4, 2, 3, 1, 0, 2, 4, 6, 5, 4, 2, 1],
  [-1, 4, -1, 5, -1, 3, 4, -1, -1, 5, -1, 6, 4, -1, 2, -1],
  [5, -1, 4, 2, -1, 3, 4, -1, 6, -1, 4, 3, 2, -1, 0, -1],
  [0, -1, 3, 4, 5, -1, 4, 3, 2, -1, 4, 5, 6, -1, 4, 2],
];

const KICK_BANK: Record<MusicMood, number[][]> = {
  race: [
    [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0],
  ],
  pursuit: [
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0],
    [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0],
  ],
  cruising: [
    [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 0],
  ],
  garage: [
    [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  ],
};

const SNARE_BANK: Record<MusicMood, number[][]> = {
  race: [
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
  ],
  pursuit: [
    [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0],
  ],
  cruising: [
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  ],
  garage: [
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  ],
};

export const FAIRHAVEN_SOUNDTRACK: SoundtrackEntry[] = (() => {
  let cursorSec = 0;
  return RAW_TRACKS.map((raw, i) => {
    const startSec = cursorSec;
    const endSec = cursorSec + raw.durSec;
    cursorSec = endSec;
    const kicks = KICK_BANK[raw.mood];
    const snares = SNARE_BANK[raw.mood];
    return {
      id: `trk_${String(i + 1).padStart(2, '0')}`,
      index: i + 1,
      total: RAW_TRACKS.length,
      title: raw.title,
      artist: raw.artist,
      mood: raw.mood,
      bpm: raw.bpm,
      startSec,
      endSec,
      durationLabel: fmtDur(raw.durSec),
      rootHz: raw.rootHz,
      scale: SCALES[raw.mood],
      bassPattern: BASS_BANK[(i + raw.variant) % BASS_BANK.length],
      arpPattern: ARP_BANK[(i + raw.variant) % ARP_BANK.length],
      kickPattern: kicks[raw.variant % kicks.length],
      snarePattern: snares[raw.variant % snares.length],
      hatDensity: raw.mood === 'pursuit' ? 0.92 : raw.mood === 'race' ? 0.8 : raw.mood === 'cruising' ? 0.55 : 0.35,
      energy: raw.mood === 'pursuit' ? 0.95 : raw.mood === 'race' ? 0.88 : raw.mood === 'cruising' ? 0.62 : 0.48,
    };
  });
})();

export class DynamicSoundtrack {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicMaster: GainNode | null = null;
  private speedbreakerFilter: BiquadFilterNode | null = null;
  private deckGainA: GainNode | null = null;
  private deckGainB: GainNode | null = null;
  private activeDeck: 'A' | 'B' = 'A';

  private currentMood: MusicMood = 'cruising';
  private currentTrack: SoundtrackEntry = FAIRHAVEN_SOUNDTRACK[16]; // Hillside Sunset Cruise default
  private playedByMood: Record<MusicMood, Set<string>> = {
    race: new Set(),
    pursuit: new Set(),
    cruising: new Set(),
    garage: new Set(),
  };

  private stepIndex = 0;
  private nextStepTime = 0;
  private schedulerId: number | null = null;
  private muted = false;
  private enabled = true;
  private listeners = new Set<(track: NowPlayingTrack) => void>();

  // Custom user-uploaded audio tracks (MP3 / WAV / OGG / M4A) routed through Web Audio filter & mute bus
  private customTracks: Array<{
    id: string;
    title: string;
    artist: string;
    url: string;
    durSec: number;
  }> = [];
  private activeCustomId: string | null = null;
  private customAudio: HTMLAudioElement | null = null;
  private customSource: MediaElementAudioSourceNode | null = null;
  private customGain: GainNode | null = null;

  constructor() {
    this.playedByMood[this.currentTrack.mood].add(this.currentTrack.id);
  }

  public attach(ctx: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer | null) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 14000;
    filter.Q.value = 0.8;

    const master = ctx.createGain();
    master.gain.value = this.muted || !this.enabled ? 0 : 0.24;

    const gainA = ctx.createGain();
    gainA.gain.value = 1.0;
    const gainB = ctx.createGain();
    gainB.gain.value = 0.0;

    gainA.connect(filter);
    gainB.connect(filter);
    filter.connect(master);
    master.connect(destination);

    this.speedbreakerFilter = filter;
    this.musicMaster = master;
    this.deckGainA = gainA;
    this.deckGainB = gainB;
    this.activeDeck = 'A';

    // Wire custom song <audio> element into the same Speedbreaker filter + master gain bus
    if (!this.customAudio) {
      const audioEl = new Audio();
      audioEl.loop = true;
      audioEl.preload = 'auto';
      audioEl.crossOrigin = 'anonymous';
      this.customAudio = audioEl;
    }
    if (!this.customSource) {
      try {
        const src = ctx.createMediaElementSource(this.customAudio);
        const cGain = ctx.createGain();
        cGain.gain.value = this.activeCustomId ? 1.85 : 0.0;
        src.connect(cGain);
        cGain.connect(filter);
        this.customSource = src;
        this.customGain = cGain;
      } catch {
        // Fallback: native audio element volume if MediaElementSource cannot attach
        this.customAudio.volume = this.muted ? 0 : 0.55;
      }
    }
    if (this.activeCustomId) {
      this.playActiveCustomAudio();
    }

    this.nextStepTime = ctx.currentTime + 0.08;
    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(() => this.scheduleSteps(), 55);
    }
  }

  public onTrackChange(cb: (track: NowPlayingTrack) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitTrackChange() {
    const pub = this.getNowPlaying();
    for (const cb of this.listeners) {
      try {
        cb(pub);
      } catch {
        // ignore listener errors
      }
    }
  }

  public getNowPlaying(): NowPlayingTrack {
    const customIdx = this.activeCustomId
      ? this.customTracks.findIndex((c) => c.id === this.activeCustomId)
      : -1;
    if (customIdx >= 0) {
      const c = this.customTracks[customIdx];
      return {
        id: c.id,
        index: FAIRHAVEN_SOUNDTRACK.length + customIdx + 1,
        total: FAIRHAVEN_SOUNDTRACK.length + this.customTracks.length,
        title: c.title,
        artist: c.artist,
        mood: this.currentMood,
        bpm: 132,
        startSec: 0,
        endSec: c.durSec,
        durationLabel: fmtDur(c.durSec),
      };
    }
    const t = this.currentTrack;
    return {
      id: t.id,
      index: t.index,
      total: FAIRHAVEN_SOUNDTRACK.length + this.customTracks.length,
      title: t.title,
      artist: t.artist,
      mood: t.mood,
      bpm: t.bpm,
      startSec: t.startSec,
      endSec: t.endSec,
      durationLabel: t.durationLabel,
    };
  }

  public addCustomSong(file: File): NowPlayingTrack {
    const cleanTitle = file.name
      .replace(/\.[^/.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Custom Track';
    const url = URL.createObjectURL(file);
    const id = `custom_${Date.now()}_${this.customTracks.length + 1}`;
    const entry = {
      id,
      title: cleanTitle,
      artist: 'Your Custom Song',
      url,
      durSec: 210,
    };
    this.customTracks.push(entry);
    this.activeCustomId = id;

    if (!this.customAudio) {
      const audioEl = new Audio();
      audioEl.loop = true;
      audioEl.preload = 'auto';
      audioEl.crossOrigin = 'anonymous';
      this.customAudio = audioEl;
    }

    this.customAudio.onloadedmetadata = () => {
      if (this.customAudio && Number.isFinite(this.customAudio.duration) && this.customAudio.duration > 1) {
        entry.durSec = Math.round(this.customAudio.duration);
        this.emitTrackChange();
      }
    };

    this.playActiveCustomAudio();
    this.emitTrackChange();
    return this.getNowPlaying();
  }

  private playActiveCustomAudio() {
    const active = this.customTracks.find((c) => c.id === this.activeCustomId);
    if (!active || !this.customAudio) return;
    if (this.customAudio.src !== active.url) {
      this.customAudio.src = active.url;
      this.customAudio.currentTime = 0;
    }
    if (this.customGain && this.ctx) {
      this.customGain.gain.setTargetAtTime(1.85, this.ctx.currentTime, 0.08);
    } else {
      this.customAudio.volume = this.muted || !this.enabled ? 0 : 0.55;
    }
    if (!this.muted && this.enabled) {
      this.customAudio.play().catch(() => {});
    }
  }

  private stopActiveCustomAudio() {
    this.activeCustomId = null;
    if (this.customGain && this.ctx) {
      this.customGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.08);
    }
    if (this.customAudio && !this.customAudio.paused) {
      this.customAudio.pause();
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.musicMaster && this.ctx) {
      this.musicMaster.gain.setTargetAtTime(m || !this.enabled ? 0 : 0.24, this.ctx.currentTime, 0.06);
    }
    if (this.customAudio) {
      if (!this.customGain) {
        this.customAudio.volume = m || !this.enabled ? 0 : 0.55;
      }
      if (!m && this.enabled && this.activeCustomId && this.customAudio.paused) {
        this.customAudio.play().catch(() => {});
      }
    }
  }

  public setSpeedbreaker(active: boolean) {
    if (!this.speedbreakerFilter || !this.ctx) return;
    // Deep bass-drop low-pass sweep during Speedbreaker slow-mo
    this.speedbreakerFilter.frequency.setTargetAtTime(
      active ? 340 : 14000,
      this.ctx.currentTime,
      0.09,
    );
  }

  private pickNextTrackForMood(mood: MusicMood): SoundtrackEntry {
    const pool = FAIRHAVEN_SOUNDTRACK.filter((t) => t.mood === mood);
    const played = this.playedByMood[mood];
    let candidates = pool.filter((t) => !played.has(t.id));
    if (candidates.length === 0) {
      played.clear();
      candidates = pool.filter((t) => t.id !== this.currentTrack.id);
      if (candidates.length === 0) candidates = pool;
    }
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    played.add(chosen.id);
    return chosen;
  }

  public setMood(mood: MusicMood, forceFreshTrack = false) {
    if (mood === this.currentMood && !forceFreshTrack) return;
    this.currentMood = mood;
    // Keep the user's uploaded custom song playing continuously across mood changes!
    if (this.activeCustomId) {
      this.emitTrackChange();
      return;
    }
    const next = this.pickNextTrackForMood(mood);
    this.crossfadeTo(next);
  }

  public skipTrack(): NowPlayingTrack {
    if (this.customTracks.length > 0) {
      if (this.activeCustomId) {
        const idx = this.customTracks.findIndex((c) => c.id === this.activeCustomId);
        if (idx >= 0 && idx + 1 < this.customTracks.length) {
          this.activeCustomId = this.customTracks[idx + 1].id;
          this.playActiveCustomAudio();
          this.emitTrackChange();
          return this.getNowPlaying();
        }
        // After the last custom track, return cleanly to built-in soundtrack
        this.stopActiveCustomAudio();
      } else {
        // From built-in track, cycle cleanly back to the user's first custom song
        this.activeCustomId = this.customTracks[0].id;
        this.playActiveCustomAudio();
        this.emitTrackChange();
        return this.getNowPlaying();
      }
    }
    const next = this.pickNextTrackForMood(this.currentMood);
    this.crossfadeTo(next);
    return this.getNowPlaying();
  }

  private crossfadeTo(track: SoundtrackEntry) {
    this.currentTrack = track;
    this.stepIndex = 0;

    // 1.2s smooth equal-power crossfade between dual decks
    if (this.ctx && this.deckGainA && this.deckGainB) {
      const now = this.ctx.currentTime;
      const incoming = this.activeDeck === 'A' ? this.deckGainB : this.deckGainA;
      const outgoing = this.activeDeck === 'A' ? this.deckGainA : this.deckGainB;
      this.activeDeck = this.activeDeck === 'A' ? 'B' : 'A';

      outgoing.gain.cancelScheduledValues(now);
      outgoing.gain.setValueAtTime(outgoing.gain.value, now);
      outgoing.gain.linearRampToValueAtTime(0.0001, now + 1.2);

      incoming.gain.cancelScheduledValues(now);
      incoming.gain.setValueAtTime(Math.max(0.0001, incoming.gain.value), now);
      incoming.gain.linearRampToValueAtTime(1.0, now + 1.2);
      this.nextStepTime = now + 0.04;
    }

    this.emitTrackChange();
  }

  private getActiveDeckOutput(): GainNode | null {
    return this.activeDeck === 'A' ? this.deckGainA : this.deckGainB;
  }

  private scheduleSteps() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.enabled || this.activeCustomId) {
      return;
    }
    const out = this.getActiveDeckOutput();
    if (!out) return;

    const t = this.currentTrack;
    const stepDur = 60 / t.bpm / 4; // 16th-note grid
    const lookahead = 0.14;
    const now = this.ctx.currentTime;

    if (this.nextStepTime < now - 0.25) {
      this.nextStepTime = now + 0.04;
    }

    while (this.nextStepTime < now + lookahead) {
      this.triggerStep(this.stepIndex, this.nextStepTime, stepDur, out, t);
      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 16;
    }
  }

  private triggerStep(
    step: number,
    time: number,
    stepDur: number,
    out: GainNode,
    track: SoundtrackEntry,
  ) {
    const ctx = this.ctx;
    if (!ctx) return;

    // 1. Punchy Kick
    if (track.kickPattern[step]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, time);
      osc.frequency.exponentialRampToValueAtTime(38, time + 0.11);
      g.gain.setValueAtTime(0.32 * track.energy, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      osc.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + 0.15);
    }

    // 2. Breakbeat Snare / Clap
    if (track.snarePattern[step] && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(track.mood === 'pursuit' ? 1900 : 1450, time);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16 * track.energy, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(time);
      src.stop(time + 0.12);
    }

    // 3. Hi-Hat pulse
    if (this.noiseBuffer && (step % 2 === 1 || (step % 4 === 2 && track.hatDensity > 0.7))) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(7200, time);
      const g = ctx.createGain();
      const v = (step % 4 === 2 ? 0.055 : 0.032) * track.hatDensity;
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.0008, time + 0.04);
      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(time);
      src.stop(time + 0.045);
    }

    // 4. Driving Bassline
    const bassDeg = track.bassPattern[step];
    if (bassDeg >= 0) {
      const semi = track.scale[bassDeg % track.scale.length];
      const freq = track.rootHz * Math.pow(2, semi / 12);
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = track.mood === 'garage' || track.mood === 'cruising' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(track.mood === 'pursuit' ? 680 : 480, time);
      flt.frequency.exponentialRampToValueAtTime(160, time + stepDur * 1.4);
      g.gain.setValueAtTime(0.22 * track.energy, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.5);
      osc.connect(flt);
      flt.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + stepDur * 1.6);
    }

    // 5. Synth Lead / Atmospheric Arp
    const arpDeg = track.arpPattern[step];
    if (arpDeg >= 0 && (track.mood !== 'garage' || step % 4 === 0)) {
      const semi = track.scale[arpDeg % track.scale.length] + 12;
      const freq = track.rootHz * Math.pow(2, semi / 12);
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = track.mood === 'race' || track.mood === 'pursuit' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, time);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(track.mood === 'cruising' ? 1400 : 2400, time);
      g.gain.setValueAtTime(0.055 * track.energy, time);
      g.gain.exponentialRampToValueAtTime(0.0008, time + stepDur * 1.3);
      osc.connect(flt);
      flt.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + stepDur * 1.4);
    }
  }

  public dispose() {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.src = '';
    }
    for (const c of this.customTracks) {
      URL.revokeObjectURL(c.url);
    }
    this.customTracks = [];
    this.activeCustomId = null;
  }
}

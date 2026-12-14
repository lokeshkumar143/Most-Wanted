// Dynamic 28-Track Mood-Tagged Fairhaven Soundtrack Engine
// Synthesizes 28 harmonically structured 4-bar (64-step) motorsport tracks across 4 moods
// (race, pursuit, cruising, garage) with real chord progressions, expressive lead phrasing,
// punchy layered drums, synced dub delay space, 1.2s dual-deck crossfade, [N] skip,
// Speedbreaker low-pass bass-drop filtering, and persistent IndexedDB custom song playback.

import type { MusicMood, NowPlayingTrack } from './types';

export interface SoundtrackEntry extends NowPlayingTrack {
  rootHz: number;
  scale: number[]; // semitone offsets from root
  chordProgression: number[]; // 4-bar semitone root offsets (e.g. [0, 8, 3, 10])
  chordQuality: ('min' | 'maj' | 'pow')[]; // 4-bar chord qualities
  bassPattern: number[]; // 16-step chord-relative semitone offsets (-99 = rest)
  melodyPhrases: number[][]; // 4 bars x 16 steps of scale indices (-1 = rest)
  kickPattern: number[]; // 16-step 0/1
  snarePattern: number[]; // 16-step 0/1
  hatDensity: number; // 0.35..1
  energy: number; // 0.45..1
  swing: number; // 0..0.18 offbeat swing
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
  { title: 'Redline Apex', artist: 'Hyperdrive Syndicate', mood: 'race', bpm: 138, rootHz: 61.74, durSec: 204, variant: 1 },
  { title: 'Midnight Overpass', artist: 'Celldweller X', mood: 'race', bpm: 134, rootHz: 49.0, durSec: 215, variant: 2 },
  { title: 'Twin Turbo Ignition', artist: 'Bulletproof Shift', mood: 'race', bpm: 142, rootHz: 58.27, durSec: 196, variant: 3 },
  { title: 'Shapeshifter Drift', artist: 'Kaze Collective', mood: 'race', bpm: 130, rootHz: 65.41, durSec: 222, variant: 4 },
  { title: 'Nitrous Boulevard', artist: 'Valkyrie Noise', mood: 'race', bpm: 146, rootHz: 51.91, durSec: 205, variant: 5 },
  { title: 'Suspension Span Velocity', artist: 'Fairhaven Underground', mood: 'race', bpm: 148, rootHz: 55.0, durSec: 214, variant: 6 },
  { title: 'Grand Central Rush', artist: 'Static Overdrive', mood: 'race', bpm: 136, rootHz: 69.3, durSec: 208, variant: 7 },
  { title: 'Blacklist Crown', artist: 'Apex Zero', mood: 'race', bpm: 140, rootHz: 46.25, durSec: 225, variant: 8 },

  // PURSUIT (7 high-tension police chase breakbeat & industrial tracks)
  { title: 'Heat Level Six', artist: 'Crossline Tactical', mood: 'pursuit', bpm: 140, rootHz: 46.25, durSec: 212, variant: 1 },
  { title: 'Interceptor Lockdown', artist: 'Fairhaven Dispatch', mood: 'pursuit', bpm: 144, rootHz: 49.0, durSec: 206, variant: 2 },
  { title: 'Roadblock Breaker', artist: 'Iron Rhino', mood: 'pursuit', bpm: 148, rootHz: 43.65, durSec: 218, variant: 3 },
  { title: 'Chopper Spotlight', artist: 'Signal Breach', mood: 'pursuit', bpm: 136, rootHz: 51.91, durSec: 202, variant: 4 },
  { title: 'Spike Strip Evasion', artist: 'Nightwatch Pulse', mood: 'pursuit', bpm: 146, rootHz: 55.0, durSec: 216, variant: 5 },
  { title: 'Federal Corvette Unit', artist: 'Blackout Protocol', mood: 'pursuit', bpm: 152, rootHz: 46.25, durSec: 224, variant: 6 },
  { title: 'Broken Bridge Escape', artist: 'Most Wanted Unit', mood: 'pursuit', bpm: 154, rootHz: 49.0, durSec: 230, variant: 0 },

  // CRUISING (6 open-world nocturnal / sunset Fairhaven cruising tracks)
  { title: 'Hillside Sunset Cruise', artist: 'Rosewood Tape', mood: 'cruising', bpm: 106, rootHz: 65.41, durSec: 210, variant: 0 },
  { title: 'Bayfront Neon Haze', artist: 'Coastal FM', mood: 'cruising', bpm: 110, rootHz: 58.27, durSec: 218, variant: 1 },
  { title: 'Metro Viaduct Echoes', artist: 'Subway Drift', mood: 'cruising', bpm: 102, rootHz: 55.0, durSec: 204, variant: 2 },
  { title: 'Downtown Wet Asphalt', artist: 'Skyline Analog', mood: 'cruising', bpm: 112, rootHz: 61.74, durSec: 215, variant: 3 },
  { title: 'Freight Yard Midnight', artist: 'Dockside Chrome', mood: 'cruising', bpm: 100, rootHz: 49.0, durSec: 208, variant: 4 },
  { title: 'Observatory Horizon', artist: 'Nightfall Stereo', mood: 'cruising', bpm: 108, rootHz: 69.3, durSec: 214, variant: 5 },

  // GARAGE (6 deep safehouse showroom & tuning bay tracks)
  { title: 'Safehouse Vault 01', artist: 'Torque Studio', mood: 'garage', bpm: 92, rootHz: 55.0, durSec: 202, variant: 0 },
  { title: 'Carbon Fiber Spec', artist: 'Brembo Nocturne', mood: 'garage', bpm: 96, rootHz: 49.0, durSec: 198, variant: 1 },
  { title: 'Dyno Calibration', artist: 'ECU Lab', mood: 'garage', bpm: 90, rootHz: 51.91, durSec: 210, variant: 2 },
  { title: 'Showroom Turntable', artist: 'Silver M3', mood: 'garage', bpm: 98, rootHz: 61.74, durSec: 206, variant: 3 },
  { title: 'Hydraulics & Chrome', artist: 'Fairhaven Garage', mood: 'garage', bpm: 88, rootHz: 46.25, durSec: 200, variant: 4 },
  { title: 'Blacklist Dossier', artist: 'Underground Intel', mood: 'garage', bpm: 94, rootHz: 58.27, durSec: 212, variant: 5 },
];

// Clean musical scales (guaranteed consonant intervals)
const SCALES: Record<MusicMood, number[]> = {
  race: [0, 2, 3, 5, 7, 8, 10, 12, 14, 15], // Natural Minor (Aeolian)
  pursuit: [0, 1, 3, 5, 7, 8, 10, 12, 13, 15], // Phrygian dark tension
  cruising: [0, 2, 3, 5, 7, 9, 10, 12, 14, 15], // Smooth Dorian night synthwave
  garage: [0, 3, 5, 7, 10, 12, 14, 15, 17, 19], // Minor Pentatonic + 9th showroom sheen
};

interface ProgressionTemplate {
  roots: number[];
  qualities: ('min' | 'maj' | 'pow')[];
}

const PROGRESSIONS: Record<MusicMood, ProgressionTemplate[]> = {
  race: [
    // Classic street-racing anthem progression: i -> bVI -> bVII -> i (e.g. Am - F - G - Am)
    { roots: [0, 8, 10, 0], qualities: ['pow', 'pow', 'pow', 'pow'] },
    // Epic motorsport hook: i -> bVI -> bIII -> bVII (Am - F - C - G)
    { roots: [0, 8, 3, 10], qualities: ['min', 'maj', 'maj', 'maj'] },
    // Driving rock-electronic: i -> bVII -> bVI -> V
    { roots: [0, 10, 8, 7], qualities: ['pow', 'pow', 'pow', 'pow'] },
  ],
  pursuit: [
    // Urgent chase tension: i -> bII -> i -> bVII
    { roots: [0, 1, 0, 10], qualities: ['pow', 'pow', 'pow', 'pow'] },
    // Tactical breakbeat: i -> bVI -> bII -> V
    { roots: [0, 8, 1, 7], qualities: ['min', 'maj', 'maj', 'pow'] },
  ],
  cruising: [
    // Warm sunset synthwave: i -> bVI -> bIII -> bVII
    { roots: [0, 8, 3, 10], qualities: ['min', 'maj', 'maj', 'maj'] },
    // Smooth Dorian boulevard: i -> IV -> bVII -> bIII
    { roots: [0, 5, 10, 3], qualities: ['min', 'maj', 'maj', 'maj'] },
  ],
  garage: [
    // Deep showroom bounce: i -> iv -> bVI -> V
    { roots: [0, 5, 8, 7], qualities: ['min', 'min', 'maj', 'min'] },
    // Clean midnight tuning bay: i -> bVII -> bVI -> bVII
    { roots: [0, 10, 8, 10], qualities: ['min', 'maj', 'maj', 'maj'] },
  ],
};

// Chord-relative bass grooves (0 = chord root, 7 = 5th, 12 = octave, -2 = approach, -99 = rest)
const BASS_GROOVES: Record<MusicMood, number[][]> = {
  race: [
    [0, -99, 0, 0, -99, 0, 12, -99, 0, -99, 7, -99, 0, -99, 10, 12],
    [0, -99, 12, -99, 0, 0, -99, 7, 0, -99, 12, -99, 7, -99, 5, -99],
    [0, 0, -99, 0, 12, -99, 0, -99, 0, 0, -99, 7, 10, -99, 7, -99],
  ],
  pursuit: [
    [0, -99, 0, 12, -99, 0, -99, 0, 0, -99, 7, -99, 0, 0, -99, 12],
    [0, 0, -99, 0, -99, 12, 0, -99, 0, -99, 0, 7, -99, 0, 10, -99],
  ],
  cruising: [
    [0, -99, -99, 0, -99, -99, 12, -99, 0, -99, 7, -99, -99, 0, -99, -99],
    [0, -99, 12, -99, -99, 0, -99, 7, 0, -99, -99, 12, -99, 7, -99, -99],
  ],
  garage: [
    [0, -99, -99, -99, -99, -99, 0, -99, 0, -99, -99, 7, -99, -99, 12, -99],
    [0, -99, -99, 0, -99, -99, -99, 7, 0, -99, -99, -99, 10, -99, 7, -99],
  ],
};

// 4-bar melodic hooks (scale indices with intentional breathing rests — zero frantic beep spam)
const MELODY_BANKS: Record<MusicMood, number[][][]> = {
  race: [
    // Anthem Hook #1 (Nine Thou style syncopated minor riff with call-and-response!)
    [
      [7, -1, 7, -1, 6, -1, 4, -1, 7, -1, -1, 6, 4, -1, 2, -1],
      [5, -1, -1, 5, 4, -1, 2, -1, 4, -1, 5, -1, 4, -1, -1, -1],
      [6, -1, 6, -1, 7, -1, 9, -1, 7, -1, 6, -1, 4, -1, 2, -1],
      [4, -1, 2, -1, 0, -1, -1, 2, 4, -1, 6, -1, 7, -1, -1, -1],
    ],
    // Anthem Hook #2 (Soaring highway synth lead)
    [
      [4, -1, -1, 7, -1, 6, 4, -1, 2, -1, -1, 4, -1, -1, -1, -1],
      [5, -1, -1, 7, -1, 9, 7, -1, 5, -1, -1, 4, -1, -1, -1, -1],
      [6, -1, -1, 7, -1, 6, 4, -1, 2, -1, 4, -1, 6, -1, -1, -1],
      [7, -1, 6, -1, 4, -1, 2, -1, 0, -1, -1, -1, -1, -1, -1, -1],
    ],
    // Anthem Hook #3 (Tight staccato street riff)
    [
      [0, -1, 2, 4, -1, -1, 7, -1, 6, -1, 4, -1, 2, -1, -1, -1],
      [0, -1, 2, 4, -1, -1, 5, -1, 4, -1, 2, -1, 0, -1, -1, -1],
      [4, -1, 6, 7, -1, -1, 9, -1, 7, -1, 6, -1, 4, -1, -1, -1],
      [6, -1, 4, -1, 2, -1, 4, -1, 0, -1, -1, -1, -1, -1, -1, -1],
    ],
  ],
  pursuit: [
    [
      [7, -1, -1, 8, 7, -1, 4, -1, 7, -1, -1, 4, -1, -1, -1, -1],
      [8, -1, -1, 7, 5, -1, 4, -1, 1, -1, -1, 0, -1, -1, -1, -1],
      [7, -1, 8, -1, 7, -1, 4, -1, 5, -1, 4, -1, 1, -1, -1, -1],
      [4, -1, 1, -1, 0, -1, -1, -1, 7, -1, 6, -1, 4, -1, -1, -1],
    ],
  ],
  cruising: [
    [
      [4, -1, -1, 7, -1, -1, 6, -1, 4, -1, -1, 2, -1, -1, -1, -1],
      [2, -1, -1, 4, -1, -1, 5, -1, 4, -1, -1, -1, -1, -1, -1, -1],
      [6, -1, -1, 7, -1, -1, 9, -1, 7, -1, -1, 6, -1, -1, -1, -1],
      [4, -1, -1, 2, -1, -1, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    ],
  ],
  garage: [
    [
      [5, -1, -1, -1, 4, -1, -1, 3, -1, -1, -1, -1, 1, -1, -1, -1],
      [3, -1, -1, -1, 4, -1, -1, 5, -1, -1, -1, -1, -1, -1, -1, -1],
      [7, -1, -1, -1, 5, -1, -1, 4, -1, -1, 3, -1, 1, -1, -1, -1],
      [3, -1, -1, -1, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    ],
  ],
};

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
    [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    [1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 0],
  ],
  garage: [
    [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  ],
};

const SNARE_BANK: Record<MusicMood, number[][]> = {
  race: [
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
  ],
  pursuit: [
    [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1],
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0],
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
    const progs = PROGRESSIONS[raw.mood];
    const prog = progs[raw.variant % progs.length];
    const basses = BASS_GROOVES[raw.mood];
    const melodies = MELODY_BANKS[raw.mood];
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
      chordProgression: prog.roots,
      chordQuality: prog.qualities,
      bassPattern: basses[raw.variant % basses.length],
      melodyPhrases: melodies[raw.variant % melodies.length],
      kickPattern: kicks[raw.variant % kicks.length],
      snarePattern: snares[raw.variant % snares.length],
      hatDensity: raw.mood === 'pursuit' ? 0.9 : raw.mood === 'race' ? 0.82 : raw.mood === 'cruising' ? 0.58 : 0.44,
      energy: raw.mood === 'pursuit' ? 0.94 : raw.mood === 'race' ? 0.9 : raw.mood === 'cruising' ? 0.68 : 0.56,
      swing: raw.mood === 'garage' ? 0.12 : raw.mood === 'cruising' ? 0.08 : 0.03,
    };
  });
})();

interface StoredCustomSongRecord {
  id: string;
  title: string;
  artist: string;
  durSec: number;
  blob: Blob;
  addedAt: number;
}

const CUSTOM_SONG_DB_NAME = 'redline_custom_songs_v1';
const CUSTOM_SONG_STORE = 'songs';

function openCustomSongDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(CUSTOM_SONG_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CUSTOM_SONG_STORE)) {
          db.createObjectStore(CUSTOM_SONG_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveCustomSongRecord(rec: StoredCustomSongRecord): Promise<void> {
  try {
    const db = await openCustomSongDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CUSTOM_SONG_STORE, 'readwrite');
      tx.objectStore(CUSTOM_SONG_STORE).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Graceful fallback if storage quota or private mode blocks IndexedDB
  }
}

async function loadCustomSongRecords(): Promise<StoredCustomSongRecord[]> {
  try {
    const db = await openCustomSongDb();
    if (!db) return [];
    const records = await new Promise<StoredCustomSongRecord[]>((resolve) => {
      const tx = db.transaction(CUSTOM_SONG_STORE, 'readonly');
      const req = tx.objectStore(CUSTOM_SONG_STORE).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as StoredCustomSongRecord[]) : [];
        resolve(list.sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0)));
      };
      req.onerror = () => resolve([]);
    });
    db.close();
    return records;
  } catch {
    return [];
  }
}

async function deleteCustomSongRecord(id: string): Promise<void> {
  try {
    const db = await openCustomSongDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CUSTOM_SONG_STORE, 'readwrite');
      tx.objectStore(CUSTOM_SONG_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

export class DynamicSoundtrack {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicMaster: GainNode | null = null;
  private speedbreakerFilter: BiquadFilterNode | null = null;
  private deckGainA: GainNode | null = null;
  private deckGainB: GainNode | null = null;
  private delaySendA: GainNode | null = null;
  private delaySendB: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private activeDeck: 'A' | 'B' = 'A';

  private currentMood: MusicMood = 'race';
  private currentTrack: SoundtrackEntry = FAIRHAVEN_SOUNDTRACK[0]; // Nine Thou (Fairhaven Mix) opening anthem
  private userPinnedTrack = false;
  private playedByMood: Record<MusicMood, Set<string>> = {
    race: new Set(),
    pursuit: new Set(),
    cruising: new Set(),
    garage: new Set(),
  };

  private stepIndex = 0; // 0..63 (4-bar musical phrase!)
  private nextStepTime = 0;
  private schedulerId: number | null = null;
  private muted = false;
  private enabled = true;
  private disposed = false;
  private listeners = new Set<(track: NowPlayingTrack) => void>();

  // Custom user-uploaded audio tracks (MP3 / WAV / OGG / M4A) persisted in IndexedDB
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
    void this.hydrateCustomSongs();
  }

  private async hydrateCustomSongs() {
    const saved = await loadCustomSongRecords();
    if (this.disposed || saved.length === 0) return;

    let addedAny = false;
    for (const rec of saved) {
      if (this.customTracks.some((c) => c.id === rec.id)) continue;
      if (!rec.blob) continue;
      const url = URL.createObjectURL(rec.blob);
      this.customTracks.push({
        id: rec.id,
        title: rec.title || 'Custom Track',
        artist: rec.artist || 'Your Custom Song',
        url,
        durSec: rec.durSec || 210,
      });
      addedAny = true;
    }

    if (addedAny && !this.activeCustomId && this.customTracks.length > 0) {
      const latest = this.customTracks[this.customTracks.length - 1];
      this.activeCustomId = latest.id;
      this.userPinnedTrack = true;
      if (this.ctx) {
        this.ensureCustomAudioElement();
        this.playActiveCustomAudio();
      }
      this.emitTrackChange();
    }
  }

  private ensureCustomAudioElement(): HTMLAudioElement {
    if (!this.customAudio) {
      const audioEl = new Audio();
      audioEl.loop = true;
      audioEl.preload = 'auto';
      // Do NOT set crossOrigin = 'anonymous' on local blob: URLs (avoids CORS zero-output traps in iframes)
      this.customAudio = audioEl;
    }
    return this.customAudio;
  }

  public attach(ctx: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer | null) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 16500;
    filter.Q.value = 0.7;

    // Gentle musical glue compressor on the music bus so chords + kick never distort
    const musicComp = ctx.createDynamicsCompressor();
    musicComp.threshold.value = -14;
    musicComp.knee.value = 18;
    musicComp.ratio.value = 3.5;
    musicComp.attack.value = 0.008;
    musicComp.release.value = 0.14;

    const master = ctx.createGain();
    master.gain.value = this.muted || !this.enabled ? 0 : 0.44;

    const gainA = ctx.createGain();
    gainA.gain.value = 1.0;
    const gainB = ctx.createGain();
    gainB.gain.value = 0.0;

    // Warm tempo-synced dub delay send for spatial synth leads & chords
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = (60 / this.currentTrack.bpm) * 0.75; // dotted 8th echo
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2100;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.28;
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.24;

    delay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);
    delayFilter.connect(delayWet);
    delayWet.connect(filter);

    const sendA = ctx.createGain();
    sendA.gain.value = 0.45;
    const sendB = ctx.createGain();
    sendB.gain.value = 0.0;
    sendA.connect(delay);
    sendB.connect(delay);

    gainA.connect(filter);
    gainB.connect(filter);
    filter.connect(musicComp);
    musicComp.connect(master);
    master.connect(destination);

    this.speedbreakerFilter = filter;
    this.musicMaster = master;
    this.deckGainA = gainA;
    this.deckGainB = gainB;
    this.delaySendA = sendA;
    this.delaySendB = sendB;
    this.delayNode = delay;
    this.activeDeck = 'A';

    // Wire custom song <audio> element into the same Speedbreaker filter + master gain bus
    const audioEl = this.ensureCustomAudioElement();
    if (!this.customSource) {
      try {
        const src = ctx.createMediaElementSource(audioEl);
        const cGain = ctx.createGain();
        cGain.gain.value = this.activeCustomId ? 1.95 : 0.0;
        src.connect(cGain);
        cGain.connect(filter);
        this.customSource = src;
        this.customGain = cGain;
      } catch {
        audioEl.volume = this.muted ? 0 : 0.72;
      }
    }
    if (this.activeCustomId) {
      this.playActiveCustomAudio();
    }

    this.nextStepTime = ctx.currentTime + 0.06;
    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(() => this.scheduleSteps(), 45);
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
    const total = FAIRHAVEN_SOUNDTRACK.length + this.customTracks.length;
    const customIdx = this.activeCustomId
      ? this.customTracks.findIndex((c) => c.id === this.activeCustomId)
      : -1;
    if (customIdx >= 0) {
      const c = this.customTracks[customIdx];
      return {
        id: c.id,
        index: FAIRHAVEN_SOUNDTRACK.length + customIdx + 1,
        total,
        title: c.title,
        artist: c.artist,
        mood: this.currentMood,
        bpm: 132,
        startSec: 0,
        endSec: c.durSec,
        durationLabel: fmtDur(c.durSec),
        isCustom: true,
      };
    }
    const t = this.currentTrack;
    return {
      id: t.id,
      index: t.index,
      total,
      title: t.title,
      artist: t.artist,
      mood: t.mood,
      bpm: t.bpm,
      startSec: t.startSec,
      endSec: t.endSec,
      durationLabel: t.durationLabel,
      isCustom: false,
    };
  }

  public getPlaylist(): NowPlayingTrack[] {
    const total = FAIRHAVEN_SOUNDTRACK.length + this.customTracks.length;
    const customList: NowPlayingTrack[] = this.customTracks.map((c, idx) => ({
      id: c.id,
      index: FAIRHAVEN_SOUNDTRACK.length + idx + 1,
      total,
      title: c.title,
      artist: c.artist,
      mood: this.currentMood,
      bpm: 132,
      startSec: 0,
      endSec: c.durSec,
      durationLabel: fmtDur(c.durSec),
      isCustom: true,
    }));
    const builtInList: NowPlayingTrack[] = FAIRHAVEN_SOUNDTRACK.map((t) => ({
      id: t.id,
      index: t.index,
      total,
      title: t.title,
      artist: t.artist,
      mood: t.mood,
      bpm: t.bpm,
      startSec: t.startSec,
      endSec: t.endSec,
      durationLabel: t.durationLabel,
      isCustom: false,
    }));
    return [...customList, ...builtInList];
  }

  public selectTrack(id: string): NowPlayingTrack {
    const custom = this.customTracks.find((c) => c.id === id);
    if (custom) {
      this.activeCustomId = custom.id;
      this.userPinnedTrack = true;
      this.ensureCustomAudioElement();
      this.playActiveCustomAudio();
      this.emitTrackChange();
      return this.getNowPlaying();
    }
    const builtIn = FAIRHAVEN_SOUNDTRACK.find((t) => t.id === id);
    if (builtIn) {
      this.stopActiveCustomAudio();
      this.userPinnedTrack = true;
      this.currentMood = builtIn.mood;
      this.playedByMood[builtIn.mood].add(builtIn.id);
      this.crossfadeTo(builtIn);
    }
    return this.getNowPlaying();
  }

  public removeCustomSong(id: string): NowPlayingTrack {
    const idx = this.customTracks.findIndex((c) => c.id === id);
    if (idx < 0) return this.getNowPlaying();
    const [removed] = this.customTracks.splice(idx, 1);
    URL.revokeObjectURL(removed.url);
    void deleteCustomSongRecord(id);

    if (this.activeCustomId === id) {
      if (this.customTracks.length > 0) {
        const nextCustom = this.customTracks[Math.min(idx, this.customTracks.length - 1)];
        this.activeCustomId = nextCustom.id;
        this.playActiveCustomAudio();
      } else {
        this.stopActiveCustomAudio();
        this.userPinnedTrack = false;
      }
    }
    this.emitTrackChange();
    return this.getNowPlaying();
  }

  public addCustomSong(file: File): NowPlayingTrack {
    const cleanTitle =
      file.name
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
    this.userPinnedTrack = true;

    const audioEl = this.ensureCustomAudioElement();
    audioEl.onloadedmetadata = () => {
      if (this.customAudio && Number.isFinite(this.customAudio.duration) && this.customAudio.duration > 1) {
        entry.durSec = Math.round(this.customAudio.duration);
        void saveCustomSongRecord({
          id: entry.id,
          title: entry.title,
          artist: entry.artist,
          durSec: entry.durSec,
          blob: file,
          addedAt: Date.now(),
        });
        this.emitTrackChange();
      }
    };

    void saveCustomSongRecord({
      id: entry.id,
      title: entry.title,
      artist: entry.artist,
      durSec: entry.durSec,
      blob: file,
      addedAt: Date.now(),
    });

    this.playActiveCustomAudio();
    this.emitTrackChange();
    return this.getNowPlaying();
  }

  public resumeActiveCustomIfNeeded() {
    if (this.activeCustomId && !this.muted && this.enabled) {
      this.ensureCustomAudioElement();
      this.playActiveCustomAudio();
    }
  }

  private playActiveCustomAudio() {
    const active = this.customTracks.find((c) => c.id === this.activeCustomId);
    if (!active || !this.customAudio) return;
    if (this.customAudio.src !== active.url) {
      this.customAudio.src = active.url;
      this.customAudio.currentTime = 0;
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      // Immediately duck built-in synth decks so there is zero tonal overlap with the user's song
      this.deckGainA?.gain.setTargetAtTime(0.0001, now, 0.04);
      this.deckGainB?.gain.setTargetAtTime(0.0001, now, 0.04);
      this.delaySendA?.gain.setTargetAtTime(0.0001, now, 0.04);
      this.delaySendB?.gain.setTargetAtTime(0.0001, now, 0.04);
      if (this.customGain) {
        this.customGain.gain.setTargetAtTime(1.95, now, 0.06);
      } else {
        this.customAudio.volume = this.muted || !this.enabled ? 0 : 0.72;
      }
    } else {
      this.customAudio.volume = this.muted || !this.enabled ? 0 : 0.72;
    }
    if (!this.muted && this.enabled) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx
          .resume()
          .then(() => {
            this.customAudio?.play().catch(() => {});
          })
          .catch(() => {
            this.customAudio?.play().catch(() => {});
          });
      } else {
        this.customAudio.play().catch(() => {});
      }
    }
  }

  private stopActiveCustomAudio() {
    this.activeCustomId = null;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.customGain) {
        this.customGain.gain.setTargetAtTime(0.0, now, 0.05);
      }
      // Restore active synth deck smoothly so built-in soundtrack resumes cleanly
      const activeDeckGain = this.activeDeck === 'A' ? this.deckGainA : this.deckGainB;
      const activeSend = this.activeDeck === 'A' ? this.delaySendA : this.delaySendB;
      activeDeckGain?.gain.setTargetAtTime(1.0, now, 0.08);
      activeSend?.gain.setTargetAtTime(0.45, now, 0.08);
      this.nextStepTime = now + 0.05;
    }
    if (this.customAudio && !this.customAudio.paused) {
      this.customAudio.pause();
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.musicMaster && this.ctx) {
      this.musicMaster.gain.setTargetAtTime(m || !this.enabled ? 0 : 0.44, this.ctx.currentTime, 0.05);
    }
    if (this.customAudio) {
      if (!this.customGain) {
        this.customAudio.volume = m || !this.enabled ? 0 : 0.72;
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
      active ? 340 : 16500,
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
    // Keep the user's uploaded custom song playing continuously across mood changes
    if (this.activeCustomId) {
      this.currentMood = mood;
      this.emitTrackChange();
      return;
    }
    // If the user explicitly picked a track, don't override it unless a high-intensity race/pursuit forces a fresh track
    if (this.userPinnedTrack && !forceFreshTrack) {
      return;
    }
    if (mood === this.currentMood && !forceFreshTrack) return;
    this.currentMood = mood;
    if (forceFreshTrack) {
      this.userPinnedTrack = false;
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
          this.userPinnedTrack = true;
          this.playActiveCustomAudio();
          this.emitTrackChange();
          return this.getNowPlaying();
        }
        // After the last custom track, return cleanly to built-in soundtrack
        this.stopActiveCustomAudio();
      } else {
        // From built-in track, cycle cleanly back to the user's first custom song
        this.activeCustomId = this.customTracks[0].id;
        this.userPinnedTrack = true;
        this.playActiveCustomAudio();
        this.emitTrackChange();
        return this.getNowPlaying();
      }
    }
    this.userPinnedTrack = true;
    const next = this.pickNextTrackForMood(this.currentMood);
    this.crossfadeTo(next);
    return this.getNowPlaying();
  }

  private crossfadeTo(track: SoundtrackEntry) {
    this.currentTrack = track;
    this.stepIndex = 0;

    if (this.delayNode && this.ctx) {
      const dottedEighth = Math.min(0.95, (60 / track.bpm) * 0.75);
      this.delayNode.delayTime.setTargetAtTime(dottedEighth, this.ctx.currentTime, 0.12);
    }

    // 1.1s smooth equal-power crossfade between dual decks
    if (this.ctx && this.deckGainA && this.deckGainB) {
      const now = this.ctx.currentTime;
      const incoming = this.activeDeck === 'A' ? this.deckGainB : this.deckGainA;
      const outgoing = this.activeDeck === 'A' ? this.deckGainA : this.deckGainB;
      const inSend = this.activeDeck === 'A' ? this.delaySendB : this.delaySendA;
      const outSend = this.activeDeck === 'A' ? this.delaySendA : this.delaySendB;
      this.activeDeck = this.activeDeck === 'A' ? 'B' : 'A';

      outgoing.gain.cancelScheduledValues(now);
      outgoing.gain.setValueAtTime(outgoing.gain.value, now);
      outgoing.gain.linearRampToValueAtTime(0.0001, now + 1.1);

      incoming.gain.cancelScheduledValues(now);
      incoming.gain.setValueAtTime(Math.max(0.0001, incoming.gain.value), now);
      incoming.gain.linearRampToValueAtTime(1.0, now + 1.1);

      if (outSend && inSend) {
        outSend.gain.cancelScheduledValues(now);
        outSend.gain.setValueAtTime(outSend.gain.value, now);
        outSend.gain.linearRampToValueAtTime(0.0001, now + 1.1);
        inSend.gain.cancelScheduledValues(now);
        inSend.gain.setValueAtTime(Math.max(0.0001, inSend.gain.value), now);
        inSend.gain.linearRampToValueAtTime(0.45, now + 1.1);
      }

      this.nextStepTime = now + 0.04;
    }

    this.emitTrackChange();
  }

  private getActiveDeckOutput(): GainNode | null {
    return this.activeDeck === 'A' ? this.deckGainA : this.deckGainB;
  }

  private getActiveDelaySend(): GainNode | null {
    return this.activeDeck === 'A' ? this.delaySendA : this.delaySendB;
  }

  private scheduleSteps() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.enabled || this.activeCustomId) {
      return;
    }
    const out = this.getActiveDeckOutput();
    if (!out) return;
    const send = this.getActiveDelaySend();

    const t = this.currentTrack;
    const stepDur = 60 / t.bpm / 4; // 16th-note grid
    const lookahead = 0.14;
    const now = this.ctx.currentTime;

    if (this.nextStepTime < now - 0.25) {
      this.nextStepTime = now + 0.04;
    }

    while (this.nextStepTime < now + lookahead) {
      const stepInBar = this.stepIndex % 16;
      const barIndex = Math.floor(this.stepIndex / 16) % 4;
      const swingOffset = stepInBar % 2 === 1 ? stepDur * t.swing : 0;
      this.triggerStep(barIndex, stepInBar, this.nextStepTime + swingOffset, stepDur, out, send, t);
      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private playChordPad(
    time: number,
    dur: number,
    chordRootHz: number,
    quality: 'min' | 'maj' | 'pow',
    mood: MusicMood,
    energy: number,
    out: GainNode,
    send: GainNode | null,
  ) {
    const ctx = this.ctx;
    if (!ctx) return;

    // Harmonic voicing: root + 3rd/5th + octave (warm in-tune voicing in midrange 160–480Hz)
    const baseHz = chordRootHz * 2; // shift up 1 octave from sub-bass into warm harmonic mid
    const intervals =
      quality === 'pow'
        ? [0, 7, 12]
        : quality === 'maj'
          ? [0, 4, 7, 12]
          : [0, 3, 7, 10]; // rich minor 7th for moody nocturnal sheen

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    const startCut = mood === 'race' ? 2100 : mood === 'pursuit' ? 1900 : mood === 'cruising' ? 1450 : 1100;
    flt.frequency.setValueAtTime(startCut, time);
    flt.frequency.exponentialRampToValueAtTime(Math.max(420, startCut * 0.42), time + dur);
    flt.Q.value = 0.9;

    const bus = ctx.createGain();
    const peak = (mood === 'race' ? 0.085 : mood === 'pursuit' ? 0.08 : 0.072) * energy;
    bus.gain.setValueAtTime(0.0008, time);
    bus.gain.linearRampToValueAtTime(peak, time + (mood === 'race' ? 0.025 : 0.09));
    bus.gain.exponentialRampToValueAtTime(0.001, time + dur);

    flt.connect(bus);
    bus.connect(out);
    if (send) bus.connect(send);

    const oscType: OscillatorType = mood === 'cruising' || mood === 'garage' ? 'triangle' : 'sawtooth';
    for (let i = 0; i < intervals.length; i++) {
      const noteHz = baseHz * Math.pow(2, intervals[i] / 12);
      const osc = ctx.createOscillator();
      osc.type = oscType;
      osc.frequency.setValueAtTime(noteHz, time);
      // Subtle warm chorus detune across chord voices
      osc.detune.setValueAtTime((i - (intervals.length - 1) / 2) * 5.5, time);
      osc.connect(flt);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    }
  }

  private triggerStep(
    bar: number,
    step: number,
    time: number,
    stepDur: number,
    out: GainNode,
    send: GainNode | null,
    track: SoundtrackEntry,
  ) {
    const ctx = this.ctx;
    if (!ctx) return;

    const chordSemi = track.chordProgression[bar % track.chordProgression.length];
    const chordQuality = track.chordQuality[bar % track.chordQuality.length];
    const chordRootHz = track.rootHz * Math.pow(2, chordSemi / 12);

    // 0. Harmonic 4-Bar Chord Bed (re-articulated cleanly on beat 1, plus rhythmic stab on beat 3 for Race)
    if (step === 0) {
      const chordDur = track.mood === 'race' ? stepDur * 7.5 : stepDur * 15.2;
      this.playChordPad(time, chordDur, chordRootHz, chordQuality, track.mood, track.energy, out, send);
    } else if (step === 8 && (track.mood === 'race' || track.mood === 'pursuit')) {
      this.playChordPad(time, stepDur * 6.5, chordRootHz, chordQuality, track.mood, track.energy * 0.85, out, send);
    }

    // 1. Layered Punchy Kick (sub body + subtle transient click)
    const isTurnaroundKick = bar === 3 && step === 14 && (track.mood === 'race' || track.mood === 'pursuit');
    if (track.kickPattern[step] || isTurnaroundKick) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.095);
      g.gain.setValueAtTime(0.42 * track.energy, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
      osc.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + 0.17);

      // Subtle beater click transient
      const click = ctx.createOscillator();
      const cg = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(620, time);
      click.frequency.exponentialRampToValueAtTime(140, time + 0.018);
      cg.gain.setValueAtTime(0.11 * track.energy, time);
      cg.gain.exponentialRampToValueAtTime(0.001, time + 0.022);
      click.connect(cg);
      cg.connect(out);
      click.start(time);
      click.stop(time + 0.025);
    }

    // 2. Layered Breakbeat Snare (200Hz drum body + crisp noise crack)
    const isFillSnare = bar === 3 && step === 15 && track.mood !== 'garage';
    if (track.snarePattern[step] || isFillSnare) {
      const tone = ctx.createOscillator();
      const tg = ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(215, time);
      tone.frequency.exponentialRampToValueAtTime(125, time + 0.065);
      tg.gain.setValueAtTime(0.16 * track.energy, time);
      tg.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
      tone.connect(tg);
      tg.connect(out);
      tone.start(time);
      tone.stop(time + 0.09);

      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(track.mood === 'pursuit' ? 2100 : 1650, time);
        bp.Q.value = 1.1;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18 * track.energy, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.125);
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(time);
        src.stop(time + 0.135);
      }
    }

    // 3. Groove Hi-Hats (closed + open off-beat sheen + bar-1 crash shimmer)
    if (this.noiseBuffer) {
      const isBar1Crash = bar === 0 && step === 0 && (track.mood === 'race' || track.mood === 'pursuit');
      const isOpenHat = step === 10 && track.hatDensity >= 0.7;
      const isClosedHat = step % 2 === 1 || (step % 4 === 2 && track.hatDensity > 0.65);

      if (isBar1Crash || isOpenHat || isClosedHat) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(isBar1Crash ? 5200 : isOpenHat ? 6400 : 7800, time);
        const g = ctx.createGain();
        const dur = isBar1Crash ? 0.34 : isOpenHat ? 0.14 : 0.036;
        const amp = (isBar1Crash ? 0.075 : isOpenHat ? 0.052 : step % 4 === 2 ? 0.044 : 0.026) * track.hatDensity;
        g.gain.setValueAtTime(amp, time);
        g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
        src.connect(hp);
        hp.connect(g);
        g.connect(out);
        src.start(time);
        src.stop(time + dur + 0.01);
      }
    }

    // 4. Tight Chord-Tracking Bassline (clean sub + warm filtered mid harmonic)
    const bassOffset = track.bassPattern[step];
    if (bassOffset !== -99) {
      const freq = chordRootHz * Math.pow(2, bassOffset / 12);
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const noteLen = stepDur * (track.mood === 'cruising' || track.mood === 'garage' ? 2.2 : 1.55);

      osc.type = track.mood === 'garage' || track.mood === 'cruising' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq, time);

      flt.type = 'lowpass';
      const cutPeak = track.mood === 'pursuit' ? 740 : track.mood === 'race' ? 620 : 380;
      flt.frequency.setValueAtTime(cutPeak, time);
      flt.frequency.exponentialRampToValueAtTime(145, time + noteLen);
      flt.Q.value = 1.6;

      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(0.24 * track.energy, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, time + noteLen);

      const subG = ctx.createGain();
      subG.gain.value = 0.55;

      osc.connect(flt);
      flt.connect(g);
      sub.connect(subG);
      subG.connect(g);
      g.connect(out);

      osc.start(time);
      sub.start(time);
      osc.stop(time + noteLen + 0.02);
      sub.stop(time + noteLen + 0.02);
    }

    // 5. Expressive 4-Bar Melodic Lead Hook (dual-detuned warm lead routed to dub delay!)
    const phrase = track.melodyPhrases[bar % track.melodyPhrases.length];
    const leadDeg = phrase[step];
    if (leadDeg >= 0) {
      const semi = track.scale[leadDeg % track.scale.length] + 24; // clear upper-mid melody octave
      const freq = track.rootHz * Math.pow(2, semi / 12);
      const noteLen = stepDur * (track.mood === 'cruising' || track.mood === 'garage' ? 2.6 : 1.75);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      const isSmooth = track.mood === 'cruising' || track.mood === 'garage';
      osc1.type = isSmooth ? 'triangle' : 'sawtooth';
      osc2.type = isSmooth ? 'sine' : 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq, time);
      osc1.detune.setValueAtTime(-6, time);
      osc2.detune.setValueAtTime(6, time);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(isSmooth ? 1850 : 2900, time);
      flt.frequency.exponentialRampToValueAtTime(isSmooth ? 720 : 1100, time + noteLen);
      flt.Q.value = 1.4;

      const peak = (isSmooth ? 0.085 : 0.095) * track.energy;
      g.gain.setValueAtTime(0.0008, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, time + noteLen);

      osc1.connect(flt);
      osc2.connect(flt);
      flt.connect(g);
      g.connect(out);
      if (send) g.connect(send);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + noteLen + 0.03);
      osc2.stop(time + noteLen + 0.03);
    }
  }

  public dispose() {
    this.disposed = true;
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

// Procedural Web Audio API synthesizer for progressive engine harmonics, gear shifts,
// turbo blow-off, aerodynamic speed wind rush, tires, nitrous, Doppler sirens, impacts,
// and the 28-track mood-tagged dynamic Fairhaven City soundtrack.

import { DynamicSoundtrack } from './soundtrack';
import type { MusicMood, NowPlayingTrack } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private soundtrack = new DynamicSoundtrack();
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private whineOsc: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private tunnelWetGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;
  private sirenPhase = 0;
  private prevNitrous = false;
  private prevSpeedbreaker = false;

  public getNowPlaying(): NowPlayingTrack {
    return this.soundtrack.getNowPlaying();
  }

  public getPlaylist(): NowPlayingTrack[] {
    return this.soundtrack.getPlaylist();
  }

  public setMusicMood(mood: MusicMood, forceFreshTrack = false) {
    this.soundtrack.setMood(mood, forceFreshTrack);
  }

  public skipTrack(): NowPlayingTrack {
    return this.soundtrack.skipTrack();
  }

  public selectTrack(id: string): NowPlayingTrack {
    this.unlock();
    return this.soundtrack.selectTrack(id);
  }

  public removeCustomSong(id: string): NowPlayingTrack {
    return this.soundtrack.removeCustomSong(id);
  }

  public addCustomSong(file: File): NowPlayingTrack {
    this.unlock();
    return this.soundtrack.addCustomSong(file);
  }

  public onTrackChange(cb: (track: NowPlayingTrack) => void): () => void {
    return this.soundtrack.onTrackChange(cb);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isRunning(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  public setMuted(m: boolean) {
    this.muted = m;
    this.soundtrack.setMuted(m);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.58, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state !== 'running') {
        this.ctx
          .resume()
          .then(() => {
            this.soundtrack.resumeActiveCustomIfNeeded();
          })
          .catch(() => {});
      } else {
        this.soundtrack.resumeActiveCustomIfNeeded();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Always resume immediately (Chrome & iframes often spawn AudioContext in suspended state!)
      if (ctx.state !== 'running') {
        ctx
          .resume()
          .then(() => {
            this.soundtrack.resumeActiveCustomIfNeeded();
          })
          .catch(() => {});
      }

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 12;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.12;
      limiter.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.58;
      master.connect(limiter);
      this.masterGain = master;

      // White noise buffer for tires, wind airflow, turbo blow-off, nitrous, crashes
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2.0, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Triple-layer throaty street engine + RPM-tracking lowpass filter
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 300;
      engFilter.Q.value = 2.4;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 46;
      osc1.connect(engFilter);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 92;
      osc2.connect(engFilter);
      osc2.start();

      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 28;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.55;
      subOsc.connect(subGain);
      subGain.connect(engFilter);
      subOsc.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineSubOsc = subOsc;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Subtle tunnel acoustic slapback echo (smoothly faded in while inside 3D tunnels)
      const tunnelDelay = ctx.createDelay(0.5);
      tunnelDelay.delayTime.value = 0.088;
      const tunnelFb = ctx.createGain();
      tunnelFb.gain.value = 0.34;
      const tunnelTone = ctx.createBiquadFilter();
      tunnelTone.type = 'bandpass';
      tunnelTone.frequency.value = 620;
      tunnelTone.Q.value = 0.9;
      const tunnelWet = ctx.createGain();
      tunnelWet.gain.value = 0;
      engGain.connect(tunnelDelay);
      tunnelDelay.connect(tunnelTone);
      tunnelTone.connect(tunnelFb);
      tunnelFb.connect(tunnelDelay);
      tunnelTone.connect(tunnelWet);
      tunnelWet.connect(master);
      this.tunnelWetGain = tunnelWet;

      // Straight-cut gear / supercharger whine (iconic M3 GTR signature!)
      const whineOsc = ctx.createOscillator();
      whineOsc.type = 'sine';
      whineOsc.frequency.value = 300;
      const whineGain = ctx.createGain();
      whineGain.gain.value = 0;
      whineOsc.connect(whineGain);
      whineGain.connect(master);
      whineOsc.start();
      this.whineOsc = whineOsc;
      this.whineGain = whineGain;

      // Continuous high-speed aerodynamic wind rush ("Speed Air Force")
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.85;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Police siren oscillator
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 680;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(master);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;

      // Continuous tire screech noise loop
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1650;
      screechFilter.Q.value = 5.5;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;
      noiseSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      noiseSrc.start();
      this.screechGain = screechGain;

      // Attach 28-track dynamic soundtrack to master audio bus
      this.soundtrack.attach(ctx, master, buf);

      this.started = true;
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public updateContinuous(params: {
    active: boolean;
    rpm: number;
    gear?: number;
    airflow?: number; // 0..1 aerodynamic wind rush
    shifting?: boolean;
    inTunnel?: boolean;
    throttle: boolean;
    nitrous: boolean;
    drifting: boolean;
    sirenActive: boolean;
    isGtr: boolean;
    speedbreaker: boolean;
    dt: number;
  }) {
    if (
      !this.started ||
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const pitchScale = params.speedbreaker ? 0.62 : 1.0;

    if (!params.active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.whineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.tunnelWetGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1, (params.rpm - 1000) / 7200));
    const gearDepth = 1 + Math.max(0, (params.gear ?? 1) - 1) * 0.035;
    const baseFreq = (42 + Math.pow(rpmNorm, 1.15) * 168) * gearDepth * pitchScale;

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.035);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.985, now, 0.035);
    this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);

    // Open up exhaust filter progressively as RPM rises so the climb sounds alive
    if (this.engineFilter) {
      const cutoff =
        (210 + rpmNorm * (params.throttle ? 980 : 420) + (params.inTunnel ? 240 : 0)) *
        (params.shifting ? 0.55 : 1.0);
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
    }

    const shiftDip = params.shifting ? 0.45 : 1.0;
    const targetVol =
      (params.throttle ? 0.13 + rpmNorm * 0.16 : 0.065 + rpmNorm * 0.055) * shiftDip;
    this.engineGain.gain.setTargetAtTime(targetVol, now, 0.035);
    this.tunnelWetGain?.gain.setTargetAtTime(params.inTunnel ? 0.42 : 0.0, now, 0.12);

    if (this.whineOsc && this.whineGain) {
      const whineFreq = (240 + rpmNorm * (params.isGtr ? 940 : 640)) * pitchScale;
      this.whineOsc.frequency.setTargetAtTime(whineFreq, now, 0.04);
      const whineVol =
        (params.nitrous
          ? 0.08
          : params.isGtr
            ? 0.014 + rpmNorm * 0.048
            : params.throttle
              ? rpmNorm * 0.02
              : 0) * shiftDip;
      this.whineGain.gain.setTargetAtTime(whineVol, now, 0.045);
    }

    // High-Speed Aerodynamic Airflow / Wind Rush layer
    if (this.windFilter && this.windGain) {
      const aero = Math.max(0, Math.min(1, params.airflow ?? 0));
      const windFreq = (240 + aero * 1180 + (params.nitrous ? 360 : 0)) * pitchScale;
      const windVol =
        aero > 0.03
          ? (0.015 + Math.pow(aero, 1.35) * 0.22 + (params.nitrous ? 0.06 : 0)) *
            (params.inTunnel ? 1.25 : 1.0)
          : 0;
      this.windFilter.frequency.setTargetAtTime(windFreq, now, 0.06);
      this.windGain.gain.setTargetAtTime(windVol, now, 0.07);
    }

    if (this.screechGain) {
      this.screechGain.gain.setTargetAtTime(params.drifting ? 0.095 : 0, now, 0.04);
    }

    // Nitrous ignition whoosh / exhaust backfire pop on release
    if (params.nitrous !== this.prevNitrous) {
      this.playNitrousPop(params.nitrous);
      this.prevNitrous = params.nitrous;
    }

    // Speedbreaker low-pass bass drop on soundtrack & acoustic cue
    if (params.speedbreaker !== this.prevSpeedbreaker) {
      this.soundtrack.setSpeedbreaker(params.speedbreaker);
      if (params.speedbreaker) {
        this.playBassImpact(0.85);
      }
      this.prevSpeedbreaker = params.speedbreaker;
    }

    if (this.sirenOsc && this.sirenGain) {
      if (params.sirenActive) {
        this.sirenPhase += params.dt * 2.8;
        // Subtle Doppler pitch modulation linked to vehicle airflow speed
        const doppler = 0.94 + Math.min(0.16, (params.airflow ?? 0) * 0.16);
        const wail = (640 + Math.sin(this.sirenPhase * Math.PI) * 290) * doppler;
        this.sirenOsc.frequency.setTargetAtTime(wail * pitchScale, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.055, now, 0.06);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  /** Nitrous oxide ignition surge whoosh (engaging) or twin-exhaust backfire pop (releasing) */
  public playNitrousPop(engaging: boolean) {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    if (engaging) {
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.18);
      filter.Q.value = 1.6;
    } else {
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + 0.12);
      filter.Q.value = 2.4;
    }

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(engaging ? 0.19 : 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (engaging ? 0.24 : 0.14));
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.26);
  }

  // Tactile mechanical gear shift thump + turbo blow-off whoosh / exhaust crackle
  public playGearShift(isUpshift: boolean, highRpm = true) {
    if (!this.started || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. Crisp mechanical gearbox engagement thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(isUpshift ? 135 : 175, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    thumpGain.gain.setValueAtTime(0.18, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.12);

    // 2. Turbo blow-off valve flutter & exhaust crackle on upshift
    if (this.noiseBuffer && isUpshift && highRpm) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.frequency.exponentialRampToValueAtTime(720, now + 0.16);
      bp.Q.value = 3.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.18);
    }
  }

  public playImpact(strength = 0.7) {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520 + strength * 600, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.24);

    const g = this.ctx.createGain();
    const vol = Math.min(0.45, 0.14 + strength * 0.32);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.28);
  }

  public playChime(type: 'checkpoint' | 'shift' | 'camera' | 'radio' | 'breaker' | 'victory') {
    if (!this.started || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (type === 'breaker') {
      this.playImpact(1.0);
    }

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.connect(g);
    g.connect(this.masterGain);

    if (type === 'checkpoint') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.06);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'shift') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(1420, now + 0.08);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'camera') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1280, now);
      osc.frequency.setValueAtTime(1640, now + 0.05);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === 'radio') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1120, now);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'victory') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.1);
      osc.frequency.setValueAtTime(784, now + 0.2);
      osc.frequency.setValueAtTime(1046, now + 0.3);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.start(now);
      osc.stop(now + 0.66);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.45);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.start(now);
      osc.stop(now + 0.5);
    }
  }

  /** Deep cinematic sub-bass impact for Blacklist 15 dossier reveals and Act transitions */
  public playBassImpact(intensity = 1.0) {
    if (!this.started || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    g.gain.setValueAtTime(Math.min(0.42, 0.26 * intensity), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.44);

    // Subtle crisp transient snap
    const snap = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(320, now);
    snap.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    sg.gain.setValueAtTime(0.14 * intensity, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    snap.connect(sg);
    sg.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.1);
  }

  /** Heavy metallic steel bar lock slam for locking Blacklist #14 through #1 */
  public playMetalSlam() {
    if (!this.started || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playImpact(0.95);
    [540, 815, 1290].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.24);
      g.gain.setValueAtTime(0.11 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  /** Garage starter ignition crank followed by a high-energy exhaust rev */
  public playIgnitionRev() {
    if (!this.started || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.linearRampToValueAtTime(86, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.65);
    osc.frequency.exponentialRampToValueAtTime(92, now + 1.15);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.65);
    filter.frequency.exponentialRampToValueAtTime(420, now + 1.15);
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.28);
  }

  /** Realistic car door latch click (opening) or heavy damped door thud (closing) */
  public playDoorLatch(closing: boolean) {
    if (!this.started || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (closing) {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.05);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }

  /** Metallic hand-slam onto a hot car hood */
  public playHoodSlam() {
    if (!this.started || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playImpact(0.7);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** Crisp minimal mechanical tick for AAA menu hover & carousel navigation */
  public playUiTick() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.024);
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /** Refined two-tone tactile click for AAA menu selection & part equip */
  public playUiConfirm() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.055);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Crisp metallic steel-latch release + ascending harmonic chime when a Direct Boss Race unlocks */
  public playBossUnlock() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sharp metallic bolt release click
    const bolt = this.ctx.createOscillator();
    const boltGain = this.ctx.createGain();
    bolt.type = 'triangle';
    bolt.frequency.setValueAtTime(1920, now);
    bolt.frequency.exponentialRampToValueAtTime(480, now + 0.055);
    boltGain.gain.setValueAtTime(0.14, now);
    boltGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    bolt.connect(boltGain);
    boltGain.connect(this.masterGain);
    bolt.start(now);
    bolt.stop(now + 0.07);

    // 2. Twin metallic ring harmonics (steel vault unlock shimmer)
    const freqs = [880, 1320, 1760];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + 0.045 + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.015, t0 + 0.28);
      g.gain.setValueAtTime(0.11 / (idx * 0.4 + 1), t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });

    // 3. Subtle sub-bass confirmation weight
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now + 0.04);
    sub.frequency.exponentialRampToValueAtTime(52, now + 0.28);
    subG.gain.setValueAtTime(0.18, now + 0.04);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now + 0.04);
    sub.stop(now + 0.32);
  }

  public dispose() {
    this.soundtrack.dispose();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineSubOsc?.stop();
      this.whineOsc?.stop();
      this.sirenOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.started = false;
  }
}

import {
  STAGE_BGM_THEMES,
  type BgmInstrument,
  type BgmTrackId,
  type DrumHit,
  type StageBgmTheme,
} from './bgmData';
import type { Move } from '../types/battle';

export type UiMenuSoundKind =
  | 'FIGHT'
  | 'BAG'
  | 'SWITCH'
  | 'RUN'
  | 'BACK'
  | 'GIMMICK'
  | 'MOVE'
  | 'CONFIRM';

export type GimmickSfxKind =
  | 'MEGA'
  | 'TERA'
  | 'PRIMAL'
  | 'BOND'
  | 'ZYGARDE'
  | 'HERO'
  | 'FUSION';

class BattleSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private _muted = false;

  // BGM lookahead scheduler state
  private currentStage: BgmTrackId | null = null;
  private bgmPlaying = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private nextNoteTime = 0;
  private unlockBound = false;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(val ? 0 : 1, this.ctx.currentTime, 0.02);
    }
    if (val) {
      this.stopSchedulerOnly();
    } else if (this.currentStage && !this.bgmPlaying) {
      this.startScheduler();
    }
  }

  private bindUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (this._muted) return;
      const ctx = this.ensureCtx(true);
      if (ctx && ctx.state === 'running' && this.currentStage && !this.bgmPlaying) {
        this.startScheduler();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private ensureCtx(allowWhenMuted = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this._muted && !allowWhenMuted) return null;
    this.bindUnlock();

    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
      comp.knee.setValueAtTime(18, this.ctx.currentTime);
      comp.ratio.setValueAtTime(4, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.005, this.ctx.currentTime);
      comp.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this._muted ? 0 : 1, this.ctx.currentTime);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.setValueAtTime(0.36, this.ctx.currentTime);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.95, this.ctx.currentTime);

      this.bgmGain.connect(comp);
      this.sfxGain.connect(comp);
      comp.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Build reusable white-noise buffer for drums & swoosh UI SFX
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sampleRate, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < sampleRate; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (!this._muted && this.currentStage && !this.bgmPlaying) {
            this.startScheduler();
          }
        })
        .catch(() => {});
    }

    return this.ctx;
  }

  private getSfxDest(): { ctx: AudioContext; dest: AudioNode } | null {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return null;
    return { ctx, dest: this.sfxGain };
  }

  // -------------------------------------------------------------------------
  // Main-series Boss & Victory BGM Engine
  // -------------------------------------------------------------------------

  public playBgm(track: BgmTrackId): void {
    const stageChanged = this.currentStage !== track;
    this.currentStage = track;
    this.bindUnlock();

    if (stageChanged) {
      this.bgmStep = 0;
    }

    if (this._muted) return;

    const ctx = this.ensureCtx();
    if (!ctx) return;

    if (stageChanged || !this.bgmPlaying) {
      this.stopSchedulerOnly();
      if (ctx.state === 'running') {
        this.startScheduler();
      }
    }
  }

  public stopBgm(clearStage = false): void {
    this.stopSchedulerOnly();
    if (clearStage) {
      this.currentStage = null;
      this.bgmStep = 0;
    }
  }

  private stopSchedulerOnly(): void {
    this.bgmPlaying = false;
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startScheduler(): void {
    if (this._muted || !this.currentStage) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    this.stopSchedulerOnly();
    this.bgmPlaying = true;
    this.nextNoteTime = ctx.currentTime + 0.05;

    const tick = () => {
      if (!this.bgmPlaying || this._muted || !this.currentStage || !this.ctx) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const theme = STAGE_BGM_THEMES[this.currentStage];
      const stepSec = 60 / theme.bpm / 4; // 16th-note duration

      while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
        this.scheduleStep(theme, this.bgmStep, this.nextNoteTime, stepSec);
        this.nextNoteTime += stepSec;
        this.bgmStep += 1;
        if (this.bgmStep >= theme.totalSteps) {
          this.bgmStep = theme.loopStartStep;
        }
      }
    };

    tick();
    this.bgmTimer = window.setInterval(tick, 35);
  }

  private scheduleStep(
    theme: StageBgmTheme,
    step: number,
    time: number,
    stepSec: number
  ): void {
    if (!this.ctx || !this.bgmGain) return;

    const leadEv = theme.lead[step];
    if (leadEv) {
      this.playBgmVoice(
        theme.leadInst,
        leadEv.freq,
        time,
        leadEv.steps * stepSec * 0.92,
        theme.leadGain * (leadEv.vel ?? 1)
      );
    }

    const harmEv = theme.harmony[step];
    if (harmEv) {
      this.playBgmVoice(
        theme.harmonyInst,
        harmEv.freq,
        time,
        harmEv.steps * stepSec * 0.9,
        theme.harmonyGain * (harmEv.vel ?? 1)
      );
    }

    const arpEv = theme.arp[step];
    if (arpEv) {
      this.playBgmVoice(
        theme.arpInst,
        arpEv.freq,
        time,
        arpEv.steps * stepSec * 0.85,
        theme.arpGain * (arpEv.vel ?? 1)
      );
    }

    const bassEv = theme.bass[step];
    if (bassEv) {
      this.playBgmVoice(
        theme.bassInst,
        bassEv.freq,
        time,
        bassEv.steps * stepSec * 0.88,
        theme.bassGain * (bassEv.vel ?? 1)
      );
    }

    const drum = theme.drums[step];
    if (drum && drum !== '.') {
      this.playBgmDrum(drum, time, theme.drumGain);
    }
  }

  private playBgmVoice(
    inst: BgmInstrument,
    freq: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx || !this.bgmGain || freq <= 0) return;
    const ctx = this.ctx;
    const dest = this.bgmGain;

    if (inst === 'piano') {
      // Cynthia-style sharp grand piano / harpsichord attack
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq * 2, time);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.26, time);
      g2.gain.exponentialRampToValueAtTime(0.02, time + Math.min(dur, 0.14));

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(7200, freq * 6.5), time);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(850, freq * 2),
        time + Math.max(0.08, dur)
      );

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.006);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol * 0.25), time + dur * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.04);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.05);
      osc2.stop(time + dur + 0.05);
      return;
    }

    if (inst === 'saw_brass') {
      // Rich HGSS/USUM brassy dual-detuned sawtooth lead
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 1.0045, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, time);
      filter.frequency.exponentialRampToValueAtTime(3600, time + 0.035);
      filter.frequency.exponentialRampToValueAtTime(1900, time + dur);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * 0.65, time + 0.015);
      gain.gain.setValueAtTime(vol * 0.55, time + Math.max(0.02, dur * 0.75));
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.03);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.04);
      osc2.stop(time + dur + 0.04);
      return;
    }

    if (inst === 'bell') {
      // Unova N crystalline bell/chime synth
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      const g2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, time);

      g2.gain.setValueAtTime(0.28, time);
      g2.gain.exponentialRampToValueAtTime(0.001, time + Math.min(dur, 0.12));

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.06);

      osc1.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.07);
      osc2.stop(time + dur + 0.07);
      return;
    }

    if (inst === 'organ') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq * 2, time);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.22, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * 0.7, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.04);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.05);
      osc2.stop(time + dur + 0.05);
      return;
    }

    if (inst === 'bass_synth' || inst === 'bass_slap') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, time);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(inst === 'bass_slap' ? 0.52 : 0.35, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(inst === 'bass_slap' ? 1400 : 750, time);
      filter.frequency.exponentialRampToValueAtTime(240, time + Math.min(dur, 0.16));

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.005);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.3), time + dur * 0.85);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.02);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.03);
      osc2.stop(time + dur + 0.03);
      return;
    }

    if (inst === 'flute') {
      // Serene Mt. Silver snowy summit flute with gentle legato swell
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const g2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, time);

      g2.gain.setValueAtTime(0.16, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(2600, freq * 3.5), time);

      const att = Math.min(0.055, dur * 0.25);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * 0.92, time + att);
      gain.gain.setValueAtTime(vol * 0.85, time + Math.max(att + 0.01, dur * 0.78));
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.12);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.14);
      osc2.stop(time + dur + 0.14);
      return;
    }

    if (inst === 'pad_strings') {
      // Warm calm wintry string ensemble pad
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 1.0035, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1150, time);

      const att = Math.min(0.12, dur * 0.3);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * 0.72, time + att);
      gain.gain.setValueAtTime(vol * 0.65, time + Math.max(att + 0.01, dur * 0.75));
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.18);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.2);
      osc2.stop(time + dur + 0.2);
      return;
    }

    if (inst === 'celesta') {
      // Delicate snow-crystal celesta / music-box shimmer
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      const g2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, time);

      g2.gain.setValueAtTime(0.24, time);
      g2.gain.exponentialRampToValueAtTime(0.001, time + Math.min(dur + 0.08, 0.22));

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * 0.85, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.22);

      osc1.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.24);
      osc2.stop(time + dur + 0.24);
      return;
    }

    if (inst === 'soft_bass') {
      // Warm gentle contrabass / cello sustain
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const g2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, time);
      g2.gain.setValueAtTime(0.25, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, time);

      const att = Math.min(0.03, dur * 0.2);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * 0.88, time + att);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.45), time + dur * 0.82);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.1);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.12);
      osc2.stop(time + dur + 0.12);
      return;
    }

    // Default chiptune 'pulse' or 'square'
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);

    if (inst === 'pulse') {
      // Slight chorus octave harmonic for GBA/DS punch
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(freq * 1.003, time);
      subGain.gain.setValueAtTime(0.32, time);
      sub.connect(subGain);
      subGain.connect(filter);
      sub.start(time);
      sub.stop(time + dur + 0.03);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(inst === 'pulse' ? 4200 : 3000, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol * 0.65, time + 0.007);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol * 0.35), time + dur * 0.78);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.025);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playBgmDrum(hit: DrumHit, time: number, vol: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const ctx = this.ctx;
    const dest = this.bgmGain;

    if (hit === 'K' || hit === 'KS') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
      gain.gain.setValueAtTime(vol * 1.35, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 0.12);
    }

    if ((hit === 'S' || hit === 'KS') && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1950, time);
      filter.Q.setValueAtTime(0.9, time);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol * 0.95, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(time);
      src.stop(time + 0.12);

      // Snare body tone
      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(210, time);
      body.frequency.exponentialRampToValueAtTime(105, time + 0.05);
      bg.gain.setValueAtTime(vol * 0.5, time);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
      body.connect(bg);
      bg.connect(dest);
      body.start(time);
      body.stop(time + 0.07);
    }

    if ((hit === 'H' || hit === 'O' || hit === 'C') && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(hit === 'C' ? 4200 : 6500, time);
      const gain = ctx.createGain();
      const dur = hit === 'C' ? 0.38 : hit === 'O' ? 0.14 : 0.04;
      const amp = hit === 'C' ? vol * 0.8 : hit === 'O' ? vol * 0.45 : vol * 0.28;
      gain.gain.setValueAtTime(amp, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(time);
      src.stop(time + dur + 0.02);
    }
  }

  // -------------------------------------------------------------------------
  // Flashy & Layered UI / Battle Sound Effects
  // -------------------------------------------------------------------------

  private playTone(
    freqStart: number,
    freqEnd: number,
    delay: number,
    dur: number,
    type: OscillatorType,
    vol: number
  ): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playNoiseSwoosh(
    freqStart: number,
    freqEnd: number,
    delay: number,
    dur: number,
    vol: number,
    filterType: BiquadFilterType = 'bandpass'
  ): void {
    const out = this.getSfxDest();
    if (!out || !this.noiseBuffer) return;
    const { ctx, dest } = out;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, freqEnd), t + dur);
    filter.Q.setValueAtTime(2.2, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private playCrackleBurst(
    delay: number,
    centerFreq: number,
    dur: number,
    vol: number,
    q = 4.5,
    filterType: BiquadFilterType = 'bandpass'
  ): void {
    const out = this.getSfxDest();
    if (!out || !this.noiseBuffer) return;
    const { ctx, dest } = out;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(centerFreq, t);
    filter.Q.setValueAtTime(q, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + Math.min(0.004, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + dur + 0.015);
  }

  /**
   * Flashy, layered UI button SFX for Battle Command panels (싸운다, 가방, 포켓몬, 도망간다, 기믹, 기술, 뒤로)
   */
  public uiMenu(kind: UiMenuSoundKind, armed = true): void {
    const out = this.getSfxDest();
    if (!out) return;

    switch (kind) {
      case 'FIGHT': {
        // Sharp metallic sword-unsheathe + heroic ascending triad shimmer
        this.playNoiseSwoosh(1800, 6200, 0, 0.09, 0.09, 'bandpass');
        this.playTone(587.33, 659.25, 0, 0.06, 'sawtooth', 0.065);
        this.playTone(880, 880, 0.025, 0.09, 'triangle', 0.09);
        this.playTone(1174.66, 1174.66, 0.05, 0.12, 'triangle', 0.085);
        this.playTone(1760, 1760, 0.075, 0.18, 'sine', 0.075);
        break;
      }

      case 'BAG': {
        // Cheerful RPG pouch unzip + sparkling crystal arpeggio
        this.playNoiseSwoosh(900, 3400, 0, 0.07, 0.065, 'bandpass');
        this.playTone(523.25, 523.25, 0, 0.08, 'triangle', 0.08);
        this.playTone(659.25, 659.25, 0.032, 0.09, 'triangle', 0.085);
        this.playTone(783.99, 783.99, 0.064, 0.11, 'sine', 0.09);
        this.playTone(1046.5, 1318.5, 0.095, 0.17, 'sine', 0.075);
        break;
      }

      case 'SWITCH': {
        // Futuristic Pokéball party-deck digital sweep + twin harmonic blips
        this.playNoiseSwoosh(1200, 4800, 0, 0.11, 0.07, 'bandpass');
        this.playTone(440, 987.77, 0, 0.09, 'sine', 0.09);
        this.playTone(739.99, 739.99, 0.04, 0.09, 'triangle', 0.08);
        this.playTone(1174.66, 1174.66, 0.075, 0.16, 'sine', 0.085);
        this.playTone(1479.98, 1479.98, 0.105, 0.18, 'sine', 0.06);
        break;
      }

      case 'RUN': {
        // Swift wind dash sweep + snappy retreat double-chirp
        this.playNoiseSwoosh(3600, 650, 0, 0.16, 0.1, 'bandpass');
        this.playTone(987.77, 659.25, 0, 0.075, 'triangle', 0.09);
        this.playTone(783.99, 440, 0.06, 0.11, 'triangle', 0.08);
        this.playTone(1567.98, 783.99, 0.02, 0.08, 'sine', 0.05);
        break;
      }

      case 'BACK': {
        // Clean reverse crystal shimmer
        this.playTone(1174.66, 987.77, 0, 0.06, 'triangle', 0.075);
        this.playTone(880, 659.25, 0.035, 0.09, 'sine', 0.07);
        break;
      }

      case 'GIMMICK': {
        if (armed) {
          // Radiant Mega/Tera crystal resonance burst
          this.playNoiseSwoosh(1400, 7000, 0, 0.16, 0.075, 'bandpass');
          this.playTone(196, 392, 0, 0.18, 'triangle', 0.08);
          [523.25, 659.25, 783.99, 987.77, 1318.51].forEach((f, idx) => {
            this.playTone(f, f * 1.01, idx * 0.032, 0.22, 'sine', 0.07);
          });
        } else {
          // Crisp crystal disarm
          this.playTone(987.77, 659.25, 0, 0.08, 'sine', 0.07);
          this.playTone(659.25, 440, 0.04, 0.11, 'triangle', 0.065);
        }
        break;
      }

      case 'MOVE': {
        // Punchy command lock-in + sparkling impact fanfare
        this.playNoiseSwoosh(1600, 5600, 0, 0.08, 0.08, 'highpass');
        this.playTone(220, 110, 0, 0.08, 'triangle', 0.11);
        this.playTone(880, 880, 0.01, 0.07, 'triangle', 0.09);
        this.playTone(1108.73, 1108.73, 0.038, 0.1, 'triangle', 0.085);
        this.playTone(1760, 1760, 0.068, 0.18, 'sine', 0.08);
        break;
      }

      case 'CONFIRM': {
        // Satisfying sparkling confirm triad
        this.playTone(739.99, 739.99, 0, 0.07, 'triangle', 0.085);
        this.playTone(987.77, 987.77, 0.035, 0.1, 'sine', 0.085);
        this.playTone(1479.98, 1479.98, 0.07, 0.16, 'sine', 0.075);
        break;
      }
    }
  }

  public click(): void {
    // Upgraded general UI click: sparkling crystal double-chime
    this.playTone(783.99, 987.77, 0, 0.055, 'triangle', 0.075);
    this.playTone(1318.51, 1567.98, 0.025, 0.095, 'sine', 0.06);
  }

  private duckBgm(durationSec = 1.25): void {
    if (!this.ctx || !this.bgmGain || this._muted) return;
    const now = this.ctx.currentTime;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
    this.bgmGain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    this.bgmGain.gain.setValueAtTime(0.14, now + Math.max(0.2, durationSec - 0.35));
    this.bgmGain.gain.linearRampToValueAtTime(0.36, now + durationSec);
  }

  /**
   * Epic multi-phase transformation soundscapes synced with playEvoFx (charge 0..0.56s -> burst 0.56s+)
   */
  public playGimmickSfx(kind: GimmickSfxKind, monId?: number): void {
    const out = this.getSfxDest();
    if (!out) return;
    this.duckBgm(1.55);

    switch (kind) {
      case 'MEGA': {
        this.duckBgm(1.9);
        // Stage 1 (0..0.34s): Keystone chime + heavy stone cocoon encasing Pokémon
        this.playTone(1318.51, 1318.51, 0.0, 0.16, 'sine', 0.11);
        this.playTone(1975.53, 1975.53, 0.03, 0.18, 'sine', 0.08);
        this.playNoiseSwoosh(1600, 320, 0.08, 0.24, 0.12, 'lowpass');
        this.playTone(145, 52, 0.18, 0.2, 'triangle', 0.15);
        this.playCrackleBurst(0.2, 1200, 0.09, 0.12, 2.2, 'bandpass');
        // Stage 2 (0.34..0.77s): Glowing purple light & pressure cracks building inside the stone
        this.playTone(220, 620, 0.34, 0.43, 'sine', 0.1);
        this.playNoiseSwoosh(600, 4800, 0.36, 0.41, 0.11, 'bandpass');
        // Stage 3 (0.78s): Stone Cocoon Shatters + DNA Double Helix Spiral!
        this.playCrackleBurst(0.78, 2400, 0.18, 0.24, 2.0, 'bandpass');
        this.playTone(165, 38, 0.78, 0.24, 'triangle', 0.2);
        this.playNoiseSwoosh(3200, 900, 0.78, 0.28, 0.15, 'highpass');
        const dna = [392.0, 493.88, 587.33, 739.99, 880, 1174.66, 1479.98];
        dna.forEach((f, idx) => {
          this.playTone(f, f * 1.015, 0.8 + idx * 0.042, 0.18, 'triangle', 0.09);
          this.playTone(f * 2, f * 2, 0.8 + idx * 0.042, 0.14, 'sine', 0.045);
        });
        // Stage 4 (1.07s): Mega Evolution Explosion + Blazing Fanfare Chord
        this.playTone(145, 34, 1.07, 0.44, 'sine', 0.23);
        this.playNoiseSwoosh(3600, 400, 1.07, 0.45, 0.16, 'bandpass');
        [293.66, 440, 587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
          this.playTone(f, f, 1.07 + idx * 0.015, 0.65, idx < 2 ? 'sawtooth' : 'triangle', idx < 2 ? 0.065 : 0.085);
        });
        [1760, 2349.32, 2959.96].forEach((f, idx) => {
          this.playTone(f, f * 1.01, 1.18 + idx * 0.06, 0.34, 'sine', 0.06);
        });
        break;
      }

      case 'TERA': {
        // Phase 1 (0..0.56s): Terastal Orb radiant crystal spiral
        this.playNoiseSwoosh(1800, 8200, 0.0, 0.54, 0.09, 'bandpass');
        const prism = [659.25, 830.61, 987.77, 1244.51, 1479.98, 1975.53, 2637.02];
        prism.forEach((f, idx) => {
          this.playTone(f, f * 1.005, idx * 0.072, 0.24, 'sine', 0.085);
          this.playTone(f * 1.5, f * 1.5, idx * 0.072 + 0.02, 0.18, 'triangle', 0.04);
        });
        // Phase 2 (0.56s): Crystalline Jewel Shatter + Prismatic Crown Chord
        this.playNoiseSwoosh(6800, 1400, 0.56, 0.36, 0.15, 'highpass');
        this.playTone(180, 48, 0.56, 0.34, 'sine', 0.18);
        [329.63, 493.88, 659.25, 830.61, 987.77, 1244.51, 1661.22].forEach((f, idx) => {
          this.playTone(f, f, 0.56 + idx * 0.018, 0.72, 'sine', 0.075);
        });
        [2489.02, 3322.44, 2959.96, 3951.07].forEach((f, idx) => {
          this.playTone(f, f, 0.62 + idx * 0.055, 0.25, 'sine', 0.055);
        });
        break;
      }

      case 'PRIMAL': {
        // Phase 1 (0..0.56s): Primordial tectonic/oceanic drone & orb pulse
        this.playTone(55, 110, 0.0, 0.55, 'sawtooth', 0.11);
        this.playNoiseSwoosh(240, 1900, 0.02, 0.54, 0.13, 'lowpass');
        [130.81, 196.0, 261.63, 392.0, 523.25].forEach((f, idx) => {
          this.playTone(f, f * 1.02, 0.05 + idx * 0.095, 0.26, 'sawtooth', 0.075);
        });
        // Phase 2 (0.56s): Ancient Cataclysmic Surge
        this.playTone(110, 28, 0.56, 0.55, 'sine', 0.24);
        this.playNoiseSwoosh(2200, 260, 0.56, 0.52, 0.18, 'bandpass');
        [130.81, 196.0, 261.63, 329.63, 392.0, 523.25, 783.99].forEach((f, idx) => {
          this.playTone(f, f, 0.56 + idx * 0.015, 0.74, idx < 3 ? 'sawtooth' : 'triangle', 0.075);
        });
        break;
      }

      case 'BOND': {
        // Phase 1 (0..0.56s): Twin sync heartbeat + rushing ninja water vortex
        this.playTone(95, 42, 0.02, 0.16, 'sine', 0.2);
        this.playTone(105, 45, 0.24, 0.16, 'sine', 0.22);
        this.playNoiseSwoosh(800, 5200, 0.08, 0.48, 0.11, 'bandpass');
        [329.63, 493.88, 659.25, 783.99, 987.77, 1318.51].forEach((f, idx) => {
          this.playTone(f, f, 0.1 + idx * 0.075, 0.2, 'triangle', 0.08);
        });
        // Phase 2 (0.56s): Shuriken slash chime + blazing bond crest
        this.playNoiseSwoosh(4800, 1200, 0.56, 0.28, 0.15, 'bandpass');
        this.playTone(150, 38, 0.56, 0.36, 'sine', 0.2);
        this.playTone(1760, 2637.02, 0.56, 0.22, 'sine', 0.08);
        [329.63, 493.88, 659.25, 830.61, 987.77, 1318.51].forEach((f, idx) => {
          this.playTone(f, f, 0.57 + idx * 0.016, 0.62, 'triangle', 0.08);
        });
        break;
      }

      case 'ZYGARDE': {
        // Phase 1 (0..0.56s): Rapid hexagonal cellular lock-in swarm
        this.playNoiseSwoosh(600, 4200, 0.0, 0.55, 0.1, 'bandpass');
        for (let i = 0; i < 10; i++) {
          const f = 330 * Math.pow(1.13, i);
          this.playTone(f, f * 1.04, i * 0.05, 0.09, 'square', 0.055);
        }
        // Phase 2 (0.56s): Titanic Complete Form Lock-in
        this.playTone(125, 32, 0.56, 0.5, 'sine', 0.24);
        this.playNoiseSwoosh(2600, 380, 0.56, 0.44, 0.16, 'bandpass');
        [220, 329.63, 440, 554.37, 659.25, 880].forEach((f, idx) => {
          this.playTone(f, f, 0.56 + idx * 0.016, 0.68, idx < 2 ? 'sawtooth' : 'triangle', 0.08);
        });
        break;
      }

      case 'HERO': {
        const isZacian = monId === 888 || monId === 10188;
        if (isZacian) {
          // Phase 1 (0..0.56s): Twin sword unsheathe swishes & steel blade shimmer
          this.playNoiseSwoosh(2400, 7800, 0.0, 0.24, 0.1, 'bandpass');
          this.playNoiseSwoosh(2600, 8200, 0.18, 0.24, 0.1, 'bandpass');
          this.playTone(1318.51, 2093.0, 0.02, 0.22, 'sine', 0.085);
          this.playTone(1567.98, 2637.02, 0.2, 0.22, 'sine', 0.085);
          // Phase 2 (0.56s): Twin crossed Excalibur sword clash + noble fanfare
          this.playCrackleBurst(0.56, 4600, 0.09, 0.18, 2.4, 'highpass');
          this.playCrackleBurst(0.65, 5200, 0.09, 0.16, 2.6, 'highpass');
          this.playNoiseSwoosh(1800, 8400, 0.56, 0.26, 0.15, 'bandpass');
          this.playTone(1760, 1760, 0.56, 0.42, 'sine', 0.095);
          this.playTone(2349.32, 2349.32, 0.65, 0.36, 'sine', 0.08);
          this.playTone(150, 38, 0.56, 0.4, 'sine', 0.21);
          [293.66, 440, 587.33, 880, 1174.66].forEach((f, idx) => {
            this.playTone(f, f, 0.58 + idx * 0.018, 0.66, idx < 2 ? 'sawtooth' : 'triangle', 0.075);
          });
        } else {
          // Phase 1 (0..0.56s): Twin armored iron shield plates locking in
          this.playCrackleBurst(0.06, 1750, 0.045, 0.15, 2.0, 'bandpass');
          this.playTone(165, 88, 0.06, 0.14, 'triangle', 0.13);
          this.playCrackleBurst(0.28, 1950, 0.045, 0.16, 2.0, 'bandpass');
          this.playTone(196, 98, 0.28, 0.15, 'triangle', 0.14);
          this.playNoiseSwoosh(320, 1800, 0.05, 0.46, 0.11, 'lowpass');
          // Phase 2 (0.56s): Heavy Aegis Bastion Shield-Block CLANG-THUNK + royal brass chord
          this.playCrackleBurst(0.56, 2200, 0.065, 0.24, 1.8, 'bandpass');
          [311.13, 466.16, 783.99].forEach((f) => {
            this.playTone(f, f * 0.985, 0.56, 0.24, 'triangle', 0.09);
          });
          this.playTone(125, 28, 0.56, 0.5, 'sine', 0.24);
          [196.0, 293.66, 392.0, 493.88, 783.99].forEach((f, idx) => {
            this.playTone(f, f, 0.58 + idx * 0.018, 0.72, idx < 2 ? 'sawtooth' : 'triangle', 0.08);
          });
        }
        break;
      }

      case 'FUSION': {
        // Phase 1 (0..0.56s): DNA Splicers twin ice+flame/lightning spiral resonance
        this.playNoiseSwoosh(650, 5600, 0.0, 0.54, 0.12, 'bandpass');
        this.playTone(110, 329.63, 0.02, 0.52, 'sawtooth', 0.085);
        const helixA = [329.63, 440, 554.37, 659.25, 880, 1108.73];
        const helixB = [246.94, 329.63, 415.3, 493.88, 659.25, 830.61];
        helixA.forEach((f, idx) => {
          this.playTone(f, f * 1.02, 0.04 + idx * 0.082, 0.2, 'triangle', 0.085);
          this.playTone(helixB[idx], helixB[idx] * 1.02, 0.06 + idx * 0.082, 0.2, 'sine', 0.075);
        });
        // Phase 2 (0.56s): Crystalline Absofusion Impact + Unova Dragon Chord
        this.playTone(135, 30, 0.56, 0.54, 'sine', 0.24);
        this.playNoiseSwoosh(4800, 320, 0.56, 0.5, 0.17, 'bandpass');
        this.playCrackleBurst(0.56, 5200, 0.18, 0.14, 3.2, 'highpass');
        [164.81, 246.94, 329.63, 415.3, 493.88, 659.25, 987.77].forEach((f, idx) => {
          this.playTone(f, f, 0.56 + idx * 0.015, 0.72, idx < 2 ? 'sawtooth' : 'triangle', 0.08);
        });
        break;
      }
    }
  }

  /**
   * Tailored, multi-layered Web Audio sound effects for every signature move.
   */
  public signatureMove(moveName: string, crowned = false): void {
    const out = this.getSfxDest();
    if (!out) return;
    this.duckBgm(crowned ? 1.75 : 1.45);

    switch (moveName) {
      case '크로스플레임': {
        // Roaring crimson truth-fire orb gathering -> blazing ember gusts -> inferno burst at 0.72s
        this.playTone(74, 48, 0.0, 0.92, 'sawtooth', 0.085);
        this.playNoiseSwoosh(260, 1650, 0.0, 0.68, 0.16, 'lowpass');
        this.playNoiseSwoosh(420, 2900, 0.18, 0.62, 0.15, 'bandpass');
        this.playNoiseSwoosh(2100, 280, 0.7, 0.65, 0.23, 'lowpass');
        this.playTone(135, 34, 0.72, 0.5, 'sine', 0.23);
        for (let i = 0; i < 18; i++) {
          const t = 0.04 + i * 0.062 + (i % 3) * 0.012;
          const f = 1400 + ((i * 577) % 3400);
          this.playCrackleBurst(t, f, 0.028 + (i % 2) * 0.018, 0.085 + (i > 9 ? 0.04 : 0), 3.6, 'highpass');
          if (i % 3 === 0) {
            this.playTone(620 + (i % 5) * 140, 280, t, 0.04, 'triangle', 0.045);
          }
        }
        break;
      }

      case '크로스썬더': {
        // Sizzling ideal-lightning plasma arcs -> thunderbolt slam at 0.72s
        this.playTone(145, 310, 0.0, 0.68, 'sawtooth', 0.07);
        this.playNoiseSwoosh(1800, 7800, 0.02, 0.66, 0.11, 'bandpass');
        for (let i = 0; i < 16; i++) {
          const t = 0.02 + i * 0.043;
          const arcFreq = 2200 + ((i * 733) % 4400);
          this.playCrackleBurst(t, arcFreq, 0.024, 0.11, 7.5, 'bandpass');
          this.playTone(
            520 + (i % 4) * 260,
            1380 - (i % 3) * 240,
            t,
            0.036,
            i % 2 === 0 ? 'sawtooth' : 'square',
            0.048
          );
        }
        this.playCrackleBurst(0.72, 4400, 0.14, 0.25, 2.2, 'highpass');
        this.playTone(980, 92, 0.72, 0.22, 'sawtooth', 0.14);
        this.playTone(125, 28, 0.72, 0.62, 'sine', 0.25);
        this.playNoiseSwoosh(1100, 140, 0.74, 0.68, 0.2, 'lowpass');
        break;
      }

      case '근원의파동': {
        // 5 Aqua rings locking around Kyogre (0.04..0.32s) -> roaring straight hydro-pillars + bubble pops -> colossal splash at 0.82s
        [293.66, 392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
          const t = 0.04 + idx * 0.068;
          this.playTone(f, f * 1.12, t, 0.14, 'sine', 0.085);
          this.playCrackleBurst(t, 1800 + idx * 320, 0.035, 0.06, 3.0, 'bandpass');
        });
        // Roaring straight water beams & rushing ocean current (0.34..0.80s)
        this.playNoiseSwoosh(180, 1450, 0.28, 0.54, 0.18, 'lowpass');
        this.playNoiseSwoosh(420, 3200, 0.34, 0.48, 0.17, 'bandpass');
        this.playTone(88, 176, 0.3, 0.5, 'sine', 0.15);
        // Colossal tidal wave splash & foam spray at 0.82s
        this.playNoiseSwoosh(3200, 190, 0.8, 0.74, 0.25, 'lowpass');
        this.playNoiseSwoosh(4800, 820, 0.82, 0.6, 0.18, 'bandpass');
        this.playTone(118, 28, 0.82, 0.56, 'sine', 0.24);
        for (let i = 0; i < 10; i++) {
          this.playCrackleBurst(0.82 + i * 0.052, 2200 + (i % 4) * 850, 0.055, 0.085, 2.2, 'bandpass');
        }
        break;
      }

      case '볼트태클': {
        // Supercharged electric aura + supersonic dash + reckless tackle crash at 0.72s
        this.playNoiseSwoosh(1400, 6400, 0.0, 0.66, 0.12, 'bandpass');
        for (let i = 0; i < 13; i++) {
          const t = i * 0.052;
          this.playCrackleBurst(t, 2800 + (i % 4) * 900, 0.025, 0.095, 6.5, 'bandpass');
          this.playTone(340 + i * 48, 420 + i * 52, t, 0.045, 'sawtooth', 0.05);
        }
        this.playTone(150, 36, 0.72, 0.44, 'sine', 0.24);
        this.playNoiseSwoosh(3800, 300, 0.72, 0.44, 0.19, 'bandpass');
        break;
      }

      case '물수리검': {
        // Spinning razor water shuriken slice + crisp water splash chime (per hit)
        this.playNoiseSwoosh(2400, 6800, 0, 0.15, 0.12, 'bandpass');
        this.playTone(1560, 760, 0.01, 0.13, 'triangle', 0.09);
        this.playCrackleBurst(0.16, 3600, 0.08, 0.12, 2.8, 'bandpass');
        this.playTone(987.77, 1318.51, 0.16, 0.13, 'sine', 0.075);
        break;
      }

      case '공간절단': {
        // Eerie space-time distortion -> razor spatial blade rip -> dimensional glass shatter at 0.72s
        this.playTone(440, 165, 0.0, 0.48, 'sawtooth', 0.08);
        this.playTone(660, 247.5, 0.04, 0.46, 'sine', 0.08);
        this.playNoiseSwoosh(1400, 7800, 0.44, 0.26, 0.16, 'bandpass');
        this.playTone(2489.02, 880, 0.64, 0.22, 'sawtooth', 0.1);
        this.playCrackleBurst(0.72, 5800, 0.24, 0.18, 4.2, 'highpass');
        this.playTone(135, 32, 0.72, 0.48, 'sine', 0.22);
        break;
      }

      case '시간의포효': {
        // Heavy mechanical clockwork ticks slowing down -> time-warp dip -> draconic roar blast at 0.72s
        [0.04, 0.15, 0.28, 0.43].forEach((t, idx) => {
          const f = [1318.51, 987.77, 783.99, 587.33][idx];
          this.playCrackleBurst(t, 4200 - idx * 450, 0.02, 0.09, 5.5, 'bandpass');
          this.playTone(f, f * 0.96, t, 0.18, 'sine', 0.08);
        });
        this.playTone(92, 44, 0.52, 0.74, 'sawtooth', 0.13);
        this.playNoiseSwoosh(380, 3400, 0.56, 0.65, 0.19, 'bandpass');
        this.playTone(145, 30, 0.72, 0.58, 'sine', 0.24);
        break;
      }

      case '지오컨트롤': {
        // Radiant Yggdrasil fairy-aura prism arpeggio across 0..1.35s ending in a full-power stat surge chord
        this.playTone(196, 293.66, 0.0, 0.9, 'triangle', 0.09);
        this.playNoiseSwoosh(1400, 7600, 0.05, 0.85, 0.09, 'bandpass');
        [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 1975.53].forEach((f, idx) => {
          this.playTone(f, f * 1.01, 0.04 + idx * 0.11, 0.3, 'sine', 0.08);
          this.playTone(f * 1.5, f * 1.5, 0.06 + idx * 0.11, 0.22, 'triangle', 0.04);
        });
        [392.0, 587.33, 783.99, 1174.66].forEach((f, idx) => {
          this.playTone(f, f, 0.95 + idx * 0.02, 0.5, 'sine', 0.075);
        });
        break;
      }

      case '데스윙': {
        // Dual ominous dark wingbeats -> crimson beam strike -> ascending life-drain siphon chimes (dr: 0.75)
        this.playNoiseSwoosh(2400, 340, 0.0, 0.24, 0.14, 'bandpass');
        this.playNoiseSwoosh(2800, 320, 0.24, 0.26, 0.15, 'bandpass');
        this.playTone(110, 58, 0.04, 0.65, 'sawtooth', 0.1);
        this.playTone(311.13, 622.25, 0.42, 0.42, 'sawtooth', 0.085);
        this.playNoiseSwoosh(900, 4200, 0.6, 0.46, 0.17, 'bandpass');
        this.playTone(130, 34, 0.72, 0.46, 'sine', 0.21);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.playTone(f, f * 1.06, 0.78 + idx * 0.075, 0.2, 'sine', 0.065);
        });
        break;
      }

      case '사우전드애로우': {
        // Emerald hive hum -> 10 whistling sky-arrows raining down -> heavy ground-pinning tectonic slam at 0.72s
        this.playTone(220, 330, 0.0, 0.28, 'square', 0.055);
        for (let i = 0; i < 10; i++) {
          const t = 0.1 + i * 0.058;
          this.playTone(1720 - i * 42, 610, t, 0.075, 'triangle', 0.068);
          this.playNoiseSwoosh(4400, 1400, t, 0.068, 0.07, 'bandpass');
        }
        this.playTone(122, 30, 0.72, 0.48, 'sine', 0.23);
        this.playNoiseSwoosh(1600, 210, 0.72, 0.48, 0.19, 'lowpass');
        break;
      }

      case '코어퍼니셔': {
        // Hexagonal radar lock-on -> 3 distinct Z-glyph laser-carving sweeps -> emerald core blast at 0.72s
        [659.25, 880, 1174.66].forEach((f, idx) => {
          this.playTone(f, f, idx * 0.055, 0.08, 'square', 0.055);
        });
        [0.2, 0.36, 0.52].forEach((t, idx) => {
          this.playNoiseSwoosh(1400 + idx * 500, 6200, t, 0.15, 0.14, 'bandpass');
          this.playTone(330 + idx * 140, 880 + idx * 180, t, 0.14, 'sawtooth', 0.085);
        });
        this.playTone(120, 28, 0.72, 0.56, 'sine', 0.25);
        this.playNoiseSwoosh(2400, 240, 0.72, 0.52, 0.2, 'lowpass');
        break;
      }

      case '거수참': {
        // 칼로 때리는 효과음: Crisp blade unsheathe -> twin razor sword-wind slashes -> heavy metallic blade cleave & Excalibur clang at 0.82s
        this.playNoiseSwoosh(2400, 7600, 0.0, 0.22, 0.11, 'bandpass');
        this.playTone(1760, 2637.02, 0.02, 0.2, 'sine', 0.08);
        // Twin sharp sword-wind swing sweeps
        this.playNoiseSwoosh(1500, 7200, 0.34, 0.16, 0.15, 'bandpass');
        this.playTone(1480, 520, 0.34, 0.14, 'sawtooth', 0.09);
        this.playNoiseSwoosh(1800, 7800, 0.52, 0.18, 0.16, 'bandpass');
        this.playTone(1860, 620, 0.52, 0.15, 'sawtooth', 0.095);
        // Heavy steel sword-strike cleave impact & metallic edge ring at 0.80s–0.82s
        this.playCrackleBurst(0.8, 4200, 0.085, 0.24, 2.2, 'highpass');
        this.playNoiseSwoosh(2200, 8600, 0.78, 0.22, 0.18, 'bandpass');
        this.playTone(1318.51, 1318.51, 0.82, 0.34, 'sine', 0.1);
        this.playTone(1975.53, 1975.53, 0.82, 0.28, 'triangle', 0.07);
        this.playTone(240, 44, 0.82, 0.42, 'sine', 0.24);
        if (crowned) {
          // Crowned Sword Excalibur twin-dimensional slash + royal blade clang
          [587.33, 880, 1174.66, 1760].forEach((f, idx) => {
            this.playTone(f, f * 1.01, 0.14 + idx * 0.055, 0.28, 'triangle', 0.065);
          });
          this.playCrackleBurst(0.66, 5200, 0.075, 0.16, 3.0, 'highpass');
          this.playCrackleBurst(0.84, 5800, 0.16, 0.2, 3.6, 'highpass');
          this.playTone(2959.96, 2959.96, 0.83, 0.32, 'sine', 0.065);
          this.playTone(115, 28, 0.82, 0.54, 'sine', 0.26);
        }
        break;
      }

      case '거수탄': {
        // 방패로 막는 효과음: Heavy iron shield lock-in -> fortress charge -> metallic shield-deflect CLANG-THUNK at 0.82s
        this.playCrackleBurst(0.02, 1700, 0.045, 0.16, 2.0, 'bandpass');
        this.playTone(160, 82, 0.02, 0.15, 'triangle', 0.14);
        this.playCrackleBurst(0.18, 1900, 0.045, 0.17, 2.0, 'bandpass');
        this.playTone(210, 96, 0.18, 0.16, 'triangle', 0.14);
        this.playNoiseSwoosh(280, 1850, 0.32, 0.44, 0.15, 'lowpass');
        // Unmistakable metallic shield-block / parry CLANG-THUNK at 0.80s–0.82s
        this.playCrackleBurst(0.8, 2200, 0.06, 0.28, 1.8, 'bandpass');
        [311.13, 466.16, 783.99, 1174.66].forEach((f, idx) => {
          this.playTone(f, f * 0.985, 0.82, 0.24 - idx * 0.03, 'triangle', 0.095 - idx * 0.015);
        });
        this.playTone(125, 28, 0.82, 0.54, 'sine', 0.26);
        this.playNoiseSwoosh(2400, 180, 0.82, 0.48, 0.2, 'lowpass');
        if (crowned) {
          // Crowned Shield Aegis triple shield-wall blocks + heavy fortress bastion resonance
          this.playCrackleBurst(0.46, 2000, 0.045, 0.17, 1.9, 'bandpass');
          this.playTone(311.13, 306, 0.46, 0.18, 'triangle', 0.08);
          this.playCrackleBurst(0.64, 2150, 0.045, 0.18, 1.9, 'bandpass');
          this.playTone(392.0, 386, 0.64, 0.18, 'triangle', 0.085);
          this.playCrackleBurst(0.83, 2500, 0.08, 0.26, 1.7, 'bandpass');
          this.playTone(105, 24, 0.82, 0.64, 'sine', 0.28);
        }
        break;
      }

      case '단애의칼': {
        // 45° Giant Rock-Blade plunge & earth impale (0.22s) -> trembling seismic rumble -> 9 staggered volcanic lava eruptions (0.80..1.35s)
        this.playNoiseSwoosh(900, 260, 0.06, 0.22, 0.18, 'bandpass');
        this.playTone(185, 48, 0.22, 0.26, 'triangle', 0.18);
        this.playCrackleBurst(0.22, 1250, 0.09, 0.18, 2.0, 'bandpass');
        // Trembling crust rumble (0.28..0.78s)
        this.playTone(58, 42, 0.26, 0.56, 'sawtooth', 0.13);
        this.playNoiseSwoosh(120, 760, 0.28, 0.52, 0.18, 'lowpass');
        // 9 volcanic lava geyser eruptions & boulder blasts bursting out around 0.80s+
        this.playTone(112, 26, 0.82, 0.6, 'sine', 0.26);
        this.playNoiseSwoosh(2200, 170, 0.82, 0.62, 0.22, 'lowpass');
        for (let i = 0; i < 9; i++) {
          const t = 0.78 + i * 0.062;
          this.playCrackleBurst(t, 1100 + (i % 4) * 380, 0.065, 0.12, 2.4, 'bandpass');
          this.playTone(170 - (i % 3) * 22, 56, t, 0.11, 'triangle', 0.11);
        }
        break;
      }

      case '화룡점정': {
        // Ascending stratospheric cyclone (0..0.32s, Rayquaza vanishes into sky) -> supersonic meteor dive -> Delta nuclear blast at 0.82s
        this.playNoiseSwoosh(380, 5600, 0.0, 0.34, 0.14, 'bandpass');
        this.playTone(180, 880, 0.02, 0.32, 'sawtooth', 0.085);
        // Supersonic dragon dive scream (0.40..0.80s)
        this.playNoiseSwoosh(5800, 720, 0.42, 0.38, 0.18, 'bandpass');
        this.playTone(1180, 196, 0.44, 0.36, 'sawtooth', 0.11);
        // Delta Dragon nuclear impact detonation at 0.82s
        this.playTone(120, 26, 0.82, 0.62, 'sine', 0.27);
        this.playNoiseSwoosh(3600, 180, 0.82, 0.64, 0.24, 'lowpass');
        this.playCrackleBurst(0.82, 4200, 0.16, 0.2, 2.5, 'highpass');
        break;
      }

      case '미스트볼': {
        // Swirling misty feather wind-chime -> soft velvet mist-sphere pop at 0.72s + SpA-down shimmer
        this.playNoiseSwoosh(1800, 5800, 0.0, 0.56, 0.09, 'highpass');
        [783.99, 987.77, 1318.51, 1567.98].forEach((f, idx) => {
          this.playTone(f, f * 1.02, idx * 0.11, 0.28, 'sine', 0.075);
        });
        this.playTone(185, 56, 0.72, 0.36, 'sine', 0.17);
        this.playCrackleBurst(0.72, 4200, 0.18, 0.13, 3.0, 'bandpass');
        this.playTone(987.77, 659.25, 0.88, 0.22, 'sine', 0.06);
        break;
      }

      case '라스트퍼지': {
        // Focused diamond lens charge -> blinding pure-white prism laser at 0.72s + SpD-down shimmer
        this.playTone(587.33, 1860, 0.0, 0.58, 'sine', 0.09);
        this.playNoiseSwoosh(2200, 8000, 0.1, 0.52, 0.095, 'bandpass');
        this.playTone(1396.91, 1396.91, 0.62, 0.32, 'sawtooth', 0.1);
        this.playNoiseSwoosh(6400, 1200, 0.7, 0.44, 0.17, 'bandpass');
        this.playTone(150, 40, 0.72, 0.44, 'sine', 0.2);
        this.playTone(1174.66, 783.99, 0.88, 0.22, 'sine', 0.06);
        break;
      }

      case '카타스트로피': {
        // Ominous cursed Ruin bell toll -> abyssal void suction -> HP-halving cataclysmic collapse at 0.72s
        this.playTone(130.81, 65.41, 0.0, 0.65, 'sawtooth', 0.11);
        this.playTone(440, 415.3, 0.02, 0.42, 'sine', 0.09);
        this.playTone(392, 369.99, 0.24, 0.42, 'sine', 0.09);
        this.playNoiseSwoosh(2600, 260, 0.08, 0.6, 0.14, 'bandpass');
        this.playTone(115, 26, 0.72, 0.58, 'sine', 0.25);
        this.playNoiseSwoosh(1800, 200, 0.72, 0.54, 0.19, 'lowpass');
        break;
      }

      case '사이코브레이크': {
        // Binaural psychic wave oscillation -> crystallized telekinetic physical smash (useDef) at 0.72s
        this.playTone(493.88, 987.77, 0.0, 0.52, 'sine', 0.085);
        this.playTone(510, 1020, 0.02, 0.52, 'triangle', 0.055);
        this.playNoiseSwoosh(1400, 7000, 0.34, 0.38, 0.12, 'bandpass');
        this.playCrackleBurst(0.72, 5000, 0.24, 0.18, 4.4, 'highpass');
        this.playTone(145, 32, 0.72, 0.48, 'sine', 0.23);
        break;
      }

      case '기어소서':
      case '기어체인지': {
        // Interlocking metallic clockwork gear ratchets & spinning steel flywheel
        const isShift = moveName === '기어체인지';
        const count = isShift ? 9 : 6;
        for (let i = 0; i < count; i++) {
          const t = i * (isShift ? 0.068 : 0.082);
          this.playTone(620 + i * 105, 920 + i * 115, t, 0.055, 'square', 0.06);
          this.playCrackleBurst(t, 3600 + i * 360, 0.025, 0.085, 6.2, 'bandpass');
        }
        this.playNoiseSwoosh(1800, isShift ? 7400 : 6200, 0.12, 0.42, 0.1, 'bandpass');
        if (!isShift) {
          this.playCrackleBurst(0.7, 4600, 0.1, 0.16, 3.0, 'highpass');
          this.playTone(165, 42, 0.72, 0.36, 'sine', 0.19);
        }
        break;
      }

      case '드래곤에너지': {
        // Primal crimson dragon maw roar -> surging draconic laser eruption at 0.72s
        this.playTone(82, 196, 0.0, 0.58, 'sawtooth', 0.11);
        this.playNoiseSwoosh(240, 3400, 0.04, 0.6, 0.15, 'bandpass');
        this.playTone(440, 880, 0.34, 0.38, 'sawtooth', 0.09);
        this.playTone(115, 28, 0.72, 0.56, 'sine', 0.25);
        this.playNoiseSwoosh(2200, 220, 0.72, 0.54, 0.21, 'lowpass');
        break;
      }

      case '썬더프리즌': {
        // 6 metallic electric cage-bars snapping shut around enemy -> trapped high-voltage shock burst at 0.72s
        for (let i = 0; i < 6; i++) {
          const t = 0.06 + i * 0.082;
          this.playTone(760 + i * 85, 1020 + i * 70, t, 0.055, 'square', 0.058);
          this.playCrackleBurst(t, 3000 + i * 420, 0.032, 0.1, 7.0, 'bandpass');
        }
        this.playCrackleBurst(0.72, 4800, 0.18, 0.22, 3.0, 'highpass');
        this.playTone(135, 34, 0.72, 0.46, 'sine', 0.22);
        break;
      }

      case '마그마스톰': {
        // Swirling magma vortex howl + bubbling molten lava pops -> volcanic storm eruption at 0.72s
        this.playNoiseSwoosh(180, 1550, 0.0, 0.72, 0.18, 'bandpass');
        this.playTone(75, 130, 0.02, 0.66, 'sawtooth', 0.12);
        for (let i = 0; i < 11; i++) {
          const t = 0.08 + i * 0.056;
          this.playCrackleBurst(t, 1200 + (i % 4) * 520, 0.05, 0.11, 2.2, 'bandpass');
          this.playTone(190 + i * 32, 320 + i * 24, t, 0.06, 'triangle', 0.06);
        }
        this.playTone(115, 30, 0.72, 0.58, 'sine', 0.25);
        this.playNoiseSwoosh(2600, 220, 0.72, 0.62, 0.22, 'lowpass');
        break;
      }

      case '초승달의기도': {
        // Celestial lunar harp arpeggio + pure status-cleansing moonlight heal bell
        this.playNoiseSwoosh(1600, 6600, 0.04, 0.62, 0.085, 'highpass');
        [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, idx) => {
          this.playTone(f, f * 1.01, idx * 0.095, 0.38, 'sine', 0.085);
          this.playTone(f * 2, f * 2, 0.03 + idx * 0.095, 0.24, 'triangle', 0.038);
        });
        break;
      }

      case '묵사발': {
        // Slow colossal footsteps + heavy twin stone hands squeezing -> titanic crush slam at 0.72s
        this.playTone(95, 48, 0.0, 0.22, 'sine', 0.16);
        this.playTone(90, 44, 0.24, 0.22, 'sine', 0.18);
        this.playTone(72, 54, 0.36, 0.34, 'sawtooth', 0.12);
        this.playNoiseSwoosh(180, 980, 0.16, 0.5, 0.16, 'lowpass');
        this.playTone(135, 24, 0.72, 0.64, 'sine', 0.29);
        this.playTone(220, 46, 0.72, 0.44, 'triangle', 0.17);
        this.playCrackleBurst(0.72, 1600, 0.16, 0.19, 2.0, 'bandpass');
        this.playNoiseSwoosh(2200, 140, 0.72, 0.56, 0.23, 'lowpass');
        break;
      }

      case '얼다세계': {
        // Sweeping sub-zero arctic gale + shattering glacier spikes + speed-freezing snap at 0.72s
        this.playNoiseSwoosh(800, 5800, 0.0, 0.66, 0.15, 'bandpass');
        this.playTone(1760, 880, 0.04, 0.46, 'sine', 0.08);
        for (let i = 0; i < 6; i++) {
          const t = 0.12 + i * 0.088;
          this.playCrackleBurst(t, 4400 + i * 450, 0.04, 0.11, 3.8, 'highpass');
        }
        this.playCrackleBurst(0.72, 6200, 0.22, 0.19, 3.6, 'highpass');
        this.playTone(135, 32, 0.72, 0.52, 'sine', 0.23);
        break;
      }

      case '콜드플레어': {
        // Sub-zero frost crackle + blazing crimson truth-fire cyclone -> ice-flame burn burst at 0.72s
        this.playTone(82, 48, 0.0, 0.8, 'sawtooth', 0.1);
        this.playNoiseSwoosh(340, 4200, 0.0, 0.68, 0.16, 'bandpass');
        for (let i = 0; i < 12; i++) {
          const t = 0.06 + i * 0.054;
          this.playCrackleBurst(t, 1600 + (i % 4) * 950, 0.04, 0.11, 2.8, 'bandpass');
        }
        this.playNoiseSwoosh(3200, 260, 0.72, 0.62, 0.23, 'lowpass');
        this.playCrackleBurst(0.72, 5600, 0.2, 0.17, 3.4, 'highpass');
        this.playTone(130, 28, 0.72, 0.56, 'sine', 0.25);
        break;
      }

      case '프리즈볼트': {
        // Electrified sub-zero plasma charge -> shattering glacier thunderstrike at 0.72s
        this.playTone(145, 72, 0.0, 0.66, 'sawtooth', 0.1);
        this.playNoiseSwoosh(900, 6400, 0.0, 0.62, 0.15, 'bandpass');
        for (let i = 0; i < 10; i++) {
          const t = 0.05 + i * 0.06;
          this.playCrackleBurst(t, 3200 + (i % 3) * 1200, 0.032, 0.12, 6.2, 'bandpass');
          this.playTone(620 + (i % 3) * 240, 1080, t, 0.04, 'sawtooth', 0.055);
        }
        this.playCrackleBurst(0.72, 5800, 0.22, 0.21, 3.6, 'highpass');
        this.playNoiseSwoosh(2600, 180, 0.72, 0.56, 0.22, 'lowpass');
        this.playTone(125, 28, 0.72, 0.56, 'sine', 0.26);
        break;
      }

      case '암흑강타': {
        // Shadow martial breath focus -> single devastating critical dark blow at 0.72s
        this.playTone(165, 82, 0.0, 0.44, 'sawtooth', 0.11);
        this.playNoiseSwoosh(1400, 320, 0.06, 0.36, 0.14, 'bandpass');
        this.playNoiseSwoosh(420, 7200, 0.52, 0.22, 0.19, 'bandpass');
        this.playTone(640, 88, 0.7, 0.28, 'sawtooth', 0.15);
        this.playTone(125, 26, 0.72, 0.54, 'sine', 0.26);
        this.playCrackleBurst(0.72, 4000, 0.14, 0.21, 2.8, 'highpass');
        break;
      }

      case '수류연타': {
        // Crisp flowing water-stream punch swoosh + water-fist critical strike (plays per hit)
        this.playNoiseSwoosh(900, 5200, 0.0, 0.16, 0.14, 'bandpass');
        this.playTone(400, 960, 0.01, 0.12, 'triangle', 0.09);
        this.playTone(145, 40, 0.16, 0.22, 'sine', 0.2);
        this.playNoiseSwoosh(3200, 420, 0.16, 0.24, 0.16, 'lowpass');
        this.playCrackleBurst(0.16, 2800, 0.06, 0.11, 2.6, 'bandpass');
        break;
      }

      default: {
        this.playNoiseSwoosh(900, 4200, 0.0, 0.52, 0.12, 'bandpass');
        this.playTone(145, 36, 0.72, 0.42, 'sine', 0.2);
        break;
      }
    }
  }

  /**
   * Characteristic Web Audio sound effects for every non-signature move,
   * timed with runMoveFx (offensive peak ~0.42-0.46s, status setup ~0.0-0.65s).
   */
  public moveSfx(move: Move): void {
    const out = this.getSfxDest();
    if (!out) return;

    switch (move.name) {
      // --- Electric (전기) ---
      case '10만볼트': {
        this.playNoiseSwoosh(1600, 6200, 0, 0.36, 0.085, 'bandpass');
        for (let i = 0; i < 8; i++) {
          const t = i * 0.045;
          this.playCrackleBurst(t, 2400 + (i % 3) * 1100, 0.022, 0.085, 6.5, 'bandpass');
          this.playTone(540 + (i % 3) * 210, 880, t, 0.032, 'sawtooth', 0.04);
        }
        this.playCrackleBurst(0.42, 4200, 0.1, 0.15, 3.0, 'highpass');
        this.playTone(760, 220, 0.42, 0.14, 'sawtooth', 0.075);
        break;
      }
      case '번개': {
        this.playNoiseSwoosh(700, 5600, 0, 0.38, 0.11, 'bandpass');
        for (let i = 0; i < 7; i++) {
          this.playCrackleBurst(0.05 + i * 0.048, 2800 + (i % 4) * 900, 0.024, 0.09, 7.0, 'bandpass');
        }
        this.playCrackleBurst(0.42, 4600, 0.12, 0.19, 2.2, 'highpass');
        this.playTone(135, 34, 0.43, 0.42, 'sine', 0.19);
        this.playNoiseSwoosh(950, 140, 0.44, 0.45, 0.15, 'lowpass');
        break;
      }
      case '와일드볼트': {
        this.playNoiseSwoosh(1100, 4800, 0, 0.38, 0.09, 'bandpass');
        for (let i = 0; i < 8; i++) {
          this.playCrackleBurst(i * 0.048, 2200 + (i % 3) * 950, 0.024, 0.08, 6.0, 'bandpass');
          this.playTone(320 + i * 35, 390 + i * 35, i * 0.048, 0.038, 'sawtooth', 0.04);
        }
        this.playTone(150, 40, 0.42, 0.24, 'sine', 0.17);
        break;
      }

      // --- Fire (불꽃) ---
      case '화염방사': {
        this.playNoiseSwoosh(280, 1650, 0, 0.52, 0.13, 'lowpass');
        this.playNoiseSwoosh(480, 2200, 0.08, 0.44, 0.11, 'bandpass');
        for (let i = 0; i < 9; i++) {
          this.playCrackleBurst(0.04 + i * 0.055, 1600 + (i % 4) * 700, 0.025, 0.06, 3.5, 'highpass');
        }
        break;
      }
      case '열풍': {
        this.playNoiseSwoosh(340, 2400, 0, 0.58, 0.14, 'bandpass');
        this.playNoiseSwoosh(1600, 420, 0.26, 0.42, 0.11, 'lowpass');
        this.playTone(180, 110, 0.05, 0.42, 'triangle', 0.06);
        break;
      }
      case '플레어드라이브': {
        this.playNoiseSwoosh(320, 2600, 0, 0.42, 0.14, 'bandpass');
        for (let i = 0; i < 8; i++) {
          this.playCrackleBurst(0.03 + i * 0.05, 1800 + (i % 3) * 850, 0.024, 0.075, 3.2, 'highpass');
        }
        this.playTone(145, 38, 0.42, 0.34, 'sine', 0.19);
        this.playNoiseSwoosh(1800, 260, 0.42, 0.38, 0.16, 'lowpass');
        break;
      }
      case '불대문자': {
        this.playTone(130, 320, 0, 0.32, 'sawtooth', 0.07);
        this.playNoiseSwoosh(240, 1800, 0, 0.42, 0.14, 'lowpass');
        this.playNoiseSwoosh(1900, 280, 0.4, 0.48, 0.18, 'lowpass');
        for (let i = 0; i < 10; i++) {
          this.playCrackleBurst(0.18 + i * 0.045, 1500 + (i % 4) * 750, 0.026, 0.08, 3.2, 'highpass');
        }
        this.playTone(125, 34, 0.42, 0.36, 'sine', 0.18);
        break;
      }
      case '오버히트': {
        this.playTone(220, 880, 0, 0.38, 'sawtooth', 0.075);
        this.playNoiseSwoosh(600, 4400, 0, 0.38, 0.12, 'bandpass');
        this.playTone(120, 30, 0.42, 0.42, 'sine', 0.21);
        this.playNoiseSwoosh(2800, 220, 0.42, 0.48, 0.19, 'lowpass');
        for (let i = 0; i < 8; i++) {
          this.playCrackleBurst(0.4 + i * 0.04, 2200 + (i % 3) * 800, 0.03, 0.075, 3.0, 'highpass');
        }
        break;
      }

      // --- Water (물) ---
      case '하이드로펌프': {
        this.playNoiseSwoosh(220, 2400, 0, 0.42, 0.15, 'bandpass');
        this.playTone(110, 240, 0.02, 0.36, 'triangle', 0.08);
        this.playNoiseSwoosh(2600, 380, 0.4, 0.44, 0.18, 'lowpass');
        for (let i = 0; i < 6; i++) {
          this.playCrackleBurst(0.38 + i * 0.05, 2200 + (i % 3) * 700, 0.045, 0.07, 2.2, 'bandpass');
        }
        break;
      }
      case '파도타기': {
        this.playNoiseSwoosh(160, 1200, 0, 0.44, 0.15, 'lowpass');
        this.playNoiseSwoosh(2200, 260, 0.42, 0.46, 0.18, 'lowpass');
        [293.66, 392.0, 523.25].forEach((f, idx) => {
          this.playTone(f, f * 1.15, 0.06 + idx * 0.09, 0.14, 'sine', 0.06);
        });
        break;
      }
      case '열탕': {
        this.playNoiseSwoosh(650, 3600, 0, 0.42, 0.11, 'bandpass');
        for (let i = 0; i < 8; i++) {
          this.playTone(420 + (i % 4) * 140, 680 + (i % 3) * 120, i * 0.05, 0.05, 'sine', 0.06);
        }
        this.playNoiseSwoosh(2400, 600, 0.42, 0.34, 0.13, 'bandpass');
        break;
      }
      case '아쿠아제트': {
        this.playNoiseSwoosh(900, 5400, 0, 0.24, 0.12, 'bandpass');
        this.playTone(392, 1046.5, 0, 0.22, 'sine', 0.08);
        this.playCrackleBurst(0.4, 3200, 0.1, 0.11, 2.2, 'bandpass');
        break;
      }
      case '폭포오르기': {
        this.playNoiseSwoosh(180, 1900, 0, 0.42, 0.14, 'lowpass');
        this.playTone(196, 440, 0.04, 0.36, 'triangle', 0.08);
        this.playTone(140, 38, 0.42, 0.3, 'sine', 0.17);
        this.playNoiseSwoosh(2400, 420, 0.42, 0.35, 0.15, 'bandpass');
        break;
      }
      case '아쿠아브레이크': {
        this.playNoiseSwoosh(380, 2900, 0, 0.38, 0.12, 'bandpass');
        [329.63, 493.88, 659.25].forEach((f, idx) => {
          this.playTone(f, f * 1.1, idx * 0.08, 0.12, 'sine', 0.065);
        });
        this.playTone(145, 42, 0.42, 0.26, 'sine', 0.17);
        this.playCrackleBurst(0.42, 2600, 0.14, 0.12, 2.2, 'bandpass');
        break;
      }

      // --- Ice (얼음) ---
      case '냉동빔': {
        this.playTone(987.77, 1760, 0, 0.36, 'sine', 0.07);
        [1318.51, 1567.98, 2093.0, 2637.02].forEach((f, idx) => {
          this.playTone(f, f, 0.04 + idx * 0.075, 0.14, 'sine', 0.055);
        });
        this.playCrackleBurst(0.42, 5200, 0.14, 0.13, 3.8, 'highpass');
        break;
      }
      case '눈보라': {
        this.playNoiseSwoosh(1200, 5800, 0, 0.52, 0.14, 'bandpass');
        this.playNoiseSwoosh(3800, 900, 0.35, 0.44, 0.14, 'bandpass');
        for (let i = 0; i < 10; i++) {
          this.playCrackleBurst(0.05 + i * 0.055, 4200 + (i % 4) * 900, 0.03, 0.065, 4.5, 'highpass');
        }
        break;
      }
      case '얼음숨결':
      case '프리즈드라이': {
        this.playNoiseSwoosh(2400, 6800, 0, 0.38, 0.1, 'highpass');
        [1479.98, 1975.53, 2489.02].forEach((f, idx) => {
          this.playTone(f, f * 0.99, 0.04 + idx * 0.09, 0.16, 'sine', 0.06);
        });
        this.playCrackleBurst(0.42, 5600, 0.14, 0.12, 4.2, 'highpass');
        break;
      }
      case '고드름떨구기': {
        [1567.98, 1318.51, 1174.66].forEach((f, idx) => {
          this.playTone(f, f * 0.55, idx * 0.1, 0.12, 'triangle', 0.075);
        });
        this.playTone(150, 42, 0.42, 0.25, 'sine', 0.16);
        this.playCrackleBurst(0.42, 4800, 0.18, 0.14, 3.5, 'highpass');
        break;
      }
      case '얼음뭉치': {
        this.playNoiseSwoosh(2200, 6400, 0, 0.2, 0.09, 'highpass');
        this.playTone(1760, 1174.66, 0.04, 0.12, 'sine', 0.075);
        this.playCrackleBurst(0.42, 5200, 0.1, 0.12, 4.0, 'highpass');
        break;
      }
      case '냉동펀치': {
        this.playNoiseSwoosh(900, 4200, 0, 0.24, 0.09, 'bandpass');
        this.playTone(1760, 2349.32, 0.04, 0.14, 'sine', 0.06);
        this.playTone(155, 44, 0.42, 0.2, 'sine', 0.16);
        this.playCrackleBurst(0.42, 4600, 0.12, 0.12, 3.8, 'highpass');
        break;
      }

      // --- Grass (풀) ---
      case '에너지볼': {
        this.playTone(392, 783.99, 0, 0.34, 'sine', 0.08);
        [523.25, 659.25, 783.99].forEach((f, idx) => {
          this.playTone(f, f * 1.02, 0.05 + idx * 0.08, 0.15, 'triangle', 0.05);
        });
        this.playNoiseSwoosh(1800, 620, 0.42, 0.26, 0.11, 'bandpass');
        break;
      }
      case '리프블레이드': {
        this.playNoiseSwoosh(1600, 6800, 0.04, 0.16, 0.11, 'bandpass');
        this.playTone(1480, 740, 0.06, 0.14, 'triangle', 0.08);
        this.playNoiseSwoosh(2000, 7400, 0.32, 0.16, 0.12, 'bandpass');
        this.playTone(1760, 880, 0.34, 0.14, 'triangle', 0.08);
        break;
      }
      case '기가드레인': {
        [392, 493.88, 587.33, 783.99, 987.77].forEach((f, idx) => {
          this.playTone(f, f * 1.05, idx * 0.085, 0.16, 'sine', 0.065);
        });
        this.playNoiseSwoosh(700, 3200, 0.1, 0.42, 0.075, 'bandpass');
        break;
      }
      case '솔라빔': {
        this.playTone(261.63, 783.99, 0, 0.36, 'triangle', 0.085);
        this.playNoiseSwoosh(900, 5400, 0.04, 0.36, 0.11, 'bandpass');
        this.playTone(880, 880, 0.38, 0.34, 'sawtooth', 0.09);
        this.playTone(1318.51, 1318.51, 0.38, 0.36, 'sine', 0.08);
        this.playTone(135, 36, 0.42, 0.32, 'sine', 0.18);
        break;
      }
      case '리프스톰': {
        this.playNoiseSwoosh(750, 4800, 0, 0.56, 0.13, 'bandpass');
        for (let i = 0; i < 8; i++) {
          this.playNoiseSwoosh(2200, 5400, i * 0.065, 0.09, 0.07, 'bandpass');
        }
        break;
      }

      // --- Dragon (드래곤) ---
      case '용의파동': {
        this.playTone(110, 220, 0, 0.36, 'sawtooth', 0.08);
        this.playNoiseSwoosh(380, 2800, 0.04, 0.4, 0.12, 'bandpass');
        this.playTone(145, 42, 0.42, 0.28, 'sine', 0.18);
        break;
      }
      case '역린': {
        this.playTone(98, 165, 0, 0.32, 'sawtooth', 0.1);
        this.playNoiseSwoosh(420, 3200, 0.02, 0.42, 0.13, 'bandpass');
        this.playTone(135, 34, 0.42, 0.34, 'sine', 0.2);
        break;
      }
      case '드래곤크루': {
        this.playNoiseSwoosh(1500, 6200, 0.04, 0.16, 0.11, 'bandpass');
        this.playTone(1174.66, 587.33, 0.05, 0.13, 'sawtooth', 0.07);
        this.playNoiseSwoosh(1800, 6800, 0.32, 0.16, 0.12, 'bandpass');
        this.playTone(1318.51, 659.25, 0.34, 0.14, 'sawtooth', 0.075);
        break;
      }
      case '용성군': {
        [1567.98, 1318.51, 1174.66, 987.77].forEach((f, idx) => {
          this.playTone(f, f * 0.38, idx * 0.085, 0.18, 'triangle', 0.08);
          this.playNoiseSwoosh(3600, 800, idx * 0.085, 0.14, 0.08, 'bandpass');
        });
        this.playTone(120, 30, 0.42, 0.42, 'sine', 0.22);
        this.playNoiseSwoosh(1600, 200, 0.42, 0.44, 0.18, 'lowpass');
        break;
      }

      // --- Fighting (격투) ---
      case '인파이트': {
        for (let i = 0; i < 4; i++) {
          const t = i * 0.095;
          this.playNoiseSwoosh(1200, 4200, t, 0.07, 0.09, 'bandpass');
          this.playTone(210 - i * 15, 70, t + 0.02, 0.07, 'sine', 0.13);
        }
        this.playTone(135, 34, 0.42, 0.28, 'sine', 0.2);
        break;
      }
      case '마하펀치': {
        this.playNoiseSwoosh(1600, 5600, 0, 0.2, 0.11, 'bandpass');
        this.playTone(520, 140, 0.1, 0.12, 'triangle', 0.11);
        this.playTone(165, 44, 0.42, 0.18, 'sine', 0.16);
        break;
      }
      case '기합구슬': {
        this.playTone(196, 440, 0, 0.34, 'triangle', 0.085);
        this.playNoiseSwoosh(500, 3400, 0.02, 0.38, 0.11, 'bandpass');
        this.playTone(130, 32, 0.42, 0.36, 'sine', 0.2);
        this.playNoiseSwoosh(2400, 300, 0.42, 0.34, 0.15, 'lowpass');
        break;
      }
      case '파동탄': {
        [659.25, 880, 1174.66].forEach((f, idx) => {
          this.playTone(f, f * 1.02, idx * 0.055, 0.12, 'sine', 0.07);
        });
        this.playNoiseSwoosh(1100, 4600, 0.12, 0.28, 0.09, 'bandpass');
        this.playTone(160, 45, 0.42, 0.22, 'sine', 0.15);
        break;
      }
      case '성스러운검': {
        this.playTone(1318.51, 1975.53, 0, 0.22, 'sine', 0.08);
        this.playNoiseSwoosh(1600, 6800, 0.24, 0.22, 0.13, 'bandpass');
        this.playTone(987.77, 392, 0.38, 0.18, 'sawtooth', 0.08);
        break;
      }
      case '바디프레스': {
        this.playTone(140, 220, 0, 0.22, 'triangle', 0.1);
        this.playNoiseSwoosh(400, 2200, 0.1, 0.28, 0.11, 'bandpass');
        this.playTone(125, 32, 0.42, 0.32, 'sine', 0.21);
        break;
      }

      // --- Steel (강철) ---
      case '아이언테일':
      case '아이언헤드': {
        this.playNoiseSwoosh(800, 3600, 0, 0.32, 0.1, 'bandpass');
        this.playTone(1174.66, 1174.66, 0.41, 0.28, 'sine', 0.085);
        this.playTone(1567.98, 1567.98, 0.41, 0.24, 'triangle', 0.06);
        this.playTone(140, 36, 0.42, 0.26, 'sine', 0.18);
        break;
      }
      case '러스터캐논': {
        this.playTone(783.99, 1567.98, 0, 0.34, 'sine', 0.075);
        this.playNoiseSwoosh(1800, 6600, 0.06, 0.34, 0.1, 'bandpass');
        this.playTone(1318.51, 1318.51, 0.38, 0.22, 'triangle', 0.075);
        break;
      }

      // --- Ground (땅) & Rock (바위) ---
      case '지진': {
        this.playTone(58, 34, 0, 0.68, 'sawtooth', 0.12);
        this.playTone(72, 30, 0.05, 0.65, 'sine', 0.2);
        this.playNoiseSwoosh(120, 480, 0, 0.65, 0.18, 'lowpass');
        for (let i = 0; i < 6; i++) {
          this.playCrackleBurst(i * 0.1, 320 + (i % 3) * 140, 0.07, 0.1, 1.8, 'lowpass');
        }
        break;
      }
      case '대지의힘': {
        this.playTone(68, 44, 0, 0.44, 'sawtooth', 0.1);
        this.playNoiseSwoosh(160, 920, 0, 0.44, 0.15, 'lowpass');
        this.playTone(125, 32, 0.42, 0.36, 'sine', 0.2);
        this.playNoiseSwoosh(1600, 220, 0.42, 0.38, 0.16, 'lowpass');
        break;
      }
      case '스톤에지': {
        for (let i = 0; i < 4; i++) {
          this.playTone(190 - i * 16, 72, 0.05 + i * 0.08, 0.1, 'triangle', 0.1);
          this.playCrackleBurst(0.05 + i * 0.08, 1200 + i * 280, 0.04, 0.09, 2.5, 'bandpass');
        }
        this.playNoiseSwoosh(2400, 620, 0.42, 0.24, 0.14, 'bandpass');
        this.playTone(135, 36, 0.42, 0.26, 'sine', 0.18);
        break;
      }

      // --- Dark (악) & Ghost (고스트) ---
      case '악의파동': {
        this.playTone(146.83, 103.83, 0, 0.42, 'sawtooth', 0.085);
        this.playNoiseSwoosh(1800, 360, 0.04, 0.42, 0.11, 'bandpass');
        break;
      }
      case '깜짝베기':
      case '기습': {
        this.playNoiseSwoosh(2400, 7200, 0.08, 0.16, 0.11, 'bandpass');
        this.playTone(1318.51, 493.88, 0.12, 0.13, 'sawtooth', 0.075);
        break;
      }
      case '깨물어부수기': {
        this.playTone(240, 75, 0.12, 0.1, 'sawtooth', 0.12);
        this.playCrackleBurst(0.14, 1600, 0.05, 0.12, 2.5, 'bandpass');
        this.playTone(220, 62, 0.38, 0.14, 'sawtooth', 0.14);
        this.playCrackleBurst(0.4, 1400, 0.08, 0.15, 2.2, 'bandpass');
        break;
      }
      case '탁쳐서떨구기': {
        this.playNoiseSwoosh(1200, 4200, 0.05, 0.16, 0.11, 'bandpass');
        this.playTone(320, 110, 0.16, 0.09, 'triangle', 0.11);
        this.playTone(987.77, 783.99, 0.45, 0.1, 'sine', 0.06);
        this.playTone(659.25, 523.25, 0.54, 0.09, 'sine', 0.045);
        break;
      }
      case '섀도볼': {
        this.playTone(311.13, 622.25, 0, 0.36, 'sine', 0.075);
        this.playTone(325, 650, 0.02, 0.36, 'triangle', 0.045);
        this.playNoiseSwoosh(1400, 320, 0.36, 0.3, 0.12, 'bandpass');
        break;
      }
      case '병상첨병': {
        [440, 415.3, 392, 311.13].forEach((f, idx) => {
          this.playTone(f, f * 0.96, idx * 0.09, 0.16, 'sine', 0.07);
        });
        this.playNoiseSwoosh(2200, 520, 0.2, 0.35, 0.09, 'bandpass');
        break;
      }

      // --- Psychic (에스퍼) ---
      case '사이코키네시스': {
        this.playTone(587.33, 987.77, 0, 0.22, 'sine', 0.075);
        this.playTone(987.77, 523.25, 0.22, 0.22, 'sine', 0.075);
        this.playTone(612, 1020, 0.02, 0.22, 'triangle', 0.04);
        this.playCrackleBurst(0.42, 4200, 0.14, 0.1, 4.0, 'bandpass');
        break;
      }
      case '사념의박치기': {
        this.playTone(440, 880, 0, 0.28, 'sine', 0.07);
        this.playNoiseSwoosh(900, 3600, 0.12, 0.24, 0.09, 'bandpass');
        this.playTone(155, 42, 0.42, 0.22, 'sine', 0.17);
        break;
      }
      case '신통력': {
        [659.25, 987.77, 1318.51].forEach((f, idx) => {
          this.playTone(f, f * 1.03, idx * 0.08, 0.2, 'sine', 0.065);
        });
        this.playNoiseSwoosh(1400, 4800, 0.18, 0.26, 0.085, 'bandpass');
        break;
      }

      // --- Flying (비행) & Bug (벌레) ---
      case '에어슬래시': {
        this.playNoiseSwoosh(1400, 6200, 0.04, 0.22, 0.12, 'bandpass');
        this.playTone(1200, 540, 0.08, 0.16, 'sine', 0.06);
        this.playNoiseSwoosh(1800, 6800, 0.3, 0.2, 0.12, 'bandpass');
        break;
      }
      case '폭풍': {
        this.playNoiseSwoosh(420, 4200, 0, 0.56, 0.16, 'bandpass');
        this.playNoiseSwoosh(3200, 560, 0.34, 0.42, 0.14, 'bandpass');
        this.playTone(220, 480, 0.05, 0.42, 'sine', 0.06);
        break;
      }
      case '메가혼': {
        this.playTone(185, 290, 0, 0.36, 'sawtooth', 0.085);
        this.playNoiseSwoosh(700, 3400, 0.06, 0.34, 0.12, 'bandpass');
        this.playTone(135, 36, 0.42, 0.3, 'sine', 0.19);
        break;
      }

      // --- Poison (독) ---
      case '오물폭탄': {
        [210, 295, 240, 340].forEach((f, idx) => {
          this.playTone(f, f * 1.35, idx * 0.07, 0.08, 'sine', 0.07);
        });
        this.playNoiseSwoosh(1600, 420, 0.4, 0.3, 0.13, 'bandpass');
        this.playCrackleBurst(0.42, 1800, 0.16, 0.1, 2.2, 'bandpass');
        break;
      }

      // --- Fairy (페어리) ---
      case '매지컬샤인': {
        [783.99, 987.77, 1318.51, 1567.98, 1975.53].forEach((f, idx) => {
          this.playTone(f, f, idx * 0.065, 0.22, 'sine', 0.07);
        });
        this.playNoiseSwoosh(2400, 7400, 0.1, 0.35, 0.08, 'highpass');
        break;
      }
      case '문포스': {
        this.playTone(523.25, 1046.5, 0, 0.36, 'sine', 0.075);
        [783.99, 1174.66, 1567.98].forEach((f, idx) => {
          this.playTone(f, f, 0.06 + idx * 0.08, 0.22, 'triangle', 0.045);
        });
        this.playTone(155, 42, 0.42, 0.28, 'sine', 0.16);
        break;
      }
      case '치근거리기': {
        [659.25, 880, 783.99, 1046.5].forEach((f, idx) => {
          this.playTone(f, f * 1.12, idx * 0.085, 0.09, 'triangle', 0.075);
        });
        this.playNoiseSwoosh(1200, 3800, 0.15, 0.24, 0.08, 'bandpass');
        this.playTone(170, 52, 0.42, 0.18, 'sine', 0.15);
        break;
      }

      // --- Normal (노말) ---
      case '전광석화':
      case '신속': {
        const fastDur = move.name === '신속' ? 0.18 : 0.26;
        this.playNoiseSwoosh(1400, 6400, 0, fastDur, 0.12, 'bandpass');
        this.playTone(880, 1760, 0.02, 0.12, 'triangle', 0.075);
        if (move.name === '신속') {
          this.playNoiseSwoosh(2400, 7600, 0.16, 0.16, 0.11, 'bandpass');
        }
        break;
      }
      case '누르기': {
        this.playNoiseSwoosh(320, 1800, 0, 0.26, 0.1, 'bandpass');
        this.playTone(135, 32, 0.42, 0.32, 'sine', 0.21);
        break;
      }
      case '속이다': {
        this.playCrackleBurst(0.08, 2800, 0.045, 0.14, 2.0, 'bandpass');
        this.playCrackleBurst(0.28, 3200, 0.055, 0.15, 2.0, 'bandpass');
        break;
      }
      case '하이퍼보이스': {
        this.playTone(261.63, 523.25, 0.04, 0.48, 'sawtooth', 0.075);
        this.playTone(392.0, 783.99, 0.06, 0.46, 'triangle', 0.07);
        this.playNoiseSwoosh(750, 4200, 0.04, 0.5, 0.11, 'bandpass');
        break;
      }

      // --- Status Moves (변화) ---
      case '전기자석파': {
        for (let i = 0; i < 4; i++) {
          this.playCrackleBurst(0.06 + i * 0.075, 3000 + i * 400, 0.028, 0.08, 6.5, 'bandpass');
          this.playTone(720 + i * 90, 960, 0.06 + i * 0.075, 0.045, 'sawtooth', 0.045);
        }
        break;
      }
      case '맹독': {
        [233.08, 277.18, 246.94, 311.13].forEach((f, idx) => {
          this.playTone(f, f * 1.25, 0.06 + idx * 0.085, 0.09, 'sine', 0.065);
        });
        break;
      }
      case '도깨비불': {
        this.playNoiseSwoosh(600, 2800, 0.05, 0.38, 0.085, 'bandpass');
        for (let i = 0; i < 5; i++) {
          this.playCrackleBurst(0.08 + i * 0.075, 1900 + i * 350, 0.03, 0.06, 3.8, 'highpass');
        }
        break;
      }
      case '수면가루': {
        this.playNoiseSwoosh(1400, 3200, 0.05, 0.38, 0.06, 'bandpass');
        [783.99, 659.25, 587.33].forEach((f, idx) => {
          this.playTone(f, f * 0.98, 0.08 + idx * 0.11, 0.2, 'sine', 0.055);
        });
        break;
      }
      case '씨뿌리기': {
        [440, 554.37, 659.25].forEach((f, idx) => {
          this.playTone(f, f * 1.15, 0.08 + idx * 0.09, 0.09, 'triangle', 0.065);
        });
        break;
      }
      case '이상한빛': {
        [587.33, 739.99, 622.25, 830.61].forEach((f, idx) => {
          this.playTone(f, f * 1.08, 0.06 + idx * 0.09, 0.14, 'sine', 0.06);
        });
        break;
      }
      case '저주': {
        this.playTone(130.81, 98.0, 0.05, 0.45, 'sawtooth', 0.075);
        this.playNoiseSwoosh(1600, 320, 0.08, 0.42, 0.09, 'bandpass');
        break;
      }
      case '칼춤': {
        this.playNoiseSwoosh(1800, 6200, 0.06, 0.16, 0.085, 'bandpass');
        this.playTone(1174.66, 1760, 0.08, 0.16, 'triangle', 0.075);
        this.playNoiseSwoosh(2000, 6800, 0.28, 0.18, 0.09, 'bandpass');
        this.playTone(1479.98, 2217.46, 0.3, 0.2, 'sine', 0.075);
        break;
      }
      case '나쁜음모': {
        [369.99, 523.25, 493.88, 698.46].forEach((f, idx) => {
          this.playTone(f, f * 1.04, 0.06 + idx * 0.09, 0.14, 'triangle', 0.065);
        });
        break;
      }
      case '명상': {
        [523.25, 783.99, 1046.5].forEach((f, idx) => {
          this.playTone(f, f, 0.06 + idx * 0.12, 0.42, 'sine', 0.07);
        });
        break;
      }
      case '용의춤': {
        this.playTone(110, 48, 0.05, 0.14, 'sine', 0.16);
        this.playTone(130, 52, 0.22, 0.14, 'sine', 0.16);
        [293.66, 440, 587.33].forEach((f, idx) => {
          this.playTone(f, f * 1.03, 0.14 + idx * 0.09, 0.24, 'triangle', 0.07);
        });
        break;
      }
      case '껍질깨기': {
        this.playCrackleBurst(0.12, 3200, 0.08, 0.14, 2.5, 'bandpass');
        this.playCrackleBurst(0.24, 4200, 0.09, 0.15, 2.5, 'highpass');
        this.playNoiseSwoosh(900, 5200, 0.28, 0.34, 0.095, 'bandpass');
        break;
      }
      case '록커트': {
        this.playNoiseSwoosh(1400, 5600, 0.06, 0.24, 0.09, 'bandpass');
        this.playTone(1567.98, 2349.32, 0.22, 0.22, 'sine', 0.07);
        break;
      }
      case '철벽': {
        this.playTone(220, 220, 0.08, 0.24, 'triangle', 0.11);
        this.playTone(880, 880, 0.08, 0.26, 'sine', 0.08);
        this.playTone(1318.51, 1318.51, 0.22, 0.28, 'sine', 0.07);
        break;
      }
      case '벌크업': {
        this.playTone(130, 260, 0.05, 0.38, 'sawtooth', 0.075);
        this.playTone(293.66, 440, 0.22, 0.26, 'triangle', 0.075);
        break;
      }
      case '금속음': {
        this.playTone(1864.66, 1396.91, 0.06, 0.32, 'sawtooth', 0.065);
        this.playTone(1975.53, 1479.98, 0.06, 0.32, 'square', 0.04);
        break;
      }
      case '빛의장막':
      case '리플렉터':
      case '오로라베일': {
        this.playNoiseSwoosh(2000, 6800, 0.04, 0.38, 0.07, 'highpass');
        [659.25, 987.77, 1318.51].forEach((f, idx) => {
          this.playTone(f, f, 0.06 + idx * 0.09, 0.28, 'sine', 0.065);
        });
        break;
      }
      case '스텔스록': {
        [164.81, 220, 261.63].forEach((f, idx) => {
          this.playTone(f, f * 0.72, 0.06 + idx * 0.1, 0.14, 'triangle', 0.09);
        });
        break;
      }
      case '도발': {
        this.playTone(698.46, 493.88, 0.06, 0.14, 'sawtooth', 0.065);
        this.playTone(880, 587.33, 0.2, 0.16, 'sawtooth', 0.065);
        break;
      }
      case '흑안개': {
        this.playNoiseSwoosh(2600, 540, 0.05, 0.45, 0.1, 'bandpass');
        break;
      }
      case '싸라기눈': {
        this.playNoiseSwoosh(1800, 5400, 0.05, 0.42, 0.09, 'highpass');
        for (let i = 0; i < 6; i++) {
          this.playCrackleBurst(0.1 + i * 0.07, 4600 + i * 350, 0.025, 0.06, 4.5, 'highpass');
        }
        break;
      }
      case 'HP회복':
      case '날개쉬기': {
        this.playNoiseSwoosh(1200, 3800, 0.04, 0.36, 0.06, 'bandpass');
        [523.25, 659.25, 783.99].forEach((f, idx) => {
          this.playTone(f, f * 1.02, 0.08 + idx * 0.11, 0.24, 'sine', 0.065);
        });
        break;
      }

      // --- Smart Fallback by Type & Category ---
      default: {
        if (move.cat === '변화') {
          this.playNoiseSwoosh(1200, 4200, 0.05, 0.34, 0.075, 'bandpass');
          this.playTone(523.25, 783.99, 0.08, 0.24, 'sine', 0.065);
        } else if (move.cat === '물리') {
          this.playNoiseSwoosh(900, 3800, 0, 0.3, 0.1, 'bandpass');
          this.playTone(185, 58, 0.4, 0.2, 'sine', 0.16);
        } else {
          this.playNoiseSwoosh(1200, 5200, 0, 0.36, 0.095, 'bandpass');
          this.playTone(440, 880, 0.05, 0.28, 'triangle', 0.07);
        }
        break;
      }
    }
  }

  public hit(effectiveness: number, isSignature = false): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSignature || effectiveness >= 2 ? 'sawtooth' : 'square';
    const startFreq = isSignature
      ? 380
      : effectiveness >= 2
        ? 320
        : effectiveness < 1
          ? 130
          : 210;
    const endFreq = isSignature ? 75 : effectiveness >= 2 ? 120 : 58;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + (isSignature ? 0.24 : 0.14));
    gain.gain.setValueAtTime(isSignature ? 0.15 : effectiveness >= 2 ? 0.12 : 0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isSignature ? 0.28 : 0.16));
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + (isSignature ? 0.3 : 0.17));

    if (isSignature) {
      this.playTone(135, 34, 0, 0.28, 'sine', 0.18);
      this.playNoiseSwoosh(3600, 420, 0, 0.24, 0.14, 'bandpass');
      this.playTone(880, 1760, 0.02, 0.16, 'triangle', 0.06);
    } else if (effectiveness >= 2) {
      this.playNoiseSwoosh(2600, 700, 0, 0.14, 0.08, 'bandpass');
    }
  }

  public powerUp(): void {
    [440, 554.37, 659.25, 880, 1108.73].forEach((freq, idx) => {
      this.playTone(freq, freq * 1.01, idx * 0.065, 0.18, 'sine', 0.075);
    });
  }

  public statStage(up: boolean, dramatic = false): void {
    if (up) {
      const notes = dramatic
        ? [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [440.0, 554.37, 659.25, 880.0];
      if (dramatic) {
        this.playNoiseSwoosh(1100, 5400, 0, 0.34, 0.075, 'bandpass');
      }
      notes.forEach((freq, idx) => {
        this.playTone(freq, freq * 1.02, idx * 0.055, 0.18, dramatic && idx % 2 === 0 ? 'triangle' : 'sine', 0.08);
      });
    } else {
      // Main-series stat drop descending sweep
      const notes = [587.33, 466.16, 369.99, 277.18];
      notes.forEach((freq, idx) => {
        this.playTone(freq, freq * 0.92, idx * 0.075, 0.16, 'triangle', 0.075);
      });
    }
  }

  public statusMove(
    kind:
      | 'PAR'
      | 'BRN'
      | 'PSN'
      | 'TOX'
      | 'SLP'
      | 'FRZ'
      | 'CF'
      | 'SEED'
      | 'SCREEN'
      | 'ROCK'
      | 'HAZE'
      | 'TAUNT'
      | 'FAIL'
  ): void {
    switch (kind) {
      case 'PAR': {
        this.playNoiseSwoosh(2400, 6200, 0, 0.24, 0.09, 'bandpass');
        [880, 1318.5, 987.77, 1567.98].forEach((f, idx) => {
          this.playTone(f, f * 0.95, idx * 0.055, 0.09, 'sawtooth', 0.06);
        });
        break;
      }
      case 'BRN': {
        this.playNoiseSwoosh(500, 2600, 0, 0.38, 0.11, 'bandpass');
        [329.63, 493.88, 659.25, 440].forEach((f, idx) => {
          this.playTone(f, f * 1.06, idx * 0.075, 0.18, 'triangle', 0.07);
        });
        break;
      }
      case 'PSN':
      case 'TOX': {
        this.playNoiseSwoosh(700, 1900, 0.04, 0.34, 0.095, 'bandpass');
        [246.94, 311.13, 277.18, 369.99, 233.08].forEach((f, idx) => {
          this.playTone(f, f * 1.18, idx * 0.068, 0.12, 'sine', 0.075);
        });
        break;
      }
      case 'SLP': {
        [783.99, 659.25, 587.33, 493.88].forEach((f, idx) => {
          this.playTone(f, f * 0.99, idx * 0.11, 0.28, 'sine', 0.075);
        });
        break;
      }
      case 'FRZ': {
        [1318.51, 1760, 2093, 2637.02].forEach((f, idx) => {
          this.playTone(f, f, idx * 0.05, 0.22, 'sine', 0.065);
        });
        break;
      }
      case 'CF': {
        [523.25, 698.46, 554.37, 739.99, 587.33].forEach((f, idx) => {
          this.playTone(f, f * 1.12, idx * 0.075, 0.14, 'sine', 0.07);
        });
        break;
      }
      case 'SEED': {
        this.playTone(392, 659.25, 0, 0.14, 'triangle', 0.08);
        [523.25, 659.25, 783.99].forEach((f, idx) => {
          this.playTone(f, f, 0.14 + idx * 0.06, 0.14, 'sine', 0.07);
        });
        break;
      }
      case 'SCREEN': {
        this.playNoiseSwoosh(2600, 7400, 0, 0.36, 0.07, 'highpass');
        [659.25, 987.77, 1318.51, 1661.22].forEach((f, idx) => {
          this.playTone(f, f, idx * 0.055, 0.34, 'sine', 0.075);
        });
        break;
      }
      case 'ROCK': {
        [146.83, 196.0, 220.0].forEach((f, idx) => {
          this.playTone(f, f * 0.72, idx * 0.09, 0.16, 'triangle', 0.11);
        });
        this.playNoiseSwoosh(1400, 4800, 0.14, 0.26, 0.08, 'bandpass');
        break;
      }
      case 'HAZE': {
        this.playNoiseSwoosh(3200, 600, 0, 0.45, 0.11, 'bandpass');
        [880, 659.25, 523.25, 440].forEach((f, idx) => {
          this.playTone(f, f * 0.96, idx * 0.07, 0.22, 'sine', 0.06);
        });
        break;
      }
      case 'TAUNT': {
        this.playTone(587.33, 440, 0, 0.11, 'sawtooth', 0.075);
        this.playTone(698.46, 523.25, 0.11, 0.14, 'sawtooth', 0.075);
        break;
      }
      case 'FAIL': {
        this.playTone(220, 165, 0, 0.16, 'triangle', 0.075);
        break;
      }
    }
  }

  public heal(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playTone(freq, freq, idx * 0.07, 0.17, 'sine', 0.07);
    });
  }

  public victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      this.playTone(freq, freq, idx * 0.11, 0.34, 'triangle', 0.1);
      this.playTone(freq * 1.5, freq * 1.5, idx * 0.11 + 0.02, 0.28, 'sine', 0.05);
    });
  }

  public defeat(): void {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      this.playTone(freq, freq * 0.96, idx * 0.15, 0.32, 'triangle', 0.09);
    });
  }
}

export const battleSound = new BattleSoundEngine();

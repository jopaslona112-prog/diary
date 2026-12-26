import {
  DEFAULT_AUDIO_VOLUME,
  clampAudioVolume,
  computePageRustleSchedule,
  computePerceptualAudioGain,
  generateMuffledPaperRustleSamples,
  type PageRustleOptions,
  type PageRustleVoiceProfile,
} from './paperAudioMath';

const PAPER_POOL_SIZE = 4;
const COVER_POOL_SIZE = 2;

/**
 * Procedural Web Audio synthesizer for the 3D journal:
 *  - Short, warm, muffled multi-stage paper-rustling page flips (zero external audio files)
 *  - Pre-synthesized organic cellulose buffer pool with directional stereo pan & multi-page cascade
 *  - Distinct deeper velvet-linen hardcover sound & soft fabric curtain swish
 *  - Resilient suspended-AudioContext resume scheduling so even the very first click plays cleanly
 */
export class PaperAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;
  private volume = DEFAULT_AUDIO_VOLUME;
  private paperBuffers: AudioBuffer[] = [];
  private coverBuffers: AudioBuffer[] = [];
  private variationCounter = 0;
  private pagePlayCount = 0;
  private onPageTurnPlayed?: (count: number) => void;

  public setOnPageTurnPlayed(cb?: (count: number) => void): void {
    this.onPageTurnPlayed = cb;
  }

  public getPagePlayCount(): number {
    return this.pagePlayCount;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncMasterGain();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolume(volume: number): void {
    this.volume = clampAudioVolume(volume);
    this.syncMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = computePerceptualAudioGain(this.volume, this.enabled);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.025);
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  public unlock(): AudioContext | null {
    return this.ensureContext();
  }

  public getContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(
        computePerceptualAudioGain(this.volume, this.enabled),
        this.ctx.currentTime,
      );
      this.masterGain.connect(this.ctx.destination);
      this.warmBufferPools(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private warmBufferPools(ctx: AudioContext): void {
    this.paperBuffers = [];
    for (let i = 0; i < PAPER_POOL_SIZE; i++) {
      const samples = generateMuffledPaperRustleSamples(ctx.sampleRate, 0.25, false, i + 1);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.paperBuffers.push(buffer);
    }

    this.coverBuffers = [];
    for (let i = 0; i < COVER_POOL_SIZE; i++) {
      const samples = generateMuffledPaperRustleSamples(ctx.sampleRate, 0.33, true, i + 11);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.coverBuffers.push(buffer);
    }
  }

  private scheduleVoice(
    ctx: AudioContext,
    baseTime: number,
    isCover: boolean,
    voice: PageRustleVoiceProfile,
  ): void {
    const pool = isCover ? this.coverBuffers : this.paperBuffers;
    if (pool.length === 0) return;

    const startTime = baseTime + voice.delaySec;
    const endTime = startTime + voice.durationSec;

    const source = ctx.createBufferSource();
    source.buffer = pool[voice.bufferSlot % pool.length];
    source.playbackRate.setValueAtTime(voice.playbackRate, startTime);

    // Sweeping mid-band paper-fiber rustle resonance
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(voice.bandpassStartHz, startTime);
    bandpass.frequency.exponentialRampToValueAtTime(
      Math.max(120, voice.bandpassEndHz),
      endTime,
    );
    bandpass.Q.setValueAtTime(voice.bandpassQ, startTime);

    // Parallel warm low-mid paper body layer (soft air-displacement of thick journal cotton paper)
    const bodyLowpass = ctx.createBiquadFilter();
    bodyLowpass.type = 'lowpass';
    bodyLowpass.frequency.setValueAtTime(isCover ? 480 : 760, startTime);
    bodyLowpass.Q.setValueAtTime(0.6, startTime);

    const bodyMix = ctx.createGain();
    bodyMix.gain.setValueAtTime(isCover ? 0.52 : 0.42, startTime);

    // Warm muffling low-pass filter so the paper rustle stays cozy, intimate & never hissy
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(voice.lowpassCutoffHz, startTime);
    lowpass.Q.setValueAtTime(0.65, startTime);

    // Smooth click-free envelope
    const gain = ctx.createGain();
    const attackSec = Math.min(0.028, voice.durationSec * 0.14);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(voice.peakGain, startTime + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    source.connect(bandpass);
    bandpass.connect(lowpass);
    source.connect(bodyLowpass);
    bodyLowpass.connect(bodyMix);
    bodyMix.connect(lowpass);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(voice.panStart, startTime);
      panner.pan.linearRampToValueAtTime(voice.panEnd, endTime);
      lowpass.connect(panner);
      panner.connect(gain);
    } else {
      lowpass.connect(gain);
    }

    gain.connect(this.getOutputNode(ctx));
    source.start(startTime);
    source.stop(endTime + 0.025);

    // Subtle cushioned low-mid settle pat when the turned page lands gently on the stack
    if (voice.settleGain > 0.001) {
      const settleStart = startTime + voice.durationSec * voice.settleAtRatio;
      const settleDur = isCover ? 0.14 : 0.075;
      const osc = ctx.createOscillator();
      const settleLp = ctx.createBiquadFilter();
      const settleGain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(voice.settleStartHz, settleStart);
      osc.frequency.exponentialRampToValueAtTime(voice.settleEndHz, settleStart + settleDur);

      settleLp.type = 'lowpass';
      settleLp.frequency.setValueAtTime(isCover ? 260 : 340, settleStart);

      settleGain.gain.setValueAtTime(0.0001, settleStart);
      settleGain.gain.linearRampToValueAtTime(voice.settleGain, settleStart + 0.014);
      settleGain.gain.exponentialRampToValueAtTime(0.0001, settleStart + settleDur);

      osc.connect(settleLp);
      settleLp.connect(settleGain);
      settleGain.connect(this.getOutputNode(ctx));

      osc.start(settleStart);
      osc.stop(settleStart + settleDur + 0.015);
    }
  }

  /**
   * Plays a short, muffled, directional paper-rustling sound synchronized with a 3D page turn.
   * Accepts either a legacy boolean (`isCover`) or structured `PageRustleOptions`.
   */
  public playPageTurn(optionsOrCover: boolean | PageRustleOptions = false): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const opts: PageRustleOptions =
      typeof optionsOrCover === 'boolean' ? { isCover: optionsOrCover } : optionsOrCover;

    const schedule = computePageRustleSchedule({
      ...opts,
      variationIndex: this.variationCounter++,
    });

    const triggerNow = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime + 0.008;
      for (let i = 0; i < schedule.voices.length; i++) {
        this.scheduleVoice(activeCtx, now, schedule.isCover, schedule.voices[i]);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          triggerNow(ctx);
        })
        .catch(() => {});
    } else {
      triggerNow(ctx);
    }

    this.pagePlayCount += 1;
    this.onPageTurnPlayed?.(this.pagePlayCount);
    return true;
  }

  /**
   * Plays a soft, warm velvet drape swish when opening or closing the room curtains.
   */
  public playCurtainSwish(): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const triggerSwish = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx || this.coverBuffers.length === 0) return;
      const now = activeCtx.currentTime;
      const dur = 0.28;
      const source = activeCtx.createBufferSource();
      source.buffer = this.coverBuffers[this.variationCounter++ % this.coverBuffers.length];
      source.playbackRate.setValueAtTime(0.86, now);

      const lp = activeCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(780, now);
      lp.frequency.exponentialRampToValueAtTime(420, now + dur);

      const gain = activeCtx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.055);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      source.connect(lp);
      lp.connect(gain);
      gain.connect(this.getOutputNode(activeCtx));
      source.start(now);
      source.stop(now + dur + 0.02);
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => triggerSwish(ctx))
        .catch(() => {});
    } else {
      triggerSwish(ctx);
    }
    return true;
  }

  /**
   * Plays a soft, muffled nocturnal owl vocalization / plumage rustle behind the window glass
   * synchronized with interactive owl clicks (`hoot`, `wing-stretch`, `curious-tilt`).
   */
  public playOwlInteraction(kind: 'hoot' | 'wing-stretch' | 'curious-tilt'): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const triggerOwlAudio = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime;

      const scheduleMuffledHootNote = (
        offsetSec: number,
        durSec: number,
        startHz: number,
        endHz: number,
        peakGain: number,
      ) => {
        const t0 = now + offsetSec;
        const t1 = t0 + durSec;

        const osc = activeCtx.createOscillator();
        const overtone = activeCtx.createOscillator();
        const overtoneGain = activeCtx.createGain();
        const lp = activeCtx.createBiquadFilter();
        const env = activeCtx.createGain();

        // Warm wooden-flute fundamental of *Bubo bubo* muffled through double window glass
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startHz, t0);
        osc.frequency.exponentialRampToValueAtTime(endHz, t1);

        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(startHz * 2, t0);
        overtone.frequency.exponentialRampToValueAtTime(endHz * 2, t1);
        overtoneGain.gain.setValueAtTime(0.08, t0);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(580, t0);
        lp.Q.setValueAtTime(0.9, t0);

        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.085, durSec * 0.28));
        env.gain.exponentialRampToValueAtTime(0.0001, t1);

        osc.connect(lp);
        overtone.connect(overtoneGain);
        overtoneGain.connect(lp);
        lp.connect(env);
        env.connect(this.getOutputNode(activeCtx));

        osc.start(t0);
        overtone.start(t0);
        osc.stop(t1 + 0.03);
        overtone.stop(t1 + 0.03);
      };

      if (kind === 'hoot') {
        // Two-syllable deep muffled nocturnal hoot: "У-ух ... у-хууу"
        scheduleMuffledHootNote(0.05, 0.42, 312, 282, 0.125);
        scheduleMuffledHootNote(0.68, 0.72, 298, 248, 0.135);
      } else if (kind === 'curious-tilt') {
        // Soft inquisitive single upward inflection: "у-ху?"
        scheduleMuffledHootNote(0.04, 0.28, 294, 342, 0.095);
      } else if (kind === 'wing-stretch' && this.coverBuffers.length > 0) {
        // Soft velvety silent-owl plumage rustle + faint low coo
        for (const offset of [0.04, 0.34]) {
          const t0 = now + offset;
          const dur = 0.32;
          const src = activeCtx.createBufferSource();
          src.buffer = this.coverBuffers[this.variationCounter++ % this.coverBuffers.length];
          src.playbackRate.setValueAtTime(0.74, t0);

          const lp = activeCtx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(520, t0);

          const gain = activeCtx.createGain();
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.11, t0 + 0.07);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

          src.connect(lp);
          lp.connect(gain);
          gain.connect(this.getOutputNode(activeCtx));
          src.start(t0);
          src.stop(t0 + dur + 0.02);
        }
        scheduleMuffledHootNote(0.12, 0.34, 286, 262, 0.075);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => triggerOwlAudio(ctx))
        .catch(() => {});
    } else {
      triggerOwlAudio(ctx);
    }
    return true;
  }

  /**
   * Plays a whisper-soft, muffled double wing-whoosh behind the window glass when hovering over the owl.
   * Only plays when AudioContext is already unlocked and running so hover never causes autoplay errors.
   */
  public playOwlWingFlap(): boolean {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.coverBuffers.length === 0) {
      return false;
    }
    const activeCtx = this.ctx;
    const now = activeCtx.currentTime;

    for (const offset of [0.06, 0.52]) {
      const t0 = now + offset;
      const dur = 0.30;
      const src = activeCtx.createBufferSource();
      src.buffer = this.coverBuffers[this.variationCounter++ % this.coverBuffers.length];
      src.playbackRate.setValueAtTime(0.68, t0);

      const lp = activeCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t0);

      const gain = activeCtx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.062, t0 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(lp);
      lp.connect(gain);
      gain.connect(this.getOutputNode(activeCtx));
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }
    return true;
  }

  /**
   * Plays a subtle, resonant nocturnal lunar tone when clicking the twilight Moon
   * to enter or leave Blood Moon mode.
   */
  public playBloodMoonToggle(active: boolean): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const triggerTone = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime;
      const freqs = active ? [110, 164.81, 233.08] : [220, 329.63];
      const dur = active ? 1.15 : 0.72;

      const lp = activeCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(active ? 540 : 920, now);
      lp.frequency.exponentialRampToValueAtTime(active ? 220 : 420, now + dur);

      const master = activeCtx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(active ? 0.14 : 0.085, now + 0.08);
      master.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      lp.connect(master);
      master.connect(this.getOutputNode(activeCtx));

      for (let i = 0; i < freqs.length; i++) {
        const osc = activeCtx.createOscillator();
        const g = activeCtx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freqs[i], now);
        if (active) {
          osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.955, now + dur);
        }
        g.gain.setValueAtTime(i === 0 ? 0.65 : 0.25, now);
        osc.connect(g);
        g.connect(lp);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => triggerTone(ctx))
        .catch(() => {});
    } else {
      triggerTone(ctx);
    }
    return true;
  }

  /**
   * Plays a playful, slightly eerie low velvet cat-purr & delicate music-box chime
   * when clicking the right-window Blood Moon picture to bring it to life.
   */
  public playBloodShadeAlive(isWakeUp: boolean): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const triggerSound = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime;
      const dur = isWakeUp ? 0.92 : 0.56;

      // 1. Soft low velvet feline purr rumble (28 Hz LFO modulating a warm 108->96 Hz fundamental)
      const purrOsc = activeCtx.createOscillator();
      purrOsc.type = 'sawtooth';
      purrOsc.frequency.setValueAtTime(isWakeUp ? 114 : 126, now);
      purrOsc.frequency.exponentialRampToValueAtTime(92, now + dur);

      const purrLp = activeCtx.createBiquadFilter();
      purrLp.type = 'lowpass';
      purrLp.frequency.setValueAtTime(240, now);

      const purrGain = activeCtx.createGain();
      purrGain.gain.setValueAtTime(0.0001, now);
      purrGain.gain.linearRampToValueAtTime(0.068, now + 0.06);
      purrGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      const lfo = activeCtx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(24, now);
      const lfoGain = activeCtx.createGain();
      lfoGain.gain.setValueAtTime(0.028, now);
      lfo.connect(lfoGain);
      lfoGain.connect(purrGain.gain);

      purrOsc.connect(purrLp);
      purrLp.connect(purrGain);
      purrGain.connect(this.getOutputNode(activeCtx));

      purrOsc.start(now);
      lfo.start(now);
      purrOsc.stop(now + dur + 0.04);
      lfo.stop(now + dur + 0.04);

      // 2. Delicate playful nocturnal music-box chime ("Бу!")
      const notes = isWakeUp ? [587.33, 698.46, 523.25] : [659.25, 587.33];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.095;
        const chime = activeCtx.createOscillator();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(notes[i], t0);
        const cg = activeCtx.createGain();
        cg.gain.setValueAtTime(0.0001, t0);
        cg.gain.linearRampToValueAtTime(0.046, t0 + 0.015);
        cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
        chime.connect(cg);
        cg.connect(this.getOutputNode(activeCtx));
        chime.start(t0);
        chime.stop(t0 + 0.45);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => triggerSound(ctx))
        .catch(() => {});
    } else {
      triggerSound(ctx);
    }
    return true;
  }

  /**
   * Soft powdery snow pack crunch when sculpting a snowball inside the snow globe.
   */
  public playSnowCrunch(): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const trigger = (activeCtx: AudioContext) => {
      const now = activeCtx.currentTime + 0.005;
      const dur = 0.16;
      const len = Math.floor(activeCtx.sampleRate * dur);
      const buf = activeCtx.createBuffer(1, len, activeCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * env;
      }
      const src = activeCtx.createBufferSource();
      src.buffer = buf;

      const bp = activeCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.frequency.exponentialRampToValueAtTime(680, now + dur);
      bp.Q.setValueAtTime(1.1, now);

      const g = activeCtx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.getOutputNode(activeCtx));
      src.start(now);
      src.stop(now + dur + 0.02);
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  /**
   * Delicate glass-ornament celesta chime when decorating the Christmas tree.
   */
  public playOrnamentChime(pitchVariant = 0): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const scale = [783.99, 880.0, 987.77, 1046.5, 1174.66, 1318.51];
    const baseHz = scale[Math.abs(pitchVariant) % scale.length];

    const trigger = (activeCtx: AudioContext) => {
      const now = activeCtx.currentTime + 0.005;
      const osc = activeCtx.createOscillator();
      const overtone = activeCtx.createOscillator();
      const g = activeCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz, now);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(baseHz * 2.0, now);

      const overGain = activeCtx.createGain();
      overGain.gain.setValueAtTime(0.22, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      osc.connect(g);
      overtone.connect(overGain);
      overGain.connect(g);
      g.connect(this.getOutputNode(activeCtx));

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.45);
      overtone.stop(now + 0.45);
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  /**
   * Crystalline wintry shimmer chord when stepping into or returning from the glass snow globe.
   */
  public playGlobePortal(entering: boolean): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const notes = entering ? [523.25, 659.25, 783.99, 1046.5] : [783.99, 659.25, 523.25];
    const trigger = (activeCtx: AudioContext) => {
      const now = activeCtx.currentTime + 0.01;
      notes.forEach((hz, idx) => {
        const t0 = now + idx * 0.055;
        const osc = activeCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz, t0);
        const g = activeCtx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.042, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.56);
        osc.connect(g);
        g.connect(this.getOutputNode(activeCtx));
        osc.start(t0);
        osc.stop(t0 + 0.6);
      });
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  /**
   * Soft, warm earthy soil pat & tender leaf rustle when planting flowers or bonsai.
   */
  public playPlantSoil(): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const trigger = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime + 0.005;
      const dur = 0.19;
      const len = Math.floor(activeCtx.sampleRate * dur);
      const buf = activeCtx.createBuffer(1, len, activeCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(Math.sin(t * Math.PI), 1.4);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const src = activeCtx.createBufferSource();
      src.buffer = buf;

      const lp = activeCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, now);
      lp.frequency.exponentialRampToValueAtTime(340, now + dur);

      const g = activeCtx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.115, now + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(lp);
      lp.connect(g);
      g.connect(this.getOutputNode(activeCtx));
      src.start(now);
      src.stop(now + dur + 0.02);

      // Warm ceramic tap harmonic
      const osc = activeCtx.createOscillator();
      const tapGain = activeCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(215, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.085);
      tapGain.gain.setValueAtTime(0.0001, now);
      tapGain.gain.linearRampToValueAtTime(0.048, now + 0.01);
      tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(tapGain);
      tapGain.connect(this.getOutputNode(activeCtx));
      osc.start(now);
      osc.stop(now + 0.11);
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  /**
   * Short, cheerful retro synth bounce motif when clicking the dancing stick bug atop the bonsai.
   */
  public playStickBugJingle(): boolean {
    return this.playStickBugPetReaction('happy-wiggle');
  }

  /**
   * Gentle, distinct acoustic/synth feedback matching each stick bug petting reaction:
   * - 'freeze': soft muted wooden-twig tap / leaf hush
   * - 'head-turn': curious rising 2-note kalimba pluck
   * - 'happy-wiggle': upbeat playful 5-note bounce motif
   * - 'shy-crouch': warm cozy sigh-to-stretch 3-note chime
   */
  public playStickBugPetReaction(
    reaction: 'freeze' | 'head-turn' | 'happy-wiggle' | 'shy-crouch',
  ): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const trigger = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime + 0.008;
      const out = this.getOutputNode(activeCtx);

      if (reaction === 'freeze') {
        // Soft muted wooden twig tick + brief hushed drop
        const osc = activeCtx.createOscillator();
        const lp = activeCtx.createBiquadFilter();
        const gain = activeCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(175, now + 0.065);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(920, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.048, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.095);
        return;
      }

      if (reaction === 'head-turn') {
        // Inquisitive rising two-note marimba/kalimba "hm?"
        const notes = [440, 622.25];
        notes.forEach((hz, idx) => {
          const t0 = now + idx * 0.11;
          const osc = activeCtx.createOscillator();
          const lp = activeCtx.createBiquadFilter();
          const gain = activeCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(hz, t0);
          osc.frequency.exponentialRampToValueAtTime(hz * (idx === 1 ? 1.05 : 1.01), t0 + 0.14);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(1600, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.052, t0 + 0.014);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19);
          osc.connect(lp);
          lp.connect(gain);
          gain.connect(out);
          osc.start(t0);
          osc.stop(t0 + 0.21);
        });
        return;
      }

      if (reaction === 'shy-crouch') {
        // Cozy dip-and-stretch warm kalimba arpeggio
        const notes = [493.88, 392.0, 587.33];
        const offsets = [0, 0.12, 0.34];
        notes.forEach((hz, idx) => {
          const t0 = now + offsets[idx];
          const osc = activeCtx.createOscillator();
          const lp = activeCtx.createBiquadFilter();
          const gain = activeCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(hz, t0);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(1450, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.046, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
          osc.connect(lp);
          lp.connect(gain);
          gain.connect(out);
          osc.start(t0);
          osc.stop(t0 + 0.26);
        });
        return;
      }

      // 'happy-wiggle': Playful upbeat 5-note bouncy motif
      const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
      const step = 0.095;
      notes.forEach((hz, idx) => {
        const t0 = now + idx * step;
        const osc = activeCtx.createOscillator();
        const lp = activeCtx.createBiquadFilter();
        const gain = activeCtx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hz, t0);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1900, t0);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.056, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + step * 0.92);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(out);

        osc.start(t0);
        osc.stop(t0 + step + 0.015);
      });
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  /**
   * Plays a playful, glass-muffled miniature brass fanfare or cardboard thump when clicking
   * Napoleon in the apartment window across the winter courtyard.
   */
  public playNapoleonEasterEgg(kind: 'salute' | 'peek-hide' | 'spin' | 'quote'): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const trigger = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime;
      const out = this.getOutputNode(activeCtx);

      // Warm window-glass lowpass so the Easter egg sounds authentically across the courtyard
      const lp = activeCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(kind === 'peek-hide' ? 680 : 1280, now);
      lp.connect(out);

      const notes =
        kind === 'salute'
          ? [392.0, 523.25, 659.25, 783.99] // Crisp miniature French bugle triad
          : kind === 'peek-hide'
            ? [293.66, 220.0, 329.63] // Playful duck-and-peek boop
            : kind === 'spin'
              ? [440.0, 554.37, 659.25, 880.0] // Twirl sparkle
              : [349.23, 440.0, 523.25]; // Regal warm chord

      notes.forEach((freq, idx) => {
        const step = kind === 'salute' ? 0.085 : 0.1;
        const t0 = now + idx * step;
        const dur = idx === notes.length - 1 ? 0.34 : 0.14;
        const osc = activeCtx.createOscillator();
        osc.type = kind === 'peek-hide' ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, t0);

        const gain = activeCtx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(kind === 'peek-hide' ? 0.07 : 0.045, t0 + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(gain);
        gain.connect(lp);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      });
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  /**
   * Plays a warm walnut wood knock followed by a delicate sparkling fairy-light chime
   * when clicking the studio bookshelf Easter egg.
   */
  public playBookshelfEasterEgg(
    mode: 'cozy-twinkle' | 'golden-wave' | 'starlight' | 'candle-calm',
  ): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const trigger = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime;
      const out = this.getOutputNode(activeCtx);

      // 1. Soft wooden book-slide tap
      const knockOsc = activeCtx.createOscillator();
      knockOsc.type = 'sine';
      knockOsc.frequency.setValueAtTime(165, now);
      knockOsc.frequency.exponentialRampToValueAtTime(72, now + 0.09);
      const knockGain = activeCtx.createGain();
      knockGain.gain.setValueAtTime(0.0001, now);
      knockGain.gain.linearRampToValueAtTime(0.11, now + 0.008);
      knockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      knockOsc.connect(knockGain);
      knockGain.connect(out);
      knockOsc.start(now);
      knockOsc.stop(now + 0.12);

      // 2. Delicate fairy-light sparkle arpeggio tuned to the new garland pattern
      const chords: Record<typeof mode, number[]> = {
        'cozy-twinkle': [523.25, 659.25, 783.99],
        'golden-wave': [587.33, 739.99, 880.0, 1174.66],
        starlight: [659.25, 987.77, 1318.51, 1567.98],
        'candle-calm': [440.0, 523.25, 659.25],
      };
      const notes = chords[mode] ?? chords['cozy-twinkle'];
      notes.forEach((freq, idx) => {
        const t0 = now + 0.04 + idx * 0.068;
        const dur = 0.36;
        const osc = activeCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        const gain = activeCtx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.052, t0 + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      });
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  /**
   * Plays a sparkling, window-muffled winter sleigh-bells & celesta chime
   * when clicking Santa Claus & his reindeer gliding across the twilight sky.
   */
  public playSantaSleighBells(): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const trigger = (activeCtx: AudioContext) => {
      if (!this.enabled || activeCtx !== this.ctx) return;
      const now = activeCtx.currentTime + 0.008;
      const out = this.getOutputNode(activeCtx);

      // Gentle frosted-glass filter so the sleigh bells float from outside the winter window
      const lp = activeCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, now);
      lp.connect(out);

      // 1. Shimmering metallic sleigh-bell jingle bursts
      const jingleOffsets = [0, 0.11, 0.22, 0.36, 0.50];
      jingleOffsets.forEach((offset, idx) => {
        const t0 = now + offset;
        const dur = idx === jingleOffsets.length - 1 ? 0.42 : 0.18;
        const bellFreqs = [2637.02, 3135.96, 3951.07]; // E7, G7, B7 shimmering bell cluster
        bellFreqs.forEach((hz, bIdx) => {
          const osc = activeCtx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(hz * (1 + (idx % 2) * 0.015), t0);
          const gain = activeCtx.createGain();
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.022 / (bIdx + 1), t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          osc.connect(gain);
          gain.connect(lp);
          osc.start(t0);
          osc.stop(t0 + dur + 0.02);
        });
      });

      // 2. Warm festive celesta arpeggio ("magic winter flight")
      const notes = [659.25, 783.99, 987.77, 1318.51];
      notes.forEach((hz, idx) => {
        const t0 = now + 0.05 + idx * 0.085;
        const dur = 0.46;
        const osc = activeCtx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hz, t0);
        const gain = activeCtx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.044, t0 + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(lp);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      });
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => trigger(ctx)).catch(() => {});
    } else {
      trigger(ctx);
    }
    return true;
  }

  public dispose(): void {
    this.paperBuffers = [];
    this.coverBuffers = [];
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore
      }
      this.masterGain = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

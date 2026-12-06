// Tiny synthesised soundscape: wind, rain, digging, placing and thunder.
// No audio files, everything is generated on the fly with WebAudio.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.windGain = null;
    this.rainGain = null;
    this.muted = false;
    this.started = false;
  }

  init() {
    if (this.started) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.75;
    this.master.connect(this.ctx.destination);

    const seconds = 2;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.35 + white * 0.65;
      data[i] = last;
    }

    // Wind: filtered noise with a slow gust LFO.
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 360;
    windFilter.Q.value = 0.55;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.035;
    wind.connect(windFilter).connect(this.windGain).connect(this.master);

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.075;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.014;
    lfo.connect(lfoGain).connect(this.windGain.gain);
    lfo.start();
    wind.start();

    // Rain: bright hiss, silent until it rains.
    const rain = this.ctx.createBufferSource();
    rain.buffer = this.noise;
    rain.loop = true;
    rain.playbackRate.value = 1.7;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1400;
    rainFilter.Q.value = 0.4;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(rainFilter).connect(this.rainGain).connect(this.master);
    rain.start();

    this.started = true;
    this.resume();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.04);
    }
  }

  toggle() { this.setMuted(!this.muted); return this.muted; }

  setWeather(rain, wind, snow) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this.rainGain.gain.setTargetAtTime(Math.min(1, rain) * 0.085, t, 0.7);
    this.windGain.gain.setTargetAtTime(0.018 + wind * 0.05 + snow * 0.012, t, 0.9);
  }

  _burst(duration, type, freq, q, gainValue, decay = duration) {
    if (!this.started) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainValue, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  dig(blockColor = 0.5) {
    const f = 340 + blockColor * 260 + Math.random() * 120;
    this._burst(0.16, 'lowpass', f, 0.9, 0.22, 0.13);
  }

  place() {
    this._burst(0.1, 'bandpass', 420 + Math.random() * 240, 1.1, 0.16, 0.08);
  }

  jump() {
    this._burst(0.09, 'lowpass', 220, 0.8, 0.05, 0.08);
  }

  thunder(delay = 0.6, intensity = 1) {
    if (!this.started) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + Math.max(0, delay);

    // The crack.
    const crack = ctx.createBufferSource();
    crack.buffer = this.noise;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'highpass';
    crackFilter.frequency.value = 700;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.0001, t);
    crackGain.gain.linearRampToValueAtTime(0.22 * intensity, t + 0.02);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    crack.connect(crackFilter).connect(crackGain).connect(this.master);
    crack.start(t);
    crack.stop(t + 0.3);

    // The long roll.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(65, t + 2.1);
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t + 0.03);
    gain.gain.linearRampToValueAtTime(0.55 * intensity, t + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + 2.7);
  }
}

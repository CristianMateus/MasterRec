// One mono microphone, before the monitor and the per-format routing gains.
// No recorded material leaves the audio thread, only level and fault counters.
export class VoiceEngine {
  constructor(rate) {
    this.rate = rate;
    this.delay = new Float32Array(Math.ceil(rate * .065));
    this.write = this.phase = this.carrier = 0;
    this.lookahead = Math.round(rate * .004);
    this.span = Math.round(rate * .040);
    this.attack = 1 - Math.exp(-1 / (.0008 * rate));
    this.release = 1 - Math.exp(-1 / (.38 * rate));
    this.gain = this.target = 1;
    this.lift = this.liftTarget = 1;
    this.liftUp = 1 - Math.exp(-1 / (.3 * rate));
    this.liftDown = 1 - Math.exp(-1 / (.045 * rate));
    this.voiced = this.filteredPower = this.power = 0;
    // 65 Hz Butterworth high-pass. Keep the fault detector on the unfiltered input.
    const k = Math.tan(Math.PI * 65 / rate);
    this.b = 1 / (1 + Math.SQRT2 * k + k * k);
    this.a1 = 2 * (k * k - 1) * this.b;
    this.a2 = (1 - Math.SQRT2 * k + k * k) * this.b;
    this.z1 = this.z2 = 0;
    this.filterMix = 1;
    this.hold = this.blend = this.peak = 0;
    this.effect = this.requested = 'natural';
    this.auto = true;
    this.silent = this.speech = this.block = 0;
    this.hashes = new Int32Array(4);
    this.matches = new Uint8Array(4);
    this.blockSize = Math.round(rate * .01);
    this.offset = this.hash = this.energy = 0;
    this.fault = '';
  }
  configure({ auto, effect }) {
    this.auto = auto !== false;
    this.requested = ['helium','deep','robot'].includes(effect) ? effect : 'natural';
  }
  inspect(sample) {
    // Digital silence bounded by speech, or repeated non-silent 10–40 ms buffers.
    // Inspect the dry input so intentional effects cannot trigger this detector.
    this.hash = Math.imul(this.hash ^ Math.round(sample * 32767), 16777619);
    this.energy += sample * sample;
    if (++this.offset < this.blockSize) return;
    const speaking = this.energy / this.offset > .0001;
    for (let i = 0; i < 4; i++) {
      if (speaking && this.block > i && this.hash === this.hashes[(this.block-i-1) & 3]) {
        if (this.matches[i] < 255) this.matches[i]++;
        if (this.matches[i] === Math.max(4, 2 * (i + 1))) this.fault = 'repeat';
      } else this.matches[i] = 0;
    }
    this.hashes[this.block++ & 3] = this.hash;
    if (this.energy === 0 && this.speech >= 4) this.silent++;
    else {
      if (speaking && this.silent >= 3 && this.silent <= 30) this.fault = 'gap';
      this.silent = 0;
      this.speech = speaking ? Math.min(5, this.speech + 1) : 0;
    }
    this.offset = this.energy = this.hash = 0;
  }
  read(delay) {
    const size = this.delay.length;
    let pos = this.write - delay;
    if (pos < 0) pos += size;
    const i = Math.floor(pos);
    return this.delay[i] + (pos - i) * (this.delay[(i + 1) % size] - this.delay[i]);
  }
  clean(sample) {
    const high = this.b * sample + this.z1;
    this.z1 = this.z2 - 2 * this.b * sample - this.a1 * high;
    this.z2 = this.b * sample - this.a2 * high;
    this.filterMix += ((this.auto ? 1 : 0) - this.filterMix) * this.attack;
    this.filteredPower += high * high;
    if (this.offset === 0) {
      const block = this.filteredPower / this.blockSize;
      this.filteredPower = 0;
      this.power += (block - this.power) * (block > this.power ? .18 : .07);
      // Require sustained input above the noise floor. Never chase silence.
      this.voiced = block >= .0004 ? Math.min(12, this.voiced + 1) : Math.max(0, this.voiced - 2);
      if (this.voiced === 12) this.liftTarget = Math.max(1, Math.min(2, .075 / Math.sqrt(this.power)));
      else if (!this.voiced) this.liftTarget = 1;
    }
    const target = this.auto ? this.liftTarget : 1;
    this.lift += (target - this.lift) * (target > this.lift ? this.liftUp : this.liftDown);
    return (sample + this.filterMix * (high - sample)) * this.lift;
  }
  process(input, output) {
    for (let i = 0; i < output.length; i++) {
      const sample = input?.[i] ?? 0;
      this.inspect(sample);
      const clean = this.clean(sample);
      const level = Math.abs(clean);
      this.peak = Math.max(this.peak, Math.abs(sample));
      if (!this.auto) this.target = 1;
      else if (level * this.target > .5) {
        this.target = .5 / level;
        this.hold = Math.round(this.rate * .09);
      } else if (this.hold > 0) this.hold--;
      else this.target += (1 - this.target) * this.release;
      this.gain += (this.target - this.gain) * (this.gain > this.target ? this.attack : this.release);
      this.delay[this.write] = clean;
      const dry = this.read(this.lookahead);
      let wet = dry;
      if (this.requested !== this.effect && this.blend === 0) this.effect = this.requested;
      const fade = 1 / (.012 * this.rate);
      this.blend = this.effect !== 'natural' && this.effect === this.requested
        ? Math.min(1, this.blend + fade) : Math.max(0, this.blend - fade);
      if (this.effect === 'robot') {
        wet = dry * Math.sin(this.carrier * 2 * Math.PI);
        this.carrier = (this.carrier + 65 / this.rate) % 1;
      } else if (this.effect !== 'natural') {
        // Two overlapping variable delay lines keep speech duration unchanged.
        const ratio = this.effect === 'helium' ? 1.55 : .72;
        this.phase = (this.phase + 1 + (1 - ratio) / this.span) % 1;
        const other = (this.phase + .5) % 1;
        const mix = .5 - .5 * Math.cos(this.phase * Math.PI * 2);
        wet = mix * this.read(this.lookahead + this.phase * this.span)
          + (1 - mix) * this.read(this.lookahead + other * this.span);
      }
      const value = (dry + (wet - dry) * this.blend) * this.gain;
      output[i] = this.auto ? Math.max(-.71, Math.min(.71, value)) : value;
      this.write = (this.write + 1) % this.delay.length;
    }
  }
}

// One linked gain for both channels preserves stereo placement even on unilateral peaks.
export class MixLimiter {
  constructor(rate) {
    this.left = new Float32Array(Math.round(.004 * rate));
    this.right = new Float32Array(this.left.length);
    this.index = this.hold = 0;
    this.target = this.gain = 1;
    this.attack = 1 - Math.exp(-1 / (.00065 * rate));
    this.release = 1 - Math.exp(-1 / (.12 * rate));
  }
  process(input, output) {
    const left = input[0], right = input[1] ?? left;
    for (let i = 0; i < output[0].length; i++) {
      const l = left?.[i] ?? 0, r = right?.[i] ?? 0;
      const peak = Math.max(Math.abs(l), Math.abs(r));
      if (peak * this.target > .82) {
        this.target = .82 / peak;
        this.hold = 8 * this.left.length;
      } else if (this.hold > 0) this.hold--;
      else this.target = 1;
      this.gain += (this.target - this.gain) * (this.target < this.gain ? this.attack : this.release);
      const a = this.left[this.index], b = this.right[this.index];
      const scale = Math.min(this.gain, .86 / Math.max(.86, Math.abs(a), Math.abs(b)));
      output[0][i] = a * scale;
      output[1][i] = b * scale;
      this.left[this.index] = l;
      this.right[this.index] = r;
      if (++this.index === this.left.length) this.index = 0;
    }
  }
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  registerProcessor('masterrec-peak', class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.peak = this.frames = 0;
      // A short effect can finish between two reports.
      this.port.onmessage = () => { if (this.peak) this.port.postMessage(this.peak); };
    }
    process(inputs) {
      const channels = inputs[0];
      let peak = this.peak;
      for (let c = 0; c < channels.length; c++) {
        const samples = channels[c];
        for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
      }
      this.peak = peak;
      this.frames += channels[0]?.length ?? 0;
      if (this.frames >= sampleRate / 20 || (!channels.length && peak)) {
        if (peak) this.port.postMessage(peak);
        this.frames = this.peak = 0;
      }
      return false;
    }
  });
  registerProcessor('masterrec-mix', class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.limiter = new MixLimiter(sampleRate);
    }
    process(inputs, outputs) {
      this.limiter.process(inputs[0], outputs[0]);
      return false;
    }
  });
  registerProcessor('masterrec-voice', class extends AudioWorkletProcessor {
    constructor(options) {
      super();
      this.voice = new VoiceEngine(sampleRate);
      this.voice.configure(options.processorOptions);
      this.next = 0;
      this.port.onmessage = ({ data }) => this.voice.configure(data);
    }
    process(inputs, outputs) {
      const voice = this.voice;
      voice.process(inputs[0]?.[0], outputs[0][0]);
      if (currentFrame >= this.next) {
        this.port.postMessage({ peak:voice.peak, gain:voice.gain * voice.lift, fault:voice.fault });
        this.next = currentFrame + sampleRate / 10;
        voice.peak = 0;
        voice.fault = '';
      }
      return false;
    }
  });
}

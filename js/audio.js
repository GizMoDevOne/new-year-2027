// Everything is tuned to one key, G with neither its fourth nor its seventh in the
// stars, so that the gestures of the visitor always agree with the sky. In hertz.
const CHORDS = [
  [98, 146.83, 246.94, 440],
  [82.41, 164.81, 246.94, 392],
  [130.81, 196, 293.66, 329.63],
  [110, 164.81, 261.63, 392],
  [73.42, 146.83, 220, 329.63]
];
const STARS = [587.33, 659.25, 783.99, 880, 987.77, 1174.66, 1318.51, 1567.98, 1760, 1975.53];

// The sky of each act: strength of the wind, how high it blows (Hz), average time
// between two stars (seconds), how open the chords are (Hz).
const MOODS = [
  { wind: 0.38, height: 420, stars: 4.6, chords: 800 }, // the desk, still indoors
  { wind: 0.7, height: 900, stars: 2.4, chords: 1200 }, // between the constellations
  { wind: 0.42, height: 620, stars: 3.6, chords: 1000 }, // around the instrument
  { wind: 0.6, height: 1150, stars: 1.7, chords: 1800 }, // the year lights up
  { wind: 0.28, height: 400, stars: 4, chords: 900 } // the last letter
];

// A celesta: ratio to the note, level and share of its length, for each partial.
const CELESTA = [[1, 1, 1], [3.01, 0.13, 0.4], [4.02, 0.1, 0.25], [6.8, 0.035, 0.1]];

const LOUDNESS = 1;
const between = (low, high) => low + Math.random() * (high - low);
const pick = (list, except) => {
  const others = list.filter((item) => item !== except);
  return others[Math.floor(Math.random() * others.length)];
};

function makeNoise(context, seconds, channels) {
  const buffer = context.createBuffer(channels, context.sampleRate * seconds, context.sampleRate);
  for (let channel = 0; channel < channels; channel += 1) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

// The answer of a huge empty place: noise that dies away and darkens as it goes.
function makeEcho(context) {
  const buffer = makeNoise(context, 4.5, 2);
  for (let channel = 0; channel < 2; channel += 1) {
    const samples = buffer.getChannelData(channel);
    const rise = context.sampleRate * 0.03;
    let soft = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const left = 1 - i / samples.length;
      soft += (samples[i] - soft) * (0.05 + 0.6 * left * left);
      samples[i] = soft * left ** 3 * Math.min(1, i / rise);
    }
  }
  return buffer;
}

/**
 * The sounds of Poste Céleste, all synthesised: a night sky that never repeats
 * itself, and the few gestures of the journey, heard in the same space.
 * Nothing is created or played until the visitor explicitly enables sound.
 */
export function createAudio() {
  let context = null;
  let master = null;
  let echo = null;
  let grain = null;
  let ambience = null;
  let sky = null;
  let mood = MOODS[0];
  let enabled = false;
  let closing = 0;
  const playing = new Set();

  const ensureContext = () => {
    if (context) {
      if (context.state !== 'running') context.resume().catch(() => undefined);
      return true;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    try {
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
      echo = context.createConvolver();
      echo.buffer = makeEcho(context);
      echo.connect(master);
      // The night has its own two taps, so that it can fall silent under a gesture.
      ambience = { near: context.createGain(), away: context.createGain() };
      ambience.near.connect(master);
      ambience.away.connect(echo);
      grain = makeNoise(context, 1, 1);
      if (context.state !== 'running') context.resume().catch(() => undefined);
      return true;
    } catch (error) {
      console.warn('Audio Web indisponible dans ce navigateur.', error);
      context = null;
      return false;
    }
  };

  // A place in the sky: `pan` from left to right, `far` from here (0) to lost in
  // the echo (1). Older Safari cannot pan: the sound then stays in the middle.
  const place = (pan, far, night = false) => {
    const input = context.createGain();
    const near = context.createGain();
    const away = context.createGain();
    const side = context.createStereoPanner?.();
    near.gain.value = 1 - far;
    away.gain.value = far;
    if (side) side.pan.value = pan;
    const output = side ? input.connect(side) : input;
    output.connect(near).connect(night ? ambience.near : master);
    output.connect(away).connect(night ? ambience.away : echo);
    return { input, side };
  };

  const run = (source, start, end, offset) => {
    if (offset === undefined) source.start(start); else source.start(start, offset);
    if (end) source.stop(end);
    playing.add(source);
    source.addEventListener('ended', () => {
      source.disconnect();
      playing.delete(source);
    }, { once: true });
  };

  const bell = (frequency, { delay = 0, length = 1.6, volume = 0.05, pan = 0, far = 0.3, night = false } = {}) => {
    const start = context.currentTime + delay;
    const { input } = place(pan, far, night);
    CELESTA.forEach(([ratio, level, share]) => {
      const partial = context.createOscillator();
      const envelope = context.createGain();
      const end = start + length * share;
      partial.frequency.value = frequency * ratio;
      envelope.gain.setValueAtTime(0, start);
      // The further the bell, the softer its attack.
      envelope.gain.linearRampToValueAtTime(volume * level, start + 0.005 + far * 0.04);
      envelope.gain.exponentialRampToValueAtTime(0.00001, end + 0.05);
      partial.connect(envelope).connect(input);
      run(partial, start, end + 0.06);
    });
  };

  // Paper, wax and shooting stars are noises, not notes: a short grain of white noise
  // through a band-pass that slides from one frequency to another.
  const rustle = ({ delay = 0, length, volume, from, to = from, q = 0.8, attack = 0.004, pan = 0, panTo = pan, far = 0.12, sweep = false }) => {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const start = context.currentTime + delay;
    const { input, side } = place(pan, far);
    source.buffer = grain;
    source.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const ramp = sweep ? 'linearRampToValueAtTime' : 'exponentialRampToValueAtTime';
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain[ramp](volume, start + attack);
    envelope.gain[ramp](0.0001, start + length);
    if (side && panTo !== pan) {
      side.pan.setValueAtTime(pan, start);
      side.pan.linearRampToValueAtTime(panTo, start + length);
    }
    source.connect(filter).connect(envelope).connect(input);
    run(source, start, start + length + 0.05, Math.random());
  };

  // A blow felt more than heard: a low note that falls as it dies.
  const drum = ({ delay = 0, from, to, length, volume, far = 0.15 }) => {
    const start = context.currentTime + delay;
    const { input } = place(0, far);
    const skin = context.createOscillator();
    skin.frequency.setValueAtTime(from, start);
    skin.frequency.exponentialRampToValueAtTime(to, start + length * 0.3);
    input.gain.setValueAtTime(0, start);
    input.gain.linearRampToValueAtTime(volume, start + 0.006);
    input.gain.exponentialRampToValueAtTime(0.0001, start + length);
    skin.connect(input);
    run(skin, start, start + length + 0.05);
  };

  // An orchestra in one note: three bows slightly apart, brighter as they press.
  // `from` lets the note slide up to its pitch.
  const swell = (frequency, { delay = 0, attack, length, volume, bright, pan = 0, far = 0.45, from = frequency }) => {
    const start = context.currentTime + delay;
    const end = start + length;
    const { input } = place(pan, far);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(120, frequency * 0.8), start);
    filter.frequency.exponentialRampToValueAtTime(bright, start + attack);
    filter.frequency.exponentialRampToValueAtTime(Math.max(160, frequency), end);
    filter.connect(input);
    input.gain.setValueAtTime(0, start);
    input.gain.linearRampToValueAtTime(volume, start + attack);
    if (length > attack * 1.5) input.gain.setTargetAtTime(volume * 0.6, start + attack, length * 0.16);
    input.gain.linearRampToValueAtTime(0, end);
    [-7, 0, 8].forEach((detune) => {
      const bow = context.createOscillator();
      bow.type = 'sawtooth';
      bow.detune.value = detune + between(-1.5, 1.5);
      bow.frequency.setValueAtTime(from, start);
      if (from !== frequency) bow.frequency.exponentialRampToValueAtTime(frequency, start + attack);
      bow.connect(filter);
      run(bow, start, end + 0.02);
    });
  };

  // The great bell of the new year. A real one sings a minor third; this one is
  // tuned to a major third, to agree with the key of the sky.
  const toll = (frequency, { delay = 0, volume, length }) => {
    const { input } = place(0, 0.5);
    [[0.5, 0.5, 1], [1, 0.8, 0.8], [1.25, 0.36, 0.55], [1.5, 0.3, 0.5], [2, 0.85, 0.42], [2.51, 0.3, 0.3], [3.01, 0.26, 0.22], [4.17, 0.2, 0.14], [5.43, 0.13, 0.08]].forEach(([ratio, level, share]) => {
      const start = context.currentTime + delay;
      const partial = context.createOscillator();
      const envelope = context.createGain();
      partial.frequency.value = frequency * ratio;
      partial.detune.value = between(-3, 3);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(volume * level, start + 0.007);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + length * share);
      partial.connect(envelope).connect(input);
      run(partial, start, start + length * share + 0.05);
    });
  };

  // The night steps back for a while: at once, then returns slowly.
  const holdNight = (seconds) => {
    [ambience.near, ambience.away].forEach(({ gain }) => {
      gain.cancelScheduledValues(context.currentTime);
      gain.setTargetAtTime(0.02, context.currentTime, 0.5);
      gain.setTargetAtTime(1, context.currentTime + seconds, 2.4);
    });
  };

  // Three layers, each on its own irregular clock: they never meet twice the same way.
  const createSky = () => {
    const timers = new Set();
    const later = (task, seconds) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        task();
      }, seconds * 1000);
      timers.add(timer);
    };
    const glide = (param, value, slowness) => param.setTargetAtTime(value, context.currentTime, slowness);
    // Not quite a sine, not yet a violin: warm enough for the speakers of a laptop.
    const timbre = context.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.55, 0.32, 0.16, 0.1, 0.06]));
    let chord = null;

    // The wind: a dark breath, and inside it three thin voices that sing the chord.
    const air = context.createBufferSource();
    const breath = context.createBiquadFilter();
    const strength = context.createGain();
    air.buffer = makeNoise(context, 7, 2);
    air.loop = true;
    breath.type = 'lowpass';
    breath.frequency.value = 200;
    strength.gain.value = 0;
    air.connect(breath).connect(strength).connect(place(0, 0.25, true).input);
    const voices = [-0.6, 0.1, 0.65].map((pan) => {
      const pipe = context.createBiquadFilter();
      const level = context.createGain();
      pipe.type = 'bandpass';
      pipe.Q.value = 55;
      pipe.frequency.value = 440;
      level.gain.value = 0;
      air.connect(pipe).connect(level).connect(place(pan, 0.7, true).input);
      return { pipe, level };
    });
    run(air, context.currentTime);
    const gust = () => {
      const force = between(0.3, 1) * mood.wind;
      glide(strength.gain, force * 0.19, between(1.2, 2.6));
      glide(breath.frequency, mood.height * (0.45 + force) * between(0.7, 1.2), between(1.4, 3));
      voices.forEach(({ level }) => glide(level.gain, Math.random() ** 2 * mood.wind * 0.85, between(1.5, 3)));
      later(gust, between(2.5, 6.5));
    };

    // The chords: every note comes and goes at its own pace, over the previous ones.
    const sustain = (frequency, { delay, length, volume, pan }) => {
      const start = context.currentTime + delay;
      const end = start + length;
      const { input } = place(pan, 0.5, true);
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(mood.chords * 0.4, start);
      filter.frequency.linearRampToValueAtTime(mood.chords * between(0.8, 1.2), start + length * 0.45);
      filter.frequency.linearRampToValueAtTime(mood.chords * 0.3, end);
      filter.connect(input);
      input.gain.setValueAtTime(0, start);
      input.gain.linearRampToValueAtTime(volume, start + length * 0.35);
      input.gain.linearRampToValueAtTime(volume * 0.7, start + length * 0.6);
      input.gain.linearRampToValueAtTime(0, end);
      // Two strings slightly out of tune, one well behind the other: as strong as each
      // other, they would cancel out every few seconds, like a pulse.
      [[1, -1], [0.35, 1]].forEach(([level, side]) => {
        const string = context.createOscillator();
        const weight = context.createGain();
        weight.gain.value = level;
        string.setPeriodicWave(timbre);
        string.frequency.value = frequency;
        string.detune.value = side * between(2, 6);
        string.connect(weight).connect(filter);
        run(string, start, end);
      });
    };
    const breathe = () => {
      const first = !chord;
      chord = pick(CHORDS, chord);
      chord.forEach((frequency, rank) => sustain(frequency, {
        delay: first ? 0 : rank * between(0.5, 1.8),
        length: first ? between(11, 14) : between(15, 21),
        volume: [0.055, 0.056, 0.046, 0.034][rank] * between(0.75, 1.15),
        pan: [0, -0.35, 0.4, between(-0.6, 0.6)][rank]
      }));
      voices.forEach(({ pipe }, rank) => glide(pipe.frequency, chord[rank + 1] * (rank ? 2 : 4), between(0.8, 2.4)));
      later(breathe, first ? 7 : between(10, 14));
    };

    // The stars, alone or by three, as when the eye joins the dots.
    const twinkle = () => {
      const far = between(0.35, 0.92);
      const pan = between(-0.9, 0.9);
      const note = Math.floor(Math.random() * STARS.length);
      const together = Math.random() < 0.24 ? 3 : 1;
      for (let rank = 0; rank < together; rank += 1) {
        bell(STARS[(note + rank * 2) % STARS.length], {
          delay: rank * between(0.16, 0.42),
          length: between(2, 4),
          volume: (1.15 - far) * 0.1 / Math.sqrt(together),
          pan: Math.max(-1, Math.min(1, pan + rank * 0.18)),
          far,
          night: true
        });
      }
      later(twinkle, 0.35 - Math.log(1 - Math.random() * 0.95) * mood.stars);
    };

    breathe();
    gust();
    later(twinkle, 2.2);
    return {
      turn: () => glide(breath.frequency, mood.height, 2),
      stop() { timers.forEach((timer) => window.clearTimeout(timer)); }
    };
  };

  const hush = () => {
    sky?.stop();
    sky = null;
    playing.forEach((source) => source.stop());
    playing.clear();
  };

  const wake = () => {
    window.clearTimeout(closing);
    if (!ensureContext()) return false;
    try {
      sky ??= createSky();
      master.gain.setTargetAtTime(LOUDNESS, context.currentTime, 0.05);
      return true;
    } catch (error) {
      console.warn('L’ambiance sonore n’a pas pu être démarrée.', error);
      return false;
    }
  };
  // The sky is taken down, not only muted: its clocks would go on without it and
  // play all their notes at once on the way back.
  const sleep = () => {
    window.clearTimeout(closing);
    master.gain.setTargetAtTime(0, context.currentTime, 0.16);
    closing = window.setTimeout(() => {
      hush();
      context.suspend().catch(() => undefined);
    }, 1000);
  };

  // A page nobody looks at keeps quiet.
  const onVisibilityChange = () => {
    if (!enabled) return;
    if (document.hidden) sleep(); else wake();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Nothing is ever created for a visitor who left the sound off.
  const heard = (sound) => (...values) => {
    if (!enabled || document.hidden || !ensureContext()) return;
    try {
      sound(...values);
    } catch (error) {
      console.warn('Un son n’a pas pu être joué.', error);
    }
  };

  return {
    toggle() {
      if (enabled) {
        enabled = false;
        sleep();
      } else enabled = wake();
      return enabled;
    },
    isEnabled() { return enabled; },
    isSupported() { return Boolean(window.AudioContext || window.webkitAudioContext); },
    // The act on screen, from 0 to 4: the sky changes with it.
    travel(act) {
      mood = MOODS[act] ?? mood;
      if (enabled) sky?.turn();
    },
    dispatch: heard(() => {
      bell(587.33, { length: 2, volume: 0.12, pan: -0.15 });
      bell(880, { delay: 0.15, length: 2.4, volume: 0.08, pan: 0.2, far: 0.45 });
    }),
    // A shooting star, from one ear to the other: 1 towards the right, -1 towards the left.
    shoot: heard((side, length) => {
      rustle({ length, volume: 0.14, from: 5200, to: 900, q: 2.2, attack: length * 0.35, sweep: true, pan: side * -0.85, panTo: side * 0.85, far: 0.6 });
      [9, 7, 5, 4, 2].forEach((note, rank) => bell(STARS[note], {
        delay: length * (0.3 + rank * 0.13), length: 1.4, volume: 0.034, pan: side * (rank * 0.35 - 0.7), far: 0.75
      }));
    }),
    // Wax: a dry tick over a small dull knock.
    crack: heard(() => {
      rustle({ length: 0.05, volume: 0.24, from: 2600, to: 1500, q: 1.1, attack: 0.002 });
      rustle({ delay: 0.035, length: 0.07, volume: 0.11, from: 1700, to: 900, q: 1.4, attack: 0.002 });
      rustle({ length: 0.13, volume: 0.3, from: 170, to: 110, q: 2, attack: 0.004 });
    }),
    // Paper: two light strokes, the flap then the letter.
    unfold: heard(() => {
      rustle({ length: 0.42, volume: 0.12, from: 2100, to: 3600, q: 0.7, attack: 0.12 });
      rustle({ delay: 0.62, length: 0.8, volume: 0.1, from: 3000, to: 1700, q: 0.6, attack: 0.3 });
    }),
    select: heard((index = 0) => {
      bell([659.25, 523.25, 440, 783.99][index % 4], { length: 1.8, volume: 0.1, pan: [0, 0.4, 0, -0.4][index % 4], far: 0.35 });
    }),
    converge: heard(() => {
      [196, 293.66, 392].forEach((frequency, rank) => {
        bell(frequency, { delay: rank * 0.26, length: 2.2, volume: 0.075 + rank * 0.01, pan: rank * 0.3 - 0.3, far: 0.5 });
      });
    }),
    reveal: heard(() => {
      [196, 392, 587.33, 783.99, 987.77].forEach((frequency, rank) => {
        bell(frequency, { delay: rank * 0.17, length: 4.5, volume: 0.11 - rank * 0.013, pan: (rank % 2 ? 0.16 : -0.16) * rank, far: 0.45 });
      });
    }),
    finish: heard(() => {
      bell(659.25, { length: 2.4, volume: 0.09 });
      bell(987.77, { delay: 0.22, length: 3, volume: 0.055, pan: 0.25, far: 0.5 });
    }),
    // The last letter, folded twice: a long stroke, then the nail along the crease.
    fold: heard(() => {
      [0, 0.5].forEach((delay, turn) => {
        rustle({ delay, length: 0.5, volume: 0.24, from: 1500 + turn * 400, to: 3300, q: 0.7, attack: 0.24 });
        rustle({ delay: delay + 0.45, length: 0.09, volume: 0.3, from: 3600, to: 1900, q: 1.2, attack: 0.004 });
      });
    }),
    // The seal struck into the hot wax.
    seal: heard(() => {
      drum({ from: 150, to: 52, length: 0.5, volume: 0.42 });
      rustle({ length: 0.09, volume: 0.26, from: 1500, to: 500, q: 0.8, attack: 0.002 });
    }),
    // The letter leaves: everything climbs and presses on for `length` seconds, then
    // stops dead. What follows is silence, and one star that waits.
    ascend: heard((length) => {
      holdNight(length + 5);
      const last = length + 0.12;
      [-0.7, 0.7].forEach((pan) => {
        rustle({ length: last, volume: 0.34, from: 260, to: 6800, q: 1.1, attack: length, sweep: true, pan, panTo: pan * 0.2, far: 0.3 });
      });
      rustle({ length: last, volume: 0.5, from: 70, to: 150, q: 1.4, attack: length, sweep: true, far: 0.1 });
      [[73.42, 146.83], [110, 220], [146.83, 293.66], [220, 440], [293.66, 587.33]].forEach(([from, frequency], rank) => {
        swell(frequency, { from, attack: length, length: last, volume: 0.1 - rank * 0.01, bright: 3600, pan: (rank % 2 ? 0.3 : -0.3) * (rank / 2), far: 0.3 });
      });
      const steps = 20;
      for (let step = 0; step < steps; step += 1) {
        const share = step / steps;
        bell(STARS[Math.min(9, step % 5 + Math.floor(step / 5) * 2)], {
          delay: length * (1 - (1 - share) ** 1.8), length: 0.9, volume: 0.018 + share * 0.05, pan: (step % 2 ? 1 : -1) * (0.75 - share * 0.6), far: 0.4
        });
      }
      bell(1975.53, { delay: length + 0.3, length: 1.4, volume: 0.03, far: 0.8 });
    }),
    // The burst, the stars that find their place from left to right, then the great
    // bell when the name is written. js/farewell.js starts it with the flash.
    burst: heard(() => {
      drum({ from: 170, to: 33, length: 3.6, volume: 0.62, far: 0.12 });
      // The same blow an octave above, and a chord struck with it, for the speakers that
      // are too small to give the lowest notes.
      drum({ from: 420, to: 66, length: 1.4, volume: 0.3 });
      [196, 293.66, 392, 587.33].forEach((frequency, rank) => {
        swell(frequency, { attack: 0.03, length: 2.6, volume: 0.07 - rank * 0.01, bright: 4200, pan: (rank - 1.5) * 0.4, far: 0.55 });
      });
      rustle({ length: 3.2, volume: 0.5, from: 4200, to: 170, q: 0.4, attack: 0.006, far: 0.5 });
      [-1, 1].forEach((side) => rustle({ delay: 0.05, length: 1.9, volume: 0.13, from: 6500, to: 1200, q: 1.4, attack: 0.12, pan: side * 0.1, panTo: side, far: 0.5 }));
      for (let spark = 0; spark < 30; spark += 1) {
        rustle({ delay: 0.12 + 2.3 * Math.random() ** 1.6, length: between(0.02, 0.05), volume: between(0.03, 0.1), from: between(3000, 7500), to: 2600, q: 2, attack: 0.002, pan: between(-0.95, 0.95), far: between(0.2, 0.6) });
      }

      // G major, wide open, from the ground to the highest strings.
      [[49, 0.1], [98, 0.11], [146.83, 0.085], [196, 0.08], [246.94, 0.066], [293.66, 0.058], [392, 0.05], [493.88, 0.038], [587.33, 0.034]].forEach(([frequency, volume], rank) => {
        swell(frequency, { delay: 0.04, attack: 1.9, length: 9.5, volume, bright: 700 + frequency * 5, pan: rank ? (rank % 2 ? -0.09 : 0.09) * rank : 0, far: 0.5 });
      });

      const landing = 26;
      for (let star = 0; star < landing; star += 1) {
        const share = star / landing;
        bell(STARS[Math.min(9, Math.floor(share * 7) + Math.floor(Math.random() * 3))], {
          delay: 0.75 + share * 1.6 + between(0, 0.06), length: between(1.2, 2.2), volume: between(0.03, 0.055), pan: share * 1.6 - 0.8, far: between(0.35, 0.65)
        });
      }

      toll(196, { delay: 2.5, volume: 0.34, length: 8 });
      [783.99, 987.77, 1174.66, 1567.98].forEach((frequency, rank) => {
        bell(frequency, { delay: 2.5 + rank * 0.13, length: 4.5, volume: 0.11 - rank * 0.016, pan: rank * 0.24 - 0.36, far: 0.5 });
      });
      toll(196, { delay: 5, volume: 0.18, length: 7 });
    }),
    dispose() {
      enabled = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearTimeout(closing);
      hush();
      if (context && context.state !== 'closed') context.close().catch(() => undefined);
      context = null;
      master = null;
      echo = null;
      ambience = null;
      grain = null;
    }
  };
}

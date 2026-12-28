/**
 * A deliberately small sound palette for Poste Céleste.
 * Nothing is created or played until the visitor explicitly enables sound.
 */
export function createAudio() {
  let context = null;
  let master = null;
  let ambientNodes = null;
  let enabled = false;

  const ensureContext = () => {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => undefined);
      return context;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    try {
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.72;
      master.connect(context.destination);
      if (context.state === 'suspended') context.resume().catch(() => undefined);
      return context;
    } catch (error) {
      console.warn('Audio Web indisponible dans ce navigateur.', error);
      context = null;
      master = null;
      return null;
    }
  };

  const playNote = (frequency = 660, duration = 0.75, volume = 0.08, type = 'sine') => {
    // Do not even instantiate AudioContext while the sound toggle is off.
    if (!enabled) return;
    const ctx = ensureContext();
    if (!ctx || !master) return;

    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.04);
      oscillator.addEventListener('ended', () => {
        oscillator.disconnect();
        gain.disconnect();
      }, { once: true });
    } catch (error) {
      console.warn('Une note sonore n’a pas pu être jouée.', error);
    }
  };

  const startAmbient = () => {
    const ctx = ensureContext();
    if (!ctx || !master || ambientNodes) return Boolean(ambientNodes);

    try {
      const low = ctx.createOscillator();
      const high = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const ambientGain = ctx.createGain();
      low.type = 'sine';
      low.frequency.value = 73.42;
      high.type = 'sine';
      high.frequency.value = 110;
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      ambientGain.gain.value = 0.0001;
      low.connect(filter);
      high.connect(filter);
      filter.connect(ambientGain);
      ambientGain.connect(master);
      low.start();
      high.start();
      ambientGain.gain.setTargetAtTime(0.018, ctx.currentTime, 0.8);
      ambientNodes = { low, high, filter, ambientGain };
      return true;
    } catch (error) {
      console.warn('L’ambiance sonore n’a pas pu être démarrée.', error);
      ambientNodes = null;
      return false;
    }
  };

  const stopAmbient = () => {
    if (!context || !ambientNodes) return;
    const now = context.currentTime;
    const nodes = ambientNodes;
    nodes.ambientGain.gain.cancelScheduledValues(now);
    nodes.ambientGain.gain.setTargetAtTime(0.0001, now, 0.08);
    ambientNodes = null;
    window.setTimeout(() => {
      try {
        nodes.low.stop();
        nodes.high.stop();
      } catch (_) {
        // The nodes may already have stopped if the context was interrupted.
      }
      nodes.low.disconnect();
      nodes.high.disconnect();
      nodes.filter.disconnect();
      nodes.ambientGain.disconnect();
    }, 420);
  };

  return {
    toggle() {
      if (!enabled) {
        enabled = startAmbient();
      } else {
        enabled = false;
        stopAmbient();
      }
      return enabled;
    },
    isEnabled() { return enabled; },
    isSupported() { return Boolean(window.AudioContext || window.webkitAudioContext); },
    dispatch() {
      playNote(554.37, 0.9, 0.065, 'sine');
      window.setTimeout(() => playNote(830.61, 1.05, 0.04, 'sine'), 150);
    },
    select(index = 0) {
      const notes = [659.25, 523.25, 440, 783.99];
      playNote(notes[index % notes.length], 0.62, 0.045, 'triangle');
    },
    converge() {
      [196, 293.66, 392].forEach((frequency, index) => {
        window.setTimeout(() => playNote(frequency, 0.95, 0.026 + index * 0.006, 'sine'), index * 260);
      });
    },
    reveal() {
      playNote(392, 2.8, 0.05, 'sine');
      window.setTimeout(() => playNote(587.33, 3, 0.04, 'sine'), 180);
      window.setTimeout(() => playNote(783.99, 3.2, 0.03, 'sine'), 390);
    },
    finish() { playNote(659.25, 1.05, 0.04, 'sine'); },
    dispose() {
      enabled = false;
      stopAmbient();
      if (context && context.state !== 'closed') context.close().catch(() => undefined);
      context = null;
      master = null;
    }
  };
}

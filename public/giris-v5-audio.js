/* BTMEDYA mobile intro audio v1
 * Original procedural synth cue; no external music asset, font or SDK.
 * Browser autoplay remains muted until the visitor explicitly taps the sound control.
 */
(() => {
  const video = document.querySelector('[data-giris-v5] video');
  const button = document.querySelector('[data-giris-v5-music]');
  const portraitVideo = /btmedya-giris-v8-dikey/.test(String(video?.dataset?.dikey || ''));
  if (!video || !button || portraitVideo) { if (button && portraitVideo) { button.hidden = true; button.tabIndex = -1; } return; }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isPortrait = () => window.innerWidth / Math.max(1, window.innerHeight) < 0.8;
  let context = null;
  let master = null;
  let nodes = [];
  let enabled = false;
  let generation = 0;

  const state = (on) => {
    enabled = on;
    button.classList.toggle('is-acik', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'MÜZİĞİ KAPAT' : 'MÜZİĞİ AÇ';
    button.setAttribute('aria-label', button.textContent);
  };

  const stop = (hide = false) => {
    generation++;
    for (const node of nodes) {
      try { node.stop(); } catch {}
      try { node.disconnect(); } catch {}
    }
    nodes = [];
    if (master && context) {
      try {
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.setTargetAtTime(0, context.currentTime, 0.035);
      } catch {}
    }
    state(false);
    if (hide) button.hidden = true;
  };

  const ensureContext = async () => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Bu tarayıcı Web Audio desteklemiyor.');
    if (!context) {
      context = new Audio();
      master = context.createGain();
      master.gain.value = 0.58;
      master.connect(context.destination);
    }
    if (context.state !== 'running') await context.resume();
  };

  const scheduleTone = (frequency, when, duration, volume, type, fade = 0.025) => {
    if (!context || !master || duration <= 0.02) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + Math.min(fade, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    osc.stop(when + duration + 0.03);
    nodes.push(osc);
  };

  const playCue = async () => {
    await ensureContext();
    const myGeneration = ++generation;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setValueAtTime(0.58, context.currentTime);
    const offset = Math.max(0, Number(video.currentTime) || 0);
    const base = context.currentTime + 0.07;
    const bpm = 108;
    const beat = 60 / bpm;
    const chordLength = beat * 8;
    const progression = [
      [130.81, 155.56, 196.00],
      [103.83, 130.81, 164.81],
      [123.47, 155.56, 185.00],
      [116.54, 146.83, 174.61]
    ];
    const duration = 44;
    const arp = [0, 1, 2, 1, 2, 1, 0, 1];

    for (let chordStart = 0; chordStart < duration; chordStart += chordLength) {
      const chord = progression[Math.floor(chordStart / chordLength) % progression.length];
      const padStart = Math.max(chordStart, offset);
      const padElapsed = Math.max(0, offset - chordStart);
      const padDuration = Math.min(chordLength - padElapsed, duration - padStart);
      if (padDuration > 0.08) {
        for (const note of chord) {
          const start = base + Math.max(0, chordStart - offset);
          scheduleTone(note, start, padDuration, 0.022, 'sine', 0.32);
          scheduleTone(note * 2, start, padDuration, 0.006, 'triangle', 0.45);
        }
      }
    }

    const step = beat / 2;
    for (let t = 0, i = 0; t < duration; t += step, i++) {
      if (t + 0.22 <= offset) continue;
      const chord = progression[Math.floor(t / chordLength) % progression.length];
      const start = base + Math.max(0, t - offset);
      const elapsed = Math.max(0, offset - t);
      const remaining = Math.max(0.06, 0.22 - elapsed);
      const note = chord[arp[i % arp.length]] * 2;
      scheduleTone(note, start, remaining, elapsed ? 0.009 : 0.026, 'triangle', 0.012);
    }

    for (let t = 0; t < duration; t += beat) {
      if (t + 0.2 <= offset) continue;
      const chord = progression[Math.floor(t / chordLength) % progression.length];
      const start = base + Math.max(0, t - offset);
      const elapsed = Math.max(0, offset - t);
      const remaining = Math.max(0.06, 0.2 - elapsed);
      scheduleTone(chord[0] / 2, start, remaining, elapsed ? 0.01 : 0.042, 'sine', 0.018);
      // A restrained low impact marks the first beat of every second bar.
      if (Math.round(t / beat) % 4 === 0 && elapsed < 0.16) {
        scheduleTone(58, start, Math.min(0.13, remaining), 0.032, 'sine', 0.008);
      }
    }

    if (myGeneration !== generation) return;
    state(true);
    window.setTimeout(() => {
      if (myGeneration === generation) stop(false);
    }, Math.max(0, duration - offset) * 1000 + 250);
  };

  button.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (enabled) {
      stop(false);
      return;
    }
    try {
      await playCue();
    } catch (error) {
      state(false);
      button.textContent = 'TEKRAR DENE';
      button.setAttribute('aria-label', button.textContent);
    }
  });

  video.addEventListener('ended', () => stop(true));
  video.addEventListener('pause', () => {
    if (!video.ended) stop(true);
  });
  video.addEventListener('error', () => stop(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(true);
    else updateVisibility();
  });
  const updateVisibility = () => {
    if (reducedMotion || !isPortrait() || video.ended) stop(true);
    else button.hidden = false;
  };
  window.addEventListener('resize', updateVisibility, {passive:true});
  updateVisibility();
})();

// Sounds and music, synthesised in the browser: no audio files, no licences.
window.Sound = (() => {
  let ctx, sfx, music, timer = null, step = 0, nextAt = 0, tune = null;
  let sfxOn = true, musicOn = true, wanted = false;

  function ready() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      sfx = ctx.createGain(); sfx.gain.value = 0.5; sfx.connect(ctx.destination);
      music = ctx.createGain(); music.gain.value = 0.16; music.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  function note(out, midi, at, len, type, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = hz(midi);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(type === 'square' ? vol * 0.45 : vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.03);
  }
  const jingles = {
    click: [[76, 0, 0.06]],
    good: [[72, 0, 0.16], [76, 0.08, 0.16], [79, 0.16, 0.3]],
    bad: [[55, 0, 0.18], [51, 0.13, 0.32]],
    miss: [[60, 0, 0.12]],
    hint: [[79, 0, 0.12], [84, 0.09, 0.2]],
    tick: [[88, 0, 0.04]],
    win: [[67, 0, 0.18], [72, 0.13, 0.18], [76, 0.26, 0.18], [79, 0.39, 0.22], [84, 0.56, 0.6]],
    end: [[67, 0, 0.2], [64, 0.18, 0.2], [60, 0.36, 0.5]],
  };
  function play(name) {
    if (!sfxOn || !ready()) return;
    const t = ctx.currentTime + 0.01;
    for (const [m, d, l] of jingles[name]) note(sfx, m, t + d, l, name === 'bad' ? 'sawtooth' : 'triangle', name === 'tick' ? 0.15 : 0.4);
  }

  // Eighth-note sequencer: bass, arpeggio and a melody that wanders within the chord.
  const pattern = [0, 2, 4, 2, 1, 4, 2, 4];
  const deg = (d) => tune.root + tune.scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  function schedule() {
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
    const len = 30 / tune.bpm;
    while (nextAt < ctx.currentTime + 0.25) {
      const s = step % 8, chord = tune.prog[Math.floor(step / 8) % tune.prog.length];
      if (s === 0 || s === 4) note(music, deg(chord) - 24, nextAt, len * 3.4, 'triangle', 0.9);
      note(music, deg(chord + pattern[s]), nextAt, len * 1.4, 'sine', 0.32);
      if ((s % 2 === 0 && Math.random() < 0.6) || Math.random() < 0.15)
        note(music, deg(chord + [0, 2, 4, 7][Math.floor(Math.random() * 4)]) + 12, nextAt, len * 2, tune.lead, 0.3);
      step++; nextAt += len;
    }
  }
  function sync() {
    const run = wanted && musicOn && tune && !document.hidden;
    if (run && !timer && ready()) { nextAt = ctx.currentTime + 0.1; timer = setInterval(schedule, 60); }
    if (!run && timer) { clearInterval(timer); timer = null; }
  }
  document.addEventListener('visibilitychange', sync);
  return {
    play,
    setTune(t) { tune = t; step = 0; },
    startMusic() { wanted = true; sync(); },
    set(opts) { sfxOn = opts.sfx; musicOn = opts.music; sync(); },
    get playing() { return !!timer; },
  };
})();

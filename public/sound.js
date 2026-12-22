// Sound: everything is synthesised, so there are no audio files to load. The tune is original.
const Sound = (() => {
  let ac, master, music, noise, timer, step = 0, next = 0, on = true, rate = 1;
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = on ? .8 : 0;
      const c = ac.createDynamicsCompressor(); master.connect(c); c.connect(ac.destination);
      music = ac.createGain(); music.gain.value = .5; music.connect(master);
      noise = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
  }
  function tone(f, t, len, type, vol, out, to) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(out || master); o.start(t); o.stop(t + len + .02);
  }
  function hiss(t, len, freq, vol, out, type = 'highpass') {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(f); f.connect(g); g.connect(out || master); s.start(t, Math.random() * .2); s.stop(t + len);
  }
  const BASS = [40, 0, 40, 47, 0, 40, 0, 43, 45, 0, 45, 52, 0, 45, 47, 0], TUNE = [
    [76, 0, 79, 0, 81, 0, 83, 81, 0, 79, 0, 76, 0, 74, 76, 0], [0, 76, 0, 79, 81, 0, 86, 0, 83, 0, 81, 79, 0, 81, 0, 0],
    [88, 0, 86, 83, 0, 81, 0, 83, 86, 0, 83, 81, 79, 0, 76, 0], [0, 74, 76, 0, 79, 0, 76, 0, 74, 0, 71, 0, 74, 76, 0, 0]];
  function tick() {
    if (!ac) return;
    if (next < ac.currentTime - .3) next = ac.currentTime + .05;
    while (next < ac.currentTime + .14) {
      const s = step % 16, bar = (step >> 4) % 8, t = next;
      if (s % 4 === 0) tone(150, t, .16, 'sine', .75, music, 42);
      if (s % 8 === 4) { hiss(t, .13, 1600, .34, music); tone(210, t, .08, 'triangle', .3, music, 130); }
      if (s % 2 === 0) hiss(t, s % 4 ? .07 : .03, 7000, .13, music);
      const b = BASS[s]; if (b) tone(hz(b + (bar % 4 === 3 ? -2 : 0)), t, .17, 'triangle', .55, music);
      const n = TUNE[bar % 4][s]; if (n) { tone(hz(n), t, .16, 'square', .1, music); tone(hz(n - 12), t, .1, 'triangle', .2, music); }
      if (bar > 3 && s % 4 === 2) for (const k of [64, 67, 71]) tone(hz(k), t, .07, 'sawtooth', .045, music);
      next += 60 / 132 / 4 / rate; step++;
    }
  }
  const play = f => (...a) => { if (ac && on) try { f(ac.currentTime, ...a); } catch (e) {} };
  return {
    init,
    start() { if (ac && !timer) { next = ac.currentTime + .05; timer = setInterval(tick, 40); } },
    stop() { clearInterval(timer); timer = 0; step = 0; },
    hold() { clearInterval(timer); timer = 0; },
    rate(r) { rate = r; },
    set(v) { on = v; if (master) master.gain.value = v ? .8 : 0; },
    kueh: play((t, n) => tone(hz(79 + [0, 2, 4, 7, 9, 12][n % 6]), t, .1, 'square', .1)),
    jump: play(t => tone(280, t, .17, 'triangle', .4, null, 640)),
    slide: play(t => hiss(t, .28, 900, .3, null, 'bandpass')),
    lane: play(t => hiss(t, .08, 2500, .13)),
    bump: play(t => { tone(130, t, .2, 'square', .3, null, 60); hiss(t, .1, 600, .4); }),
    power: play(t => [64, 68, 71, 76, 80].forEach((n, i) => tone(hz(n), t + i * .055, .2, 'square', .13))),
    burst: play(t => { tone(700, t, .25, 'sine', .4, null, 120); hiss(t, .2, 1500, .3); }),
    crash: play(t => { hiss(t, .45, 300, .8, null, 'lowpass'); tone(200, t, .5, 'sawtooth', .3, null, 40); [71, 70, 69, 64].forEach((n, i) => tone(hz(n), t + .35 + i * .17, .22, 'triangle', .35)); }),
    beep: play((t, hi) => tone(hi ? 880 : 440, t, .14, 'square', .15))
  };
})();

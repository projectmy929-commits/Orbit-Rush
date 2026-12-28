// Original procedural audio for Lucknow Run. No samples or external audio files.
export function createAudioSystem() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let master = null, musicBus = null, ambienceBus = null, sfxBus = null;
  let noiseBuffer = null, crowdGain = null, marketGain = null, trafficGain = null, rainGain = null;
  let musicTimer = null, footstepClock = 0, ambienceClock = 0;
  let unlocked = false, paused = true, muted = false;
  let musicVolume = 0.52, themeName = 'adventure', musicStep = 0, nextMusicTime = 0;
  let lastMarketEvent = 0;
  const saved = (() => { try { return JSON.parse(localStorage.getItem('lucknow-audio-v1') || '{}'); } catch { return {}; } })();
  if (Number.isFinite(saved.musicVolume)) musicVolume = Math.max(0, Math.min(1, saved.musicVolume));
  muted = !!saved.muted;

  const themes = {
    adventure: { bpm: 94, root: 196, notes: [0,4,7,11,7,4,2,4,0,4,7,12,11,7,4,2], bass: [0,0,7,0,5,0,7,0], wave: 'triangle' },
    chase: { bpm: 132, root: 174.61, notes: [0,3,7,10,7,3,0,3,0,3,8,10,8,3,0,5], bass: [0,0,3,0,5,0,3,0], wave: 'sawtooth' },
    boss: { bpm: 148, root: 146.83, notes: [0,0,7,10,0,7,12,10,0,0,7,14,12,10,7,3], bass: [0,0,0,7,0,0,5,0], wave: 'square' },
    victory: { bpm: 108, root: 220, notes: [0,4,7,12,11,7,4,7,0,4,7,14,12,11,7,4], bass: [0,0,5,0,7,0,5,0], wave: 'sine' }
  };

  function persist() {
    try { localStorage.setItem('lucknow-audio-v1', JSON.stringify({ musicVolume, muted })); } catch {}
  }
  function ramp(param, value, duration = 0.18) {
    if (!ctx || !param) return;
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, Math.max(0.015, duration / 3));
  }
  function ensureContext() {
    if (ctx) return true;
    if (!AudioContextClass) return false;
    ctx = new AudioContextClass({ latencyHint: 'interactive' });
    master = ctx.createGain(); musicBus = ctx.createGain(); ambienceBus = ctx.createGain(); sfxBus = ctx.createGain();
    master.gain.value = muted ? 0 : 0.82;
    musicBus.gain.value = musicVolume;
    ambienceBus.gain.value = 0;
    sfxBus.gain.value = 0.9;
    musicBus.connect(master); ambienceBus.connect(master); sfxBus.connect(master); master.connect(ctx.destination);
    const samples = Math.max(1, Math.floor(ctx.sampleRate * 2));
    noiseBuffer = ctx.createBuffer(1, samples, ctx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    let seed = 97191;
    for (let i = 0; i < samples; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      channel[i] = ((seed / 4294967295) * 2 - 1) * 0.72;
    }
    return true;
  }
  function noiseLayer(type, frequency, q, level) {
    const source = ctx.createBufferSource(); source.buffer = noiseBuffer; source.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
    const gain = ctx.createGain(); gain.gain.value = level;
    source.connect(filter); filter.connect(gain); gain.connect(ambienceBus); source.start();
    return gain;
  }
  function startAmbience() {
    if (crowdGain) return;
    crowdGain = noiseLayer('bandpass', 620, 0.7, 0.028);
    marketGain = noiseLayer('bandpass', 980, 0.85, 0.012);
    trafficGain = noiseLayer('lowpass', 185, 0.35, 0.026);
    rainGain = noiseLayer('highpass', 1900, 0.25, 0);
  }
  function tone(bus, frequency, duration, wave = 'sine', volume = 0.08, endFrequency = null, startAt = null) {
    if (!ctx || ctx.state !== 'running') return;
    const at = startAt ?? ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = wave; osc.frequency.setValueAtTime(Math.max(30, frequency), at);
    if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.018, duration * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain); gain.connect(bus);
    osc.start(at); osc.stop(at + duration + 0.025);
  }
  function musicBeat() {
    if (!ctx || paused || ctx.state !== 'running') return;
    const theme = themes[themeName] || themes.adventure;
    const beat = 60 / theme.bpm / 2;
    while (nextMusicTime < ctx.currentTime + 0.19) {
      const i = musicStep % theme.notes.length;
      const semi = theme.notes[i];
      if (semi !== null && semi !== undefined) {
        const freq = theme.root * Math.pow(2, semi / 12);
        tone(musicBus, freq, beat * 0.86, theme.wave, 0.075, null, nextMusicTime);
      }
      if (i % 2 === 0) {
        const bassSemi = theme.bass[Math.floor(i / 2) % theme.bass.length];
        const bassFreq = theme.root * 0.5 * Math.pow(2, bassSemi / 12);
        tone(musicBus, bassFreq, beat * 1.75, 'triangle', 0.055, bassFreq * 0.985, nextMusicTime);
      }
      if (i === 0 || i === 8) {
        tone(musicBus, theme.root * 1.5, beat * 3.5, 'sine', 0.018, null, nextMusicTime);
      }
      musicStep++;
      nextMusicTime += beat;
    }
  }
  function startMusicClock() {
    if (musicTimer) clearInterval(musicTimer);
    if (paused || !ctx) return;
    nextMusicTime = Math.max(nextMusicTime, ctx.currentTime + 0.025);
    musicTimer = setInterval(musicBeat, 65);
  }
  function setTheme(name) {
    if (!themes[name] || themeName === name) return;
    themeName = name; musicStep = 0;
    if (ctx && !paused) { nextMusicTime = ctx.currentTime + 0.06; startMusicClock(); }
  }
  async function unlock() {
    if (!ensureContext()) return false;
    try {
      await ctx.resume();
      if (!unlocked) { startAmbience(); unlocked = true; }
      if (!paused) ramp(ambienceBus.gain, 0.78, 0.28);
      if (!paused) startMusicClock();
      return true;
    } catch { return false; }
  }
  function resume() {
    paused = false;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      ramp(ambienceBus.gain, 0.78, 0.22);
      startMusicClock();
    }
  }
  function pause() {
    paused = true;
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (ctx) ramp(ambienceBus.gain, 0, 0.12);
  }
  function setRain(enabled) { if (rainGain) ramp(rainGain.gain, enabled ? 0.052 : 0, 0.5); }
  function setArea(area) {
    if (crowdGain) ramp(crowdGain.gain, area === 'quiet' ? 0.015 : 0.028, 0.7);
    if (marketGain) ramp(marketGain.gain, area === 'market' ? 0.032 : 0.009, 0.7);
    if (trafficGain) ramp(trafficGain.gain, area === 'gomti' ? 0.012 : 0.025, 0.7);
  }
  function setMusicVolume(value) {
    musicVolume = Math.max(0, Math.min(1, Number(value) || 0));
    if (musicBus) ramp(musicBus.gain, musicVolume, 0.1);
    persist();
  }
  function toggleMute() {
    muted = !muted;
    if (master) ramp(master.gain, muted ? 0 : 0.82, 0.1);
    persist();
    return muted;
  }
  function playSfx(kind) {
    if (!ctx || ctx.state !== 'running' || paused) return;
    const now = ctx.currentTime;
    const presets = {
      coin: [[880,.085,'sine',.10,1320],[1320,.10,'sine',.075,1760]],
      jump: [[370,.16,'triangle',.07,690]],
      slide: [[250,.18,'triangle',.045,120]],
      crash: [[105,.35,'sawtooth',.10,42],[74,.18,'square',.045,48]],
      power: [[560,.12,'triangle',.075,820],[820,.16,'sine',.045,1100]],
      rush: [[190,.32,'sawtooth',.07,760],[380,.2,'triangle',.04,900]],
      boss: [[92,.62,'sawtooth',.08,54],[138,.34,'triangle',.04,76]],
      drum: [[68,.42,'sine',.16,38],[115,.12,'triangle',.05,70]],
      horn: [[392,.24,'square',.035,365],[523,.25,'square',.032,490]],
      engine: [[82,.42,'sawtooth',.028,145]],
      police: [[660,.18,'sine',.05,880],[990,.25,'sine',.05,1320]],
      victory: [[523,.18,'triangle',.06,659],[659,.18,'triangle',.06,784],[784,.34,'sine',.07,1046]],
      footstep: [[88,.055,'triangle',.018,58]],
      splash: [[520,.13,'sine',.035,180]],
      spark: [[1480,.06,'sawtooth',.018,700]],
      shadowKing: [[92,.28,'sine',.11,180],[184,.42,'triangle',.065,368],[368,.24,'sine',.045,736]],
      shadowVeil: [[520,.22,'sine',.055,260],[780,.32,'triangle',.04,1040]],
      phantomDecoy: [[310,.16,'triangle',.05,620],[620,.28,'sine',.04,930]],
      darkPulse: [[72,.22,'sawtooth',.11,42],[144,.3,'triangle',.07,880]]
    };
    const notes = presets[kind] || presets.power;
    notes.forEach((n, i) => tone(sfxBus, n[0], n[1], n[2], n[3], n[4], now + i * 0.07));
  }
  function tick(dt, speed = 15) {
    if (paused || !ctx || ctx.state !== 'running') return;
    footstepClock += dt;
    ambienceClock += dt;
    const interval = Math.max(0.24, 0.42 - Math.min(0.12, speed * 0.004));
    if (footstepClock >= interval) { footstepClock = 0; playSfx('footstep'); }
    if (ambienceClock > 4.8) {
      ambienceClock = 0;
      if (themeName !== 'boss' && Math.random() < 0.34) playSfx('horn');
      else if (Math.random() < 0.28) playSfx('engine');
    }
  }
  function getState() { return { muted, musicVolume, theme: themeName, unlocked }; }

  return { unlock, resume, pause, setTheme, setRain, setArea, setMusicVolume, toggleMute, playSfx, tick, getState };
}

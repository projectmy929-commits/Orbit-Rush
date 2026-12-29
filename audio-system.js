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

  const dialogueLines = {
    start: ["चलो जनाब, आज सड़क भी हमारी और रफ्तार भी हमारी!","लखनऊ तैयार है? अपना रन शुरू करते हैं!","कमर कस लो, आज रिकॉर्ड नया बनेगा!"],
    crash: [
      "अरे भई, रास्ता है या स्वागत में दीवार खड़ी है?","ओहो! ये टक्कर किस खुशी में थी?","भाई साहब, ब्रेक नाम की भी कोई चीज़ होती है!","वाह! सड़क ने तो सीधे सलाम ठोक दिया!","अरे यार, ये obstacle अचानक रिश्तेदार बनकर क्यों आ गया?","जरा संभलकर, खिलाड़ी!","ये क्या मोड़ था, सीधा surprise package!","लगता है सड़क को आज मजाक सूझ रहा है!","अरे! मेरी planning और इसकी टक्कर आमने-सामने!","कोई बात नहीं, अगली चाल हमारी होगी!",
      "रास्ता छोटा था, टक्कर बड़ी निकली!","इतनी जल्दी मुलाकात की क्या जरूरत थी?","सड़क पर ध्यान दो, सितारों पर नहीं!","ओहो, ये तो unexpected entry थी!","टक्कर हुई है, हिम्मत नहीं टूटी!","जरा जगह तो छोड़िए, जनाब!","ये obstacle बड़ा personal हो रहा है!","अरे वाह, आज तो सड़क परीक्षा ले रही है!","संभल के उस्ताद, अभी सफर बाकी है!","चलो, इसे अनुभव समझकर आगे बढ़ो!",
      "गाड़ी नहीं, ध्यान चलाइए!","ये रास्ता है या सवालों का पेपर?","एक टक्कर से कहानी खत्म नहीं होती!","अगली बार timing और शानदार होगी!","सड़क ने challenge दिया है, जवाब भी देंगे!","वाह रे किस्मत, क्या timing चुनी है!","जरा दिमाग भी दौड़ाओ, सिर्फ पैर नहीं!","हम रुकने वालों में से नहीं हैं!","गलती छोटी, comeback बड़ा!","चलो भाई, फिर से rhythm पकड़ो!",
      "ये टक्कर याद रहेगी, मगर डर नहीं!","अरे जनाब, lane बदलना भी सीखिए!","आज obstacle का confidence ज्यादा है!","किसने रखा ये surprise बीच सड़क पर?","खेल अभी बाकी है, मेरे खिलाड़ी!","थोड़ा balance, थोड़ा patience!","अगली बार इसे आराम से पार करेंगे!","रफ्तार अच्छी, नजर उससे भी तेज रखो!","सड़क से बहस बाद में, पहले दौड़!","चलो, फिर से दम दिखाते हैं!",
      "ये तो शुरुआत का झटका था!","ध्यान लगाओ, मंजिल पास है!","अरे भाई, टक्कर का subscription किसने लिया?","अबकी बार obstacle को मौका नहीं मिलेगा!","हिम्मत रखो, अगला मोड़ अपना है!","फिर संभल गए? यही तो असली खिलाड़ी है!","रास्ता कठिन है, इरादा नहीं!","चलो, comeback mode चालू!"
    ],
    coin: ["वाह! एक सिक्का और, खजाना तैयार!","कमाई जारी रखो, खिलाड़ी!","छन से आया, जेब में समाया!","अच्छा पकड़ा, नजर तेज है!"],
    jump: ["ऊपर उठो, रास्ता छोड़ो!","क्या छलांग है, कमाल!"],
    slide: ["नीचे से निकलो, style में!","फिसलकर भी game में आगे!"],
    victory: ["वाह उस्ताद! मंजिल पर झंडा गाड़ दिया!","कमाल कर दिया, ये जीत याद रहेगी!","लखनऊ ने आज तुम्हारा जलवा देख लिया!"],
    power: ["Power चालू, अब खेल बदलेगा!","वाह! अब आई असली रफ्तार!"]
  };
  const dialogueLast = new Map();
  let lastDialogueAt = 0;
  let dialogueEnabled = true;
  function speak(event) {
    if (!dialogueEnabled || paused || !unlocked || typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    const now = Date.now();
    const cooldown = event === 'coin' ? 11500 : event === 'crash' ? 3800 : 2600;
    if (now - lastDialogueAt < cooldown) return false;
    const lines = dialogueLines[event];
    if (!lines?.length) return false;
    let index = Math.floor(Math.random() * lines.length);
    if (lines.length > 1 && index === dialogueLast.get(event)) index = (index + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length;
    dialogueLast.set(event, index);
    const utterance = new SpeechSynthesisUtterance(lines[index]);
    utterance.lang = 'hi-IN';
    utterance.rate = 0.91;
    utterance.pitch = 0.72;
    utterance.volume = 0.92;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    lastDialogueAt = now;
    if (musicBus && ctx) {
      ramp(musicBus.gain, musicVolume * 0.38, 0.08);
      utterance.onend = () => { if (!paused) ramp(musicBus.gain, musicVolume, 0.22); };
    }
    return true;
  }
  function setDialogueEnabled(value) { dialogueEnabled = !!value; if (!dialogueEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel(); }

  function getState() { return { muted, musicVolume, theme: themeName, unlocked, dialogueEnabled }; }

  return { unlock, resume, pause, setTheme, setRain, setArea, setMusicVolume, toggleMute, playSfx, speak, setDialogueEnabled, tick, getState };
}

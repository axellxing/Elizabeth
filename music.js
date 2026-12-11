// music.js — original background music for Elizabeth, made live with the Web Audio API.
// A slow, dreamy loop: soft pads, a twinkly arpeggio, a warm bass and a gentle shaker.
// Browsers (especially iPhone Safari) only allow sound after the visitor taps, so it starts on the first tap.

(() => {
  const BPM = 96;
  const STEP = 60 / BPM / 2; // one eighth note, in seconds
  const CHORDS = [           // MIDI note numbers, one chord per bar
    [57, 60, 64, 67],        // A minor 7
    [53, 57, 60, 64],        // F major 7
    [48, 52, 55, 59],        // C major 7
    [55, 59, 62, 64],        // G6
  ];
  const ARP_ORDER = [0, 1, 2, 3, 2, 1, 3, 2];
  const CHIME_NOTES = [72, 74, 76, 79, 81, 84]; // happy pentatonic notes for taps

  let ac, master, bus, started = false, muted = false;
  let step = 0, nextTime = 0, timer = null;
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // A soft "room" made from decaying noise, used as reverb
  function impulse(seconds) {
    const len = ac.sampleRate * seconds;
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  function setup() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = 0;
    master.connect(ac.destination);

    const verb = ac.createConvolver();
    verb.buffer = impulse(3.5);
    const verbGain = ac.createGain();
    verbGain.gain.value = 0.55;
    verb.connect(verbGain);
    verbGain.connect(master);

    const delay = ac.createDelay();
    delay.delayTime.value = STEP * 3;
    const feedback = ac.createGain();
    feedback.gain.value = 0.32;
    const delayGain = ac.createGain();
    delayGain.gain.value = 0.28;
    delay.connect(feedback); feedback.connect(delay);
    delay.connect(delayGain); delayGain.connect(master);

    bus = ac.createGain();
    bus.connect(master); bus.connect(verb); bus.connect(delay);
  }

  // One note: oscillator(s) → filter → envelope → bus
  function voice({ midi, time, dur, type = "sine", gain = 0.1, attack = 0.01, release = 0.4, cutoff = 4000, detune = 0, toBus = true }) {
    const env = ac.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + attack);
    env.gain.setValueAtTime(gain, time + Math.max(attack, dur - release));
    env.gain.linearRampToValueAtTime(0, time + dur);
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    filter.connect(env);
    env.connect(toBus ? bus : master);
    for (const d of detune ? [-detune, detune] : [0]) {
      const osc = ac.createOscillator();
      osc.type = type;
      osc.frequency.value = hz(midi);
      osc.detune.value = d;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    }
  }

  function shaker(time, gain) {
    const len = Math.floor(ac.sampleRate * 0.06);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = ac.createGain();
    g.gain.value = gain;
    src.connect(hp); hp.connect(g); g.connect(master);
    src.start(time);
  }

  function scheduleStep(s, time) {
    const bar = Math.floor(s / 8) % CHORDS.length;
    const beat = s % 8;
    const chord = CHORDS[bar];

    if (beat === 0) {
      for (const n of chord) {
        voice({ midi: n, time, dur: STEP * 8 + 0.6, type: "sawtooth", gain: 0.022, attack: 1.2, release: 1.4, cutoff: 900, detune: 9 });
      }
    }
    if (beat === 0 || beat === 3 || beat === 6) {
      voice({ midi: chord[0] - 12, time, dur: STEP * 2.5, type: "triangle", gain: 0.11, attack: 0.02, release: 0.3, cutoff: 600, toBus: false });
    }
    voice({ midi: chord[ARP_ORDER[beat]] + 12, time, dur: STEP * 1.6, type: "triangle", gain: 0.045, attack: 0.005, release: 0.25, cutoff: 3000 });
    shaker(time, beat % 2 ? 0.05 : 0.025);
  }

  function tick() {
    while (nextTime < ac.currentTime + 0.15) {
      scheduleStep(step, nextTime);
      step++;
      nextTime += STEP;
    }
  }

  function start() {
    if (started) return;
    started = true;
    // On iPhone, ask for "playback" audio so music plays like a music app
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    setup();
    ac.resume();
    master.gain.linearRampToValueAtTime(muted ? 0 : 0.6, ac.currentTime + 3);
    nextTime = ac.currentTime + 0.1;
    timer = setInterval(tick, 25);
    document.body.classList.add("music-on");
  }

  function setMuted(m) {
    muted = m;
    if (!ac) return;
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(master.gain.value, ac.currentTime);
    master.gain.linearRampToValueAtTime(m ? 0 : 0.6, ac.currentTime + 0.4);
  }

  // A sparkly note whenever a flower is planted
  function chime() {
    if (!started || muted) return;
    const note = CHIME_NOTES[Math.floor(Math.random() * CHIME_NOTES.length)];
    voice({ midi: note, time: ac.currentTime, dur: 1.4, type: "sine", gain: 0.12, attack: 0.005, release: 1.2, cutoff: 6000 });
    voice({ midi: note + 12, time: ac.currentTime, dur: 0.8, type: "sine", gain: 0.03, attack: 0.005, release: 0.7, cutoff: 8000 });
  }

  // Start on the first tap or click anywhere (iPhone needs a real tap)
  for (const evt of ["pointerup", "touchend", "click", "keydown"]) {
    window.addEventListener(evt, start, { passive: true });
  }

  // Pause when the tab is hidden, carry on when it's back
  document.addEventListener("visibilitychange", () => {
    if (!ac) return;
    if (document.hidden) ac.suspend(); else ac.resume();
  });

  const muteBtn = document.getElementById("muteBtn");
  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    start();
    setMuted(!muted);
    muteBtn.textContent = muted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-label", muted ? "Turn music on" : "Turn music off");
  });

  window.gardenMusic = { chime };
})();

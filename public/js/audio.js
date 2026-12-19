// The score: every sound is synthesized with Web Audio. No samples, no licensing.
// Works with AudioContext (live) and OfflineAudioContext (export).

function impulse(ac, seconds = 3.2, decay = 2.6) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let s = 1234 + c * 99;
    for (let i = 0; i < len; i++) {
      s = (s * 16807) % 2147483647;
      d[i] = ((s / 2147483647) * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

function noiseBuffer(ac, seconds = 2) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let s = 42;
  for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
  return buf;
}

function drive(ac, amount = 30) {
  const ws = ac.createWaveShaper();
  const n = 1024; const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x)); }
  ws.curve = curve; ws.oversample = '2x';
  return ws;
}

/**
 * Schedule the whole score.
 * @param {BaseAudioContext} ac
 * @param {AudioNode} out  destination node
 * @param {Array} cues     from buildTrailer
 * @param {number} t0      context time that maps to trailer t=0
 */
export function scheduleScore(ac, out, cues, t0 = ac.currentTime + 0.05, style = 'epic') {
  const master = ac.createGain();
  master.gain.value = 0.55;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.3;
  const limiter = ac.createDynamicsCompressor(); // brick-wall-ish safety
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.1;
  const trim = ac.createGain(); trim.gain.value = style === 'arthouse' ? 2.4 : style === 'vhs' ? 1.25 : 1.05;
  const ceiling = ac.createGain(); ceiling.gain.value = 0.85;
  master.connect(comp).connect(trim).connect(limiter).connect(ceiling).connect(out);

  const verb = ac.createConvolver();
  verb.buffer = impulse(ac);
  const verbGain = ac.createGain(); verbGain.gain.value = 0.35;
  verb.connect(verbGain).connect(master);

  const noise = noiseBuffer(ac);
  const send = (node, dry = 1, wet = 0.5) => {
    const d = ac.createGain(); d.gain.value = dry; node.connect(d).connect(master);
    const w = ac.createGain(); w.gain.value = wet; node.connect(w).connect(verb);
  };

  function boom(at, big = false) {
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(big ? 140 : 110, at);
    o.frequency.exponentialRampToValueAtTime(32, at + 0.9);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(big ? 1.2 : 0.8, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + (big ? 2.2 : 1.4));
    o.connect(g); send(g, 1, 0.6);
    o.start(at); o.stop(at + 2.5);
    // transient
    const n = ac.createBufferSource(); n.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.6, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
    n.connect(f).connect(ng); send(ng, 0.8, 0.7);
    n.start(at); n.stop(at + 0.3);
  }

  function tick(at, i, n) {
    const o = ac.createOscillator(); o.type = 'square';
    o.frequency.value = 900 + (i / Math.max(1, n)) * 900;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.18, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 600;
    o.connect(hp).connect(g); send(g, 0.7, 0.3);
    o.start(at); o.stop(at + 0.07);
    if (i % 2 === 0) boom(at, false);
  }

  function braam(at, soft = false) {
    // The trailer horn: detuned saws through a closing filter and gentle drive.
    const notes = soft ? [55, 82.4, 110] : [41.2, 61.7, 82.4, 123.5];
    const bus = ac.createGain();
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(soft ? 900 : 2400, at);
    lp.frequency.exponentialRampToValueAtTime(soft ? 200 : 260, at + 3.2);
    const d = drive(ac, soft ? 8 : 25);
    bus.gain.setValueAtTime(0.0001, at);
    bus.gain.exponentialRampToValueAtTime(soft ? 0.35 : 0.6, at + 0.04);
    bus.gain.setValueAtTime(soft ? 0.35 : 0.6, at + 0.6);
    bus.gain.exponentialRampToValueAtTime(0.0001, at + 3.6);
    bus.connect(lp).connect(d); send(d, 1, 0.55);
    for (const f of notes) for (const det of [-9, 0, 7]) {
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = f; o.detune.value = det;
      const g = ac.createGain(); g.gain.value = 0.22;
      o.connect(g).connect(bus);
      o.start(at); o.stop(at + 3.8);
    }
    boom(at, true);
  }

  function riser(at, until) {
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6;
    bp.frequency.setValueAtTime(300, at); bp.frequency.exponentialRampToValueAtTime(6000, until);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.5, until - 0.02);
    g.gain.setValueAtTime(0.0001, until);
    n.connect(bp).connect(g); send(g, 1, 0.4);
    n.start(at); n.stop(until + 0.05);
    // pitch-rising tone
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(80, at); o.frequency.exponentialRampToValueAtTime(640, until);
    const og = ac.createGain();
    og.gain.setValueAtTime(0.0001, at); og.gain.exponentialRampToValueAtTime(0.12, until - 0.02); og.gain.setValueAtTime(0.0001, until);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500;
    o.connect(lp).connect(og); send(og, 1, 0.3);
    o.start(at); o.stop(until + 0.05);
  }

  function drone(at, until, freqs = [55, 82.4], level = 0.16) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 2.5);
    g.gain.setValueAtTime(level, until - 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, until);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, at); lp.frequency.linearRampToValueAtTime(900, until);
    g.connect(lp); send(lp, 1, 0.5);
    for (const f of freqs) for (const det of [-6, 6]) {
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = f; o.detune.value = det;
      o.connect(g); o.start(at); o.stop(until + 0.1);
    }
  }

  // ---- arthouse: silence, low hum, single notes ----
  function ping(at, f = 440, level = 0.12, decay = 3) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.01;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    const g2 = ac.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2).connect(g); send(g, 0.7, 0.9);
    o.start(at); o2.start(at); o.stop(at + decay + 0.1); o2.stop(at + decay + 0.1);
  }
  function hum(at, until, f = 41.2, level = 0.07) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 3); g.gain.setValueAtTime(level, until - 0.5); g.gain.exponentialRampToValueAtTime(0.0001, until);
    o.connect(g); send(g, 1, 0.3); o.start(at); o.stop(until + 0.1);
  }
  function click(at, level = 0.05) {
    const n = ac.createBufferSource(); n.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const g = ac.createGain(); g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.02);
    n.connect(f).connect(g); send(g, 1, 0.2); n.start(at); n.stop(at + 0.03);
  }
  function tension(at, dur = 3.6) {
    for (const f of [880, 932.3, 1318.5]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.03, at + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); send(g, 0.6, 1); o.start(at); o.stop(at + dur + 0.1);
    }
    const s = ac.createOscillator(); s.type = 'sine';
    s.frequency.setValueAtTime(60, at); s.frequency.exponentialRampToValueAtTime(28, at + 2.5);
    const sg = ac.createGain(); sg.gain.setValueAtTime(0.5, at); sg.gain.exponentialRampToValueAtTime(0.0001, at + 3);
    s.connect(sg); send(sg, 1, 0.3); s.start(at); s.stop(at + 3.1);
  }

  // ---- vhs: synthwave ----
  const BPM = 112, beat = 60 / BPM;
  function kick(at, level = 0.9) {
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.15);
    const g = ac.createGain(); g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    o.connect(g); send(g, 1, 0.1); o.start(at); o.stop(at + 0.4);
  }
  function snare(at, level = 0.6) {
    const n = ac.createBufferSource(); n.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
    const g = ac.createGain(); g.gain.setValueAtTime(level, at); g.gain.setValueAtTime(level * 0.8, at + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22); // gated
    n.connect(f).connect(g); send(g, 0.8, 1.2); n.start(at); n.stop(at + 0.25);
  }
  function hat(at) {
    const n = ac.createBufferSource(); n.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = ac.createGain(); g.gain.setValueAtTime(0.12, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    n.connect(f).connect(g); send(g, 1, 0.2); n.start(at); n.stop(at + 0.06);
  }
  function tom(at) {
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(180, at); o.frequency.exponentialRampToValueAtTime(80, at + 0.3);
    const g = ac.createGain(); g.gain.setValueAtTime(0.6, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    o.connect(g); send(g, 1, 0.6); o.start(at); o.stop(at + 0.45);
  }
  function synth(at, freqs, dur, level = 0.08, cutoff = 1800) {
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.02); g.gain.setValueAtTime(level, at + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    lp.connect(g); send(g, 1, 0.5);
    for (const f of freqs) for (const det of [-8, 8]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(at); o.stop(at + dur + 0.05); }
  }
  function groove(at, until) {
    const bass = [55, 55, 110, 55, 43.65, 43.65, 87.3, 43.65, 65.4, 65.4, 130.8, 65.4, 49, 49, 98, 49];
    let i = 0;
    for (let t = at; t < until - 0.05; t += beat / 2, i++) {
      synth(t, [bass[i % bass.length]], beat / 2 * 0.9, 0.11, 900);
      hat(t + beat / 4);
      if (i % 2 === 0) kick(t, 0.7);
      if (i % 4 === 2) snare(t, 0.45);
    }
  }
  function chordPad(at, until) {
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
    let i = 0;
    for (let t = at; t < until - 0.1; t += beat * 4, i++) synth(t, chords[i % 4], Math.min(beat * 4, until - t), 0.05, 1400);
  }

  for (const c of cues) {
    const at = t0 + c.t;
    if (style === 'arthouse') {
      if (c.kind === 'boom') ping(at, 110, 0.14, 4);
      else if (c.kind === 'hit') ping(at, 220, 0.07, 3);
      else if (c.kind === 'tick') click(at, 0.06);
      else if (c.kind === 'braam') { if (c.soft) ping(at, 165, 0.1, 5); else tension(at); }
      else if (c.kind === 'drone') hum(at, t0 + c.until);
      else if (c.kind === 'pad') hum(at, t0 + c.until, 55, 0.05);
      continue;
    }
    if (style === 'vhs') {
      if (c.kind === 'boom') { kick(at); snare(at, 0.7); }
      else if (c.kind === 'hit') tom(at);
      else if (c.kind === 'tick') { hat(at); if (c.i % 2 === 0) snare(at, 0.35); }
      else if (c.kind === 'braam') { kick(at, 1); snare(at, 0.8); synth(at, c.soft ? [220, 261.6, 329.6, 440] : [110, 130.8, 164.8, 220, 329.6], c.soft ? 2.5 : 3.4, 0.12, 2600); }
      else if (c.kind === 'riser') riser(at, t0 + c.until);
      else if (c.kind === 'drone') groove(at, t0 + c.until);
      else if (c.kind === 'pad') chordPad(at, t0 + c.until);
      continue;
    }
    if (c.kind === 'boom') boom(at, true);
    else if (c.kind === 'hit') boom(at, false);
    else if (c.kind === 'tick') tick(at, c.i, c.n);
    else if (c.kind === 'braam') braam(at, !!c.soft);
    else if (c.kind === 'riser') riser(at, t0 + c.until);
    else if (c.kind === 'drone') drone(at, t0 + c.until);
    else if (c.kind === 'pad') drone(at, t0 + c.until, [65.4, 98, 130.8], 0.1);
  }
  return master;
}

export async function renderScoreOffline(cues, duration, sampleRate = 48000, style = 'epic') {
  const ac = new OfflineAudioContext(2, Math.ceil(sampleRate * duration), sampleRate);
  scheduleScore(ac, ac.destination, cues, 0, style);
  return ac.startRendering();
}

export function audioBufferToWav(buf) {
  const ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + len * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
  w(36, 'data'); out.setUint32(40, len * ch * 2, true);
  const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([out.buffer], { type: 'audio/wav' });
}

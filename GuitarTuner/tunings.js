const NOTE_STRINGS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const TUNING_PRESETS = {
  standard: [
    { stringNum: 6, label: "E2", freq: 82.41 },
    { stringNum: 5, label: "A2", freq: 110.0 },
    { stringNum: 4, label: "D3", freq: 146.83 },
    { stringNum: 3, label: "G3", freq: 196.0 },
    { stringNum: 2, label: "B3", freq: 246.94 },
    { stringNum: 1, label: "E4", freq: 329.63 }
  ],
  dropD: [
    { stringNum: 6, label: "D2", freq: 73.42 },
    { stringNum: 5, label: "A2", freq: 110.0 },
    { stringNum: 4, label: "D3", freq: 146.83 },
    { stringNum: 3, label: "G3", freq: 196.0 },
    { stringNum: 2, label: "B3", freq: 246.94 },
    { stringNum: 1, label: "E4", freq: 329.63 }
  ],
  halfStep: [
    { stringNum: 6, label: "D#2", freq: 77.78 },
    { stringNum: 5, label: "G#2", freq: 103.83 },
    { stringNum: 4, label: "C#3", freq: 138.59 },
    { stringNum: 3, label: "F#3", freq: 185.0 },
    { stringNum: 2, label: "A#3", freq: 233.08 },
    { stringNum: 1, label: "D#4", freq: 311.13 }
  ],
  openG: [
    { stringNum: 6, label: "D2", freq: 73.42 },
    { stringNum: 5, label: "G2", freq: 98.0 },
    { stringNum: 4, label: "D3", freq: 146.83 },
    { stringNum: 3, label: "G3", freq: 196.0 },
    { stringNum: 2, label: "B3", freq: 246.94 },
    { stringNum: 1, label: "D4", freq: 293.66 }
  ]
};

function frequencyToNoteDetails(frequency) {
  const noteNum = 12 * (Math.log(frequency / 440) / Math.log(2));
  const midiNote = Math.round(noteNum) + 69;
  const standardFreq = 440 * Math.pow(2, (midiNote - 69) / 12);
  const cents = Math.round(1200 * (Math.log(frequency / standardFreq) / Math.log(2)));
  const noteName = NOTE_STRINGS[((midiNote % 12) + 12) % 12];
  const octave = Math.floor(midiNote / 12) - 1;

  return {
    noteName,
    octave,
    fullLabel: `${noteName}${octave}`,
    cents,
    targetFreq: standardFreq
  };
}

let toneCtx = null;
let toneOut = null;
let toneSource = null;
const pluckCache = new Map();

function buildPluck(freq, sampleRate) {
  const length = Math.floor(sampleRate * 2.6);
  const data = new Float32Array(length);

  for (let n = 1; n <= 30 && n * freq < 6000; n++) {
    const amp = Math.sin(n * Math.PI * 0.18) / Math.pow(n, 0.7);
    const step = (2 * Math.PI * freq * n) / sampleRate;
    const fade = Math.exp(-(1.1 + 0.28 * n) / sampleRate);
    let level = amp;
    for (let i = 0; i < length; i++) {
      data[i] += level * Math.sin(step * i);
      level *= fade;
    }
  }

  let noise = 0;
  for (let i = 0; i < sampleRate * 0.02; i++) {
    noise = noise * 0.6 + (Math.random() * 2 - 1) * 0.4;
    data[i] += noise * 0.5 * (1 - i / (sampleRate * 0.02));
  }

  const peak = data.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  const attack = sampleRate * 0.003;
  const release = sampleRate * 0.3;
  for (let i = 0; i < length; i++) {
    data[i] *= (0.95 / peak) * Math.min(1, i / attack, (length - i) / release);
  }
  return data;
}

const sampleCache = new Map();
let toneRequest = 0;

function pluckBuffer(freq) {
  if (!pluckCache.has(freq)) {
    const data = buildPluck(freq, toneCtx.sampleRate);
    const buffer = toneCtx.createBuffer(1, data.length, toneCtx.sampleRate);
    buffer.copyToChannel(data, 0);
    pluckCache.set(freq, buffer);
  }
  return pluckCache.get(freq);
}

async function loadSample(label) {
  if (!sampleCache.has(label)) {
    const response = await fetch(`sounds/${label.replace("#", "s")}.mp3`);
    if (!response.ok) throw new Error("Sample missing");
    sampleCache.set(label, await toneCtx.decodeAudioData(await response.arrayBuffer()));
  }
  return sampleCache.get(label);
}

async function playReferenceTone(freq, label) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!toneCtx) {
    toneCtx = new AudioCtx();
    toneOut = toneCtx.createDynamicsCompressor();
    const boost = toneCtx.createGain();
    boost.gain.value = 1.5;
    toneOut.connect(boost);
    boost.connect(toneCtx.destination);
  }
  toneCtx.resume();
  const request = ++toneRequest;

  let buffer;
  try {
    buffer = await loadSample(label);
  } catch {
    buffer = pluckBuffer(freq);
  }
  if (request !== toneRequest) return;

  if (toneSource) toneSource.stop();
  toneSource = toneCtx.createBufferSource();
  toneSource.buffer = buffer;
  toneSource.connect(toneOut);
  toneSource.start();
}

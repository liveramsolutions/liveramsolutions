const $ = (id) => document.getElementById(id);
const tuningSelect = $("tuning-select");
const micBtn = $("mic-btn");
const meterPanel = $("meter-panel");
const statusText = $("status-text");
const stringGrid = $("string-buttons");

let smoothedFreq = null;
let silentFrames = 0;
let muteUntil = 0;

const detector = new GuitarPitchDetector(handleDetectedPitch);

const currentStrings = () => TUNING_PRESETS[tuningSelect.value] || TUNING_PRESETS.standard;
const centsBetween = (freq, target) => Math.round(1200 * Math.log2(freq / target));

function setMood(mood) {
  meterPanel.dataset.mood = mood;
}

function resetReadout() {
  smoothedFreq = null;
  setMood("idle");
  $("note-name").textContent = "--";
  $("note-octave").textContent = "";
  $("freq-display").textContent = "0.0 Hz";
  $("cents-display").textContent = "0 cents";
  $("gauge-needle").style.left = "50%";
  stringGrid.querySelectorAll(".string-peg").forEach((el) => el.classList.remove("matched"));
}

function renderStringButtons() {
  stringGrid.innerHTML = "";
  currentStrings().forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "string-peg";
    btn.dataset.note = item.label;
    btn.innerHTML = `<span class="peg-num">String ${item.stringNum}</span><span class="peg-note">${item.label}</span><span class="peg-hz">${item.freq.toFixed(1)} Hz</span>`;
    btn.addEventListener("click", () => {
      muteUntil = performance.now() + 3200;
      playReferenceTone(item.freq, item.label);
      resetReadout();
      btn.classList.add("active-note");
      statusText.textContent = `Listen up! This is ${item.label}`;
      clearTimeout(btn.timer);
      btn.timer = setTimeout(() => btn.classList.remove("active-note"), 1600);
    });
    stringGrid.appendChild(btn);
  });
}

function findTarget(freq) {
  if (tuningSelect.value === "chromatic") {
    const info = frequencyToNoteDetails(freq);
    return { label: info.fullLabel, freq: info.targetFreq };
  }
  return currentStrings().reduce((best, s) =>
    Math.abs(centsBetween(freq, s.freq)) < Math.abs(centsBetween(freq, best.freq)) ? s : best
  );
}

function handleDetectedPitch(rawFreq) {
  if (performance.now() < muteUntil) return;

  if (rawFreq === -1) {
    if (++silentFrames === 20) {
      resetReadout();
      statusText.textContent = "Listening... pluck one string!";
    }
    return;
  }
  silentFrames = 0;

  const jumped = smoothedFreq && Math.abs(centsBetween(rawFreq, smoothedFreq)) > 80;
  smoothedFreq = smoothedFreq && !jumped ? smoothedFreq * 0.6 + rawFreq * 0.4 : rawFreq;

  const target = findTarget(smoothedFreq);
  const cents = centsBetween(smoothedFreq, target.freq);

  $("note-name").textContent = target.label.slice(0, -1);
  $("note-octave").textContent = target.label.slice(-1);
  $("freq-display").textContent = `${smoothedFreq.toFixed(1)} Hz`;
  $("cents-display").textContent = `${cents > 0 ? "+" : ""}${cents} cents`;
  $("gauge-needle").style.left = `${50 + (Math.max(-50, Math.min(50, cents)) / 50) * 47}%`;

  if (Math.abs(cents) <= 3) {
    setMood("tuned");
    statusText.textContent = `Yatta! ${target.label} is in tune!`;
  } else if (cents < 0) {
    setMood("flat");
    statusText.textContent = `Too flat! Tighten up to ${target.label}`;
  } else {
    setMood("sharp");
    statusText.textContent = `Too sharp! Loosen down to ${target.label}`;
  }

  stringGrid.querySelectorAll(".string-peg").forEach((btn) => {
    btn.classList.toggle("matched", btn.dataset.note === target.label);
  });
}

function showMicState(on) {
  micBtn.textContent = on ? "■ Stop mic" : "▶ Start mic";
  micBtn.classList.toggle("listening", on);
}

micBtn.addEventListener("click", async () => {
  if (detector.isRunning) {
    detector.stop();
    resetReadout();
    showMicState(false);
    statusText.textContent = "Mic stopped. Press Start mic to resume.";
    return;
  }
  micBtn.disabled = true;
  try {
    await detector.start();
    showMicState(true);
    statusText.textContent = "I'm listening! Pluck a string!";
  } catch (error) {
    detector.stop();
    const messages = {
      NotAllowedError: "Mic blocked! Allow it in your browser settings.",
      NotFoundError: "No microphone found. Plug one in and retry."
    };
    statusText.textContent = messages[error.name] || "Mic couldn't start. Open this page over HTTPS and retry.";
  }
  micBtn.disabled = false;
});

tuningSelect.addEventListener("change", () => {
  resetReadout();
  renderStringButtons();
});

renderStringButtons();

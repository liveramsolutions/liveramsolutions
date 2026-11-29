const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const state = {
  mode: "A", // "A" | "B" | "C"
  // Mode C groups: { A: { excluded: ["B"] }, B: { excluded: [] }, C: { excluded: [] } }
  groups: {
    A: { excluded: [] },
    B: { excluded: [] },
    C: { excluded: [] },
  },
  participants: [], // { id, name, group }
  assignments: null, // { giverId: receiverId }
  organizerRevealAll: false,
};

// DOM Elements
const modeButtons = document.querySelectorAll(".mode-btn");
const modeCPanel = document.getElementById("mode-c-panel");
const groupsList = document.getElementById("groups-list");
const addGroupBtn = document.getElementById("add-group-btn");
const participantsHeading = document.getElementById("participants-heading");
const addPersonForm = document.getElementById("add-person-form");
const personNameInput = document.getElementById("person-name");
const personGroupSelect = document.getElementById("person-group");
const participantsContainer = document.getElementById("participants-container");
const drawBtn = document.getElementById("draw-btn");
const resetBtn = document.getElementById("reset-btn");
const errorBox = document.getElementById("error-box");
const resultsSection = document.getElementById("results-section");
const revealGrid = document.getElementById("reveal-grid");
const toggleAllBtn = document.getElementById("toggle-all-btn");

// Modal Elements
const revealModal = document.getElementById("reveal-modal");
const modalGiverName = document.getElementById("modal-giver-name");
const secretBox = document.getElementById("secret-box");
const secretText = document.getElementById("secret-text");
const revealToggleBtn = document.getElementById("reveal-toggle-btn");
const closeModalBtn = document.getElementById("close-modal-btn");

let activeModalReceiverName = "";
let activeModalGiverName = "";
let isModalRevealed = false;

// --- Initialization & Event Listeners ---
function init() {
  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchMode(btn.dataset.mode));
  });

  addGroupBtn.addEventListener("click", handleAddGroup);
  addPersonForm.addEventListener("submit", handleAddPerson);
  drawBtn.addEventListener("click", handleRunDraw);
  resetBtn.addEventListener("click", handleReset);
  toggleAllBtn.addEventListener("click", () => {
    state.organizerRevealAll = !state.organizerRevealAll;
    renderResults();
  });

  revealToggleBtn.addEventListener("click", () => {
    isModalRevealed = !isModalRevealed;
    updateModalSecret();
  });

  closeModalBtn.addEventListener("click", () => {
    revealModal.classList.add("hidden");
  });

  render();
}

function switchMode(newMode) {
  state.mode = newMode;
  state.assignments = null;
  state.organizerRevealAll = false;
  clearError();

  // Ensure participants have valid group letters when switching into B or C
  const validLetters = getActiveGroupLetters();
  state.participants.forEach((p, idx) => {
    if (!validLetters.includes(p.group)) {
      p.group = validLetters[idx % validLetters.length] || "A";
    }
  });

  render();
}

function getActiveGroupLetters() {
  if (state.mode === "B") return ["A", "B"];
  if (state.mode === "C") return Object.keys(state.groups);
  return [];
}

// --- Mode C Group & Exclusion Handlers ---
function handleAddGroup() {
  const existing = Object.keys(state.groups);
  const nextLetter = ALPHABET.split("").find((l) => !existing.includes(l));
  if (!nextLetter) {
    showError("Maximum of 26 groups (A–Z) reached.");
    return;
  }
  state.groups[nextLetter] = { excluded: [] };
  render();
}

function handleRemoveGroup(letter) {
  const keys = Object.keys(state.groups);
  if (keys.length <= 2) {
    showError("Mode C requires at least 2 groups.");
    return;
  }
  delete state.groups[letter];

  // Clean up references to removed letter in other groups' exclusions
  for (const key of Object.keys(state.groups)) {
    state.groups[key].excluded = state.groups[key].excluded.filter(
      (l) => l !== letter,
    );
  }

  // Reassign participants from removed group to first remaining group
  const fallback = Object.keys(state.groups)[0];
  state.participants.forEach((p) => {
    if (p.group === letter) p.group = fallback;
  });

  state.assignments = null;
  render();
}

function toggleGroupExclusion(sourceLetter, targetLetter) {
  const list = state.groups[sourceLetter].excluded;
  if (list.includes(targetLetter)) {
    state.groups[sourceLetter].excluded = list.filter(
      (l) => l !== targetLetter,
    );
  } else {
    state.groups[sourceLetter].excluded.push(targetLetter);
  }
  state.assignments = null;
  clearError();
  renderGroupsPanel();
}

// --- Participant Handlers ---
function handleAddPerson(e) {
  e.preventDefault();
  const name = personNameInput.value.trim();
  if (!name) return;

  const group = state.mode === "A" ? null : personGroupSelect.value;
  state.participants.push({
    id: crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now() + Math.random()),
    name,
    group,
  });

  personNameInput.value = "";
  state.assignments = null;
  clearError();
  renderParticipants();
  renderResults();
}

function removeParticipant(id) {
  state.participants = state.participants.filter((p) => p.id !== id);
  state.assignments = null;
  renderParticipants();
  renderResults();
}

function handleReset() {
  state.participants = [];
  state.assignments = null;
  state.organizerRevealAll = false;
  clearError();
  render();
}

// --- Matching Engine (Modes A, B, C) ---
function canDraw(giver, receiver) {
  if (giver.id === receiver.id) return false;

  if (state.mode === "A") {
    return true;
  }

  if (state.mode === "B") {
    return giver.group !== receiver.group;
  }

  if (state.mode === "C") {
    if (giver.group === receiver.group) return false;
    const excludedLetters = state.groups[giver.group]?.excluded || [];
    return !excludedLetters.includes(receiver.group);
  }

  return false;
}

function generateAssignments() {
  const people = state.participants;

  if (people.length < 2) {
    return { error: "Add at least 2 participants to run a draw." };
  }

  if (state.mode === "B") {
    const countA = people.filter((p) => p.group === "A").length;
    const countB = people.filter((p) => p.group === "B").length;
    if (countA === 0 || countB === 0 || countA !== countB) {
      return {
        error: `Mode B requires equal numbers in Group A (${countA}) and Group B (${countB}).`,
      };
    }
  }

  // Pre-check that every person has at least 1 valid target
  for (const giver of people) {
    const validReceivers = people.filter((r) => canDraw(giver, r));
    if (validReceivers.length === 0) {
      const groupNote = giver.group ? ` (Group ${giver.group})` : "";
      return {
        error: `${giver.name}${groupNote} has no valid gift partners based on current group rules.`,
      };
    }
  }

  // Sort most-constrained givers first for fast backtracking
  const sortedGivers = [...people].sort((a, b) => {
    const aOptions = people.filter((r) => canDraw(a, r)).length;
    const bOptions = people.filter((r) => canDraw(b, r)).length;
    return aOptions - bOptions;
  });

  const usedReceivers = new Set();
  const assignments = {};

  function backtrack(index) {
    if (index === sortedGivers.length) return true;
    const giver = sortedGivers[index];

    const candidates = people
      .filter((r) => !usedReceivers.has(r.id) && canDraw(giver, r))
      .sort(() => Math.random() - 0.5);

    for (const receiver of candidates) {
      usedReceivers.add(receiver.id);
      assignments[giver.id] = receiver.id;

      if (backtrack(index + 1)) return true;

      usedReceivers.delete(receiver.id);
      delete assignments[giver.id];
    }

    return false;
  }

  if (!backtrack(0)) {
    return {
      error:
        "No valid Kris Kringle pairing is possible with these group sizes and exclusions.",
    };
  }

  return { assignments };
}

function handleRunDraw() {
  clearError();
  const outcome = generateAssignments();

  if (outcome.error) {
    showError(outcome.error);
    state.assignments = null;
  } else {
    state.assignments = outcome.assignments;
    state.organizerRevealAll = false;
  }

  renderResults();
}

// --- Rendering ---
function render() {
  modeButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === state.mode);
  });

  if (state.mode === "C") {
    modeCPanel.classList.remove("hidden");
    participantsHeading.textContent = "3. Add Participants";
    renderGroupsPanel();
  } else {
    modeCPanel.classList.add("hidden");
    participantsHeading.textContent = "2. Add Participants";
  }

  // Group dropdown visibility
  const letters = getActiveGroupLetters();
  if (letters.length > 0) {
    const previousSelection = personGroupSelect.value;
    personGroupSelect.classList.remove("hidden");
    personGroupSelect.innerHTML = letters
      .map((l) => `<option value="${l}">Group ${l}</option>`)
      .join("");
    if (letters.includes(previousSelection)) {
      personGroupSelect.value = previousSelection;
    }
  } else {
    personGroupSelect.classList.add("hidden");
  }

  renderParticipants();
  renderResults();
}

function renderGroupsPanel() {
  const letters = Object.keys(state.groups);
  groupsList.innerHTML = "";

  letters.forEach((letter) => {
    const otherLetters = letters.filter((l) => l !== letter);
    const excluded = state.groups[letter].excluded;

    const card = document.createElement("div");
    card.className = "group-card";

    const pillsHtml = otherLetters
      .map((other) => {
        const isExcluded = excluded.includes(other);
        return `
          <button
            type="button"
            class="pill-toggle ${isExcluded ? "excluded" : ""}"
            data-source="${letter}"
            data-target="${other}"
          >
            ${isExcluded ? "✕" : "+"} Group ${other}
          </button>
        `;
      })
      .join("");

    card.innerHTML = `
      <div class="group-card-header">
        <span class="group-badge">Group ${letter}</span>
        ${
          letters.length > 2
            ? `<button type="button" class="btn small danger-outline remove-group-btn" data-group="${letter}">Remove</button>`
            : ""
        }
      </div>
      <span class="exclusion-label">Cannot draw from (besides Group ${letter}):</span>
      <div class="exclusion-pills">${pillsHtml}</div>
    `;

    groupsList.appendChild(card);
  });

  groupsList.querySelectorAll(".pill-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      toggleGroupExclusion(btn.dataset.source, btn.dataset.target);
    });
  });

  groupsList.querySelectorAll(".remove-group-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      handleRemoveGroup(btn.dataset.group);
    });
  });
}

function renderParticipants() {
  if (state.participants.length === 0) {
    participantsContainer.innerHTML = `<p class="hint">No participants added yet.</p>`;
    return;
  }

  participantsContainer.innerHTML = state.participants
    .map(
      (p) => `
      <div class="person-chip">
        <span>${escapeHtml(p.name)}</span>
        ${p.group ? `<span class="tag">Group ${p.group}</span>` : ""}
        <button type="button" aria-label="Remove ${escapeHtml(p.name)}" data-id="${p.id}">×</button>
      </div>
    `,
    )
    .join("");

  participantsContainer.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => removeParticipant(btn.dataset.id));
  });
}

function renderResults() {
  if (!state.assignments) {
    resultsSection.classList.add("hidden");
    return;
  }

  resultsSection.classList.remove("hidden");
  const byId = Object.fromEntries(state.participants.map((p) => [p.id, p]));

  revealGrid.innerHTML = state.participants
    .map((giver) => {
      const receiver = byId[state.assignments[giver.id]];
      const groupBadge = giver.group ? ` (Group ${giver.group})` : "";
      const statusText = state.organizerRevealAll
        ? `🎁 Buys for: ${escapeHtml(receiver.name)}${receiver.group ? ` (Group ${receiver.group})` : ""}`
        : "Tap to reveal privately →";

      return `
        <button type="button" class="reveal-card" data-giver-id="${giver.id}">
          <span class="giver">${escapeHtml(giver.name)}${groupBadge}</span>
          <span class="status">${statusText}</span>
        </button>
      `;
    })
    .join("");

  revealGrid.querySelectorAll(".reveal-card").forEach((card) => {
    card.addEventListener("click", () => {
      const giver = byId[card.dataset.giverId];
      const receiver = byId[state.assignments[giver.id]];
      openRevealModal(giver, receiver);
    });
  });
}

function openRevealModal(giver, receiver) {
  modalGiverName.textContent = `Hi, ${giver.name}!`;
  activeModalReceiverName = `${receiver.name}${receiver.group ? ` (Group ${receiver.group})` : ""}`;
  activeModalGiverName = giver.name;
  isModalRevealed = false;
  updateModalSecret();
  revealModal.classList.remove("hidden");
}

function updateModalSecret() {
  if (isModalRevealed) {
    secretBox.classList.add("revealed");
    secretText.textContent = `🎁 ${activeModalReceiverName}`;
    revealToggleBtn.textContent = "Hide";
  } else {
    secretBox.classList.remove("revealed");
    secretText.textContent = "Tap below to reveal";
    revealToggleBtn.textContent = "Reveal My Match";
  }
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
}

function clearError() {
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

function escapeHtml(str) {
  return str.replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch],
  );
}

init();

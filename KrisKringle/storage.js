const saveBtn = document.getElementById("save-btn");
const savedList = document.getElementById("saved-list");
const SAVE_PREFIX = "KK allocations ";

function getSavedYears() {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(SAVE_PREFIX))
    .map((k) => k.slice(SAVE_PREFIX.length))
    .sort()
    .reverse();
}

function saveCurrentDraw() {
  if (!state.assignments) {
    showError("Run a draw before saving.");
    return;
  }
  const year = new Date().getFullYear();
  const key = SAVE_PREFIX + year;
  if (localStorage.getItem(key) && !confirm(`"${key}" already exists. Replace it?`)) return;

  localStorage.setItem(
    key,
    JSON.stringify({
      savedAt: new Date().toISOString(),
      mode: state.mode,
      groups: state.groups,
      participants: state.participants,
      assignments: state.assignments,
    })
  );
  clearError();
  renderSavedList();
}

function loadSavedDraw(year) {
  const data = JSON.parse(localStorage.getItem(SAVE_PREFIX + year));
  if (!data) return;
  state.mode = data.mode;
  state.groups = data.groups;
  state.participants = data.participants;
  state.assignments = data.assignments;
  state.organizerRevealAll = false;
  clearError();
  render();
  resultsSection.scrollIntoView({ behavior: "smooth" });
}

function deleteSavedDraw(year) {
  if (!confirm(`Delete "${SAVE_PREFIX}${year}"?`)) return;
  localStorage.removeItem(SAVE_PREFIX + year);
  renderSavedList();
}

function renderSavedList() {
  const years = getSavedYears();
  if (years.length === 0) {
    savedList.innerHTML = `<p class="hint">No saved allocations yet.</p>`;
    return;
  }

  savedList.innerHTML = years
    .map((year) => {
      const data = JSON.parse(localStorage.getItem(SAVE_PREFIX + year));
      const date = new Date(data.savedAt).toLocaleDateString();
      return `
        <div class="saved-row">
          <div>
            <strong>${escapeHtml(SAVE_PREFIX + year)}</strong>
            <span class="hint">${data.participants.length} people · saved ${date}</span>
          </div>
          <div class="saved-actions">
            <button type="button" class="btn secondary small" data-load="${year}">Load / View</button>
            <button type="button" class="btn danger-outline small" data-delete="${year}">Delete</button>
          </div>
        </div>
      `;
    })
    .join("");

  savedList.querySelectorAll("[data-load]").forEach((btn) => {
    btn.addEventListener("click", () => loadSavedDraw(btn.dataset.load));
  });
  savedList.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () => deleteSavedDraw(btn.dataset.delete));
  });
}

saveBtn.addEventListener("click", saveCurrentDraw);
renderSavedList();
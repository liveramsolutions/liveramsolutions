const MODES = {
  classic: { length: 5, attempts: 6 },
  six: { length: 6, attempts: 7 },
};
const KEYBOARD_LAYOUT = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "BACK"],
];
const DAY_INDEX = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000);

const $ = (id) => document.getElementById(id);
const menu = $("menu");
const game = $("game");
const board = $("board");
const keyboard = $("keyboard");
const message = $("message");

let mode = null;
let target = "";
let valid = new Set();
let guesses = [];
let currentGuess = "";
let isRevealing = false;
let round = 0;

const storageKey = (name) => `wordup_${name}_day_${DAY_INDEX}`;

function loadState(name) {
  try {
    return (
      JSON.parse(localStorage.getItem(storageKey(name))) || {
        guesses: [],
        currentGuess: "",
      }
    );
  } catch {
    return { guesses: [], currentGuess: "" };
  }
}

function saveState() {
  try {
    localStorage.setItem(
      storageKey(mode),
      JSON.stringify({ guesses, currentGuess, target }),
    );
  } catch {}
}

function dailyWord(length) {
  const list = WORDS[length].answers.split(" ");
  let seed = length * 7919;
  for (let i = list.length - 1; i > 0; i--) {
    seed = (seed * 48271) % 2147483647;
    const j = seed % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list[DAY_INDEX % list.length].toUpperCase();
}

const isOver = () =>
  guesses.includes(target) || guesses.length >= MODES[mode].attempts;

function startMode(name) {
  mode = name;
  round++;
  isRevealing = false;
  $("other").hidden = true;
  game.classList.remove("won");
  const { length, attempts } = MODES[name];
  const saved = loadState(name);
  target = saved.target || dailyWord(length);
  valid = new Set(WORDS[length].valid.split(" "));
  guesses = saved.guesses;
  currentGuess = saved.currentGuess;

  board.style.setProperty("--cols", length);
  board.style.setProperty("--rows", attempts);
  board.innerHTML = '<div class="tile"></div>'.repeat(length * attempts);
  createKeyboard();
  menu.hidden = true;
  game.hidden = false;

  guesses.forEach((guess, row) => paintGuess(guess, row));
  updateTiles();
  message.textContent = "";
  if (isOver()) showResult();
  else offerOther();
}

function showMenu() {
  mode = null;
  round++;
  game.hidden = true;
  menu.hidden = false;
  document.querySelectorAll(".mode").forEach((button) => {
    const name = button.dataset.mode;
    const state = loadState(name);
    const won = state.guesses.includes(state.target);
    const lost = !won && state.guesses.length >= MODES[name].attempts;
    button.querySelector("em").textContent = won
      ? "Solved ✓"
      : lost
        ? "Finished"
        : state.guesses.length
          ? "In progress"
          : "Play";
  });
}

function createKeyboard() {
  keyboard.innerHTML = "";
  KEYBOARD_LAYOUT.forEach((letters) => {
    const row = document.createElement("div");
    row.className = "keyboard-row";
    letters.forEach((letter) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = letter.length > 1 ? "key wide" : "key";
      button.textContent = letter === "BACK" ? "⌫" : letter;
      if (letter === "BACK") button.setAttribute("aria-label", "Delete");
      button.dataset.key = letter;
      button.addEventListener("click", () => handleInput(letter));
      row.appendChild(button);
    });
    keyboard.appendChild(row);
  });
}

function handleInput(key) {
  if (!mode || isRevealing || isOver()) return;
  const { length } = MODES[mode];
  message.textContent = "";

  if (key === "ENTER") {
    submitGuess();
    return;
  }
  if (key === "BACK") currentGuess = currentGuess.slice(0, -1);
  else if (currentGuess.length < length) currentGuess += key;
  updateTiles();
  saveState();
}

function updateTiles() {
  const { length, attempts } = MODES[mode];
  if (guesses.length >= attempts) return;
  for (let i = 0; i < length; i++) {
    const tile = board.children[guesses.length * length + i];
    if (tile.dataset.state && tile.dataset.state !== "toggled") continue;
    tile.textContent = currentGuess[i] || "";
    if (currentGuess[i]) tile.dataset.state = "toggled";
    else delete tile.dataset.state;
  }
}

function scoreGuess(guess) {
  const states = Array(guess.length).fill("absent");
  const remaining = {};
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === target[i]) states[i] = "correct";
    else remaining[target[i]] = (remaining[target[i]] || 0) + 1;
  }
  for (let i = 0; i < guess.length; i++) {
    if (states[i] !== "correct" && remaining[guess[i]] > 0) {
      states[i] = "present";
      remaining[guess[i]]--;
    }
  }
  return states;
}

function paintGuess(guess, row, animate = false) {
  const started = round;
  const rank = { absent: 1, present: 2, correct: 3 };
  scoreGuess(guess).forEach((state, i) => {
    const tile = board.children[row * guess.length + i];
    tile.textContent = guess[i];
    const reveal = () => {
      if (started !== round) return;
      tile.dataset.state = state;
      tile.setAttribute("aria-label", `${guess[i]} ${state}`);
      const key = keyboard.querySelector(`[data-key="${guess[i]}"]`);
      if (rank[state] > (rank[key.dataset.state] || 0))
        key.dataset.state = state;
    };
    if (!animate) return reveal();
    if (state !== "absent")
      setTimeout(() => tile.classList.add("flip"), i * 250);
    setTimeout(reveal, i * 250 + 250);
    setTimeout(() => tile.classList.remove("flip"), i * 250 + 500);
  });
}

function submitGuess() {
  if (currentGuess.length < MODES[mode].length) {
    rejectGuess("Not enough letters");
    return;
  }
  if (!valid.has(currentGuess.toLowerCase()) && currentGuess !== target) {
    rejectGuess("Invalid word");
    return;
  }
  const started = round;
  isRevealing = true;
  paintGuess(currentGuess, guesses.length, true);
  guesses.push(currentGuess);
  currentGuess = "";
  saveState();
  setTimeout(
    () => {
      if (started !== round) return;
      isRevealing = false;
      if (isOver()) showResult();
    },
    MODES[mode].length * 250 + 300,
  );
}

function rejectGuess(text) {
  message.textContent = text;
  const { length } = MODES[mode];
  for (let i = 0; i < length; i++) {
    const tile = board.children[guesses.length * length + i];
    tile.classList.remove("shake");
    void tile.offsetWidth;
    tile.classList.add("shake");
  }
}

function offerOther() {
  const name = mode === "classic" ? "six" : "classic";
  const state = loadState(name);
  const done =
    state.guesses.includes(state.target) ||
    state.guesses.length >= MODES[name].attempts;
  $("other").hidden = done;
  $("other").dataset.mode = name;
  $("other").textContent = name === "six" ? "Try Super Six →" : "Try Classic →";
}

const PRAISE = [
  "🤯 Genius!",
  "🚀 Incredible!",
  "🎉 Brilliant!",
  "👏 Great job!",
  "😊 Nicely done!",
  "😅 Cutting it close!",
  "😮‍💨 Phew, just made it!",
];

function showResult() {
  game.classList.toggle("won", guesses.includes(target));
  offerOther();
  message.textContent = guesses.includes(target)
    ? `${PRAISE[guesses.length === MODES[mode].attempts ? 6 : guesses.length - 1]} Solved in ${guesses.length}.`
    : `💥 Game over. The word was ${target}.`;
}

document.querySelectorAll(".mode").forEach((button) => {
  button.addEventListener("click", () => {
    startMode(button.dataset.mode);
  });
});

$("back").addEventListener("click", () => {
  if (mode) showMenu();
  else location.href = "../index.html";
});

document.addEventListener("pointerup", () =>
  setTimeout(() => {
    if (document.activeElement?.matches(".key, #back, #other"))
      document.activeElement.blur();
  }),
);

document.addEventListener("keydown", (e) => {
  if (!mode || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "Enter" && e.target.matches("#back, #other")) return;
  const key = e.key.toUpperCase();
  if (key === "ENTER") {
    e.preventDefault();
    if (!e.repeat) handleInput("ENTER");
  } else if (key === "BACKSPACE") handleInput("BACK");
  else if (/^[A-Z]$/.test(key)) handleInput(key);
});

$("other").addEventListener("click", () => startMode($("other").dataset.mode));

[..."WORDUPQZXKJ?"].forEach((letter, i) => {
  const block = document.createElement("span");
  block.textContent = letter;
  block.style.cssText = `left:${(i * 37) % 94}%;top:${(i * 53) % 90}%;animation-delay:-${i * 1.7}s;background:var(--color-${["correct", "present", "absent"][i % 3]})`;
  $("sky").appendChild(block);
});

showMenu();

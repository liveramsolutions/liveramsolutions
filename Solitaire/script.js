/* ==========================================================================
   CardVault Solitaire — Interactive Table Controller & Drag UI (script.js)
   Connects pointer drag-and-drop, one-tap smart auto-move, 4 deck themes,
   synthesized card audio + mute toggle, live timer, and victory stats.
   ========================================================================== */

(() => {
  "use strict";

  const {
    SolitaireEngine,
    SUIT_SYMBOLS,
    SUIT_COLORS,
    RANK_LABELS
  } = window.CardVaultEngine;

  const Sound = window.CardSound;

  const PREFS_KEY = "CardVault_Prefs_v1";
  const THEME_CLASSES = ["theme-classic", "theme-obsidian", "theme-crimson", "theme-botanical"];

  const els = {
    gameModeSelect: document.getElementById("gameModeSelect"),
    deckThemeSelect: document.getElementById("deckThemeSelect"),

    hudScore: document.getElementById("hudScore"),
    hudMoves: document.getElementById("hudMoves"),
    hudTime: document.getElementById("hudTime"),
    hudWins: document.getElementById("hudWins"),

    btnMuteToggle: document.getElementById("btnMuteToggle"),
    iconSoundOn: document.getElementById("iconSoundOn"),
    iconSoundOff: document.getElementById("iconSoundOff"),
    muteLabel: document.getElementById("muteLabel"),

    btnAutoComplete: document.getElementById("btnAutoComplete"),
    btnUndo: document.getElementById("btnUndo"),
    btnHint: document.getElementById("btnHint"),
    btnNewDeal: document.getElementById("btnNewDeal"),

    cardTable: document.getElementById("cardTable"),
    stockSlot: document.getElementById("stockSlot"),
    wasteSlot: document.getElementById("wasteSlot"),
    foundationsContainer: document.getElementById("foundationsContainer"),
    tableauContainer: document.getElementById("tableauContainer"),
    dragLayer: document.getElementById("dragLayer"),

    victoryModal: document.getElementById("victoryModal"),
    victoryTitle: document.getElementById("victoryTitle"),
    victorySummary: document.getElementById("victorySummary"),
    vicScore: document.getElementById("vicScore"),
    vicWins: document.getElementById("vicWins"),
    btnPlayAgain: document.getElementById("btnPlayAgain")
  };

  const engine = new SolitaireEngine();

  let prefs = {
    mode: "klondike-1",
    theme: "classic",
    wins: 0
  };

  let timerInterval = null;
  let elapsedSeconds = 0;
  let timerStarted = false;
  let autoFinishTimer = null;

  let dragState = {
    active: false,
    movedEnough: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    source: null,
    cards: [],
    hiddenEls: []
  };

  /* --------------------------------------------------------------------------
     Local Preferences & Audio Mute Sync
     -------------------------------------------------------------------------- */
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (parsed.mode) prefs.mode = parsed.mode;
          if (parsed.theme) prefs.theme = parsed.theme;
          if (typeof parsed.wins === "number") prefs.wins = parsed.wins;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }

  function applyDeckTheme(themeName) {
    prefs.theme = themeName;
    document.body.classList.remove(...THEME_CLASSES);
    document.body.classList.add(`theme-${themeName}`);
    els.deckThemeSelect.value = themeName;
    savePrefs();
  }

  function syncMuteButtonUI() {
    const muted = Sound ? Sound.isMuted() : false;
    els.btnMuteToggle.setAttribute("aria-pressed", String(muted));
    els.btnMuteToggle.classList.toggle("is-muted", muted);
    els.iconSoundOn.classList.toggle("hidden", muted);
    els.iconSoundOff.classList.toggle("hidden", !muted);
    els.muteLabel.textContent = muted ? "Muted" : "Sound";
  }

  /* --------------------------------------------------------------------------
     Timer Controls
     -------------------------------------------------------------------------- */
  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function resetTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    elapsedSeconds = 0;
    timerStarted = false;
    els.hudTime.textContent = "00:00";
  }

  function ensureTimerRunning() {
    if (timerStarted || engine.state.won) return;
    timerStarted = true;
    timerInterval = setInterval(() => {
      if (engine.state.won) {
        clearInterval(timerInterval);
        return;
      }
      elapsedSeconds += 1;
      els.hudTime.textContent = formatTime(elapsedSeconds);
    }, 1000);
  }

  /* --------------------------------------------------------------------------
     Card Element Builder
     -------------------------------------------------------------------------- */
  function createCardElement(card, topPx = 0, leftPx = 0, zIndex = 1) {
    const el = document.createElement("div");
    el.className = `playing-card ${card.faceUp ? "face-up" : "face-down"}`;
    el.style.top = `${topPx}px`;
    el.style.left = `${leftPx}px`;
    el.style.zIndex = String(zIndex);
    el.dataset.cardId = card.id;

    if (card.faceUp) {
      const colorClass = SUIT_COLORS[card.suit] === "red" ? "suit-red" : "suit-black";
      el.classList.add(colorClass);

      const rankStr = RANK_LABELS[card.rank];
      const sym = SUIT_SYMBOLS[card.suit];

      const corner = document.createElement("div");
      corner.className = "card-corner-top";
      corner.innerHTML = `<span>${rankStr}</span><span class="card-suit-mini">${sym}</span>`;

      el.appendChild(corner);

      const art = window.COURT_ART?.[rankStr + card.suit];
      if (art) {
        const picture = document.createElement("img");
        picture.className = "card-court";
        picture.src = art;
        picture.alt = "";
        picture.draggable = false;
        el.appendChild(picture);
      } else {
        const center = document.createElement("div");
        center.className = "card-center-pip";
        center.textContent = sym;
        el.appendChild(center);
      }
    }

    return el;
  }

  /* --------------------------------------------------------------------------
     Dynamic Vertical Spacing Calculator (Prevents overflow on tall cascades)
     -------------------------------------------------------------------------- */
  function computeTableauOffsets(colCards, availableHeight, cardHeight) {
    const count = colCards.length;
    if (count <= 1) return [0];

    const idealDownGap = Math.max(9, Math.round(cardHeight * 0.14));
    const idealUpGap = Math.max(18, Math.round(cardHeight * 0.25));

    let totalIdeal = 0;
    for (let i = 0; i < count - 1; i++) {
      totalIdeal += colCards[i].faceUp ? idealUpGap : idealDownGap;
    }

    const maxAllowedSpan = Math.max(40, availableHeight - cardHeight - 6);
    const scaleFactor = totalIdeal > maxAllowedSpan ? maxAllowedSpan / totalIdeal : 1;

    const offsets = [0];
    let currentTop = 0;
    for (let i = 0; i < count - 1; i++) {
      const step = (colCards[i].faceUp ? idealUpGap : idealDownGap) * scaleFactor;
      currentTop += step;
      offsets.push(Math.round(currentTop));
    }
    return offsets;
  }

  /* --------------------------------------------------------------------------
     Full Felt Table Render
     -------------------------------------------------------------------------- */
  function renderTable() {
    const s = engine.state;
    if (!s) return;

    // Update table mode class (adjusts CSS --cols between 7 and 10)
    els.cardTable.classList.toggle("mode-klondike", s.family === "klondike");
    els.cardTable.classList.toggle("mode-spider", s.family === "spider");

    // 1. Stock Pile
    els.stockSlot.innerHTML = `<span class="slot-glyph">&#8635;</span>`;
    if (s.stock.length > 0) {
      const topBack = createCardElement({ id: "stock_top", faceUp: false }, 0, 0, 2);
      els.stockSlot.appendChild(topBack);

      if (s.family === "spider") {
        const badge = document.createElement("div");
        badge.style.cssText =
          "position:absolute;bottom:6px;right:6px;z-index:4;background:rgba(15,23,42,0.88);color:#f8fafc;font-size:11px;font-weight:800;padding:2px 6px;border-radius:999px;border:1px solid rgba(255,255,255,0.25);pointer-events:none;";
        badge.textContent = `${Math.ceil(s.stock.length / 10)}×`;
        els.stockSlot.appendChild(badge);
      }
    }

    // 2. Waste Pile (Klondike)
    els.wasteSlot.innerHTML = "";
    els.wasteSlot.classList.toggle("hidden", s.family === "spider");
    if (s.family === "klondike" && s.waste.length > 0) {
      const visibleCount = Math.min(s.drawCount === 3 ? 3 : 2, s.waste.length);
      const startIdx = s.waste.length - visibleCount;
      const cardW = els.stockSlot.getBoundingClientRect().width || 80;
      const fanStep = s.drawCount === 3 ? Math.round(cardW * 0.24) : 0;

      for (let i = 0; i < visibleCount; i++) {
        const card = s.waste[startIdx + i];
        const isTop = i === visibleCount - 1;
        const cardEl = createCardElement(card, 0, i * fanStep, i + 1);
        if (isTop) {
          attachCardPointerHandlers(cardEl, { zone: "waste", col: 0, index: s.waste.length - 1 });
        } else {
          cardEl.style.cursor = "default";
        }
        els.wasteSlot.appendChild(cardEl);
      }
    }

    // 3. Foundations (4 suit piles in Klondike, 8 completed run slots in Spider)
    els.foundationsContainer.innerHTML = "";
    const foundSlotsCount = s.family === "klondike" ? 4 : 8;
    const suitOrder = ["spades", "hearts", "clubs", "diamonds"];

    for (let f = 0; f < foundSlotsCount; f++) {
      const slot = document.createElement("div");
      slot.className = "card-slot foundation-slot";
      slot.dataset.zone = "foundation";
      slot.dataset.col = String(f);

      if (s.family === "klondike") {
        const glyph = document.createElement("span");
        glyph.className = "slot-glyph";
        glyph.textContent = SUIT_SYMBOLS[suitOrder[f]];
        slot.appendChild(glyph);

        const pile = s.foundations[f];
        if (pile && pile.length > 0) {
          if (pile.length > 1) slot.appendChild(createCardElement(pile[pile.length - 2], 0, 0, 1));
          const topCard = pile[pile.length - 1];
          const cardEl = createCardElement(topCard, 0, 0, 2);
          attachCardPointerHandlers(cardEl, { zone: "foundation", col: f, index: pile.length - 1 });
          slot.appendChild(cardEl);
        }
      } else {
        // Spider completed K->A run indicator
        const completedRun = s.foundations[f];
        if (completedRun && completedRun.length > 0) {
          const kingCard = completedRun[0];
          const cardEl = createCardElement(kingCard, 0, 0, 2);
          cardEl.style.cursor = "default";
          slot.appendChild(cardEl);
        } else {
          const glyph = document.createElement("span");
          glyph.className = "slot-glyph";
          glyph.textContent = "K";
          slot.appendChild(glyph);
        }
      }

      els.foundationsContainer.appendChild(slot);
    }

    // 4. Tableau Columns
    els.tableauContainer.innerHTML = "";
    const tableRect = els.tableauContainer.getBoundingClientRect();
    const stockRect = els.stockSlot.getBoundingClientRect();
    const availH = tableRect.height > 80 ? tableRect.height : window.innerHeight * 0.65;
    const cardH = stockRect.height > 40 ? stockRect.height : 112;

    s.tableau.forEach((colCards, colIdx) => {
      const colEl = document.createElement("div");
      colEl.className = "tableau-col";
      colEl.dataset.zone = "tableau";
      colEl.dataset.col = String(colIdx);

      const offsets = computeTableauOffsets(colCards, availH, cardH);

      colCards.forEach((card, cardIdx) => {
        const cardEl = createCardElement(card, offsets[cardIdx], 0, cardIdx + 1);
        cardEl.dataset.zone = "tableau";
        cardEl.dataset.col = String(colIdx);
        cardEl.dataset.index = String(cardIdx);

        if (card.faceUp) {
          attachCardPointerHandlers(cardEl, { zone: "tableau", col: colIdx, index: cardIdx });
        }
        colEl.appendChild(cardEl);
      });

      els.tableauContainer.appendChild(colEl);
    });

    // Update HUD & Buttons
    els.hudScore.textContent = String(s.score);
    els.hudMoves.textContent = String(s.moves);
    els.hudWins.textContent = String(prefs.wins);
    els.btnUndo.disabled = !engine.canUndo() || Boolean(autoFinishTimer);
    els.btnAutoComplete.classList.toggle("hidden", !engine.canAutoComplete() || Boolean(autoFinishTimer));
  }

  /* --------------------------------------------------------------------------
     Pointer Drag-and-Drop + One-Tap Smart Auto-Move
     -------------------------------------------------------------------------- */
  function attachCardPointerHandlers(cardEl, source) {
    cardEl.addEventListener("pointerdown", (evt) => {
      if (evt.button !== undefined && evt.button !== 0) return;
      if (engine.state.won || autoFinishTimer) return;

      const stack = engine.getDraggableStack(source);
      if (!stack) {
        if (Sound) Sound.playInvalid();
        return;
      }

      evt.stopPropagation();
      clearHintHighlights();

      const rect = cardEl.getBoundingClientRect();
      dragState = {
        active: true,
        movedEnough: false,
        pointerId: evt.pointerId,
        startX: evt.clientX,
        startY: evt.clientY,
        offsetX: evt.clientX - rect.left,
        offsetY: evt.clientY - rect.top,
        source,
        cards: stack,
        hiddenEls: []
      };

      cardEl.setPointerCapture(evt.pointerId);
    });
  }

  function handleGlobalPointerMove(evt) {
    if (!dragState.active || evt.pointerId !== dragState.pointerId) return;

    const dx = evt.clientX - dragState.startX;
    const dy = evt.clientY - dragState.startY;

    if (!dragState.movedEnough) {
      if (Math.hypot(dx, dy) < 6) return;
      dragState.movedEnough = true;
      beginVisualDrag();
    }

    els.dragLayer.style.transform = `translate3d(${evt.clientX - dragState.offsetX}px, ${evt.clientY - dragState.offsetY}px, 0)`;
  }

  function beginVisualDrag() {
    const { source, cards } = dragState;
    const stockRect = els.stockSlot.getBoundingClientRect();
    const stepY = Math.max(18, Math.round(stockRect.height * 0.24));

    // Hide original cards in source container while dragging
    if (source.zone === "waste") {
      const wasteCards = els.wasteSlot.querySelectorAll(".playing-card");
      if (wasteCards.length > 0) {
        const topEl = wasteCards[wasteCards.length - 1];
        topEl.style.visibility = "hidden";
        dragState.hiddenEls.push(topEl);
      }
    } else if (source.zone === "foundation") {
      const slot = els.foundationsContainer.children[source.col];
      const topEl = slot ? slot.querySelector(".playing-card:last-child") : null;
      if (topEl) {
        topEl.style.visibility = "hidden";
        dragState.hiddenEls.push(topEl);
      }
    } else if (source.zone === "tableau") {
      const colEl = els.tableauContainer.children[source.col];
      if (colEl) {
        const colCardEls = colEl.querySelectorAll(".playing-card");
        for (let i = source.index; i < colCardEls.length; i++) {
          colCardEls[i].style.visibility = "hidden";
          dragState.hiddenEls.push(colCardEls[i]);
        }
      }
    }

    // Build floating drag stack
    els.dragLayer.innerHTML = "";
    cards.forEach((card, idx) => {
      const ghost = createCardElement(card, idx * stepY, 0, idx + 1);
      els.dragLayer.appendChild(ghost);
    });
    els.dragLayer.classList.remove("hidden");
  }

  function handleGlobalPointerUp(evt) {
    if (!dragState.active || evt.pointerId !== dragState.pointerId) return;

    const wasDragged = dragState.movedEnough;
    const source = dragState.source;

    // Restore visibility & clean up drag layer
    dragState.hiddenEls.forEach((el) => {
      el.style.visibility = "";
    });
    els.dragLayer.classList.add("hidden");
    els.dragLayer.innerHTML = "";
    dragState.active = false;

    if (!wasDragged) {
      // Treat quick tap/click as Smart Auto-Move
      ensureTimerRunning();
      const res = engine.smartAutoMove(source);
      if (res.moved) {
        playMoveSound(res);
        renderTable();
        checkVictoryTrigger();
      } else if (Sound) {
        Sound.playInvalid();
      }
      return;
    }

    // Find drop target beneath pointer
    const dropTarget = findDropTargetAtPoint(evt.clientX, evt.clientY);
    if (dropTarget) {
      ensureTimerRunning();
      const res = engine.moveCards(source, dropTarget);
      if (res.moved) {
        playMoveSound(res);
        renderTable();
        checkVictoryTrigger();
        return;
      }
    }

    if (Sound) Sound.playInvalid();
    renderTable();
  }

  function findDropTargetAtPoint(clientX, clientY) {
    // Check foundation slots
    const foundSlots = els.foundationsContainer.querySelectorAll(".foundation-slot");
    for (let i = 0; i < foundSlots.length; i++) {
      const r = foundSlots[i].getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return { zone: "foundation", col: i };
      }
    }

    // Check tableau columns (using full column height)
    const cols = els.tableauContainer.querySelectorAll(".tableau-col");
    for (let c = 0; c < cols.length; c++) {
      const r = cols[c].getBoundingClientRect();
      if (clientX >= r.left - 6 && clientX <= r.right + 6 && clientY >= r.top - 10 && clientY <= r.bottom + 20) {
        return { zone: "tableau", col: c };
      }
    }

    return null;
  }

  function playMoveSound(res) {
    if (!Sound) return;
    if (res.kind === "foundation") {
      Sound.playFoundation(res.rank || 1);
    } else {
      Sound.playPlace();
    }
  }

  /* --------------------------------------------------------------------------
     Hint Highlighting & Auto-Finish Cascade
     -------------------------------------------------------------------------- */
  function clearHintHighlights() {
    document.querySelectorAll(".hint-glow").forEach((el) => el.classList.remove("hint-glow"));
  }

  function showHint() {
    clearHintHighlights();
    const hint = engine.findHint();
    if (!hint) {
      if (Sound) Sound.playInvalid();
      return;
    }

    if (Sound) Sound.playDeal();

    if (hint.source.zone === "stock") {
      els.stockSlot.classList.add("hint-glow");
    } else if (hint.source.zone === "waste") {
      const wCards = els.wasteSlot.querySelectorAll(".playing-card");
      if (wCards.length > 0) wCards[wCards.length - 1].classList.add("hint-glow");
    } else if (hint.source.zone === "tableau") {
      const col = els.tableauContainer.children[hint.source.col];
      const cardEl = col ? col.querySelectorAll(".playing-card")[hint.source.index] : null;
      if (cardEl) cardEl.classList.add("hint-glow");
    }

    if (hint.target) {
      if (hint.target.zone === "foundation") {
        const fSlot = els.foundationsContainer.children[hint.target.col];
        if (fSlot) fSlot.classList.add("hint-glow");
      } else if (hint.target.zone === "tableau") {
        const tCol = els.tableauContainer.children[hint.target.col];
        if (tCol) tCol.classList.add("hint-glow");
      }
    }

    setTimeout(clearHintHighlights, 1800);
  }

  function runAutoCompleteCascade() {
    if (autoFinishTimer || !engine.canAutoComplete()) return;
    ensureTimerRunning();

    autoFinishTimer = setInterval(() => {
      const res = engine.stepAutoComplete();
      if (res && res.moved) {
        playMoveSound(res);
        renderTable();
        if (engine.state.won) {
          clearInterval(autoFinishTimer);
          autoFinishTimer = null;
          checkVictoryTrigger();
        }
      } else {
        clearInterval(autoFinishTimer);
        autoFinishTimer = null;
        renderTable();
      }
    }, 95);
  }

  /* --------------------------------------------------------------------------
     Victory Handling & New Deal
     -------------------------------------------------------------------------- */
  function checkVictoryTrigger() {
    if (!engine.state.won) return;

    clearInterval(timerInterval);
    prefs.wins += 1;
    savePrefs();
    renderTable();

    if (Sound) Sound.playVictory();

    const s = engine.state;
    const modeLabel = s.family === "klondike" ? "Klondike Solitaire" : "Spider Solitaire";
    els.victoryTitle.textContent = `${modeLabel} Cleared!`;
    els.victorySummary.textContent = `Completed in ${formatTime(elapsedSeconds)} with ${s.moves} moves.`;
    els.vicScore.textContent = String(s.score);
    els.vicWins.textContent = String(prefs.wins);
    els.victoryModal.classList.remove("hidden");
  }

  function startNewDeal(playSound = true) {
    clearInterval(autoFinishTimer);
    autoFinishTimer = null;
    els.victoryModal.classList.add("hidden");
    clearHintHighlights();
    resetTimer();

    engine.newGame(prefs.mode);
    renderTable();

    if (playSound && Sound) {
      Sound.playMultiDeal(engine.state.family === "spider" ? 10 : 7);
    }
  }

  /* --------------------------------------------------------------------------
     Event Listeners & Initialization
     -------------------------------------------------------------------------- */
  function init() {
    loadPrefs();
    els.gameModeSelect.value = prefs.mode;
    applyDeckTheme(prefs.theme);
    syncMuteButtonUI();

    els.gameModeSelect.addEventListener("change", () => {
      prefs.mode = els.gameModeSelect.value;
      savePrefs();
      startNewDeal(true);
    });

    els.deckThemeSelect.addEventListener("change", () => {
      applyDeckTheme(els.deckThemeSelect.value);
      if (Sound) Sound.playDeal();
    });

    els.btnMuteToggle.addEventListener("click", () => {
      if (!Sound) return;
      const nowMuted = Sound.toggleMute();
      syncMuteButtonUI();
      if (!nowMuted) Sound.playDeal();
    });

    els.stockSlot.addEventListener("click", () => {
      if (engine.state.won || autoFinishTimer) return;
      clearHintHighlights();
      ensureTimerRunning();

      const res = engine.drawFromStock();
      if (res.type === "deal" || res.type === "recycle") {
        if (Sound) Sound.playMultiDeal(res.count || 1);
        renderTable();
        checkVictoryTrigger();
      } else if (res.type === "blocked_empty_col") {
        if (Sound) Sound.playInvalid();
        // Pulse empty tableau columns to remind player all Spider columns must be filled before dealing
        els.tableauContainer.querySelectorAll(".tableau-col").forEach((colEl, idx) => {
          if (engine.state.tableau[idx].length === 0) {
            colEl.classList.add("hint-glow");
          }
        });
        setTimeout(clearHintHighlights, 1400);
      } else if (Sound) {
        Sound.playInvalid();
      }
    });

    els.btnUndo.addEventListener("click", () => {
      if (autoFinishTimer || !engine.undo()) return;
      clearHintHighlights();
      if (Sound) Sound.playDeal();
      renderTable();
    });

    els.btnHint.addEventListener("click", showHint);
    els.btnAutoComplete.addEventListener("click", runAutoCompleteCascade);
    els.btnNewDeal.addEventListener("click", () => startNewDeal(true));
    els.btnPlayAgain.addEventListener("click", () => startNewDeal(true));

    window.addEventListener("pointermove", handleGlobalPointerMove);
    window.addEventListener("pointerup", handleGlobalPointerUp);
    window.addEventListener("resize", () => renderTable());

    window.addEventListener("keydown", (evt) => {
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "z") {
        evt.preventDefault();
        if (!autoFinishTimer && engine.undo()) {
          if (Sound) Sound.playDeal();
          renderTable();
        }
      }
    });

    const btnBack = document.getElementById("btnBack");

    btnBack.addEventListener("click", () => {
      if (document.referrer.startsWith(location.origin)) history.back();
      else location.href = "../";
    });

    window.addEventListener("pointerup", (evt) => {
      if (btnBack.contains(evt.target) || !window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches) return;
      document.documentElement.requestFullscreen?.().catch(() => {});
    }, { once: true });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }

    startNewDeal(false);
  }

  document.addEventListener("DOMContentLoaded", init);
})();

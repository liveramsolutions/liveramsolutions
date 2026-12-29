/* ==========================================================================
   CardVault Solitaire — Klondike & Spider Rule Engine (solitaire-engine.js)
   Handles deck generation, Klondike (Draw 1 & 3), Spider (1, 2, 4 suits),
   move validation, undo snapshots, smart hints, and auto-complete detection.
   ========================================================================== */

(() => {
  "use strict";

  const SUITS = ["spades", "hearts", "clubs", "diamonds"];
  const SUIT_SYMBOLS = {
    spades: "♠",
    hearts: "♥",
    clubs: "♣",
    diamonds: "♦"
  };
  const SUIT_COLORS = {
    spades: "black",
    clubs: "black",
    hearts: "red",
    diamonds: "red"
  };
  const RANK_LABELS = {
    1: "A",
    2: "2",
    3: "3",
    4: "4",
    5: "5",
    6: "6",
    7: "7",
    8: "8",
    9: "9",
    10: "10",
    11: "J",
    12: "Q",
    13: "K"
  };

  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function cloneState(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  class SolitaireEngine {
    constructor() {
      this.mode = "klondike-1";
      this.state = null;
      this.history = [];
    }

    newGame(mode = this.mode) {
      this.mode = mode;
      this.history = [];

      if (mode.startsWith("klondike")) {
        const drawCount = mode === "klondike-3" ? 3 : 1;
        this.state = this.createKlondikeState(drawCount);
      } else {
        const suitCount = mode === "spider-4" ? 4 : mode === "spider-2" ? 2 : 1;
        this.state = this.createSpiderState(suitCount);
      }

      return this.state;
    }

    /* ------------------------------------------------------------------------
       Klondike Setup (52 cards, 7 tableau columns, 4 foundations)
       ------------------------------------------------------------------------ */
    createKlondikeState(drawCount) {
      let idCounter = 1;
      const rawDeck = [];
      for (const suit of SUITS) {
        for (let rank = 1; rank <= 13; rank++) {
          rawDeck.push({
            id: `k_${idCounter++}`,
            suit,
            rank,
            faceUp: false
          });
        }
      }

      const deck = shuffle(rawDeck);
      const tableau = Array.from({ length: 7 }, () => []);

      for (let col = 0; col < 7; col++) {
        for (let row = 0; row <= col; row++) {
          const card = deck.pop();
          card.faceUp = row === col;
          tableau[col].push(card);
        }
      }

      return {
        family: "klondike",
        mode: this.mode,
        drawCount,
        stock: deck,
        waste: [],
        foundations: [[], [], [], []],
        tableau,
        score: 0,
        moves: 0,
        won: false
      };
    }

    /* ------------------------------------------------------------------------
       Spider Setup (104 cards across 10 tableau columns, 8 completed sets)
       ------------------------------------------------------------------------ */
    createSpiderState(suitCount) {
      let idCounter = 1;
      const chosenSuits =
        suitCount === 1
          ? ["spades", "spades", "spades", "spades", "spades", "spades", "spades", "spades"]
          : suitCount === 2
          ? ["spades", "hearts", "spades", "hearts", "spades", "hearts", "spades", "hearts"]
          : ["spades", "hearts", "clubs", "diamonds", "spades", "hearts", "clubs", "diamonds"];

      const rawDeck = [];
      for (const suit of chosenSuits) {
        for (let rank = 1; rank <= 13; rank++) {
          rawDeck.push({
            id: `s_${idCounter++}`,
            suit,
            rank,
            faceUp: false
          });
        }
      }

      const deck = shuffle(rawDeck);
      const tableau = Array.from({ length: 10 }, () => []);

      // First 4 columns get 6 cards, remaining 6 columns get 5 cards (54 dealt)
      for (let col = 0; col < 10; col++) {
        const count = col < 4 ? 6 : 5;
        for (let i = 0; i < count; i++) {
          const card = deck.pop();
          card.faceUp = i === count - 1;
          tableau[col].push(card);
        }
      }

      return {
        family: "spider",
        mode: this.mode,
        suitCount,
        stock: deck, // 50 cards remaining (5 deals of 10)
        waste: [],
        foundations: [], // Stores completed K->A runs (up to 8)
        tableau,
        score: 500,
        moves: 0,
        won: false
      };
    }

    pushHistory() {
      this.history.push(cloneState(this.state));
      if (this.history.length > 150) {
        this.history.shift();
      }
    }

    canUndo() {
      return this.history.length > 0;
    }

    undo() {
      if (!this.canUndo()) return false;
      this.state = this.history.pop();
      return true;
    }

    /* ------------------------------------------------------------------------
       Stock Pile Actions
       ------------------------------------------------------------------------ */
    drawFromStock() {
      const s = this.state;
      if (s.won) return { type: "none" };

      if (s.family === "klondike") {
        if (s.stock.length === 0) {
          if (s.waste.length === 0) return { type: "invalid" };
          this.pushHistory();
          while (s.waste.length > 0) {
            const c = s.waste.pop();
            c.faceUp = false;
            s.stock.push(c);
          }
          s.moves += 1;
          s.score = Math.max(0, s.score - (s.drawCount === 1 ? 20 : 0));
          return { type: "recycle", count: s.stock.length };
        }

        this.pushHistory();
        const toDraw = Math.min(s.drawCount, s.stock.length);
        for (let i = 0; i < toDraw; i++) {
          const card = s.stock.pop();
          card.faceUp = true;
          s.waste.push(card);
        }
        s.moves += 1;
        return { type: "deal", count: toDraw };
      }

      // Spider: deals 1 card to each of the 10 tableau columns (requires no empty columns)
      if (s.family === "spider") {
        if (s.stock.length === 0) return { type: "invalid" };
        const hasEmptyCol = s.tableau.some((col) => col.length === 0);
        if (hasEmptyCol) {
          return { type: "blocked_empty_col" };
        }

        this.pushHistory();
        const dealCount = Math.min(10, s.stock.length);
        for (let col = 0; col < dealCount; col++) {
          const card = s.stock.pop();
          card.faceUp = true;
          s.tableau[col].push(card);
          this.checkSpiderCompletedSuit(col);
        }
        s.moves += 1;
        s.score = Math.max(0, s.score - 1);
        this.checkWinCondition();
        return { type: "deal", count: dealCount };
      }

      return { type: "none" };
    }

    /* ------------------------------------------------------------------------
       Card Selection & Stack Drag Validation
       ------------------------------------------------------------------------ */
    getDraggableStack(source) {
      const s = this.state;
      if (source.zone === "waste") {
        if (s.waste.length === 0) return null;
        return [s.waste[s.waste.length - 1]];
      }

      if (source.zone === "foundation") {
        if (s.family !== "klondike") return null;
        const pile = s.foundations[source.col];
        if (!pile || pile.length === 0) return null;
        return [pile[pile.length - 1]];
      }

      if (source.zone === "tableau") {
        const col = s.tableau[source.col];
        if (!col || source.index < 0 || source.index >= col.length) return null;
        const slice = col.slice(source.index);
        if (!slice[0].faceUp) return null;

        if (s.family === "klondike") {
          return slice;
        }

        // Spider: can only drag descending sequences of the SAME suit
        for (let i = 0; i < slice.length - 1; i++) {
          if (slice[i].suit !== slice[i + 1].suit || slice[i].rank !== slice[i + 1].rank + 1) {
            return null;
          }
        }
        return slice;
      }

      return null;
    }

    canDropOnFoundation(cards, foundIdx) {
      const s = this.state;
      if (s.family !== "klondike" || !cards || cards.length !== 1) return false;
      const card = cards[0];
      const pile = s.foundations[foundIdx];
      if (!pile) return false;

      if (pile.length === 0) {
        return card.rank === 1;
      }
      const top = pile[pile.length - 1];
      return top.suit === card.suit && card.rank === top.rank + 1;
    }

    canDropOnTableau(cards, targetColIdx) {
      const s = this.state;
      if (!cards || cards.length === 0) return false;
      const targetCol = s.tableau[targetColIdx];
      if (!targetCol) return false;

      const lead = cards[0];

      if (s.family === "klondike") {
        if (targetCol.length === 0) {
          return lead.rank === 13; // Kings only on empty Klondike columns
        }
        const top = targetCol[targetCol.length - 1];
        if (!top.faceUp) return false;
        const diffColor = SUIT_COLORS[top.suit] !== SUIT_COLORS[lead.suit];
        return diffColor && lead.rank === top.rank - 1;
      }

      // Spider: any card/run can fill an empty column; otherwise descending rank regardless of suit
      if (targetCol.length === 0) {
        return true;
      }
      const top = targetCol[targetCol.length - 1];
      return top.faceUp && lead.rank === top.rank - 1;
    }

    /* ------------------------------------------------------------------------
       Execute Move
       ------------------------------------------------------------------------ */
    moveCards(source, target) {
      const s = this.state;
      if (s.won) return { moved: false };
      if (source.zone === target.zone && source.col === target.col) return { moved: false };

      const stack = this.getDraggableStack(source);
      if (!stack) return { moved: false };

      if (target.zone === "foundation") {
        if (!this.canDropOnFoundation(stack, target.col)) return { moved: false };
        this.pushHistory();
        this.removeSourceCards(source);
        s.foundations[target.col].push(stack[0]);
        const flipped = this.revealTopTableauCard(source);
        s.moves += 1;
        s.score += 10 + (flipped ? 5 : 0);
        this.checkWinCondition();
        return { moved: true, kind: "foundation", rank: stack[0].rank };
      }

      if (target.zone === "tableau") {
        if (!this.canDropOnTableau(stack, target.col)) return { moved: false };
        this.pushHistory();
        this.removeSourceCards(source);
        s.tableau[target.col].push(...stack);
        const flipped = this.revealTopTableauCard(source);
        s.moves += 1;

        if (s.family === "klondike") {
          if (source.zone === "waste") s.score += 5;
          if (source.zone === "foundation") s.score = Math.max(0, s.score - 15);
          if (flipped) s.score += 5;
        } else {
          s.score = Math.max(0, s.score - 1 + (flipped ? 10 : 0));
          const completedSuit = this.checkSpiderCompletedSuit(target.col);
          this.checkWinCondition();
          if (completedSuit) {
            return { moved: true, kind: "foundation", rank: 13 };
          }
        }

        this.checkWinCondition();
        return { moved: true, kind: "place" };
      }

      return { moved: false };
    }

    removeSourceCards(source) {
      const s = this.state;
      if (source.zone === "waste") {
        s.waste.pop();
      } else if (source.zone === "foundation") {
        s.foundations[source.col].pop();
      } else if (source.zone === "tableau") {
        s.tableau[source.col].splice(source.index);
      }
    }

    revealTopTableauCard(source) {
      if (source.zone !== "tableau") return false;
      const col = this.state.tableau[source.col];
      if (col && col.length > 0 && !col[col.length - 1].faceUp) {
        col[col.length - 1].faceUp = true;
        return true;
      }
      return false;
    }

    /* Spider: Remove complete K -> A same-suit run onto completed foundations */
    checkSpiderCompletedSuit(colIdx) {
      const s = this.state;
      if (s.family !== "spider") return false;
      const col = s.tableau[colIdx];
      if (col.length < 13) return false;

      const tail = col.slice(col.length - 13);
      const suit = tail[0].suit;
      for (let i = 0; i < 13; i++) {
        if (!tail[i].faceUp || tail[i].suit !== suit || tail[i].rank !== 13 - i) {
          return false;
        }
      }

      const completedRun = col.splice(col.length - 13, 13);
      s.foundations.push(completedRun);
      s.score += 100;
      if (col.length > 0 && !col[col.length - 1].faceUp) {
        col[col.length - 1].faceUp = true;
        s.score += 10;
      }
      return true;
    }

    /* ------------------------------------------------------------------------
       Smart One-Tap Move (Auto-routes tapped card to best destination)
       ------------------------------------------------------------------------ */
    smartAutoMove(source) {
      const stack = this.getDraggableStack(source);
      if (!stack) return { moved: false };

      const s = this.state;

      // 1. Try Foundation first (for single cards in Klondike)
      if (s.family === "klondike" && stack.length === 1) {
        for (let f = 0; f < 4; f++) {
          if (this.canDropOnFoundation(stack, f)) {
            return this.moveCards(source, { zone: "foundation", col: f });
          }
        }
      }

      // 2. Prefer non-empty matching tableau columns (especially same-suit in Spider)
      let bestCol = -1;
      let bestPriority = -1;

      for (let c = 0; c < s.tableau.length; c++) {
        if (source.zone === "tableau" && source.col === c) continue;
        if (!this.canDropOnTableau(stack, c)) continue;

        const targetCol = s.tableau[c];
        let priority = 1;
        if (targetCol.length > 0) {
          priority = 2;
          if (s.family === "spider" && targetCol[targetCol.length - 1].suit === stack[0].suit) {
            priority = 3; // Same-suit build is top priority in Spider
          }
        } else if (source.zone === "tableau" && source.index === 0) {
          // Avoid pointless King/stack shuffle from one empty column to another
          continue;
        }

        if (priority > bestPriority) {
          bestPriority = priority;
          bestCol = c;
        }
      }

      if (bestCol !== -1) {
        return this.moveCards(source, { zone: "tableau", col: bestCol });
      }

      return { moved: false };
    }

    /* ------------------------------------------------------------------------
       Smart Hint Finder
       ------------------------------------------------------------------------ */
    findHint() {
      const s = this.state;
      if (s.won) return null;

      // 1. Klondike: waste or tableau top to foundation
      if (s.family === "klondike") {
        if (s.waste.length > 0) {
          const wStack = [s.waste[s.waste.length - 1]];
          for (let f = 0; f < 4; f++) {
            if (this.canDropOnFoundation(wStack, f)) {
              return { source: { zone: "waste", col: 0 }, target: { zone: "foundation", col: f } };
            }
          }
        }
        for (let c = 0; c < 7; c++) {
          const col = s.tableau[c];
          if (col.length > 0) {
            const topStack = [col[col.length - 1]];
            for (let f = 0; f < 4; f++) {
              if (this.canDropOnFoundation(topStack, f)) {
                return {
                  source: { zone: "tableau", col: c, index: col.length - 1 },
                  target: { zone: "foundation", col: f }
                };
              }
            }
          }
        }
      }

      // 2. Tableau-to-tableau moves that uncover a face-down card or build same-suit
      for (let c = 0; c < s.tableau.length; c++) {
        const col = s.tableau[c];
        for (let idx = 0; idx < col.length; idx++) {
          if (!col[idx].faceUp) continue;
          // In Spider, only suggest moving the head of a same-suit run
          if (
            s.family === "spider" &&
            idx > 0 &&
            col[idx - 1].faceUp &&
            col[idx - 1].suit === col[idx].suit &&
            col[idx - 1].rank === col[idx].rank + 1
          ) {
            continue;
          }

          const stack = this.getDraggableStack({ zone: "tableau", col: c, index: idx });
          if (!stack) continue;

          for (let tc = 0; tc < s.tableau.length; tc++) {
            if (tc === c) continue;
            if (!this.canDropOnTableau(stack, tc)) continue;
            if (s.tableau[tc].length === 0 && idx === 0) continue;
            return {
              source: { zone: "tableau", col: c, index: idx },
              target: { zone: "tableau", col: tc }
            };
          }
        }
      }

      // 3. Klondike: waste to tableau
      if (s.family === "klondike" && s.waste.length > 0) {
        const wStack = [s.waste[s.waste.length - 1]];
        for (let tc = 0; tc < 7; tc++) {
          if (this.canDropOnTableau(wStack, tc)) {
            return { source: { zone: "waste", col: 0 }, target: { zone: "tableau", col: tc } };
          }
        }
      }

      // 4. Stock deal
      if (s.stock.length > 0 || (s.family === "klondike" && s.waste.length > 0)) {
        return { source: { zone: "stock", col: 0 }, target: null };
      }

      return null;
    }

    /* ------------------------------------------------------------------------
       Auto-Complete Eligibility & Victory Check
       ------------------------------------------------------------------------ */
    canAutoComplete() {
      const s = this.state;
      if (s.won || s.family !== "klondike") return false;
      if (s.stock.length > 0 || s.waste.length > 0) return false;
      return s.tableau.every((col) => col.every((card) => card.faceUp));
    }

    stepAutoComplete() {
      const s = this.state;
      if (!this.canAutoComplete()) return false;

      // Find lowest rank available on top of tableau columns that fits a foundation
      let bestCol = -1;
      let bestFound = -1;
      let lowestRank = 99;

      for (let c = 0; c < 7; c++) {
        const col = s.tableau[c];
        if (col.length === 0) continue;
        const top = col[col.length - 1];
        for (let f = 0; f < 4; f++) {
          if (this.canDropOnFoundation([top], f) && top.rank < lowestRank) {
            lowestRank = top.rank;
            bestCol = c;
            bestFound = f;
          }
        }
      }

      if (bestCol !== -1) {
        const res = this.moveCards(
          { zone: "tableau", col: bestCol, index: s.tableau[bestCol].length - 1 },
          { zone: "foundation", col: bestFound }
        );
        return res;
      }
      return false;
    }

    checkWinCondition() {
      const s = this.state;
      if (s.family === "klondike") {
        const total = s.foundations.reduce((acc, pile) => acc + pile.length, 0);
        if (total === 52) {
          s.won = true;
        }
      } else if (s.family === "spider") {
        if (s.foundations.length === 8) {
          s.won = true;
        }
      }
      return s.won;
    }
  }

  window.CardVaultEngine = {
    SolitaireEngine,
    SUIT_SYMBOLS,
    SUIT_COLORS,
    RANK_LABELS
  };
})();

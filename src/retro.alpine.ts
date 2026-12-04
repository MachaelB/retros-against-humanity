import { BUILT_IN_DECKS, Card, Deck, DeckId, parseCustomCards, unlockDecks, unlockWithRemembered } from "./cards";

type Entry = { card: Card; answer: string; action: string; owner: string };

const KEYS = {
  entries: "rah.entries",
  custom: "rah.customCards",
  present: "rah.present",
};

// localStorage can be unavailable (private mode, embedded views): never let it break the app.
function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

function todayDutch(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

function beep(): void {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  } catch {
    /* no audio, no problem */
  }
}

export default () => {
  let timerHandle: number | undefined;

  return {
    // deck state
    currentCard: null as Card | null,
    deckId: "programma" as DeckId,
    deck: new Deck([]),
    expanded: true,
    rolling: false,

    // timer state
    timerLabel: "",
    timerLeft: 0,
    timerRunning: false,
    timerDone: false,

    // action capture
    answer: "",
    action: "",
    owner: "",
    entries: load<Entry[]>(KEYS.entries, []),
    confirmClear: false,
    toast: "",

    // custom cards + presentation
    customText: load<string>(KEYS.custom, ""),
    showCustom: false,
    present: load<boolean>(KEYS.present, false),

    // encryption
    locked: true,
    unlockVersion: 0, // bumped after decrypting, so Alpine re-renders the deck picker
    password: "",
    passwordError: false,
    unlocking: false,

    async init() {
      document.body.classList.toggle("present", this.present);
      const opened = await unlockWithRemembered();
      if (opened > 0) this.afterUnlock();
    },

    async unlock() {
      if (!this.password) return;
      this.unlocking = true;
      const opened = await unlockDecks([this.password]);
      this.unlocking = false;
      if (opened === 0) {
        this.passwordError = true;
        return;
      }
      this.password = "";
      this.afterUnlock();
    },

    useCustomOnly() {
      this.locked = false;
      this.showCustom = true;
      if (this.customCards().length) this.selectDeck("custom", true);
    },

    afterUnlock() {
      this.unlockVersion++;
      this.locked = false;
      this.passwordError = false;
      const param = new URLSearchParams(window.location.search).get("deck");
      const options = this.deckOptions();
      const valid = options.some((d) => d.id === param);
      this.deckId = valid ? (param as DeckId) : (options[0]?.id ?? "programma");
      this.deck = new Deck(this.cardsFor(this.deckId));
    },

    // ---- decks ----
    customCards(): Card[] {
      return parseCustomCards(this.customText);
    },

    deckOptions() {
      void this.unlockVersion;
      const options: { id: DeckId; label: string }[] = BUILT_IN_DECKS.filter((d) => d.cards.length).map(({ id, label }) => ({ id, label }));
      const n = this.customCards().length;
      if (n > 0) options.push({ id: "custom", label: `Custom (${n})` });
      return options;
    },

    cardsFor(id: DeckId): Card[] {
      if (id === "custom") return this.customCards();
      const deck = BUILT_IN_DECKS.find((d) => d.id === id && d.cards.length) ?? BUILT_IN_DECKS.find((d) => d.cards.length);
      return deck ? [...deck.cards] : this.customCards();
    },

    selectDeck(id: DeckId, force = false) {
      if (id === this.deckId && !force) return;
      this.deckId = id;
      this.deck = new Deck(this.cardsFor(id));
      this.currentCard = null;
      this.clearFields();
      this.stopTimer();
      const url = new URL(window.location.href);
      url.searchParams.set("deck", id);
      window.history.replaceState(null, "", url);
    },

    saveCustom() {
      save(KEYS.custom, this.customText);
      this.showCustom = false;
      const n = this.customCards().length;
      if (n > 0) {
        this.selectDeck("custom", true);
        this.flash(`${n} custom cards ready`);
      } else if (this.deckId === "custom") {
        this.selectDeck("programma");
      }
    },

    // ---- drawing ----
    animateDie() {
      this.rolling = true;
      setTimeout(() => (this.rolling = false), 700);
    },

    showCard(next: () => void) {
      this.expanded = false;
      setTimeout(() => {
        next();
        this.expanded = true;
      }, 400);
    },

    pickRandomCard() {
      if (this.rolling || this.deck.numRemaining() === 0) return;
      this.commitEntry();
      this.animateDie();
      this.stopTimer();
      this.showCard(() => {
        this.clearFields();
        this.currentCard = this.deck.pickRandom();
      });
    },

    canSkip(): boolean {
      return !!this.currentCard && this.deck.numRemaining() > 0 && !this.rolling;
    },

    skipCard() {
      if (!this.canSkip()) return;
      const skipped = this.currentCard as Card;
      this.removeEntry(skipped);
      this.animateDie();
      this.stopTimer();
      this.showCard(() => {
        this.clearFields();
        this.currentCard = this.deck.pickRandom();
        this.deck.putBack(skipped);
      });
    },

    reset() {
      this.stopTimer();
      this.showCard(() => {
        this.deck = new Deck(this.cardsFor(this.deckId));
        this.currentCard = null;
        this.clearFields();
      });
    },

    numRemainingCards(): number {
      return this.deck.numRemaining();
    },

    isEndOfDeck(): boolean {
      return this.numRemainingCards() == 0 && !this.currentCard;
    },

    // ---- timer ----
    startTimer(label: string, seconds: number) {
      this.stopTimer();
      this.timerLabel = label;
      this.timerLeft = seconds;
      this.timerRunning = true;
      this.timerDone = false;
      timerHandle = window.setInterval(() => {
        this.timerLeft -= 1;
        if (this.timerLeft <= 0) {
          this.timerLeft = 0;
          this.stopTimer();
          this.timerDone = true;
          beep();
        }
      }, 1000);
    },

    toggleTimer(label: string, seconds: number) {
      if (this.timerRunning && this.timerLabel === label) {
        this.stopTimer();
        this.timerLabel = "";
      } else {
        this.startTimer(label, seconds);
      }
    },

    stopTimer() {
      if (timerHandle !== undefined) window.clearInterval(timerHandle);
      timerHandle = undefined;
      this.timerRunning = false;
      this.timerDone = false;
    },

    timerText(): string {
      const m = Math.floor(this.timerLeft / 60);
      const s = String(this.timerLeft % 60).padStart(2, "0");
      return `${m}:${s}`;
    },

    // ---- action capture ----
    clearFields() {
      this.answer = "";
      this.action = "";
      this.owner = "";
    },

    commitEntry() {
      if (!this.currentCard) return;
      const card = this.currentCard;
      const filled = [this.answer, this.action, this.owner].some((v) => v.trim() !== "");
      this.entries = this.entries.filter((e) => e.card !== card);
      if (filled) {
        this.entries.push({ card, answer: this.answer.trim(), action: this.action.trim(), owner: this.owner.trim() });
      }
      save(KEYS.entries, this.entries);
    },

    removeEntry(card: Card) {
      this.entries = this.entries.filter((e) => e.card !== card);
      save(KEYS.entries, this.entries);
    },

    numActions(): number {
      return this.entries.filter((e) => e.action !== "").length;
    },

    markdown(): string {
      const deckLabel = this.deckOptions().find((d) => d.id === this.deckId)?.label ?? "";
      const lines = [`# Retro actions (${deckLabel}), ${todayDutch()}`, ""];
      for (const e of this.entries) {
        lines.push(`## ${e.card}`);
        if (e.answer) lines.push(`- Winning answer: ${e.answer}`);
        if (e.action) lines.push(`- Action: ${e.action}${e.owner ? ` (owner: ${e.owner})` : ""}`);
        else if (e.owner) lines.push(`- Owner: ${e.owner}`);
        lines.push("");
      }
      return lines.join("\n");
    },

    async copyActions() {
      this.commitEntry();
      if (this.entries.length === 0) return this.flash("Nothing captured yet");
      try {
        await navigator.clipboard.writeText(this.markdown());
        this.flash("Copied as Markdown");
      } catch {
        this.downloadActions();
      }
    },

    downloadActions() {
      this.commitEntry();
      if (this.entries.length === 0) return this.flash("Nothing captured yet");
      const blob = new Blob([this.markdown()], { type: "text/markdown" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `retro-actions-${todayDutch()}.md`;
      a.click();
      URL.revokeObjectURL(a.href);
      this.flash("Downloaded");
    },

    clearActions() {
      if (!this.confirmClear) {
        this.confirmClear = true;
        setTimeout(() => (this.confirmClear = false), 3000);
        return;
      }
      this.confirmClear = false;
      this.entries = [];
      this.clearFields();
      save(KEYS.entries, this.entries);
      this.flash("Cleared");
    },

    flash(message: string) {
      this.toast = message;
      setTimeout(() => {
        if (this.toast === message) this.toast = "";
      }, 2000);
    },

    // ---- presentation + keyboard ----
    togglePresent() {
      this.present = !this.present;
      document.body.classList.toggle("present", this.present);
      save(KEYS.present, this.present);
    },

    onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case " ":
        case "ArrowRight":
          e.preventDefault();
          if (this.isEndOfDeck()) this.reset();
          else this.pickRandomCard();
          break;
        case "s":
          this.skipCard();
          break;
        case "p":
          this.togglePresent();
          break;
        case "1":
          this.toggleTimer("write", 120);
          break;
        case "2":
          this.toggleTimer("discuss", 300);
          break;
      }
    },
  };
};

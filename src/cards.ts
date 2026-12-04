import programmaEnc from "./decks/programma.enc.json";
import gcpEnc from "./decks/gcp.enc.json";
import gcpgEnc from "./decks/gcpg.enc.json";
import { decryptJson, Envelope, rememberedPasswords, rememberPassword } from "./crypt";

export type Card = string;

export class Deck {
  private cards: Card[];

  constructor(cards: Card[]) {
    this.cards = cards;
  }

  numRemaining(): number {
    return this.cards.length;
  }

  pickRandom(): Card {
    const randomIndex = Math.floor(Math.random() * this.cards.length);
    return this.cards.splice(randomIndex, 1)[0];
  }

  putBack(card: Card): void {
    this.cards.push(card);
  }
}

export type DeckId = "programma" | "gcp" | "airgapped" | "custom";

// Decks are stored encrypted in the repo (see README). `cards` stays empty until unlocked.
export const BUILT_IN_DECKS: { id: DeckId; label: string; env: Envelope; cards: Card[] }[] = [
  { id: "programma", label: "Cloud Programma", env: programmaEnc as Envelope, cards: [] },
  { id: "gcp", label: "GCP", env: gcpEnc as Envelope, cards: [] },
  { id: "airgapped", label: "GCP-G", env: gcpgEnc as Envelope, cards: [] },
];

/** Decrypts every deck that opens with one of the given passwords. Returns how many opened. */
export async function unlockDecks(passwords: string[]): Promise<number> {
  let opened = 0;
  for (const deck of BUILT_IN_DECKS) {
    if (deck.cards.length) {
      opened++;
      continue;
    }
    for (const pw of passwords) {
      try {
        deck.cards = await decryptJson<Card[]>(deck.env, pw);
        rememberPassword(pw);
        opened++;
        break;
      } catch {
        /* try next password */
      }
    }
  }
  return opened;
}

export async function unlockWithRemembered(): Promise<number> {
  return unlockDecks(rememberedPasswords());
}

export function parseCustomCards(text: string): Card[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => (line.includes("_____") ? line : `${line} _____.`));
}

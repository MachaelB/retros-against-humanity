import programma from "./decks/programma.json";
import gcp from "./decks/gcp.json";
import gcpg from "./decks/gcpg.json";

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

export const BUILT_IN_DECKS: { id: DeckId; label: string; cards: Card[] }[] = [
  { id: "programma", label: "Cloud Programma", cards: programma },
  { id: "gcp", label: "GCP", cards: gcp },
  { id: "airgapped", label: "GCP-G", cards: gcpg },
];

export function parseCustomCards(text: string): Card[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => (line.includes("_____") ? line : `${line} _____.`));
}

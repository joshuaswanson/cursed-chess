import type { ThemeId } from "../theme/themes";

const BEATEN_KEY = "cursed-chess-beaten";
const STORY_KEY = "cursed-chess-story";

/** What can be beaten: each mode, by its theme, and Story Mode itself */
type Beatable = ThemeId | "story";

/** Where a story left off: the mode it had reached, and the score so far */
export interface StorySave {
  mode: ThemeId;
  scoreWhite: number;
  scoreBlack: number;
}

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export const beaten = (): Beatable[] => read<Beatable[]>(BEATEN_KEY, []);

export function markBeaten(what: Beatable): void {
  localStorage.setItem(
    BEATEN_KEY,
    JSON.stringify([...new Set([...beaten(), what])]),
  );
}

export const savedStory = (): StorySave | null =>
  read<StorySave | null>(STORY_KEY, null);

export function saveStory(save: StorySave): void {
  localStorage.setItem(STORY_KEY, JSON.stringify(save));
}

export function forgetStory(): void {
  localStorage.removeItem(STORY_KEY);
}

/**
 * A game prompt typed before the project form is reached (landing page prompt
 * bar, dashboard quick start) survives sign-up and sign-in redirects through
 * sessionStorage. It is plain text only and is cleared once a project is created.
 */
const KEY = "ras_prompt_draft";
export const PROMPT_MAX_LENGTH = 2000;

function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function normalizePrompt(value: unknown): string {
  return typeof value === "string"
    ? value.trim().slice(0, PROMPT_MAX_LENGTH)
    : "";
}

export function readPromptDraft(): string {
  return normalizePrompt(storage()?.getItem(KEY));
}

export function savePromptDraft(value: string): void {
  const prompt = normalizePrompt(value);
  const store = storage();
  if (!store) return;
  if (prompt) store.setItem(KEY, prompt);
  else store.removeItem(KEY);
}

export function clearPromptDraft(): void {
  storage()?.removeItem(KEY);
}

import assert from "node:assert/strict";
import test from "node:test";
import {
  PROMPT_MAX_LENGTH,
  clearPromptDraft,
  normalizePrompt,
  readPromptDraft,
  savePromptDraft,
} from "../src/lib/promptDraft.ts";

test("normalizePrompt trims, caps length and rejects non-strings", () => {
  assert.equal(normalizePrompt("  hello  "), "hello");
  assert.equal(
    normalizePrompt("x".repeat(PROMPT_MAX_LENGTH + 50)).length,
    PROMPT_MAX_LENGTH,
  );
  for (const value of [undefined, null, 42, {}, ["a"], true]) {
    assert.equal(normalizePrompt(value), "");
  }
});

test("draft helpers are inert without a browser storage", () => {
  assert.equal(readPromptDraft(), "");
  assert.doesNotThrow(() => savePromptDraft("a prompt"));
  assert.doesNotThrow(() => clearPromptDraft());
  assert.equal(readPromptDraft(), "");
});

test("draft round-trips through sessionStorage and clears", () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
  (globalThis as { window?: unknown }).window = { sessionStorage: storage };
  try {
    savePromptDraft("  Obby with 30 stages  ");
    assert.equal(readPromptDraft(), "Obby with 30 stages");
    savePromptDraft("   ");
    assert.equal(readPromptDraft(), "");
    savePromptDraft("again");
    clearPromptDraft();
    assert.equal(readPromptDraft(), "");
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
});

import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PROMPT_MAX_LENGTH, normalizePrompt } from "@/lib/promptDraft";

export const EXAMPLE_PROMPTS = [
  "Mining simulator with pets and rebirths",
  "Obby with 30 themed stages and checkpoints",
  "Tycoon where players build a pizza empire",
  "Fantasy RPG with quests and a boss dungeon",
] as const;

export function PromptStarter({
  initialValue = "",
  submitLabel,
  onSubmit,
  compact = false,
}: {
  initialValue?: string;
  submitLabel: string;
  onSubmit: (prompt: string) => void;
  compact?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  const prompt = normalizePrompt(value);

  const submit = () => {
    if (prompt) onSubmit(prompt);
  };

  return (
    <div className="text-left">
      <div className="rounded-2xl border border-border/60 bg-card/60 p-3 shadow-elegant">
        <label htmlFor="prompt-starter" className="sr-only">
          Describe the game you want to build
        </label>
        <Textarea
          id="prompt-starter"
          rows={compact ? 2 : 3}
          maxLength={PROMPT_MAX_LENGTH}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Describe your game, e.g. Mining simulator with pets and rebirths…"
          className="resize-none border-0 bg-transparent text-base shadow-none focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-3 pt-2">
          <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
            <Sparkles className="h-3.5 w-3.5" /> Ctrl/⌘ + Enter to continue
          </span>
          <Button
            type="button"
            disabled={!prompt}
            onClick={submit}
            className="ml-auto bg-gradient-primary text-primary-foreground shadow-glow"
          >
            {submitLabel} <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLE_PROMPTS.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setValue(example)}
            className="rounded-full border border-border/60 px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-card/70 hover:text-foreground"
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}

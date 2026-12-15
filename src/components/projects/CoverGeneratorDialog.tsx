import { useMemo, useState } from "react";
import { Sparkles, RefreshCw, Download } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Project } from "@/types";
import {
  COVER_TITLE_MAX_LENGTH,
  COVER_URL_MAX_LENGTH,
  buildCoverSvg,
  toCoverDataUrl,
  type CoverVariant,
} from "@/components/projects/coverSvg";
import { useProjects } from "@/contexts/ProjectsContext";
import { toast } from "sonner";

interface Props {
  project: Project;
  trigger?: React.ReactNode;
}

interface StylePreset {
  id: string;
  label: string;
  hue: number;
  hue2: number;
  shape: CoverVariant["shape"];
}

const STYLE_PRESETS: StylePreset[] = [
  { id: "crystal", label: "Crystal Cavern", hue: 200, hue2: 285, shape: "hex" },
  { id: "neon", label: "Neon Cyber", hue: 330, hue2: 195, shape: "orbit" },
  {
    id: "lowpoly",
    label: "Low-Poly Island",
    hue: 145,
    hue2: 85,
    shape: "shard",
  },
  { id: "minimal", label: "Minimal Dark", hue: 265, hue2: 250, shape: "spark" },
];

const TAGLINES = [
  "An AI-crafted Roblox experience",
  "Play. Build. Rebirth.",
  "Enter a new world",
  "Powered by Roblox AI Studio",
  "The adventure begins",
];

function randomVariant(seed: number): CoverVariant {
  const shapes: CoverVariant["shape"][] = ["hex", "orbit", "shard", "spark"];
  return {
    hue: (seed * 47) % 360,
    hue2: (seed * 47 + 60 + (seed % 80)) % 360,
    shape: shapes[seed % shapes.length],
    tagline: TAGLINES[seed % TAGLINES.length],
  };
}

export function CoverGeneratorDialog({ project, trigger }: Props) {
  const { updateProject } = useProjects();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(project.name);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1000));
  const [saving, setSaving] = useState(false);
  const [presetId, setPresetId] = useState<string>();

  const svg = useMemo(() => {
    const base = randomVariant(seed);
    const preset = STYLE_PRESETS.find((p) => p.id === presetId);
    const variant = preset
      ? { ...base, hue: preset.hue, hue2: preset.hue2, shape: preset.shape }
      : base;
    return buildCoverSvg(name || project.name, variant);
  }, [name, seed, presetId, project.name]);

  const handleSave = async () => {
    const dataUrl = toCoverDataUrl(svg);
    if (dataUrl.length > COVER_URL_MAX_LENGTH) {
      toast.error("Cover is too large to save. Shorten the title.");
      return;
    }
    setSaving(true);
    try {
      await updateProject(project.id, { coverUrl: dataUrl, name });
      toast.success("Cover saved to project.");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Cover save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="bg-gradient-primary text-primary-foreground shadow-glow">
            <Sparkles className="mr-1.5 h-4 w-4" /> Generate cover
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Generate intro cover</DialogTitle>
          <DialogDescription>
            AI-styled logo &amp; title for your game. Regenerate until it feels
            right, then save.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div
            className="aspect-video w-full overflow-hidden rounded-xl border border-border/60 bg-black/40 [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="space-y-1.5">
            <Label id="cover-style-label">Style</Label>
            <div
              role="radiogroup"
              aria-labelledby="cover-style-label"
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={presetId === preset.id}
                  onClick={() =>
                    setPresetId(presetId === preset.id ? undefined : preset.id)
                  }
                  className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                    presetId === preset.id
                      ? "border-primary/60 bg-primary/10 text-primary"
                      : "border-border/60 text-muted-foreground hover:bg-card/70"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cover-title">Game title</Label>
            <Input
              id="cover-title"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={COVER_TITLE_MAX_LENGTH}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="outline"
            onClick={() => setSeed(Math.floor(Math.random() * 10000))}
          >
            <RefreshCw className="mr-1.5 h-4 w-4" /> Regenerate
          </Button>
          <Button
            disabled={saving}
            onClick={() => void handleSave()}
            className="bg-gradient-primary text-primary-foreground"
          >
            <Download className="mr-1.5 h-4 w-4" /> Save cover
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

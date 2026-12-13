import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GENRES, TARGET_AUDIENCES } from "@/constants";
import {
  buildConceptPatch,
  applyDesignPatch,
  buildMapPatch,
  conceptFormFromProject,
  mapFormFromProject,
  reconcileForm,
  summarizeBrief,
  validateConceptForm,
  validateMapForm,
  type FormErrors,
  type GameConceptForm,
  type MapEnvironmentForm,
} from "@/services/projectDesignForm";
import {
  createDesignSaveQueue,
  type DesignSaveQueue,
} from "@/services/designSaveQueue";
import type { GameGenre, Project } from "@/types";
import {
  GAME_CREATION_WINDOWS,
  type GameCreationWindow,
} from "@/components/workspace/gameCreationWindow";

/** What a window exposes so the page can save it before generating. */
export interface WindowController {
  isDirty: () => boolean;
  save: () => Promise<boolean>;
}

/** Combined state of both windows, reported to the page. */
export interface DesignDraft {
  dirty: boolean;
  /** Saves every window with changes; false when any save or validation fails. */
  saveAll: () => Promise<boolean>;
}

type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved" }
  | { status: "error"; message: string };

/**
 * Two separate input windows over the existing project record. Both stay
 * mounted so unsaved input survives switching windows; saving only persists
 * the configuration (PUT /projects/:id) and never starts generation.
 */
export function GameCreationWindows({
  project,
  activeWindow,
  onWindowChange,
  onSave,
  onDraftChange,
}: {
  project: Project;
  activeWindow: GameCreationWindow;
  onWindowChange: (next: GameCreationWindow) => void;
  onSave: (patch: Partial<Project>) => Promise<void>;
  onDraftChange?: (draft: DesignDraft) => void;
}) {
  const controllers = useRef<Record<string, WindowController | null>>({
    concept: null,
    map: null,
  });
  const [dirtyFlags, setDirtyFlags] = useState({ concept: false, map: false });
  const registerConcept = useCallback((c: WindowController | null) => {
    controllers.current.concept = c;
  }, []);
  const registerMap = useCallback((c: WindowController | null) => {
    controllers.current.map = c;
  }, []);
  const setConceptDirty = useCallback(
    (dirty: boolean) =>
      setDirtyFlags((p) =>
        p.concept === dirty ? p : { ...p, concept: dirty },
      ),
    [],
  );
  const setMapDirty = useCallback(
    (dirty: boolean) =>
      setDirtyFlags((p) => (p.map === dirty ? p : { ...p, map: dirty })),
    [],
  );
  const showWindow = useRef(onWindowChange);
  showWindow.current = onWindowChange;
  const saveAll = useCallback(async () => {
    for (const { id } of GAME_CREATION_WINDOWS) {
      const controller = controllers.current[id];
      if (!controller?.isDirty()) continue;
      if (!(await controller.save())) {
        // Bring the window that failed (validation or save) into view.
        showWindow.current(id);
        return false;
      }
    }
    return true;
  }, []);
  const dirty = dirtyFlags.concept || dirtyFlags.map;
  const brief = summarizeBrief(project);
  const [savingAll, setSavingAll] = useState(false);
  useEffect(() => {
    onDraftChange?.({ dirty, saveAll });
  }, [dirty, saveAll, onDraftChange]);
  // Leaving Define discards the forms, so the page must stop guarding them.
  useEffect(
    () => () => onDraftChange?.({ dirty: false, saveAll: async () => true }),
    [onDraftChange],
  );

  return (
    <Card className="border-border/60 bg-card/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Game creation inputs</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Saved with the project and passed to generation. Saving does not
            start a new generation.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div
            role="tablist"
            aria-label="Game creation windows"
            className="flex gap-2"
          >
            {GAME_CREATION_WINDOWS.map((item) => (
              <Button
                key={item.id}
                type="button"
                role="tab"
                id={`game-creation-tab-${item.id}`}
                aria-selected={activeWindow === item.id}
                aria-controls={`game-creation-panel-${item.id}`}
                variant={activeWindow === item.id ? "default" : "outline"}
                size="sm"
                onClick={() => onWindowChange(item.id)}
              >
                {item.label}
                {item.id === "concept" && brief.missing.length > 0 && (
                  <span
                    className="ml-1.5 rounded-full bg-background/30 px-1.5 text-[11px] tabular-nums"
                    title="Key fields still empty"
                  >
                    {brief.missing.length}
                    <span className="sr-only"> key fields empty</span>
                  </span>
                )}
                {dirtyFlags[item.id] && (
                  <span
                    aria-hidden
                    className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-warning"
                  />
                )}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/40 px-3 py-2">
        <div className="min-w-0 text-sm">
          <p>
            <span className="font-medium">Brief</span>{" "}
            <span className="tabular-nums text-muted-foreground">
              {brief.filled} of {brief.total} key fields filled
            </span>
          </p>
          {brief.missing.length > 0 && (
            <p className="truncate text-xs text-muted-foreground">
              Missing: {brief.missing.join(", ")}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span
            role="status"
            className={
              dirty
                ? "rounded-full border border-warning/40 bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning"
                : "text-xs text-muted-foreground"
            }
          >
            {dirty ? "Unsaved changes" : "All changes saved"}
          </span>
          {dirty && (
            <Button
              type="button"
              size="sm"
              disabled={savingAll}
              onClick={() => {
                setSavingAll(true);
                void saveAll().finally(() => setSavingAll(false));
              }}
            >
              {savingAll ? "Saving…" : "Save changes"}
            </Button>
          )}
        </div>
      </div>

      <div
        role="tabpanel"
        id="game-creation-panel-concept"
        aria-labelledby="game-creation-tab-concept"
        hidden={activeWindow !== "concept"}
        className="mt-5"
      >
        <GameConceptWindow
          project={project}
          onSave={onSave}
          register={registerConcept}
          onDirtyChange={setConceptDirty}
        />
      </div>
      <div
        role="tabpanel"
        id="game-creation-panel-map"
        aria-labelledby="game-creation-tab-map"
        hidden={activeWindow !== "map"}
        className="mt-5"
      >
        <MapEnvironmentWindow
          project={project}
          onSave={onSave}
          register={registerMap}
          onDirtyChange={setMapDirty}
        />
      </div>
    </Card>
  );
}

/**
 * Form state that follows the project without losing input. The baseline is
 * the form derived from the project at the last sync, kept apart from the
 * latest project: when the project refreshes (e.g. generation finished) only
 * fields the user has not touched adopt the new values, and user-edited
 * fields are kept. Opening a different project replaces the form entirely.
 */
function useProjectForm<T extends { [K in keyof T]: string }>(
  project: Project,
  fromProject: (project: Project) => T,
): [T, (update: (current: T) => T) => void] {
  const [form, setForm] = useState<T>(() => fromProject(project));
  const baseline = useRef<T>(form);
  const projectId = useRef(project.id);

  useEffect(() => {
    const refreshed = fromProject(project);
    const previous = baseline.current;
    baseline.current = refreshed;
    if (projectId.current !== project.id) {
      projectId.current = project.id;
      setForm(refreshed);
      return;
    }
    setForm((current) => reconcileForm(previous, current, refreshed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  return [form, setForm];
}

/**
 * Lets the page read and save a window without owning its form state. The
 * controller always reads the latest form through a ref.
 */
function useWindowController(
  register: ((controller: WindowController | null) => void) | undefined,
  onDirtyChange: ((dirty: boolean) => void) | undefined,
  dirty: boolean,
  submit: () => Promise<boolean>,
) {
  const latest = useRef({ dirty, submit });
  latest.current = { dirty, submit };
  useEffect(() => {
    register?.({
      isDirty: () => latest.current.dirty,
      save: () => latest.current.submit(),
    });
    return () => register?.(null);
  }, [register]);
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
}

function useSaveFlow(
  onSave: (patch: Partial<Project>) => Promise<void>,
): [
  SaveState,
  (patch: Partial<Project>) => Promise<boolean>,
  () => void,
  { pending: Partial<Project>[]; settled: () => Promise<boolean> },
] {
  const [state, setState] = useState<SaveState>({ status: "idle" });
  // Saves of one window run strictly one after another, so the request that
  // is persisted last is always the last one submitted.
  // Patches submitted but not yet persisted. Forms are diffed against the
  // project plus these, so a value restored while a save is pending is still
  // sent instead of being treated as unchanged.
  const [pending, setPending] = useState<Partial<Project>[]>([]);
  const sender = useRef(onSave);
  sender.current = onSave;
  const queue = useRef<DesignSaveQueue<Partial<Project>> | null>(null);
  queue.current ??= createDesignSaveQueue<Partial<Project>>(
    (patch) => sender.current(patch),
    {
      onStart: () => setState({ status: "saving" }),
      onSaved: () => setState({ status: "saved" }),
      onFailed: (_patch, error) =>
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "Save failed",
        }),
      onAborted: () =>
        setState({
          status: "error",
          message: "An earlier save failed, so this one was not sent",
        }),
      onSettled: (patch) =>
        setPending((current) => current.filter((item) => item !== patch)),
    },
  );
  const save = (patch: Partial<Project>) => {
    setPending((current) => [...current, patch]);
    return queue.current!.enqueue(patch);
  };
  return [
    state,
    save,
    () => setState({ status: "idle" }),
    { pending, settled: () => queue.current!.settled() },
  ];
}

export function GameConceptWindow({
  project,
  onSave,
  register,
  onDirtyChange,
}: {
  project: Project;
  onSave: (patch: Partial<Project>) => Promise<void>;
  register?: (controller: WindowController | null) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [form, setForm] = useProjectForm(project, conceptFormFromProject);
  const [errors, setErrors] = useState<FormErrors<GameConceptForm>>({});
  const [state, save, resetState, inFlight] = useSaveFlow(onSave);
  // What the backend will hold once saves already submitted have finished.
  const saved = inFlight.pending.reduce(applyDesignPatch, project);

  // Errors and save state reset only when a different project is opened; form
  // values follow refreshes through useProjectForm without discarding input.
  useEffect(() => {
    setErrors({});
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  const set = <K extends keyof GameConceptForm>(
    key: K,
    value: GameConceptForm[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (state.status !== "saving") resetState();
  };

  const submit = async () => {
    const found = validateConceptForm(form);
    setErrors(found);
    if (Object.keys(found).length) return false;
    const patch = buildConceptPatch(saved, form);
    // Nothing new to send: still wait for saves that are in flight.
    if (!patch) return inFlight.settled();
    return save(patch);
  };

  // Unsaved until persisted: a save in flight does not count as stored yet.
  const dirty =
    buildConceptPatch(saved, form) !== null || inFlight.pending.length > 0;
  useWindowController(register, onDirtyChange, dirty, submit);

  return (
    <WindowForm
      title="Game Concept"
      state={state}
      dirty={dirty}
      onSubmit={() => void submit()}
    >
      <Field
        keyField
        id="gc-description"
        label="Core game idea"
        error={errors.description}
      >
        <Textarea
          id="gc-description"
          rows={3}
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </Field>
      <Field keyField id="gc-vision" label="Vision" error={errors.vision}>
        <Textarea
          id="gc-vision"
          rows={3}
          value={form.vision}
          onChange={(e) => set("vision", e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="gc-genre" label="Genre">
          <Select
            value={form.genre}
            onValueChange={(value) => set("genre", value as GameGenre)}
          >
            <SelectTrigger id="gc-genre">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GENRES.map((genre) => (
                <SelectItem key={genre} value={genre}>
                  {genre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          id="gc-audience"
          label="Target audience"
          error={errors.targetAudience}
        >
          <Input
            id="gc-audience"
            list="gc-audience-options"
            value={form.targetAudience}
            onChange={(e) => set("targetAudience", e.target.value)}
          />
          <datalist id="gc-audience-options">
            {TARGET_AUDIENCES.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </Field>
      </div>
      <Field
        keyField
        id="gc-loop"
        label="Main gameplay loop"
        error={errors.gameplayLoop}
      >
        <Textarea
          id="gc-loop"
          rows={3}
          value={form.gameplayLoop}
          onChange={(e) => set("gameplayLoop", e.target.value)}
        />
      </Field>
      <Field
        keyField
        id="gc-mechanics"
        label="Core mechanics (one per line)"
        error={errors.coreMechanics}
      >
        <Textarea
          id="gc-mechanics"
          rows={4}
          value={form.coreMechanics}
          onChange={(e) => set("coreMechanics", e.target.value)}
        />
      </Field>
      <Field
        keyField
        id="gc-experience"
        label="Intended player experience"
        error={errors.playerExperience}
      >
        <Textarea
          id="gc-experience"
          rows={3}
          value={form.playerExperience}
          onChange={(e) => set("playerExperience", e.target.value)}
        />
      </Field>
      <Field
        id="gc-constraints"
        label="Important design constraints (one per line)"
        error={errors.designConstraints}
      >
        <Textarea
          id="gc-constraints"
          rows={3}
          value={form.designConstraints}
          onChange={(e) => set("designConstraints", e.target.value)}
        />
      </Field>
    </WindowForm>
  );
}

export function MapEnvironmentWindow({
  project,
  onSave,
  register,
  onDirtyChange,
}: {
  project: Project;
  onSave: (patch: Partial<Project>) => Promise<void>;
  register?: (controller: WindowController | null) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [form, setForm] = useProjectForm(project, mapFormFromProject);
  const [errors, setErrors] = useState<FormErrors<MapEnvironmentForm>>({});
  const [state, save, resetState, inFlight] = useSaveFlow(onSave);
  const saved = inFlight.pending.reduce(applyDesignPatch, project);

  useEffect(() => {
    setErrors({});
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  const set = <K extends keyof MapEnvironmentForm>(
    key: K,
    value: MapEnvironmentForm[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (state.status !== "saving") resetState();
  };

  const submit = async () => {
    const found = validateMapForm(form);
    setErrors(found);
    if (Object.keys(found).length) return false;
    const patch = buildMapPatch(saved, form);
    if (!patch) return inFlight.settled();
    return save(patch);
  };

  const dirty =
    buildMapPatch(saved, form) !== null || inFlight.pending.length > 0;
  useWindowController(register, onDirtyChange, dirty, submit);

  return (
    <WindowForm
      title="Map & Environment"
      state={state}
      dirty={dirty}
      onSubmit={() => void submit()}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="me-theme" label="World theme" error={errors.worldTheme}>
          <Input
            id="me-theme"
            value={form.worldTheme}
            onChange={(e) => set("worldTheme", e.target.value)}
          />
        </Field>
        <Field
          id="me-type"
          label="Environment type"
          error={errors.environmentType}
        >
          <Input
            id="me-type"
            value={form.environmentType}
            onChange={(e) => set("environmentType", e.target.value)}
          />
        </Field>
      </div>
      <Field
        id="me-structure"
        label="Map structure"
        error={errors.mapStructure}
      >
        <Textarea
          id="me-structure"
          rows={3}
          value={form.mapStructure}
          onChange={(e) => set("mapStructure", e.target.value)}
        />
      </Field>
      <Field
        id="me-locations"
        label="Main locations (one per line)"
        error={errors.mainLocations}
      >
        <Textarea
          id="me-locations"
          rows={4}
          value={form.mainLocations}
          onChange={(e) => set("mainLocations", e.target.value)}
        />
      </Field>
      <Field
        id="me-atmosphere"
        label="Atmosphere and visual direction"
        error={errors.atmosphere}
      >
        <Textarea
          id="me-atmosphere"
          rows={3}
          value={form.atmosphere}
          onChange={(e) => set("atmosphere", e.target.value)}
        />
      </Field>
      <Field
        id="me-constraints"
        label="Gameplay and environmental constraints (one per line)"
        error={errors.constraints}
      >
        <Textarea
          id="me-constraints"
          rows={3}
          value={form.constraints}
          onChange={(e) => set("constraints", e.target.value)}
        />
      </Field>
    </WindowForm>
  );
}

function Field({
  id,
  label,
  error,
  keyField,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  /** Counted in the brief summary shown above the form. */
  keyField?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {keyField && (
          <span className="text-xs text-muted-foreground">Key field</span>
        )}
      </div>
      {children}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function WindowForm({
  title,
  state,
  dirty,
  onSubmit,
  children,
}: {
  title: string;
  state: SaveState;
  dirty: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <form
      aria-label={title}
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={state.status === "saving" || !dirty}>
          {state.status === "saving" ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Save {title}
        </Button>
        <span role="status" aria-live="polite" className="text-sm">
          {state.status === "saved" && !dirty && "Saved."}
          {state.status === "error" && (
            <span className="text-destructive">
              Save failed: {state.message}. Your input is kept.
            </span>
          )}
        </span>
      </div>
    </form>
  );
}

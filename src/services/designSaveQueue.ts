/**
 * Runs design saves of one input window strictly one after another.
 *
 * A save submitted while an earlier one is still pending is diffed against the
 * project plus that earlier patch, so it may omit values the earlier save was
 * going to write. If the earlier save fails, the later one must not be sent:
 * it would report success while the earlier values never reached the backend.
 * A save submitted when nothing is pending is built from persisted state and
 * is always sent.
 */
export interface DesignSaveHooks<TPatch> {
  onStart?: (patch: TPatch) => void;
  onSaved?: (patch: TPatch) => void;
  onFailed?: (patch: TPatch, error: unknown) => void;
  /** An earlier pending save failed, so this one was not sent. */
  onAborted?: (patch: TPatch) => void;
  /** Always called last, whatever the outcome. */
  onSettled?: (patch: TPatch) => void;
}

export interface DesignSaveQueue<TPatch> {
  enqueue: (patch: TPatch) => Promise<boolean>;
  /** Resolves with the outcome of the most recently submitted save. */
  settled: () => Promise<boolean>;
}

export function createDesignSaveQueue<TPatch>(
  send: (patch: TPatch) => Promise<void>,
  hooks: DesignSaveHooks<TPatch> = {},
): DesignSaveQueue<TPatch> {
  let tail: Promise<boolean> = Promise.resolve(true);
  let pending = 0;
  return {
    enqueue(patch) {
      const dependsOnEarlier = pending > 0;
      const previous = tail;
      pending += 1;
      const run = previous.then(async (previousOk) => {
        try {
          if (dependsOnEarlier && !previousOk) {
            hooks.onAborted?.(patch);
            return false;
          }
          hooks.onStart?.(patch);
          await send(patch);
          hooks.onSaved?.(patch);
          return true;
        } catch (error) {
          hooks.onFailed?.(patch, error);
          return false;
        } finally {
          pending -= 1;
          hooks.onSettled?.(patch);
        }
      });
      tail = run;
      return run;
    },
    settled: () => tail,
  };
}

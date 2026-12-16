import type { NodeView } from "@/runtime/robloxRuntime";

/** An axis-aligned box: centre and full size. */
export interface Box {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface BodyState {
  /** Centre of the HumanoidRootPart. */
  x: number;
  y: number;
  z: number;
  /** Vertical velocity in studs per second. */
  vy: number;
  grounded: boolean;
}

export interface StepInput {
  /** Horizontal direction, each in -1..1. */
  moveX: number;
  moveZ: number;
  jump: boolean;
}

export interface StepOptions {
  walkSpeed: number;
  jumpPower: number;
}

/** Roblox gravity, in studs per second squared. */
export const GRAVITY = 196.2;
/** The root part is the torso: the feet are this far below its centre. */
export const FEET_BELOW = 3;
export const HEAD_ABOVE = 1;
const HALF_WIDTH = 1;
const HALF_DEPTH = 0.5;
/** A ledge up to this height is stepped over, as a Humanoid does. */
const MAX_STEP = 1.5;
const STEP_INCREMENT = 0.25;
/** Overlap smaller than this does not count, so resting contact is free. */
const EPSILON = 1e-4;
const MAX_SUBSTEP = 1 / 60;

export const DEFAULT_OPTIONS: StepOptions = { walkSpeed: 16, jumpPower: 50 };

const PART_CLASSES = new Set(["Part", "SpawnLocation"]);

/** The parts the character collides with: anchored, collidable parts, not the character itself. */
export function collidableBoxes(
  nodes: NodeView[],
  excludeIds: ReadonlySet<number> = new Set(),
): Box[] {
  return nodes
    .filter(
      (node) =>
        PART_CLASSES.has(node.className) &&
        node.canCollide &&
        !excludeIds.has(node.id),
    )
    .map((node) => ({
      x: node.position.x,
      y: node.position.y,
      z: node.position.z,
      sx: node.size.x,
      sy: node.size.y,
      sz: node.size.z,
    }));
}

/**
 * Where a character spawns: standing on the first SpawnLocation, as in Roblox.
 * Null when the game has none.
 */
export function spawnPoint(
  nodes: NodeView[],
): { x: number; y: number; z: number } | null {
  const spawn = nodes.find((node) => node.className === "SpawnLocation");
  if (!spawn) return null;
  return {
    x: spawn.position.x,
    y: spawn.position.y + spawn.size.y / 2 + FEET_BELOW,
    z: spawn.position.z,
  };
}

/** Largest lift when freeing a character from inside a part. */
const MAX_UNSTICK = 200;

/**
 * Lifts a character that starts inside a part up to the first free height, so
 * it cannot be wedged in geometry. A character already in free space is unchanged.
 */
export function unstick(state: BodyState, solids: Box[]): BodyState {
  let y = state.y;
  while (y - state.y < MAX_UNSTICK && collides(solids, state.x, y, state.z)) {
    y += STEP_INCREMENT;
  }
  return { ...state, y };
}

function overlaps(solid: Box, x: number, y: number, z: number): boolean {
  const bodyBottom = y - FEET_BELOW;
  const bodyTop = y + HEAD_ABOVE;
  return (
    Math.abs(solid.x - x) < solid.sx / 2 + HALF_WIDTH - EPSILON &&
    Math.abs(solid.z - z) < solid.sz / 2 + HALF_DEPTH - EPSILON &&
    solid.y - solid.sy / 2 < bodyTop - EPSILON &&
    solid.y + solid.sy / 2 > bodyBottom + EPSILON
  );
}

const collides = (solids: Box[], x: number, y: number, z: number): boolean =>
  solids.some((solid) => overlaps(solid, x, y, z));

/** Moves one axis; a blocking ledge no higher than MAX_STEP is stepped onto. */
function moveHorizontal(
  solids: Box[],
  state: BodyState,
  axis: "x" | "z",
  delta: number,
): void {
  if (delta === 0) return;
  const next = state[axis] + delta;
  const at = (lift: number) =>
    axis === "x"
      ? collides(solids, next, state.y + lift, state.z)
      : collides(solids, state.x, state.y + lift, next);

  if (!at(0)) {
    state[axis] = next;
    return;
  }
  if (!state.grounded) return;
  for (let lift = STEP_INCREMENT; lift <= MAX_STEP; lift += STEP_INCREMENT) {
    if (!at(lift)) {
      state[axis] = next;
      state.y += lift;
      return;
    }
  }
}

function substep(
  solids: Box[],
  state: BodyState,
  input: StepInput,
  options: StepOptions,
  seconds: number,
): void {
  const length = Math.hypot(input.moveX, input.moveZ);
  if (length > 0) {
    const distance = options.walkSpeed * seconds;
    moveHorizontal(solids, state, "x", (input.moveX / length) * distance);
    moveHorizontal(solids, state, "z", (input.moveZ / length) * distance);
  }

  if (input.jump && state.grounded) {
    state.vy = options.jumpPower;
    state.grounded = false;
  }

  state.vy -= GRAVITY * seconds;
  const nextY = state.y + state.vy * seconds;
  if (!collides(solids, state.x, nextY, state.z)) {
    state.y = nextY;
    state.grounded = false;
    return;
  }

  if (state.vy > 0) {
    // Head against the underside of a part.
    state.vy = 0;
    return;
  }
  // Landing: rest the feet on the highest surface the body would have entered.
  const feet = state.y - FEET_BELOW;
  let surface = -Infinity;
  for (const solid of solids) {
    if (!overlaps(solid, state.x, nextY, state.z)) continue;
    const top = solid.y + solid.sy / 2;
    if (top <= feet + MAX_STEP + EPSILON) surface = Math.max(surface, top);
  }
  if (Number.isFinite(surface)) state.y = surface + FEET_BELOW;
  state.vy = 0;
  state.grounded = true;
}

/**
 * Advances the character by `seconds`: walking, jumping and gravity, colliding
 * with the given boxes. Long steps are split so a fast fall cannot pass through
 * a thin platform. The input state is not changed.
 */
export function stepCharacter(
  previous: BodyState,
  input: StepInput,
  seconds: number,
  solids: Box[],
  options: StepOptions = DEFAULT_OPTIONS,
): BodyState {
  const state = { ...previous };
  let remaining = Math.max(0, seconds);
  while (remaining > 0) {
    const slice = Math.min(remaining, MAX_SUBSTEP);
    substep(solids, state, input, options, slice);
    remaining -= slice;
  }
  return state;
}

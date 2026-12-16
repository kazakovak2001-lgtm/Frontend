import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FEET_BELOW,
  collidableBoxes,
  spawnPoint,
  stepCharacter,
  unstick,
  type BodyState,
  type Box,
} from "../src/runtime/characterPhysics.ts";

const none = { moveX: 0, moveZ: 0, jump: false };
const FRAME = 1 / 60;

/** A wide floor whose top surface is at y = 0. */
const floor: Box = { x: 0, y: -0.5, z: 0, sx: 100, sy: 1, sz: 100 };

function run(
  start: BodyState,
  input: Parameters<typeof stepCharacter>[1],
  frames: number,
  solids: Box[],
): BodyState {
  let state = start;
  for (let i = 0; i < frames; i += 1) {
    state = stepCharacter(state, input, FRAME, solids);
  }
  return state;
}

const standing = (x = 0, z = 0): BodyState => ({
  x,
  y: FEET_BELOW,
  z,
  vy: 0,
  grounded: true,
});

describe("character physics", () => {
  it("falls and lands on a floor", () => {
    const dropped = run(
      { x: 0, y: 20, z: 0, vy: 0, grounded: false },
      none,
      120,
      [floor],
    );

    assert.ok(Math.abs(dropped.y - FEET_BELOW) < 0.01, `y=${dropped.y}`);
    assert.equal(dropped.grounded, true);
    assert.equal(dropped.vy, 0);
  });

  it("stays put on a floor with no input", () => {
    const rested = run(standing(), none, 60, [floor]);

    assert.ok(Math.abs(rested.y - FEET_BELOW) < 0.01);
    assert.equal(rested.x, 0);
    assert.equal(rested.grounded, true);
  });

  it("jumps with Humanoid jump power and comes back down", () => {
    let state = stepCharacter(standing(), { ...none, jump: true }, FRAME, [
      floor,
    ]);
    let peak = state.y;
    for (let i = 0; i < 90; i += 1) {
      state = stepCharacter(state, none, FRAME, [floor]);
      peak = Math.max(peak, state.y);
    }

    // Jump power 50 under gravity 196.2 rises about 6.4 studs.
    assert.ok(peak - FEET_BELOW > 5.5 && peak - FEET_BELOW < 7, `rise=${peak}`);
    assert.equal(state.grounded, true);
    assert.ok(Math.abs(state.y - FEET_BELOW) < 0.01);
  });

  it("does not jump in mid-air", () => {
    const airborne = stepCharacter(
      { x: 0, y: 20, z: 0, vy: 0, grounded: false },
      { ...none, jump: true },
      FRAME,
      [floor],
    );

    assert.ok(airborne.vy < 0, `vy=${airborne.vy}`);
  });

  it("is stopped by a wall", () => {
    const wall: Box = { x: 10, y: 5, z: 0, sx: 1, sy: 10, sz: 20 };
    const walked = run(standing(), { ...none, moveX: 1 }, 120, [floor, wall]);

    // Wall face at x = 9.5, body half width 1.
    assert.ok(walked.x <= 8.5 + 0.01, `x=${walked.x}`);
    assert.ok(walked.x > 8, `x=${walked.x}`);
  });

  it("steps up onto a low ledge", () => {
    const ledge: Box = { x: 10, y: 0.5, z: 0, sx: 10, sy: 1, sz: 20 };
    // 45 frames at 16 studs per second reach x = 12, still on the ledge (5..15).
    const walked = run(standing(), { ...none, moveX: 1 }, 45, [floor, ledge]);

    assert.ok(walked.x > 10, `x=${walked.x}`);
    assert.ok(Math.abs(walked.y - (1 + FEET_BELOW)) < 0.01, `y=${walked.y}`);
  });

  it("cannot walk onto a tall block but can jump onto it", () => {
    const block: Box = { x: 10, y: 2.5, z: 0, sx: 6, sy: 5, sz: 20 };
    const blocked = run(standing(), { ...none, moveX: 1 }, 90, [floor, block]);
    assert.ok(blocked.x < 7, `x=${blocked.x}`);

    // Jump while walking at the block and keep walking.
    let state = blocked;
    state = stepCharacter(state, { moveX: 1, moveZ: 0, jump: true }, FRAME, [
      floor,
      block,
    ]);
    // 20 more frames carry it about 5 studs onto the block (x 7..13).
    for (let i = 0; i < 20; i += 1) {
      state = stepCharacter(state, { ...none, moveX: 1 }, FRAME, [
        floor,
        block,
      ]);
    }
    assert.ok(state.x > 7 && state.x < 13, `x=${state.x}`);
    assert.ok(Math.abs(state.y - (5 + FEET_BELOW)) < 0.01, `y=${state.y}`);
    assert.equal(state.grounded, true);
  });

  it("falls when it walks off the edge of a platform", () => {
    const platform: Box = { x: 0, y: -0.5, z: 0, sx: 10, sy: 1, sz: 10 };
    const walked = run(standing(), { ...none, moveX: 1 }, 120, [platform]);

    assert.ok(walked.y < FEET_BELOW - 5, `y=${walked.y}`);
    assert.equal(walked.grounded, false);
  });

  it("does not fall through a thin platform in a long step", () => {
    const thin: Box = { x: 0, y: 0, z: 0, sx: 20, sy: 0.2, sz: 20 };
    const landed = stepCharacter(
      { x: 0, y: 30, z: 0, vy: -400, grounded: false },
      none,
      0.5,
      [thin],
    );

    assert.ok(landed.y > 0, `y=${landed.y}`);
  });

  it("bumps its head on a ceiling", () => {
    const ceiling: Box = { x: 0, y: 8, z: 0, sx: 20, sy: 1, sz: 20 };
    let state = stepCharacter(standing(), { ...none, jump: true }, FRAME, [
      floor,
      ceiling,
    ]);
    let peak = state.y;
    for (let i = 0; i < 90; i += 1) {
      state = stepCharacter(state, none, FRAME, [floor, ceiling]);
      peak = Math.max(peak, state.y);
    }

    // The underside is at y = 7.5, the head 1 stud above the root.
    assert.ok(peak <= 6.5 + 0.01, `peak=${peak}`);
    assert.equal(state.grounded, true);
  });
});

describe("spawnPoint and unstick", () => {
  it("places the character on top of the spawn location", () => {
    const point = spawnPoint([
      {
        id: 1,
        className: "SpawnLocation",
        name: "Spawn",
        parentId: null,
        childIds: [],
        position: { x: 4, y: 4.5, z: -2 },
        size: { x: 10, y: 0.5, z: 10 },
        color: { r: 1, g: 1, b: 1 },
        transparency: 0,
        anchored: true,
        canCollide: true,
      },
    ]);

    assert.deepEqual(point, { x: 4, y: 4.5 + 0.25 + FEET_BELOW, z: -2 });
    assert.equal(spawnPoint([]), null);
  });

  it("lifts a character that starts inside a part onto its top", () => {
    const slab: Box = { x: 0, y: 4, z: 0, sx: 14, sy: 1, sz: 14 };
    const freed = unstick({ x: 0, y: 3, z: 0, vy: 0, grounded: false }, [slab]);

    // The slab's top is at y = 4.5, so the feet end up at or above it.
    assert.ok(freed.y - FEET_BELOW >= 4.5 - 1e-6, `y=${freed.y}`);
    assert.ok(freed.y - FEET_BELOW < 4.5 + 0.3, `y=${freed.y}`);

    const walked = run(freed, { ...none, moveX: 1 }, 30, [slab]);
    assert.ok(walked.x > 5, `x=${walked.x}`);
  });

  it("leaves a free character where it is", () => {
    const state = { x: 0, y: 30, z: 0, vy: 0, grounded: false };

    assert.deepEqual(unstick(state, [floor]), state);
  });
});

describe("collidableBoxes", () => {
  const part = (
    id: number,
    overrides: Partial<{
      className: string;
      canCollide: boolean;
    }> = {},
  ) => ({
    id,
    className: "Part",
    name: `p${id}`,
    parentId: null,
    childIds: [],
    position: { x: id, y: 0, z: 0 },
    size: { x: 1, y: 1, z: 1 },
    color: { r: 1, g: 1, b: 1 },
    transparency: 0,
    anchored: true,
    canCollide: true,
    ...overrides,
  });

  it("keeps collidable parts and drops the rest", () => {
    const boxes = collidableBoxes(
      [
        part(1),
        part(2, { canCollide: false }),
        part(3, { className: "Model" }),
        part(4, { className: "SpawnLocation" }),
        part(5),
      ],
      new Set([5]),
    );

    assert.deepEqual(
      boxes.map((box) => box.x),
      [1, 4],
    );
  });
});

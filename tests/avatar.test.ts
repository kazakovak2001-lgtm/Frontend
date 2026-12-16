import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  angleDifference,
  createAvatar,
  turnToward,
  walkPose,
  type AvatarInput,
} from "../src/runtime/avatar.ts";
import { buildScene } from "../src/runtime/threeScene.ts";

const FRAME = 1 / 60;

const still: AvatarInput = {
  x: 0,
  y: 3,
  z: 0,
  moveX: 0,
  moveZ: 0,
  grounded: true,
};

function run(
  avatar: ReturnType<typeof createAvatar>,
  input: AvatarInput,
  frames: number,
) {
  for (let i = 0; i < frames; i += 1) avatar.update(input, FRAME);
}

const limb = (avatar: ReturnType<typeof createAvatar>, name: string) => {
  const found = avatar.group.getObjectByName(name);
  assert.ok(found, `${name} exists`);
  return found;
};

describe("angles", () => {
  it("measures the short way round", () => {
    assert.ok(Math.abs(angleDifference(3, -3) - (2 * Math.PI - 6)) < 1e-9);
    assert.ok(Math.abs(angleDifference(-3, 3) + (2 * Math.PI - 6)) < 1e-9);
    assert.equal(angleDifference(1, 1), 0);
  });

  it("turns by at most the step and stops on the target", () => {
    assert.equal(turnToward(0, 1, 0.25), 0.25);
    assert.equal(turnToward(0, 0.1, 0.25), 0.1);
    // From just below PI to just above -PI is a short turn through PI.
    assert.ok(turnToward(3, -3, 0.1) > 3);
  });
});

describe("walkPose", () => {
  it("swings arm and leg against each other while walking", () => {
    const pose = walkPose(Math.PI / 2, true, true);

    assert.ok(pose.arm > 0.5);
    assert.ok(pose.leg < -0.5);
  });

  it("is at rest when standing and raises the arms in the air", () => {
    assert.deepEqual(walkPose(1, false, true), { arm: 0, leg: 0 });
    assert.ok(walkPose(1, true, false).arm < -1);
  });
});

describe("createAvatar", () => {
  it("builds a head, torso, two arms and two legs", () => {
    const avatar = createAvatar();

    for (const name of [
      "Head",
      "Torso",
      "LeftArm",
      "RightArm",
      "LeftLeg",
      "RightLeg",
    ]) {
      limb(avatar, name);
    }
    avatar.dispose();
  });

  it("follows the root part position", () => {
    const avatar = createAvatar();
    avatar.update({ ...still, x: 5, y: 8, z: -2 }, FRAME);

    assert.deepEqual(
      [
        avatar.group.position.x,
        avatar.group.position.y,
        avatar.group.position.z,
      ],
      [5, 8, -2],
    );
    avatar.dispose();
  });

  it("turns to face the walking direction", () => {
    const avatar = createAvatar();
    run(avatar, { ...still, moveX: 1 }, 60);

    const body = limb(avatar, "AvatarBody");
    // The figure faces local +Z; a yaw of PI / 2 points it along +X.
    assert.ok(Math.abs(body.rotation.y - Math.PI / 2) < 1e-6);
    avatar.dispose();
  });

  it("keeps its facing when it stops", () => {
    const avatar = createAvatar();
    run(avatar, { ...still, moveZ: -1 }, 60);
    const facing = limb(avatar, "AvatarBody").rotation.y;
    run(avatar, still, 30);

    assert.equal(limb(avatar, "AvatarBody").rotation.y, facing);
    avatar.dispose();
  });

  it("swings the limbs while walking and rests when standing", () => {
    const avatar = createAvatar();
    let peak = 0;
    for (let i = 0; i < 60; i += 1) {
      avatar.update({ ...still, moveX: 1 }, FRAME);
      peak = Math.max(peak, Math.abs(limb(avatar, "LeftArm").rotation.x));
    }
    assert.ok(peak > 0.5, `peak=${peak}`);

    run(avatar, still, 90);
    assert.ok(Math.abs(limb(avatar, "LeftArm").rotation.x) < 0.01);
    assert.ok(Math.abs(limb(avatar, "RightLeg").rotation.x) < 0.01);
    avatar.dispose();
  });

  it("raises both arms in the air", () => {
    const avatar = createAvatar();
    run(avatar, { ...still, grounded: false }, 60);

    assert.ok(limb(avatar, "LeftArm").rotation.x < -1.5);
    assert.ok(limb(avatar, "RightArm").rotation.x < -1.5);
    avatar.dispose();
  });
});

describe("buildScene skip", () => {
  const part = (name: string, id: number) => ({
    id,
    className: "Part",
    name,
    parentId: null,
    childIds: [],
    position: { x: 0, y: 0, z: 0 },
    size: { x: 1, y: 1, z: 1 },
    color: { r: 1, g: 1, b: 1 },
    transparency: 0,
    anchored: true,
    canCollide: true,
  });

  it("leaves out the nodes it is told to skip", () => {
    const nodes = [part("Platform", 1), part("HumanoidRootPart", 2)];
    const scene = buildScene(nodes, {
      skip: (node) => node.name === "HumanoidRootPart",
    });

    assert.ok(scene.getObjectByName("Platform"));
    assert.equal(scene.getObjectByName("HumanoidRootPart"), undefined);
    assert.ok(buildScene(nodes).getObjectByName("HumanoidRootPart"));
  });
});

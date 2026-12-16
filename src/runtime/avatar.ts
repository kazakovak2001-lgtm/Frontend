/**
 * A simple Roblox-style figure for the local player, built from boxes: head,
 * torso, two arms and two legs. The group's origin is the centre of the
 * HumanoidRootPart (the torso), so the feet are 3 studs below it, the same
 * body the character physics uses. Pure Three.js, no DOM.
 */
import * as THREE from "three";

export interface AvatarInput {
  /** Centre of the HumanoidRootPart. */
  x: number;
  y: number;
  z: number;
  /** Walking direction on the ground plane; zero when standing still. */
  moveX: number;
  moveZ: number;
  grounded: boolean;
}

export interface Avatar {
  group: THREE.Group;
  update: (input: AvatarInput, seconds: number) => void;
  dispose: () => void;
}

const SKIN = 0xf5cd8a;
const SHIRT = 0x3b82f6;
const TROUSERS = 0x22a55a;
const EYE = 0x1f2937;

/** Radians per second the figure turns toward its walking direction. */
const TURN_SPEED = 14;
/** Radians per second of the walk cycle. */
const SWING_SPEED = 11;
/** Largest swing of an arm or leg while walking, in radians. */
const SWING = 0.9;
/** How quickly limbs move toward the pose they should have. */
const POSE_RATE = 16;
/** Arms raised while in the air, in radians (negative lifts them forward). */
const AIR_ARM = -2.5;
const AIR_LEG = 0.35;

/** Smallest signed difference between two angles, in -PI..PI. */
export function angleDifference(from: number, to: number): number {
  let difference = (to - from) % (Math.PI * 2);
  if (difference > Math.PI) difference -= Math.PI * 2;
  if (difference < -Math.PI) difference += Math.PI * 2;
  return difference;
}

/** Turns `current` toward `target` by at most `maxStep`, the short way round. */
export function turnToward(
  current: number,
  target: number,
  maxStep: number,
): number {
  const difference = angleDifference(current, target);
  if (Math.abs(difference) <= maxStep) return target;
  return current + Math.sign(difference) * maxStep;
}

/**
 * The swing of one arm and one leg at a point of the walk cycle. The other arm
 * and leg use the opposite sign; a leg swings against the arm on its side.
 */
export function walkPose(
  phase: number,
  moving: boolean,
  grounded: boolean,
): { arm: number; leg: number } {
  if (!grounded) return { arm: AIR_ARM, leg: AIR_LEG };
  if (!moving) return { arm: 0, leg: 0 };
  const swing = Math.sin(phase) * SWING;
  return { arm: swing, leg: -swing };
}

function box(
  width: number,
  height: number,
  depth: number,
  color: number,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color }),
  );
}

/** A limb that swings about the joint at the origin of the returned group. */
function limb(
  name: string,
  width: number,
  length: number,
  color: number,
  at: THREE.Vector3,
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.copy(at);
  const mesh = box(width, length, width, color);
  mesh.position.y = -length / 2;
  pivot.add(mesh);
  return pivot;
}

export function createAvatar(): Avatar {
  const group = new THREE.Group();
  group.name = "Avatar";

  // The figure faces local +Z, so a yaw of atan2(moveX, moveZ) points it along
  // the walking direction.
  const body = new THREE.Group();
  body.name = "AvatarBody";
  group.add(body);

  const torso = box(2, 2, 1, SHIRT);
  torso.name = "Torso";
  body.add(torso);

  const head = box(1.2, 1.2, 1.2, SKIN);
  head.name = "Head";
  head.position.y = 1.6;
  body.add(head);
  for (const side of [-1, 1]) {
    const eye = box(0.2, 0.2, 0.05, EYE);
    eye.name = side < 0 ? "LeftEye" : "RightEye";
    eye.position.set(side * 0.28, 1.75, 0.6);
    body.add(eye);
  }

  const leftArm = limb("LeftArm", 1, 2, SKIN, new THREE.Vector3(-1.5, 1, 0));
  const rightArm = limb("RightArm", 1, 2, SKIN, new THREE.Vector3(1.5, 1, 0));
  const leftLeg = limb(
    "LeftLeg",
    1,
    2,
    TROUSERS,
    new THREE.Vector3(-0.5, -1, 0),
  );
  const rightLeg = limb(
    "RightLeg",
    1,
    2,
    TROUSERS,
    new THREE.Vector3(0.5, -1, 0),
  );
  body.add(leftArm, rightArm, leftLeg, rightLeg);

  let yaw = 0;
  let phase = 0;
  // Current swing of each limb, eased toward its target every frame.
  const angles = { leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };

  const update = (input: AvatarInput, seconds: number) => {
    group.position.set(input.x, input.y, input.z);

    const moving = Math.hypot(input.moveX, input.moveZ) > 0;
    if (moving) {
      yaw = turnToward(
        yaw,
        Math.atan2(input.moveX, input.moveZ),
        TURN_SPEED * seconds,
      );
      phase += SWING_SPEED * seconds;
    }
    body.rotation.y = yaw;

    // On the ground the arms and legs swing in opposite directions; in the air
    // both arms are raised together.
    const pose = walkPose(phase, moving, input.grounded);
    const target = {
      leftArm: pose.arm,
      rightArm: input.grounded ? -pose.arm : pose.arm,
      leftLeg: pose.leg,
      rightLeg: -pose.leg,
    };
    const ease = Math.min(1, POSE_RATE * seconds);
    for (const key of Object.keys(angles) as (keyof typeof angles)[]) {
      angles[key] += (target[key] - angles[key]) * ease;
    }
    leftArm.rotation.x = angles.leftArm;
    rightArm.rotation.x = angles.rightArm;
    leftLeg.rotation.x = angles.leftLeg;
    rightLeg.rotation.x = angles.rightLeg;
  };

  const dispose = () => {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
    });
  };

  return { group, update, dispose };
}

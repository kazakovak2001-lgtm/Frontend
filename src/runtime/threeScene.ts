/**
 * Turns runtime nodes into a Three.js scene. Pure scene construction, no DOM:
 * the viewport component owns the renderer and calls this with snapshots.
 */
import * as THREE from "three";
import { isPart, type NodeView } from "./robloxRuntime.ts";

export interface SceneOptions {
  /** Nodes for which this returns true are left out, for example parts drawn another way. */
  skip?: (node: NodeView) => boolean;
}

export function buildScene(
  nodes: NodeView[],
  options: SceneOptions = {},
): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 0.8);
  sun.position.set(40, 80, 40);
  scene.add(sun);

  for (const node of nodes) {
    if (!isPart(node) || options.skip?.(node)) continue;
    const geometry = new THREE.BoxGeometry(
      node.size.x,
      node.size.y,
      node.size.z,
    );
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(node.color.r, node.color.g, node.color.b),
      transparent: node.transparency > 0,
      opacity: 1 - node.transparency,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = node.name;
    // Roblox is Y-up and so is Three.js, so positions map directly.
    mesh.position.set(node.position.x, node.position.y, node.position.z);
    scene.add(mesh);
  }
  return scene;
}

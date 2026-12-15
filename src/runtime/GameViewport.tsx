import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  createRuntimeSession,
  type RuntimeSession,
} from "@/runtime/robloxRuntime";
import { buildScene } from "@/runtime/threeScene";
import { layoutGui, type GuiElement } from "@/runtime/guiLayout";
import type { GameProgram } from "@/runtime/gameProgram";

type ViewportState =
  | { kind: "loading" }
  | { kind: "ready"; parts: number; gui: GuiElement[] }
  | { kind: "error"; message: string };

type Vec3 = { x: number; y: number; z: number };

const rgb = (color: { r: number; g: number; b: number }, alpha = 1) =>
  `rgba(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)}, ${alpha})`;

const ALIGN_X: Record<string, "flex-start" | "center" | "flex-end"> = {
  Left: "flex-start",
  Center: "center",
  Right: "flex-end",
};

const ALIGN_Y: Record<string, "flex-start" | "center" | "flex-end"> = {
  Top: "flex-start",
  Center: "center",
  Bottom: "flex-end",
};

// Keyboard movement: WASD and the arrow keys move the LocalPlayer's character
// on the ground plane, relative to the camera's fixed forward direction.
const MOVE_KEYS: Record<string, Vec3> = {
  w: { x: 0, y: 0, z: -1 },
  arrowup: { x: 0, y: 0, z: -1 },
  s: { x: 0, y: 0, z: 1 },
  arrowdown: { x: 0, y: 0, z: 1 },
  a: { x: -1, y: 0, z: 0 },
  arrowleft: { x: -1, y: 0, z: 0 },
  d: { x: 1, y: 0, z: 0 },
  arrowright: { x: 1, y: 0, z: 0 },
};
const WALK_SPEED = 16; // studs per second
const REFRESH_MS = 250;

function disposeScene(scene: THREE.Scene) {
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const material = object.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material.dispose();
    }
  });
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

/**
 * Runs a generated game in the browser runtime the way Roblox Studio's Play
 * does: ModuleScripts are registered, then server and client scripts run, and
 * the world is redrawn while the game updates. The player moves with WASD or
 * the arrow keys. Errors from the runtime are shown as they are.
 *
 * Each change of `program` or `runKey` starts a new session; the previous one
 * is destroyed, so a Play press always begins from the first frame.
 */
export function GameViewport({
  program,
  runKey,
}: {
  program: GameProgram;
  runKey: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<ViewportState>({ kind: "loading" });
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let session: RuntimeSession | null = null;
    let frame = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let refreshTimer: ReturnType<typeof setInterval> | undefined;
    let refreshing = false;
    let moving = false;
    const pressed = new Set<string>();
    let character: Vec3 = { x: 0, y: 0, z: 0 };
    let lastFrame = 0;
    let onResize: (() => void) | null = null;

    const fail = (error: unknown) => {
      if (cancelled) return;
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    };

    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2000);
    const followCamera = () => {
      camera.position.set(character.x, character.y + 30, character.z + 40);
      camera.lookAt(character.x, character.y, character.z);
    };
    followCamera();

    const refresh = async () => {
      if (refreshing || !session || cancelled) return;
      refreshing = true;
      try {
        const nodes = await session.gameNodes();
        const gui = await session.gui();
        if (cancelled || !renderer) return;
        const next = buildScene(nodes);
        if (scene) disposeScene(scene);
        scene = next;
        setState({
          kind: "ready",
          gui,
          parts: nodes.filter(
            (node) =>
              node.className === "Part" || node.className === "SpawnLocation",
          ).length,
        });
      } catch (error) {
        fail(error);
      } finally {
        refreshing = false;
      }
    };

    const move = async (delta: Vec3, seconds: number) => {
      if (!session || moving) return;
      moving = true;
      try {
        character = {
          x: character.x + delta.x * WALK_SPEED * seconds,
          y: character.y,
          z: character.z + delta.z * WALK_SPEED * seconds,
        };
        await session.moveCharacter(character.x, character.y, character.z);
      } catch (error) {
        fail(error);
      } finally {
        moving = false;
      }
    };

    const loop = (now: number) => {
      if (cancelled || !renderer || !scene) return;
      const seconds = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0;
      lastFrame = now;

      let dx = 0;
      let dz = 0;
      for (const key of pressed) {
        const dir = MOVE_KEYS[key];
        if (dir) {
          dx += dir.x;
          dz += dir.z;
        }
      }
      if ((dx !== 0 || dz !== 0) && seconds > 0) {
        const length = Math.hypot(dx, dz);
        void move({ x: dx / length, y: 0, z: dz / length }, seconds);
      }
      followCamera();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (!MOVE_KEYS[key]) return;
      pressed.add(key);
      event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      pressed.delete(event.key.toLowerCase());
    };
    const onBlur = () => pressed.clear();

    const start = async () => {
      setState({ kind: "loading" });
      try {
        const created = await createRuntimeSession();
        if (cancelled) {
          created.destroy();
          return;
        }
        session = created;

        await session.join("Player");
        for (const module of program.modules) {
          await session.addModule(module.name, module.source);
        }
        for (const script of program.serverScripts) {
          await session.run(script.source, script.name);
        }
        for (const script of program.clientScripts) {
          await session.run(script.source, script.name);
        }
        if (cancelled) return;
        character = await session.characterPosition();

        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(window.devicePixelRatio);
        container.appendChild(renderer.domElement);

        const fit = () => {
          const width = container.clientWidth || 640;
          const height = container.clientHeight || 360;
          renderer?.setSize(width, height, false);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          setSize({ width, height });
        };
        fit();
        onResize = fit;
        window.addEventListener("resize", onResize);
        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("blur", onBlur);

        await refresh();
        refreshTimer = setInterval(() => void refresh(), REFRESH_MS);
        frame = requestAnimationFrame(loop);
      } catch (error) {
        fail(error);
      }
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (refreshTimer !== undefined) clearInterval(refreshTimer);
      if (onResize) window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      session?.destroy();
      session = null;
      if (scene) disposeScene(scene);
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [program, runKey]);

  const boxes =
    state.kind === "ready" && size.width > 0 ? layoutGui(state.gui, size) : [];

  return (
    <div className="relative h-full min-h-72 w-full">
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {boxes.map((box) => {
          const el = box.element;
          const isLabel = el.className === "TextLabel";
          return (
            <div
              key={box.id}
              style={{
                position: "absolute",
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
                background: rgb(el.background, 1 - el.backgroundTransparency),
                display: "flex",
                justifyContent: ALIGN_X[el.textXAlignment] ?? "center",
                alignItems: ALIGN_Y[el.textYAlignment] ?? "center",
                overflow: "hidden",
              }}
            >
              {isLabel ? (
                <span
                  style={{
                    color: rgb(el.textColor),
                    fontSize: el.textSize,
                    fontWeight: el.font.includes("Bold") ? 700 : 400,
                    whiteSpace: "pre",
                  }}
                >
                  {el.text}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {state.kind === "ready" ? (
        <p className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/40 px-2 py-1 text-[11px] text-white/70">
          WASD / šipky: pohyb
        </p>
      ) : null}
      {state.kind !== "ready" ? (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm">
          {state.kind === "loading"
            ? "Spouštím hru v prohlížeči…"
            : state.message}
        </div>
      ) : null}
    </div>
  );
}

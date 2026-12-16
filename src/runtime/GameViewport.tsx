import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  createRuntimeSession,
  type RuntimeSession,
} from "@/runtime/robloxRuntime";
import { buildScene } from "@/runtime/threeScene";
import { createAvatar } from "@/runtime/avatar";
import { layoutGui, type GuiElement } from "@/runtime/guiLayout";
import type { GameProgram } from "@/runtime/gameProgram";
import {
  collidableBoxes,
  spawnPoint,
  stepCharacter,
  unstick,
  type BodyState,
  type Box,
} from "@/runtime/characterPhysics";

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

// Keyboard movement: WASD and the arrow keys walk the LocalPlayer's character,
// the space bar jumps. Directions are relative to the camera's fixed heading.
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
const JUMP_KEY = " ";
const REFRESH_MS = 250;
/** A character that falls this far below the world is put back at its spawn. */
const VOID_Y = -150;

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
  // An error raised by a game script while the game runs. Roblox prints it and
  // keeps playing, so it is shown here without stopping the viewport.
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    setWarning(null);
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let session: RuntimeSession | null = null;
    let frame = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let refreshTimer: ReturnType<typeof setInterval> | undefined;
    let refreshing = false;
    let syncing = false;
    const pressed = new Set<string>();
    let body: BodyState = { x: 0, y: 0, z: 0, vy: 0, grounded: false };
    let spawn: BodyState = body;
    // The position the runtime last received, so only real movement is sent.
    let sent: Vec3 = { x: body.x, y: body.y, z: body.z };
    let solids: Box[] = [];
    let lastFrame = 0;
    let onResize: (() => void) | null = null;
    // The player's figure. It outlives the scene, which is rebuilt every refresh.
    const avatar = createAvatar();

    const fail = (error: unknown) => {
      if (cancelled) return;
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    };

    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2000);
    const followCamera = () => {
      camera.position.set(body.x, body.y + 30, body.z + 40);
      camera.lookAt(body.x, body.y, body.z);
    };
    followCamera();

    const refresh = async () => {
      if (refreshing || !session || cancelled) return;
      refreshing = true;
      try {
        const nodes = await session.gameNodes();
        const gui = await session.gui();
        if (cancelled || !renderer) return;
        // The figure replaces the character's bare root part.
        const next = buildScene(nodes, {
          skip: (node) => node.name === "HumanoidRootPart",
        });
        next.add(avatar.group);
        if (scene) {
          scene.remove(avatar.group);
          disposeScene(scene);
        }
        scene = next;
        // The character is not an obstacle to itself.
        const characterParts = new Set(
          nodes
            .filter((node) => node.name === "HumanoidRootPart")
            .map((node) => node.id),
        );
        solids = collidableBoxes(nodes, characterParts);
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

    // Sends the character's position to the runtime, which fires Touched for
    // the parts it now overlaps. One call at a time; the latest position wins.
    const sync = async () => {
      if (!session || syncing) return;
      if (body.x === sent.x && body.y === sent.y && body.z === sent.z) return;
      syncing = true;
      const target = { x: body.x, y: body.y, z: body.z };
      try {
        await session.moveCharacter(target.x, target.y, target.z);
        sent = target;
      } catch (error) {
        // A Touched handler of the game failed. The character did move.
        sent = target;
        if (!cancelled) {
          setWarning(error instanceof Error ? error.message : String(error));
        }
      } finally {
        syncing = false;
      }
    };

    const loop = (now: number) => {
      if (cancelled || !renderer || !scene) return;
      const seconds = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0;
      lastFrame = now;

      let moveX = 0;
      let moveZ = 0;
      for (const key of pressed) {
        const dir = MOVE_KEYS[key];
        if (dir) {
          moveX += dir.x;
          moveZ += dir.z;
        }
      }
      body = stepCharacter(
        body,
        { moveX, moveZ, jump: pressed.has(JUMP_KEY) },
        seconds,
        solids,
      );
      if (body.y < VOID_Y) body = { ...spawn };
      avatar.update(
        {
          x: body.x,
          y: body.y,
          z: body.z,
          moveX,
          moveZ,
          grounded: body.grounded,
        },
        seconds,
      );
      void sync();
      followCamera();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (!MOVE_KEYS[key] && key !== JUMP_KEY) return;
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
        const origin = await session.characterPosition();
        body = { ...origin, vy: 0, grounded: false };
        spawn = { ...body };
        sent = origin;

        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(window.devicePixelRatio);
        // The canvas fills the container instead of sizing it, so the viewport
        // keeps the width of its card.
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.display = "block";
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
        if (cancelled) return;

        // The character spawns on the game's SpawnLocation, as in Roblox, and is
        // lifted clear of any part it would otherwise start inside.
        const point = spawnPoint(await session.gameNodes());
        body = unstick(
          {
            x: point?.x ?? body.x,
            y: point?.y ?? body.y,
            z: point?.z ?? body.z,
            vy: 0,
            grounded: false,
          },
          solids,
        );
        spawn = { ...body };
        await session.moveCharacter(body.x, body.y, body.z);
        sent = { x: body.x, y: body.y, z: body.z };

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
      if (scene) {
        scene.remove(avatar.group);
        disposeScene(scene);
      }
      avatar.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [program, runKey]);

  const boxes =
    state.kind === "ready" && size.width > 0 ? layoutGui(state.gui, size) : [];

  return (
    <div className="relative h-full min-h-[420px] w-full">
      <div ref={containerRef} className="absolute inset-0" />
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
          WASD / šipky: pohyb, mezerník: skok
        </p>
      ) : null}
      {state.kind === "ready" && warning ? (
        <p
          role="status"
          className="pointer-events-none absolute bottom-2 right-2 max-w-[70%] rounded bg-black/60 px-2 py-1 text-[11px] text-red-300"
        >
          Script error: {warning}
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

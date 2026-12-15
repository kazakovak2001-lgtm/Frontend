import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createRuntimeSession } from "@/runtime/robloxRuntime";
import { buildScene } from "@/runtime/threeScene";
import { layoutGui, type GuiElement } from "@/runtime/guiLayout";

type ViewportState =
  | { kind: "loading" }
  | { kind: "ready"; parts: number; gui: GuiElement[] }
  | { kind: "error"; message: string };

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

/**
 * Runs a Luau snippet in the browser runtime and renders the parts it creates,
 * with the GUI laid out over the 3D view. Errors from unsupported APIs are shown
 * as they are; nothing is hidden.
 */
export function GameViewport({ source }: { source: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<ViewportState>({ kind: "loading" });
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let frame = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let onResize: (() => void) | null = null;

    const start = async () => {
      setState({ kind: "loading" });
      const session = await createRuntimeSession();
      try {
        await session.join("Player");
        await session.run(source, "viewport");
        const nodes = await session.gameNodes();
        const gui = await session.gui();
        if (cancelled) return;

        const scene = buildScene(nodes);
        const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2000);
        camera.position.set(60, 60, 60);
        camera.lookAt(0, 0, 0);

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

        const loop = () => {
          if (cancelled || !renderer) return;
          renderer.render(scene, camera);
          frame = requestAnimationFrame(loop);
        };
        loop();
        setState({
          kind: "ready",
          gui,
          parts: nodes.filter(
            (node) =>
              node.className === "Part" || node.className === "SpawnLocation",
          ).length,
        });
      } catch (error) {
        if (!cancelled) {
          setState({
            kind: "error",
            message: error instanceof Error ? error.message : String(error),
          });
        }
      } finally {
        session.destroy();
      }
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (onResize) window.removeEventListener("resize", onResize);
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [source]);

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

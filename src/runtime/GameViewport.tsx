import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createRuntimeSession } from "@/runtime/robloxRuntime";
import { buildScene } from "@/runtime/threeScene";

type ViewportState =
  | { kind: "loading" }
  | { kind: "ready"; parts: number }
  | { kind: "error"; message: string };

/**
 * Runs a Luau snippet in the browser runtime and renders the parts it creates.
 * Errors from unsupported APIs are shown as they are; nothing is hidden.
 */
export function GameViewport({ source }: { source: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<ViewportState>({ kind: "loading" });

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
        await session.run(source, "viewport");
        const nodes = await session.gameNodes();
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

  return (
    <div className="relative h-full min-h-72 w-full">
      <div ref={containerRef} className="h-full w-full" />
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

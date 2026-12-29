import { useEffect, useRef } from "react";
import { canDraw3d, stageSettled } from "../lib/motion.js";

/** Fixed WebGL layer between section backgrounds and section content. */
export default function Stage({ videoRef, onFail }) {
  const canvas = useRef(null);
  useEffect(() => {
    let stop;
    let cancelled = false;
    const root = document.documentElement;
    const start = async () => {
      if (cancelled) return;
      if (!canDraw3d()) { stageSettled(); onFail(); return; }
      try {
        const { createStage } = await import("../gl/createStage.js");
        if (cancelled) return;
        const dispose = await createStage({ canvas: canvas.current, video: videoRef.current, onReady: () => root.classList.add("gl-ready"), onLost: onFail, onWarm: stageSettled });
        if (cancelled) dispose?.();
        else stop = dispose;
      } catch (e) {
        stageSettled();
        console.warn("3D stage unavailable, showing the static page instead.", e);
        if (!cancelled) onFail();
      }
    };
    const frame = requestAnimationFrame(() => setTimeout(start)); // the page shows first
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      root.classList.remove("gl-ready");
      stop?.();
    };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[1] h-screen w-full" style={{ height: "100lvh" }} />;
}

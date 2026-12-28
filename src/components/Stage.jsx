import { useEffect, useRef } from "react";

/** Fixed WebGL layer between section backgrounds and section content. */
export default function Stage({ videoRef, onFail }) {
  const canvas = useRef(null);
  useEffect(() => {
    let stop;
    let cancelled = false;
    const root = document.documentElement;
    import("../gl/createStage.js")
      .then(({ createStage }) => cancelled ? null : createStage({
        canvas: canvas.current,
        video: videoRef.current,
        onReady: () => root.classList.add("gl-ready"),
        onLost: onFail,
      }))
      .then((dispose) => {
        if (cancelled) dispose?.();
        else stop = dispose;
      })
      .catch((e) => {
        console.warn("3D stage unavailable, showing the static page instead.", e);
        if (!cancelled) onFail();
      });
    return () => {
      cancelled = true;
      root.classList.remove("gl-ready");
      stop?.();
    };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[1] h-screen w-full" style={{ height: "100lvh" }} />;
}

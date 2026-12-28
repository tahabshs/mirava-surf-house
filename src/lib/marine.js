import { useCallback, useEffect, useState } from "react";
import { SITE } from "../config/site.js";
import { fetchWaves } from "../../shared/waves.js";
import { api, site } from "./site.js";
import { stage } from "./stage.js";

const KEY = "mirava-waves";
const FRESH = 15 * 60 * 1000;

async function load() {
  try {
    const hit = JSON.parse(sessionStorage.getItem(KEY));
    if (hit && Date.now() - hit.saved < FRESH) return hit;
  } catch { /* storage unavailable: just fetch */ }
  const report = site.online ? await api("/waves") : await fetchWaves(SITE.coast);
  try { sessionStorage.setItem(KEY, JSON.stringify(report)); } catch { /* ignore */ }
  return report;
}

/** Live conditions: { status: "loading" | "ready" | "error", report, retry } */
export function useSurfReport() {
  const [state, set] = useState({ status: "loading", report: null });
  const run = useCallback(() => {
    let live = true;
    set({ status: "loading", report: null });
    load().then(
      (report) => {
        stage.swell = report.now.height; // the water on the page moves like the water outside
        if (live) set({ status: "ready", report });
      },
      () => live && set({ status: "error", report: null }),
    );
    return () => { live = false; };
  }, []);
  useEffect(run, [run]);
  return { ...state, retry: run };
}

/** 0..4, from gentle to very big. */
export const verdictIndex = (m) => [0.6, 1.25, 2, 3].filter((x) => m >= x).length;

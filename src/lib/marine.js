import { useCallback, useEffect, useState } from "react";
import { SITE } from "../config/site.js";
import { stage } from "./stage.js";

const KEY = "mirava-surf-report";
const FRESH = 15 * 60 * 1000;
const { lat, lon } = SITE.coast;
const at = `latitude=${lat}&longitude=${lon}&timezone=Africa%2FCasablanca`;
// Free without a key (non-commercial use only). With a key, the same data comes from the paid servers.
const KEY_PARAM = SITE.waveApiKey ? `&apikey=${encodeURIComponent(SITE.waveApiKey)}` : "";
const host = (name) => `https://${SITE.waveApiKey ? "customer-" : ""}${name}.open-meteo.com/v1`;
const MARINE = `${host("marine-api")}/marine?${at}&forecast_days=5&current=wave_height,wave_period,wave_direction,sea_surface_temperature&hourly=wave_height,wave_period,wave_direction${KEY_PARAM}`;
const WEATHER = `${host("api")}/forecast?${at}&current=wind_speed_10m${KEY_PARAM}`;

const getJson = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`Forecast request failed (${r.status})`);
  return r.json();
};

async function load() {
  try {
    const hit = JSON.parse(sessionStorage.getItem(KEY));
    if (hit && Date.now() - hit.saved < FRESH) return hit;
  } catch { /* storage unavailable: just fetch */ }

  // wind is a bonus; the report is still useful without it
  const [sea, air] = await Promise.all([getJson(MARINE), getJson(WEATHER).catch(() => null)]);
  const hours = sea.hourly.time
    .map((time, i) => ({ time, height: sea.hourly.wave_height[i], period: sea.hourly.wave_period[i], from: sea.hourly.wave_direction[i] }))
    .filter((x) => Number.isFinite(x.height));
  if (hours.length < 24 || !Number.isFinite(sea.current?.wave_height)) throw new Error("Forecast is incomplete");
  const report = {
    saved: Date.now(),
    now: {
      time: sea.current.time,
      height: sea.current.wave_height,
      period: sea.current.wave_period,
      from: sea.current.wave_direction,
      water: sea.current.sea_surface_temperature,
      wind: air?.current?.wind_speed_10m ?? null,
    },
    hours,
  };
  try { sessionStorage.setItem(KEY, JSON.stringify(report)); } catch { /* ignore */ }
  return report;
}

/** Live conditions: { status: "loading" | "ready" | "error", report, retry } */
export function useSurfReport() {
  const [state, set] = useState({ status: "loading", report: null });
  const run = useCallback(() => {
    set({ status: "loading", report: null });
    load().then(
      (report) => {
        stage.swell = report.now.height; // the water on the page moves like the water outside
        set({ status: "ready", report });
      },
      () => set({ status: "error", report: null }),
    );
  }, []);
  useEffect(run, [run]);
  return { ...state, retry: run };
}

/** 0..4, from gentle to very big. */
export const verdictIndex = (m) => [0.6, 1.25, 2, 3].filter((x) => m >= x).length;

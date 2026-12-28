// Open-Meteo addresses. The server calls them (one request serves every visitor and the key stays
// private); the page falls back to the free service when it is hosted without the server.
export function waveUrls({ lat, lon }, key = "") {
  const at = `latitude=${lat}&longitude=${lon}&timezone=Africa%2FCasablanca`;
  const auth = key ? `&apikey=${encodeURIComponent(key)}` : "";
  const host = (name) => `https://${key ? "customer-" : ""}${name}.open-meteo.com/v1`;
  return {
    sea: `${host("marine-api")}/marine?${at}&forecast_days=5&current=wave_height,wave_period,wave_direction,sea_surface_temperature&hourly=wave_height,wave_period,wave_direction${auth}`,
    air: `${host("api")}/forecast?${at}&current=wind_speed_10m${auth}`,
    days: `${host("marine-api")}/marine?${at}&forecast_days=16&daily=wave_height_max,wave_period_max${auth}`,
  };
}

const getJson = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`Forecast request failed (${r.status})`);
  return r.json();
};

export async function fetchWaves(coast, key) {
  const url = waveUrls(coast, key);
  // wind and the long-range days are a bonus; the report is still useful without them
  const [sea, air, long] = await Promise.all([getJson(url.sea), getJson(url.air).catch(() => null), getJson(url.days).catch(() => null)]);
  const hours = sea.hourly.time
    .map((time, i) => ({ time, height: sea.hourly.wave_height[i], period: sea.hourly.wave_period[i], from: sea.hourly.wave_direction[i] }))
    .filter((x) => Number.isFinite(x.height));
  if (hours.length < 24 || !Number.isFinite(sea.current?.wave_height)) throw new Error("Forecast is incomplete");
  const days = {};
  long?.daily?.time.forEach((d, i) => { if (Number.isFinite(long.daily.wave_height_max[i])) days[d] = long.daily.wave_height_max[i]; });
  return {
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
    days,
  };
}

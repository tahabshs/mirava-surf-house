import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUpRight } from "lucide-react";
import { facilityName } from "../../shared/facilities.js";
import { useT } from "../i18n/index.jsx";
import { fill } from "../i18n/usePages.js";
import { formatDate, formatMetres } from "../lib/format.js";
import { useSurfReport, verdictIndex } from "../lib/marine.js";
import { useImmersive, useScene } from "../lib/motion.js";
import { isMood, photo, site } from "../lib/site.js";
import { Link } from "../router.jsx";
import BoardSvg from "../components/BoardSvg.jsx";
import { HouseTour } from "../components/House.jsx";
import { Lines } from "../components/ui.jsx";
import { BookButton, Money, PageTitle, Photo, PriceList, useLocal } from "./parts.jsx";

/* ---------- rooms ---------- */

function RoomRow({ room, index, copy }) {
  const local = useLocal();
  const { lang } = useT();
  const immersive = useImmersive();
  const r = copy.rooms;
  const shared = room.kind === "shared";
  const slot = shared ? "s6" : "s2"; // mood image until the room has its own photos
  const own = room.photos[0];
  const ref = useScene((el) => {
    const q = gsap.utils.selector(el);
    gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: el, start: "top 78%", end: "top 12%", scrub: 0.6 } })
      .to(q("[data-l]"), { rotateY: -104 }, 0).to(q("[data-r]"), { rotateY: 104 }, 0)
      .fromTo(q("[data-room]"), { scale: 1.35 }, { scale: 1.02 }, 0);
  });
  return (
    <article ref={ref} className="gutter grid items-center gap-10 py-14 md:grid-cols-2 md:gap-[8vw] md:py-20">
      <div className={index % 2 ? "md:order-2" : ""}>
        <div className="arch relative mx-auto aspect-[3/4] max-w-md bg-ink [perspective:1100px]">
          <img data-room src={own || photo(slot)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          {immersive && <><span data-l className="door door-l" /><span data-r className="door door-r" /></>}
        </div>
        {!own && isMood(slot) && <p className="mx-auto mt-4 max-w-md text-sm">{copy.common.mood}</p>}
      </div>
      <div>
        <h2 className="display h-lg">{local(room.name)}</h2>
        <p className="mt-5 max-w-lg text-xl leading-relaxed">{local(room.text)}</p>
        <ul className="mt-7 space-y-1.5 text-lg">
          <li>{shared ? r.shared : r.private}</li>
          <li>{fill(shared ? r.beds : r.rooms, { n: room.units })}{!shared && `, ${fill(r.sleeps, { n: room.capacity })}`}</li>
          <li>{room.bath === "shared" ? r.bathShared : r.bathPrivate}</li>
        </ul>
        {room.facilities.length > 0 && <ul className="mt-6 grid max-w-lg gap-x-8 border-t border-ink/25 sm:grid-cols-2">{room.facilities.map((f) => <li key={f} className="border-b border-ink/25 py-2.5">{facilityName(f, lang)}</li>)}</ul>}
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5">
          <p className="text-lg">{copy.common.from} <Money value={room.price} className="display text-3xl" /> <span className="block">/ {copy.common.night}, {shared ? copy.common.bed : copy.common.room}</span></p>
          <BookButton query={`?room=${room.id}`}>{r.check}</BookButton>
        </div>
        {room.photos.length > 1 && <div className="mt-8 grid grid-cols-3 gap-2">{room.photos.slice(1, 7).map((p) => <img key={p} src={p} alt="" loading="lazy" className="aspect-square w-full object-cover" />)}</div>}
      </div>
    </article>
  );
}
export function Rooms({ copy }) {
  return (
    <>
      <PageTitle h={copy.rooms.h} p={copy.rooms.p} />
      {site.rooms.map((r, i) => <RoomRow key={r.id} room={r} index={i} copy={copy} />)}
      {!site.rooms.length && <p className="gutter pb-24 text-xl">{copy.rooms.empty} <Link to="info" className="link font-semibold">{copy.common.ask}</Link></p>}
      <div className="h-16" />
    </>
  );
}

/* ---------- surf ---------- */

export function Surf({ copy }) {
  const { t, lang } = useT();
  const surf = useSurfReport();
  const s = copy.surf;
  const now = surf.report?.now;
  return (
    <>
      <PageTitle h={s.h} p={s.p}><BookButton>{s.book}</BookButton></PageTitle>
      <div className="relative">
        <img src={photo("q")} alt="" className="h-[62svh] w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 to-transparent to-70%" />
        <div className="gutter absolute inset-x-0 bottom-8 text-foam">
          {surf.status !== "off" && <p>{s.now}</p>}
          {surf.status === "off" ? null : now ? <p className="mt-1 flex flex-wrap items-baseline gap-x-6"><bdi className="display h-xl">{formatMetres(now.height, lang)}</bdi><span className="max-w-xs text-lg leading-snug">{t.report.verdict[verdictIndex(now.height)]}</span></p>
            : <p className="mt-1 text-xl">{surf.status === "error" ? t.report.error : t.report.loading}</p>}
        </div>
      </div>
      {isMood("q") && <p className="gutter mt-3 text-sm">{copy.common.mood}</p>}
      <ol className="gutter grid gap-12 py-20 md:grid-cols-3 md:gap-10 md:py-28">
        {s.levels.map(([name, text], i) => (
          <li key={name} data-rise style={{ "--i": i }}>
            <svg aria-hidden="true" viewBox="0 0 200 60" className="w-40 text-glass"><path d={`M2 56C40 56 60 ${44 - i * 18} 100 ${40 - i * 18}s60 ${16 + i * 18} 98 ${16 + i * 18}`} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg>
            <h2 className="display h-md mt-4">{name}</h2>
            <p className="mt-3 text-lg leading-relaxed">{text}</p>
          </li>
        ))}
      </ol>
      <div className="gutter pb-20"><h2 className="display h-lg mb-8">{copy.common.prices}</h2><PriceList category="surf" copy={copy} /></div>
      <div className="bg-petrol text-foam">
        <div className="gutter py-20 md:py-28">
          <h2 className="display h-lg">{s.boards}</h2>
          <div className="mt-12 grid gap-12 sm:grid-cols-3">
            {t.boards.list.map(([name, size, who, , waves], i) => (
              <article key={name}>
                <div className="flex h-64 items-end"><BoardSvg index={i} /></div>
                <h3 className="display h-md mt-5">{name} <bdi className="text-sun">{size}</bdi></h3>
                <p className="mt-2 font-semibold">{who}</p>
                <p>{t.boards.waves}: {waves}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------- experiences ---------- */

export function Experiences({ copy }) {
  const e = copy.experiences;
  const shots = ["s1", "s3", "poster"];
  return (
    <>
      <PageTitle h={e.h} p={e.p}><BookButton>{e.book}</BookButton></PageTitle>
      {e.list.slice(0, 3).map(([name, text], i) => (
        <section key={name} className={`grid items-center gap-8 py-10 md:grid-cols-12 md:py-14 ${i % 2 ? "" : "bg-clay/10"}`}>
          <div className={i % 2 ? "md:order-2 md:col-span-6 md:col-start-7" : "md:col-span-7"}><Photo bleed slot={shots[i]} copy={copy} className="h-[56svh]" style={{ objectPosition: "50% 60%" }} /></div>
          <div className={`px-5 md:px-10 ${i % 2 ? "md:col-span-6" : "md:col-span-5"}`}><h2 className="display h-lg">{name}</h2><p className="mt-5 max-w-md text-xl leading-relaxed">{text}</p></div>
        </section>
      ))}
      <section className="pt-16">
        <div className="gutter pb-10"><h2 className="display h-lg">{e.list[3][0]}</h2><p className="mt-5 max-w-md text-xl leading-relaxed">{e.list[3][1]}</p></div>
        <HouseTour here="cinema" copy={copy.common} />
      </section>
      <div className="gutter py-20 md:py-28"><h2 className="display h-lg mb-8">{copy.common.prices}</h2><PriceList category="experiences" copy={copy} /></div>
    </>
  );
}

/* ---------- food, beauty, rooftop ---------- */

export function Food({ copy }) {
  const f = copy.food;
  const hours = { restaurant: site.hours.restaurant, buffet: site.hours.buffet };
  return (
    <>
      <PageTitle h={f.h} p={f.p} />
      <HouseTour here="restaurant" copy={copy.common} />
      <div className="gutter grid gap-14 py-20 md:grid-cols-2 md:gap-20 md:py-28">
        {["restaurant", "buffet"].map((k, i) => (
          <section key={k} data-rise style={{ "--i": i }} className={i ? "md:mt-28" : ""}>
            <h2 className="display h-lg">{f[k][0]}</h2>
            <p className="mt-5 max-w-md text-xl leading-relaxed">{f[k][1]}</p>
            <p className="mt-6"><span className="block text-sm">{f.hours}</span><strong className="text-lg">{hours[k] || copy.common.soon}</strong></p>
          </section>
        ))}
      </div>
      <div className="gutter pb-16"><PriceList category="food" copy={copy} /></div>
      <p className="gutter pb-24"><Link to="farm" className="link inline-flex items-center gap-2 text-xl font-semibold">{f.farm}<ArrowUpRight size={20} className="rtl:-scale-x-100" /></Link></p>
    </>
  );
}

export function Beauty({ copy }) {
  const b = copy.beauty;
  return (
    <>
      <PageTitle h={b.h} p={b.p}><BookButton>{b.book}</BookButton></PageTitle>
      <HouseTour here="beauty" copy={copy.common} />
      <div className="gutter py-20 md:py-28"><PriceList category="beauty" copy={copy} /></div>
    </>
  );
}

export function Rooftop({ copy }) {
  const { lang } = useT();
  const local = useLocal();
  const r = copy.rooftop;
  return (
    <>
      <PageTitle h={r.h} p={r.p} />
      <HouseTour here="roof" copy={copy.common} />
      <div className="mt-16 bg-ink text-foam">
        <div className="gutter py-20 md:py-28">
          <Lines lines={[r.next]} className="h-lg" />
          {site.events.length ? (
            <ol className="mt-12">
              {site.events.map((e) => (
                <li key={e.id} data-rise className="grid gap-x-10 gap-y-2 border-t border-foam/30 py-7 md:grid-cols-[14rem_1fr_1.2fr] md:items-baseline">
                  <time dateTime={e.date} className="text-lg text-sun">{formatDate(e.date, lang, { weekday: "long", day: "numeric", month: "long" })}{e.time && ` ${r.at} ${e.time}`}</time>
                  <h3 className="display h-md">{local(e.title)}</h3>
                  <p className="text-lg text-foam/85">{local(e.text)}</p>
                </li>
              ))}
            </ol>
          ) : <p className="mt-8 max-w-lg text-xl leading-relaxed">{r.none} <Link to="info" className="link font-semibold text-sun">{copy.common.ask}</Link></p>}
        </div>
      </div>
    </>
  );
}

/* ---------- the farm ---------- */

const FURROWS = Array.from({ length: 9 }, (_, i) => 500 + (i - 4) * 46);
export function Farm({ copy }) {
  const f = copy.farm;
  const field = useRef(null);
  const immersive = useImmersive();
  useEffect(() => {
    if (!immersive) return;
    const ctx = gsap.context(() => {
      gsap.fromTo("[data-plant]", { scaleY: 0 }, { scaleY: 1, transformOrigin: "50% 100%", stagger: 0.03, ease: "back.out(1.6)", scrollTrigger: { trigger: field.current, start: "top 82%", end: "bottom 70%", scrub: 0.5 } });
      gsap.fromTo("[data-farm-sun]", { y: 90 }, { y: -20, ease: "none", scrollTrigger: { trigger: field.current, start: "top bottom", end: "bottom top", scrub: true } });
    }, field);
    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [immersive]);
  return (
    <>
      <PageTitle h={f.h} p={f.p} />
      <svg ref={field} aria-hidden="true" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMax slice" className="block h-[56svh] w-full">
        <path d="M0 0h1000v420H0z" fill="#f6c99b" /><circle data-farm-sun cx="700" cy="150" r="62" fill="#fff0c9" />
        <path d="M0 190C160 120 300 150 460 176s330-60 540-20v264H0z" fill="#c9764d" /><path d="M0 236c220-40 420-10 620-22s260-26 380-8v214H0z" fill="#9c4124" />
        {FURROWS.map((x, i) => <path key={x} d={`M${x} 226L${500 + (i - 4) * 190} 420`} stroke="#7a2f1a" strokeWidth="5" />)}
        {[250, 292, 346, 408].flatMap((y, row) => FURROWS.slice(0, -1).map((x, i) => {
          const t = (y - 226) / 194; const px = x + 23 + t * ((i - 3.5) * 144); const s = 0.5 + t;
          return <g key={`${row}-${i}`} transform={`translate(${px} ${y}) scale(${s})`}><path data-plant d="M0 0C-3-12-16-12-18-22-6-22-1-16 0-8 1-18 6-28 18-28 18-14 8-12 0 0z" fill={(i + row) % 3 ? "#1c7f72" : "#6fa05a"} /></g>;
        }))}
      </svg>
      <ul className="gutter grid grid-cols-2 gap-x-8 gap-y-12 py-20 md:grid-cols-4 md:py-28">
        {f.list.map(([name, text], i) => <li key={name} data-rise style={{ "--i": i }}><h2 className="display h-md">{name}</h2><p className="mt-2 text-lg">{text}</p></li>)}
      </ul>
      <p className="gutter pb-24 text-lg">{f.note}</p>
    </>
  );
}

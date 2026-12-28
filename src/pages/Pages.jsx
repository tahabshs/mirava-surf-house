import { lazy, Suspense, useEffect } from "react";
import { ImmersiveContext, useReveals, useSmoothScroll } from "../lib/motion.js";
import { useT } from "../i18n/index.jsx";
import { fill, usePages } from "../i18n/usePages.js";
import { site } from "../lib/site.js";
import { Link } from "../router.jsx";
import Nav from "../components/Nav.jsx";
import { Floating, Footer } from "../sections/Contact.jsx";
import { Beauty, Experiences, Farm, Food, Rooftop, Rooms, Surf } from "./House.jsx";
import { Groups, Info, Legal } from "./Practical.jsx";

const Book = lazy(() => import("../booking/Book.jsx"));
const Booking = lazy(() => import("../booking/Booking.jsx"));
const PAGES = { rooms: Rooms, surf: Surf, experiences: Experiences, food: Food, beauty: Beauty, rooftop: Rooftop, farm: Farm, groups: Groups, info: Info, terms: Legal, cancellation: Legal, privacy: Legal, legal: Legal, book: Book, booking: Booking };
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const FORMS = ["book", "booking"]; // native scrolling where people type

function NotFound({ copy }) {
  return (
    <div className="gutter flex min-h-[80svh] flex-col justify-center">
      <h1 className="display h-xl max-w-[9em]">{copy.common.notFound[0]}</h1>
      <p className="mt-6 text-xl">{copy.common.notFound[1]}</p>
      <p className="mt-8"><Link to="" className="link font-semibold">{copy.common.home}</Link></p>
    </div>
  );
}

/** Inside the house: sand and terracotta, where the home page is all ocean. */
export default function Pages({ page }) {
  const { lang } = useT();
  const copy = usePages();
  const Page = PAGES[page] || NotFound;
  useSmoothScroll(!calm.matches && !FORMS.includes(page));
  useReveals(true, `${page}-${lang}`);
  useEffect(() => { document.documentElement.classList.add("indoors"); return () => document.documentElement.classList.remove("indoors"); }, []);
  return (
    <ImmersiveContext.Provider value={!calm.matches}>
      <Nav page={page || "missing"} />
      <main className="tadelakt min-h-screen pt-[72px] text-ink">
        {site.mode !== "live" && site.online && ["rooms", "surf", "beauty", "food", "experiences", "book", "booking"].includes(page) && (
          <p className="gutter bg-sun py-2.5 text-center text-sm font-semibold">{copy.common.test}</p>
        )}
        <Suspense fallback={<div className="min-h-[80svh]" />}><Page page={page} copy={copy} fill={fill} /></Suspense>
      </main>
      <Footer />
      {page !== "book" && <Floating />}
    </ImmersiveContext.Provider>
  );
}

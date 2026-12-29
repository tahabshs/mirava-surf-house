import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useT } from "./i18n/index.jsx";
import { forget3d, goTo, ImmersiveContext, LOW_SCREEN, useReveals, useSmoothScroll, wantsImmersive } from "./lib/motion.js";
import { useSurfReport } from "./lib/marine.js";
import Intro from "./components/Intro.jsx";
import Nav from "./components/Nav.jsx";
import Stage from "./components/Stage.jsx";
import Dive from "./sections/Dive.jsx";
import SurfReport from "./sections/SurfReport.jsx";
import Wave from "./sections/Wave.jsx";
import Boards from "./sections/Boards.jsx";
import Stay from "./sections/Stay.jsx";
import Experiences from "./sections/Experiences.jsx";
import Evening from "./sections/Evening.jsx";
import Gallery from "./sections/Gallery.jsx";
import Location from "./sections/Location.jsx";
import { Contact, Floating, Footer } from "./sections/Contact.jsx";

export default function App() {
  const { lang } = useT();
  const [immersive, setImmersive] = useState(wantsImmersive);
  const [ready, setReady] = useState(false);
  const video = useRef(null);
  const surf = useSurfReport();

  useSmoothScroll(immersive);
  useReveals(ready, `${lang}-${immersive}`);
  const onReady = useCallback(() => setReady(true), []);
  const onFail = useCallback(() => { forget3d(); setImmersive(false); }, []);

  // The phone is turned: the calm page suits a low screen, the scenes a high one.
  useEffect(() => {
    const low = window.matchMedia(LOW_SCREEN);
    const turn = () => setImmersive(wantsImmersive());
    low.addEventListener("change", turn);
    return () => low.removeEventListener("change", turn);
  }, []);

  // Section heights depend on language and fonts; keep every scroll scene in step.
  useEffect(() => {
    let live = true;
    const refresh = () => live && ScrollTrigger.refresh();
    const raf = requestAnimationFrame(refresh);
    document.fonts?.ready.then(refresh);
    return () => { live = false; cancelAnimationFrame(raf); };
  }, [lang, immersive, surf.status]);

  // Deep links such as /#stay
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!ready || !id) return;
    let timer;
    document.fonts.ready.then(() => {
      ScrollTrigger.refresh();
      timer = setTimeout(() => goTo(id, true), 60); // after the refresh has restored its scroll position
    });
    return () => clearTimeout(timer);
  }, [ready]);

  return (
    <ImmersiveContext.Provider value={immersive}>
      <Intro onDone={onReady} />
      <Nav />
      {immersive && <Stage videoRef={video} onFail={onFail} />}
      <main>
        <Dive ready={ready} surf={surf} videoRef={video} />
        {surf.status !== "off" && <SurfReport surf={surf} />}
        <Wave rises={surf.status === "off"} />
        <Boards />
        <Stay />
        <Experiences />
        <Evening />
        <Gallery />
        <Location />
        <Contact />
      </main>
      <Footer />
      <Floating />
    </ImmersiveContext.Provider>
  );
}

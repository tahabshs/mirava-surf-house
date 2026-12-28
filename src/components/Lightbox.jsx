import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { useScrollLock } from "../lib/motion.js";

const CTRL = "absolute grid h-12 w-12 place-items-center rounded-full bg-ink/70 text-foam transition-colors hover:bg-sun hover:text-ink";

/** Native <dialog>: focus trapping, Escape and focus return come for free. */
export default function Lightbox({ images, index, onIndex, onClose }) {
  const { t, lang } = useT();
  const dialog = useRef(null);
  const step = (d) => onIndex((index + d + images.length) % images.length);
  useScrollLock(true);
  useEffect(() => { dialog.current.showModal(); }, []);
  const keys = (e) => {
    const forward = lang === "ar" ? "ArrowLeft" : "ArrowRight";
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") step(e.key === forward ? 1 : -1);
  };
  return (
    <dialog ref={dialog} aria-label={t.gal.h} onClose={onClose} onKeyDown={keys} onClick={(e) => e.target === e.currentTarget && dialog.current.close()}
      className="m-0 h-full max-h-none w-full max-w-none bg-ink/95 p-0 text-foam backdrop:bg-ink">
      <div className="grid h-full place-items-center p-4" onClick={(e) => e.target === e.currentTarget && dialog.current.close()}>
        <img src={images[index].src} alt={`${t.gal.tag} ${index + 1} / ${images.length}`} className="max-h-[86vh] max-w-full object-contain" />
      </div>
      <button type="button" autoFocus onClick={() => dialog.current.close()} aria-label={t.close} className={`${CTRL} end-4 top-4`}><X /></button>
      <button type="button" onClick={() => step(-1)} aria-label={t.gal.prev} className={`${CTRL} start-3 top-1/2 -translate-y-1/2`}><ChevronLeft className="rtl:rotate-180" /></button>
      <button type="button" onClick={() => step(1)} aria-label={t.gal.next} className={`${CTRL} end-3 top-1/2 -translate-y-1/2`}><ChevronRight className="rtl:rotate-180" /></button>
    </dialog>
  );
}

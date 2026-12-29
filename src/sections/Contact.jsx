import { Instagram, MessageCircle } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { SITE, hasWhatsApp, waLink } from "../config/site.js";
import { go } from "../lib/motion.js";
import { Lines, Swash } from "../components/ui.jsx";
import { LangSwitch, MORE } from "../components/Nav.jsx";
import { Link } from "../router.jsx";
import { site, words } from "../lib/site.js";
import { Logo } from "../components/Logo.jsx";
import ContactForm from "../components/ContactForm.jsx";

function Channel({ icon: Icon, label, text, href }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4">
      <Icon size={24} aria-hidden="true" />
      <span>
        <span className="link block w-fit text-xl font-semibold">{label}</span>
        <span className="text-foam/90">{text}</span>
      </span>
    </a>
  );
}

export function Contact() {
  const { t } = useT();
  const c = t.contact;
  return (
    <section id="contact" className="section">
      <div className="bg bg-[#17695f]"><Swash className="text-[#17695f]" flip /></div>
      <div className="content gutter pb-28 pt-24 md:pb-40 md:pt-36">
        <Lines lines={c.h} className="h-lg" />
        <div className="mt-16 grid gap-14 lg:mt-28 lg:grid-cols-[1fr_1.35fr] lg:gap-20">
          <div className="pe-20 md:pe-0">{/* on phones the board stands beside these lines */}
            <p data-rise className="max-w-md text-xl leading-relaxed">{c.p}</p>
            <div data-rise className="mt-10 space-y-6">
              <Channel icon={MessageCircle} label={c.wa[0]} text={c.wa[1]} href={hasWhatsApp ? waLink(c.waMsg) : ""} />
              <Channel icon={Instagram} label={c.ig[0]} text={c.ig[1]} href={SITE.instagramUrl} />
            </div>
            <p data-rise className="mt-10"><Link to="groups" className="link font-semibold">{t.contact.groups}</Link></p>
          </div>
          <div className="bg-ink p-6 sm:p-10"><ContactForm /></div>
        </div>
      </div>
    </section>
  );
}

/** The name across the whole footer: the logo, or large letters that always fit the width. */
function BigName() {
  const { lang } = useT();
  const { house } = words(lang);
  if (site.property.logoWord) return <Logo className="mx-auto w-full max-w-[900px]" loading="lazy" />;
  return <p className="display text-center text-sand" style={{ fontSize: `clamp(2rem, ${Math.round(130 / Math.max(6, house.length))}vw, 11rem)` }}>{house}</p>;
}

export function Footer() {
  const { t, lang } = useT();
  return (
    <footer className="gutter relative z-[2] bg-ink pb-24 pt-20 md:pb-10">
      <BigName />
      <div className="mt-16 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <nav aria-label="Footer">
          <ul className="flex max-w-lg flex-wrap gap-x-6 gap-y-2">
            {MORE.map((p) => <li key={p}><Link to={p} className="inline-block py-1 transition-colors hover:text-sun">{t.pages[p]}</Link></li>)}
            <li><a href="#gallery" onClick={go("gallery")} className="inline-block py-1 transition-colors hover:text-sun">{t.nav.gallery}</a></li>
            {[["Instagram", SITE.instagramUrl], ["Facebook", SITE.facebookUrl], ["TikTok", SITE.tiktokUrl]].map(([name, url]) => url && <li key={name}><a href={url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 transition-colors hover:text-sun">{name}</a></li>)}
            <li><Link to="book" className="inline-block py-1 font-semibold text-sun">{t.nav.book}</Link></li>
          </ul>
        </nav>
        <LangSwitch className="-ms-1.5" />
      </div>
      <div className="mt-8 flex flex-wrap justify-between gap-x-8 gap-y-2 text-sm text-foam/75">
        <p>© {new Date().getFullYear()} {words(lang).houseFull}. {t.foot.rights}</p>
        <p>{t.loc.addr}</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {["terms", "cancellation", "privacy", "legal"].map((p) => <li key={p}><Link to={p} className="hover:text-sun">{t.pages[p]}</Link></li>)}
        </ul>
      </div>
    </footer>
  );
}

/** Quick WhatsApp button on phones, once a number is configured. */
export function Floating() {
  const { t } = useT();
  if (!hasWhatsApp) return null;
  return (
    <a href={waLink(t.contact.waMsg)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"
      className="fixed bottom-5 end-5 z-30 grid h-14 w-14 place-items-center rounded-full bg-sun text-ink shadow-xl md:hidden">
      <MessageCircle />
    </a>
  );
}

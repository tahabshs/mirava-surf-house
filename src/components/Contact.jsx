import { useEffect, useState } from "react";
import { MessageCircle, Instagram, Mail, ChevronUp } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { SITE, waLink } from "../config/site.js";
import { Lines, go } from "./ui.jsx";
import { LangSwitch } from "./Nav.jsx";

function Form() {
  const { t } = useT();
  const f = t.contact.f;
  const [v, setV] = useState({ name: "", email: "", subject: "", message: "" });
  const [err, setErr] = useState({}),
    [st, setSt] = useState("idle");
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    Object.keys(v).forEach((k) => {
      if (!v[k].trim()) er[k] = f.req;
    });
    if (!er.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
      er.email = f.bad;
    setErr(er);
    if (Object.keys(er).length) return;
    const { serviceId, templateId, publicKey } = SITE.emailjs;
    if (!serviceId || !templateId || !publicKey) {
      setSt("cfg");
      return;
    }
    setSt("sending");
    try {
      const emailjs = (await import("@emailjs/browser")).default;
      await emailjs.send(
        serviceId,
        templateId,
        {
          from_name: v.name,
          reply_to: v.email,
          subject: v.subject,
          message: v.message,
        },
        { publicKey },
      );
      setSt("ok");
      setV({ name: "", email: "", subject: "", message: "" });
    } catch {
      setSt("err");
    }
  };
  const field = (k, type = "text") => (
    <div>
      <label htmlFor={"f-" + k} className="text-xs tracking-wide text-ivory/60">
        {f[k]}
      </label>
      <input
        id={"f-" + k}
        type={type}
        value={v[k]}
        onChange={set(k)}
        aria-invalid={!!err[k]}
        aria-describedby={err[k] ? "e-" + k : undefined}
        autoComplete={k === "name" ? "name" : k === "email" ? "email" : "off"}
        className="mt-1 w-full border-0 border-b border-ivory/30 bg-transparent py-3 text-base text-ivory focus:border-gold focus:outline-none"
      />
      {err[k] && (
        <p id={"e-" + k} className="mt-1 text-sm text-sand">
          {err[k]}
        </p>
      )}
    </div>
  );
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {field("name")}
        {field("email", "email")}
      </div>
      {field("subject")}
      <div>
        <label
          htmlFor="f-message"
          className="text-xs tracking-wide text-ivory/60"
        >
          {f.message}
        </label>
        <textarea
          id="f-message"
          rows="4"
          value={v.message}
          onChange={set("message")}
          aria-invalid={!!err.message}
          className="mt-1 w-full resize-none border-0 border-b border-ivory/30 bg-transparent py-3 text-base text-ivory focus:border-gold focus:outline-none"
        />
        {err.message && <p className="mt-1 text-sm text-sand">{err.message}</p>}
      </div>
      <button
        type="submit"
        disabled={st === "sending"}
        className="btn text-ivory disabled:opacity-50"
      >
        {st === "sending" ? f.sending : f.send}
      </button>
      <p
        role="status"
        aria-live="polite"
        className={`text-sm ${st === "ok" ? "text-gold" : "text-sand"}`}
      >
        {st === "ok" && f.ok}
        {st === "err" && f.err}
        {st === "cfg" && f.cfg}
      </p>
    </form>
  );
}

export function Contact() {
  const { t } = useT();
  const c = t.contact;
  const opt =
    "group flex items-center gap-4 border-b border-ivory/20 py-5 transition-colors hover:text-gold";
  return (
    <section
      id="contact"
      className="bg-abyss px-6 py-28 md:px-14 md:py-44 lg:px-24"
    >
      <div className="mx-auto max-w-[1500px]">
        <Lines
          lines={c.h}
          className="font-serif font-light leading-[1] text-[clamp(2.8rem,8vw,7.5rem)]"
        />
        <p data-fade className="mt-8 max-w-lg text-lg text-ivory/80">
          {c.p}
        </p>
        <div className="mt-16 grid gap-16 lg:grid-cols-2">
          <div>
            <a
              href={waLink(c.waMsg)}
              target="_blank"
              rel="noopener noreferrer"
              className={opt}
            >
              <MessageCircle size={22} />
              <span className="font-serif text-3xl">{c.wa[0]}</span>
              <span className="ms-auto text-sm text-ivory/60">{c.wa[1]}</span>
            </a>
            {SITE.instagramUrl ? (
              <a
                href={SITE.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={opt}
              >
                <Instagram size={22} />
                <span className="font-serif text-3xl">{c.ig[0]}</span>
                <span className="ms-auto text-sm text-ivory/60">{c.ig[1]}</span>
              </a>
            ) : (
              <div className={opt + " opacity-50"} aria-disabled="true">
                <Instagram size={22} />
                <span className="font-serif text-3xl">{c.ig[0]}</span>
                <span className="ms-auto text-sm">{c.soon}</span>
              </div>
            )}
            <a
              href="#contact-form"
              onClick={go("contact-form")}
              className={opt}
            >
              <Mail size={22} />
              <span className="font-serif text-3xl">{c.em[0]}</span>
              <span className="ms-auto text-sm text-ivory/60">{c.em[1]}</span>
            </a>
          </div>
          <div id="contact-form" className="scroll-mt-28">
            <Form />
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  const { t } = useT();
  const links = ["home", "stay", "surf", "experiences", "gallery", "contact"];
  return (
    <footer className="bg-[#00111A] px-6 py-14 md:px-14 lg:px-24">
      <div className="mx-auto grid max-w-[1500px] gap-10 md:grid-cols-3">
        <div>
          <img
            src="/assets/logo-word.webp"
            alt="Mirava Surfhouse"
            width="240"
            height="62"
            loading="lazy"
            className="logo-fade h-14 w-auto"
          />
          <p className="mt-4 max-w-xs text-sm text-ivory/60">{t.loc.addr}</p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-3 text-sm">
            {links.map((id) => (
              <li key={id}>
                <a
                  href={"#" + id}
                  onClick={go(id)}
                  className="text-ivory/70 hover:text-gold"
                >
                  {t.nav[id]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-4 text-sm">
          <div className="flex gap-5">
            <a
              href={waLink(t.contact.waMsg)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              className="hover:text-gold"
            >
              <MessageCircle size={20} />
            </a>
            {SITE.instagramUrl && (
              <a
                href={SITE.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="hover:text-gold"
              >
                <Instagram size={20} />
              </a>
            )}
          </div>
          <LangSwitch />
          <div className="flex gap-5 text-ivory/50">
            {SITE.legalUrl && (
              <a href={SITE.legalUrl} className="hover:text-gold">
                {t.foot.legal}
              </a>
            )}
            {SITE.privacyUrl && (
              <a href={SITE.privacyUrl} className="hover:text-gold">
                {t.foot.privacy}
              </a>
            )}
          </div>
        </div>
      </div>
      <p className="mx-auto mt-12 max-w-[1500px] border-t border-ivory/10 pt-6 text-xs text-ivory/40">
        © {new Date().getFullYear()} Mirava Surfhouse. {t.foot.rights}
      </p>
    </footer>
  );
}

export function Floating() {
  const { t } = useT();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const f = () => setShow(window.scrollY > 900);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <>
      <a
        href={waLink(t.contact.waMsg)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp"
        className="fixed bottom-5 end-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-gold text-abyss shadow-lg transition-transform hover:scale-105 md:hidden"
      >
        <MessageCircle />
      </a>
      <button
        onClick={go("home")}
        aria-label={t.top}
        tabIndex={show ? 0 : -1}
        className={`fixed bottom-5 start-5 z-40 hidden h-12 w-12 place-items-center border border-gold/60 bg-ocean/90 text-gold transition-all duration-500 hover:bg-gold hover:text-abyss md:grid ${show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}
      >
        <ChevronUp size={20} />
      </button>
    </>
  );
}

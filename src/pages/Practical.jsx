import { ArrowUpRight, Plus } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { fill } from "../i18n/usePages.js";
import { hasWhatsApp, mapsEmbed, mapsLink, SITE, waLink } from "../config/site.js";
import { site } from "../lib/site.js";
import { Link } from "../router.jsx";
import ContactForm from "../components/ContactForm.jsx";
import { EmailForm, useEmailForm } from "../components/EmailForm.jsx";
import { Button, Lines } from "../components/ui.jsx";
import { PageTitle, Photo } from "./parts.jsx";

/* ---------- groups and honeymoons ---------- */

export function Groups({ copy }) {
  const { t } = useT();
  const g = copy.groups;
  const c = t.contact.f;
  const form = useEmailForm({
    fields: [
      { name: "kind", label: g.f.kind, options: g.kinds, half: true },
      { name: "people", label: g.f.people, type: "number", min: 1, max: 200, inputMode: "numeric", half: true },
      { name: "arrival", label: g.f.arrival, type: "date", optional: true, half: true },
      { name: "nights", label: g.f.nights, type: "number", min: 1, max: 60, inputMode: "numeric", optional: true, half: true },
      { name: "name", label: c.name, autoComplete: "name", half: true },
      { name: "email", label: c.email, type: "email", autoComplete: "email", half: true },
      { name: "phone", label: g.f.phone, type: "tel", autoComplete: "tel", optional: true },
      { name: "message", label: g.f.message, rows: 4, optional: true },
    ],
    subject: (v) => `Demande de devis : ${v.kind}, ${v.people} pers.`,
  });
  return (
    <>
      <PageTitle h={g.h} p={g.p} />
      <div className="grid lg:grid-cols-[1fr_1.15fr]">
        <div className="gutter grid content-start gap-12 pb-14 sm:grid-cols-2 lg:grid-cols-1">
          {g.cards.map(([name, text], i) => (
            <section key={name} className={i ? "lg:ms-[18%]" : "lg:me-[18%]"}>
              <Photo slot={i ? "s3" : "s1"} copy={copy} className="aspect-[4/3]" />
              <h2 className="display h-md mt-4">{name}</h2><p className="mt-2 text-lg">{text}</p>
            </section>
          ))}
        </div>
        <div className="bg-ink px-5 py-14 text-foam md:px-14 md:py-20"><EmailForm form={form} send={g.send} /></div>
      </div>
    </>
  );
}

/* ---------- practical info ---------- */

export function Info({ copy }) {
  const { t } = useT();
  const i = copy.info;
  const { rules, hours } = site;
  const values = { min: rules.minNights, minMa: rules.minNightsMoroccan, deposit: rules.depositPercent };
  return (
    <>
      <div className="gutter pb-12 pt-14 md:pt-20"><Lines as="h1" lines={i.h} className="h-xl" /></div>
      <section className="grid lg:grid-cols-2">
        <iframe title={t.loc.addr} src={mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-[360px] w-full border-0 bg-glass/20 lg:h-full lg:min-h-[560px]" />
        <div className="gutter bg-petrol py-14 text-foam md:py-20">
          <h2 className="display h-lg">{i.way}</h2>
          <dl className="mt-8 space-y-7">{i.ways.map(([name, text]) => <div key={name}><dt className="text-xl font-semibold text-sun">{name}</dt><dd className="mt-1 max-w-md text-lg">{text}</dd></div>)}</dl>
          <address className="mt-8 not-italic">{t.loc.addr}</address>
          <Button href={mapsLink} target="_blank" rel="noopener noreferrer" className="mt-6">{t.loc.cta}<ArrowUpRight size={18} className="rtl:-scale-x-100" /></Button>
          {(hours.checkIn || hours.checkOut) && <p className="mt-8 text-lg">{hours.checkIn && <>{i.checkIn}: {hours.checkIn}<br /></>}{hours.checkOut && <>{i.checkOut}: {hours.checkOut}</>}</p>}
        </div>
      </section>
      <section className="gutter grid gap-10 py-20 md:py-28 lg:grid-cols-[1fr_1.8fr]">
        <h2 className="display h-lg">{i.faq}</h2>
        <div>
          {i.q.map(([q, a]) => (
            <details key={q} className="group border-t border-ink/25 last:border-b">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-xl font-semibold [&::-webkit-details-marker]:hidden">{q}<Plus aria-hidden="true" className="shrink-0 transition-transform duration-300 group-open:rotate-45" /></summary>
              <p className="max-w-2xl pb-6 text-lg leading-relaxed">{fill(a, values)}</p>
            </details>
          ))}
          <p className="mt-6"><Link to="cancellation" className="link font-semibold">{t.pages.cancellation}</Link></p>
        </div>
      </section>
      <section className="grid bg-ink text-foam lg:grid-cols-2">
        <div className="gutter pt-16 lg:py-24"><h2 className="display h-lg">{i.contact}</h2>
          <ul className="mt-8 space-y-3 text-xl">
            {hasWhatsApp && <li><a className="link" href={waLink(t.contact.waMsg)} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>}
            {SITE.phone && <li><a className="link" href={`tel:${SITE.phone.replace(/[^\d+]/g, "")}`}><bdi>{SITE.phone}</bdi></a></li>}
            {SITE.contactEmail.includes("@") && <li><a className="link" href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a></li>}
          </ul>
        </div>
        <div className="gutter py-14 lg:py-24"><ContactForm /></div>
      </section>
    </>
  );
}

/* ---------- legal pages ---------- */

function Policy({ copy }) {
  const l = copy.legal.tiers;
  const tiers = [...site.rules.policy].sort((a, b) => b.days - a.days);
  return (
    <table className="mt-3 w-full max-w-xl text-lg"><tbody>
      {tiers.map((p, i) => (
        <tr key={p.days} className="border-t border-ink/25">
          <th scope="row" className="py-3 pe-6 text-start font-normal">{p.days > 0 ? fill(l.over, p) : i ? fill(l.under, { days: tiers[i - 1].days }) : l.always}</th>
          <td className="py-3 text-end font-semibold">{fill(l.refund, { n: p.refund })}</td>
        </tr>
      ))}
    </tbody></table>
  );
}
export function Legal({ page, copy }) {
  const { t } = useT();
  const l = copy.legal;
  const c = site.company;
  const { rules } = site;
  const or = (v) => v || `[${l.missing}]`;
  const values = { name: or(c.name), address: or(c.address), ice: or(c.ice), cndp: or(c.cndp), email: or(SITE.contactEmail), deposit: rules.depositPercent, min: rules.minNights, minMa: rules.minNightsMoroccan, retention: rules.idRetentionDays };
  return (
    <div className="gutter grid gap-10 pb-28 pt-14 md:pt-20 lg:grid-cols-[16rem_1fr] lg:gap-20">
      <nav aria-label={t.foot.legal} className="lg:order-first">
        <ul className="flex flex-wrap gap-x-6 gap-y-1 lg:sticky lg:top-28 lg:block lg:space-y-2">
          {["terms", "cancellation", "privacy", "legal"].map((p) => <li key={p}><Link to={p} aria-current={p === page ? "page" : undefined} className="link aria-[current]:font-bold">{t.pages[p]}</Link></li>)}
        </ul>
      </nav>
      <article className="max-w-3xl">
        <h1 className="display h-lg">{t.pages[page]}</h1>
        {!(c.name && c.address && c.ice) && <p className="mt-6 w-fit bg-sun px-4 py-2 font-semibold">{l.draft}</p>}
        {page === "legal" ? (
          <dl className="mt-10">{Object.entries({ ...c, email: SITE.contactEmail, phone: SITE.phone }).filter(([k]) => l.table[k]).map(([k, v]) => (
            <div key={k} className="grid gap-1 border-t border-ink/25 py-4 sm:grid-cols-[1fr_1.4fr]"><dt>{l.table[k]}</dt><dd className="font-semibold">{or(v)}</dd></div>
          ))}</dl>
        ) : (
          l[page].map(([title, text], i) => (
            <section key={title} className="mt-10"><h2 className="text-2xl font-semibold">{title}</h2>{text && <p className="mt-3 text-lg leading-relaxed">{fill(text, values)}</p>}{page === "cancellation" && i === 1 && <Policy copy={copy} />}</section>
          ))
        )}
      </article>
    </div>
  );
}

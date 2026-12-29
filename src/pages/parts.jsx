import { useT } from "../i18n/index.jsx";
import { formatEuro, formatMoney } from "../lib/format.js";
import { isMood, photo, site } from "../lib/site.js";
import { useLink } from "../router.jsx";
import { Button, Lines } from "../components/ui.jsx";

/** Text the back office wrote in three languages. */
export const useLocal = () => {
  const { lang } = useT();
  return (v) => v?.[lang] || v?.fr || v?.en || "";
};

/** The house's own currency first; euros as a hint, when a rate is set. */
export function Money({ value, className = "", euro = true }) {
  const { lang } = useT();
  return (
    <span className={className}>
      <bdi>{formatMoney(value, lang)}</bdi>
      {euro && site.rules.euroRate > 0 && <> <small className="whitespace-nowrap text-[.72em] font-normal opacity-80"><bdi>≈ {formatEuro(value, site.rules.euroRate, lang)}</bdi></small></>}
    </span>
  );
}

export const PageTitle = ({ h, p, children }) => (
  <div className="gutter pb-12 pt-14 md:pb-16 md:pt-20">
    <Lines as="h1" lines={h} className="h-xl" />
    <div className="mt-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
      <p data-rise className="max-w-xl text-xl leading-relaxed">{p}</p>
      {children}
    </div>
  </div>
);

export function BookButton({ query = "", children, ...rest }) {
  const link = useLink("book" + query);
  return <Button tone="ink" {...link} {...rest}>{children}</Button>;
}

export function Photo({ slot, copy, className = "", bleed = false, ...rest }) {
  return (
    <figure>
      <img src={photo(slot)} alt="" loading="lazy" decoding="async" className={`w-full object-cover ${className}`} {...rest} />
      {isMood(slot) && <figcaption className={`mt-3 text-sm ${bleed ? "gutter" : ""}`}>{copy.common.mood}</figcaption>}
    </figure>
  );
}

/** Activities of one kind, set large, with their price. */
export function PriceList({ category, copy }) {
  const local = useLocal();
  const list = site.activities.filter((a) => a.category === category);
  if (!list.length) return null;
  return (
    <ul>
      {list.map((a, i) => (
        <li key={a.id} data-rise style={{ "--i": i }} className="grid gap-x-10 gap-y-1 border-t border-ink/25 py-6 md:grid-cols-[1.1fr_1fr_auto] md:items-baseline">
          <h3 className="display h-md">{local(a.name)}</h3>
          <p className="max-w-md">{local(a.text)}</p>
          <p className="md:text-end"><Money value={a.price} className="text-xl font-semibold" /><span className="block text-sm">{copy.common[a.unit]}</span></p>
        </li>
      ))}
    </ul>
  );
}

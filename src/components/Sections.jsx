import { ArrowUpRight, MapPin } from 'lucide-react'
import { useT } from '../i18n/index.jsx'
import { mapsEmbed, mapsLink } from '../config/site.js'
import { Lines, Pic } from './ui.jsx'
const A = (n) => `/assets/s${n}.jpg`

export function Philosophy() {
  const { t } = useT()
  return (
    <section id="philosophy" className="bg-ivory px-6 py-24 text-ocean md:px-14 md:py-36 lg:px-24">
      <div className="mx-auto grid max-w-[1500px] gap-14 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Lines lines={t.phil.h} className="font-serif font-light leading-[1] text-[clamp(2.8rem,8vw,7.5rem)]" />
          <div className="mt-12 max-w-md space-y-5 leading-relaxed text-ocean/80 lg:ms-[30%]">
            {t.phil.p.map((p, i) => <p key={i} data-fade>{p}</p>)}
          </div>
        </div>
        <div className="relative lg:col-span-5">
          <Pic src={A(3)} par className="aspect-[4/5] w-[78%] ms-auto" pos="60% 50%" tag={t.gal.tag} />
          <Pic src={A(4)} className="absolute -bottom-10 start-0 aspect-square w-[44%] border-[6px] border-ivory md:-bottom-16" pos="40% 40%" />
        </div>
      </div>
    </section>
  )
}

export function Stay() {
  const { t } = useT(); const s = t.stay
  const rooms = [[s.shared, A(6), '30% 50%'], [s.priv, A(2), '50% 60%']]
  return (
    <section id="stay" className="bg-ocean px-6 py-24 md:px-14 md:py-36 lg:px-24">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-14 flex flex-col gap-4 md:mb-20 md:flex-row md:items-end md:justify-between">
          <Lines lines={[s.h]} className="font-serif font-light text-[clamp(2.6rem,6vw,5.5rem)] leading-none" />
          <p data-fade className="max-w-xs text-ivory/70">{s.p}</p>
        </div>
        <div className="grid gap-12 md:grid-cols-2 md:gap-8">
          {rooms.map(([r, img, pos], i) => (
            <article key={i} className={`group ${i ? 'md:mt-24' : ''}`}>
              <Pic src={img} pos={pos} tag={t.gal.tag} className={i ? 'aspect-[4/5]' : 'aspect-[3/4]'} />
              <h3 className="mt-6 font-serif text-3xl font-light transition-colors group-hover:text-gold md:text-4xl">{r[0]}</h3>
              <p className="mt-2 max-w-sm text-ivory/70">{r[1]}</p>
            </article>
          ))}
        </div>
        <p className="mt-14 text-sm text-ivory/55">{s.note}</p>
      </div>
    </section>
  )
}

export function Surf() {
  const { t } = useT(); const s = t.surf
  return (
    <section id="surf" className="relative overflow-hidden bg-abyss">
      <div className="absolute inset-0"><img data-bridge src={A(5)} alt="" loading="lazy" className="h-[125%] w-full object-cover" /></div>
      <div className="absolute inset-0 bg-gradient-to-b from-ocean via-abyss/45 to-abyss/90" />
      <div className="relative px-6 py-28 md:px-14 md:py-44 lg:px-24">
        <div className="mx-auto max-w-[1500px]">
          <Lines lines={s.h} className="max-w-4xl font-serif font-light leading-[1] text-[clamp(2.8rem,8vw,7rem)]" />
          <p data-fade className="mt-8 max-w-md text-lg text-ivory/85">{s.p}</p>
          <ul className="mt-20 grid gap-px bg-ivory/20 sm:grid-cols-2 lg:grid-cols-4">
            {s.items.map(([a, b]) => (
              <li key={a} data-fade className="bg-abyss/70 p-7 transition-colors hover:bg-teal/80">
                <h3 className="font-serif text-2xl">{a}</h3><p className="mt-2 text-sm text-ivory/70">{b}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

export function Experiences() {
  const { t } = useT(); const e = t.exp
  const shots = [[A(1), '50% 50%'], [A(3), '80% 50%'], [A(2), '20% 50%'], [A(6), '50% 30%'], [A(4), '70% 50%']]
  return (
    <section id="experiences" data-hwrap className="bg-abyss py-20 lg:flex lg:h-screen lg:items-center lg:overflow-hidden lg:py-0">
      <div data-htrack className="flex flex-col gap-14 px-6 lg:w-max lg:flex-row lg:items-center lg:gap-24 lg:px-24">
        <Lines lines={[e.h]} className="font-serif font-light text-[clamp(3rem,9vw,8rem)] leading-none lg:w-[28vw] lg:shrink-0" />
        <div className="hscroll -mx-6 flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-2 lg:mx-0 lg:snap-none lg:gap-20 lg:overflow-visible lg:px-0">
          {e.items.map(([a, b], i) => (
            <article key={a} className={`w-[78vw] shrink-0 snap-center sm:w-[56vw] lg:w-[34vw] ${i % 2 ? 'lg:mt-24' : 'lg:-mt-12'}`}>
              <div className={`img-mask ${i % 2 ? 'aspect-[4/3]' : 'aspect-[4/5]'}`}>
                <img src={shots[i][0]} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-[1.2s] hover:scale-105" style={{ objectPosition: shots[i][1] }} />
              </div>
              <h3 className="mt-5 font-serif text-3xl font-light">{a}</h3>
              <p className="mt-1 max-w-xs text-sm text-ivory/70">{b}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Life() {
  const { t } = useT()
  return (
    <section id="life" className="bg-sand px-6 py-24 text-abyss md:px-14 md:py-32 lg:px-24">
      <div className="mx-auto max-w-[1500px]">
        <Lines lines={[t.life.h]} className="max-w-3xl font-serif font-light text-[clamp(2.4rem,6vw,5rem)] leading-[1.02]" />
        <div className="mt-16 grid gap-12 md:grid-cols-3 md:gap-0 md:divide-x md:divide-abyss/20 rtl:md:divide-x-reverse">
          {t.life.cols.map(([h, items], i) => (
            <div key={h} data-fade className="md:px-10 md:first:ps-0 md:last:pe-0">
              <h3 className="font-serif text-4xl font-light text-clay">{h}</h3>
              <ul className="mt-6 space-y-3 text-lg">{items.map((x) => <li key={x} className="border-b border-abyss/15 pb-3">{x}</li>)}</ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Location() {
  const { t } = useT(); const l = t.loc
  return (
    <section id="location" className="bg-ivory px-6 py-24 text-ocean md:px-14 md:py-32 lg:px-24">
      <div className="mx-auto grid max-w-[1500px] gap-12 lg:grid-cols-2 lg:gap-20">
        <div className="flex flex-col justify-center">
          <Lines lines={[l.h]} className="font-serif font-light text-[clamp(2.4rem,5.5vw,5rem)] leading-[1.02]" />
          <p data-fade className="mt-6 max-w-md text-ocean/80">{l.p}</p>
          <p data-fade className="mt-6 flex items-start gap-3"><MapPin size={20} className="mt-1 shrink-0 text-clay" />{l.addr}</p>
          <a href={mapsLink} target="_blank" rel="noopener noreferrer" className="btn mt-10 self-start text-ocean">{l.cta}<ArrowUpRight size={16} /></a>
        </div>
        <div className="aspect-[4/3] overflow-hidden bg-sand lg:aspect-auto lg:min-h-[480px]">
          <iframe title={l.addr} src={mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-full w-full border-0" />
        </div>
      </div>
    </section>
  )
}

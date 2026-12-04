import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useScroll, useMotionValueEvent, useInView } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, X, Menu } from 'lucide-react';
import { Logo } from '../components/ui/Logo.jsx';
import { Stamp } from '../components/ui/Stamp.jsx';
import { Reveal } from '../components/ui/misc.jsx';
import { CHECK_CATALOG, CHECK_COUNT } from '../lib/catalog.js';
import { BRAND } from '../lib/brand.js';
import { cn } from '../lib/utils.js';

// ---------- Hero specimen: an invoice being read and checked ----------

const SPEC_ROWS = [
  { d: 'A4 copier paper, 5 ream box', q: 10, p: '24.50', a: '245.00' },
  { d: 'Toner cartridge, black', q: 2, p: '62.25', a: '124.50' },
  { d: 'Archive boxes, pack of 10', q: 3, p: '18.00', a: '54.00' },
];

const NOTES = [
  { at: 1, text: 'Vendor matched to 6 earlier invoices', tone: 'ok' },
  { at: 2, text: 'Invoice no. NS-1042: already on record', tone: 'stop' },
  { at: 3, text: 'Lines: 245.00 + 124.50 + 54.00 = 423.50', tone: 'ok' },
  { at: 4, text: 'VAT 20% of 423.50 = 84.70', tone: 'ok' },
  { at: 5, text: 'Paid 6 Nov, approved by J. Okafor', tone: 'stop' },
];

function Specimen() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => (s + 1) % 9), 1100);
    return () => clearInterval(t);
  }, []);
  const show = (n) => step >= n && step < 8;
  return (
    <div className="relative mx-auto w-full max-w-[460px] lg:max-w-none">
      <div className="relative bg-white border border-grape shadow-[10px_10px_0_0_#C2F8CB] px-6 sm:px-8 pt-7 pb-8 overflow-hidden" aria-hidden="true">
        {/* scanning bar */}
        {step < 6 && <div className="pointer-events-none absolute inset-x-0 top-0 h-[10%] animate-scan"><div className="h-full bg-mist/45 border-b-2 border-grape/60" /></div>}

        <div className="relative flex items-start justify-between">
          <div>
            <div className="font-display text-[26px] text-ink leading-none">Northgate Stationery</div>
            <div className="text-[11px] text-ink/55 mt-1.5 leading-relaxed">14 Mill Lane, Leeds LS1 4AB<br />VAT GB 999 9999 73</div>
          </div>
          <div className="text-right">
            <div className="label text-ink/50">Invoice</div>
            <div className={cn('num text-[15px] text-ink font-semibold mt-0.5 transition-colors', show(2) && 'bg-stop-bg text-stop')}>NS-1042</div>
            <div className="num text-[11px] text-ink/55 mt-1">20/11/2026</div>
          </div>
        </div>

        <div className="relative mt-6 text-[11px] text-ink/55">Bill to: Riverside City Council, Finance Dept.</div>

        <table className="relative mt-4 w-full text-[12px] text-ink num">
          <thead>
            <tr className="border-b border-ink/80 text-left text-[10px] uppercase tracking-[0.1em] text-ink/50">
              <th className="py-1.5 font-semibold">Description</th><th className="font-semibold text-right">Qty</th><th className="font-semibold text-right">Price</th><th className="font-semibold text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {SPEC_ROWS.map((r) => (
              <tr key={r.d} className={cn('border-b border-ink/10 transition-colors', show(3) && 'bg-ok-bg/60')}>
                <td className="py-1.5 pr-2">{r.d}</td><td className="text-right">{r.q}</td><td className="text-right">{r.p}</td><td className="text-right">{r.a}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="relative mt-3 ml-auto w-[58%] text-[12px] text-ink num space-y-1">
          <div className="flex justify-between"><span className="text-ink/60">Subtotal</span><span>423.50</span></div>
          <div className={cn('flex justify-between transition-colors', show(4) && 'bg-ok-bg/60')}><span className="text-ink/60">VAT 20%</span><span>84.70</span></div>
          <div className="flex justify-between border-t border-ink pt-1 font-semibold text-[14px]"><span>Total GBP</span><span>£508.20</span></div>
        </div>

        <AnimatePresence>
          {show(5) && (
            <motion.div initial={{ opacity: 0, scale: 1.4 }} animate={{ opacity: 0.85, scale: 1 }} exit={{ opacity: 0 }} className="absolute left-8 bottom-6 border-2 border-stop text-stop font-display text-[20px] uppercase px-2 -rotate-12">
              Paid
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {step >= 6 && step < 8 && (
            <motion.div className="absolute inset-0 grid place-items-center bg-white/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Stamp verdict="blocked" size="lg" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Check log: fills in as the document is read */}
      <div className="mt-6 border-t border-grape pt-3" aria-hidden="true">
        <div className="label mb-2 flex items-center justify-between">
          <span>Check log</span>
          <span className="num normal-case tracking-normal">{step < 8 ? Math.min(step, 5) : 0}/5</span>
        </div>
        <ul className="h-[120px] space-y-1.5">
          {NOTES.map((n) => (
            <AnimatePresence key={n.text}>
              {show(n.at) && (
                <motion.li
                  initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="flex items-start gap-2.5 text-[13px] leading-snug"
                >
                  <span className={cn('mt-[2px] grid place-items-center h-4 w-4 shrink-0 text-white', n.tone === 'ok' ? 'bg-ok' : 'bg-stop')}>
                    {n.tone === 'ok' ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                  </span>
                  <span className={n.tone === 'ok' ? 'text-grape' : 'text-stop font-semibold'}>{n.text}</span>
                </motion.li>
              )}
            </AnimatePresence>
          ))}
        </ul>
      </div>
    </div>
  );
}
// ---------- Shell: a framed page with a fixed index and a scrolling column ----------

const SECTIONS = [
  ['top', 'Overview'],
  ['problem', 'The problem'],
  ['how', 'How it works'],
  ['checks', 'The checks'],
  ['outcomes', 'Outcomes'],
  ['regions', 'Regions'],
  ['trust', 'Public money'],
  ['start', 'Get started'],
];
const PAD = 'px-5 sm:px-10 xl:px-14';
const two = (n) => String(n).padStart(2, '0');

const LandingCtx = createContext(null);
const useLanding = () => useContext(LandingCtx);

function Percent({ progress }) {
  const [n, setN] = useState(0);
  useMotionValueEvent(progress, 'change', (v) => setN(Math.round(v * 100)));
  return <>{n}</>;
}

function Section({ id, strip, className, children }) {
  const i = SECTIONS.findIndex((s) => s[0] === id);
  return (
    <section id={id} data-section className={cn('border-t border-grape first-of-type:border-t-0 scroll-mt-12 lg:scroll-mt-16', className)}>
      <div className={cn('flex items-center gap-3 h-10 border-b border-grape/20', PAD)}>
        <span className="num text-[11px] font-semibold text-grape">{two(i + 1)}</span>
        <span className="label">{SECTIONS[i][1]}</span>
        {strip && <span className="ml-auto hidden sm:block text-[12px] text-grape/55 truncate">{strip}</span>}
      </div>
      {children}
    </section>
  );
}

function Sidebar({ active, progress }) {
  const { go } = useLanding();
  return (
    <aside className="hidden lg:flex w-[248px] shrink-0 flex-col border-r border-grape">
      <div className="h-16 shrink-0 flex items-center px-6 border-b border-grape"><Logo /></div>
      <div className="px-6 pt-6 pb-2 label">Contents</div>
      <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar" aria-label="Page sections">
        <ul>
          {SECTIONS.map(([id, label], i) => (
            <li key={id}>
              <button
                type="button" onClick={() => go(id)} aria-current={active === id ? 'true' : undefined}
                className={cn('relative w-full flex items-center gap-4 px-6 h-11 text-left text-[14px] transition-colors', active === id ? 'text-grape font-semibold' : 'text-grape/60 hover:text-grape')}
              >
                {active === id && (
                  <motion.span layoutId="side-active" className="absolute inset-0 bg-mist/70 border-y border-grape/15" transition={{ type: 'spring', stiffness: 520, damping: 42 }}>
                    <span className="absolute left-0 inset-y-0 w-[3px] bg-grape" />
                  </motion.span>
                )}
                <span className="relative num text-[11px] w-5">{two(i + 1)}</span>
                <span className="relative">{label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="shrink-0 border-t border-grape p-6 space-y-3">
        <div className="pb-2">
          <div className="flex justify-between label mb-2"><span>Read</span><span className="num"><Percent progress={progress} />%</span></div>
          <div className="h-[3px] bg-mist"><motion.div className="h-full bg-grape origin-left" style={{ scaleX: progress }} /></div>
        </div>
        <a href="https://github.com/nikhil-kthota/vouch" target="_blank" rel="noreferrer" className="btn btn-secondary w-full">Source on GitHub <ArrowUpRight size={15} /></a>
      </div>
    </aside>
  );
}

function TopBar({ active, progress, menu, setMenu }) {
  const i = Math.max(0, SECTIONS.findIndex((s) => s[0] === active));
  return (
    <div className="sticky top-0 z-30 h-12 lg:h-16 bg-paper border-b border-grape flex items-center gap-4 px-4 sm:px-10 xl:px-14">
      <div className="lg:hidden"><Logo /></div>
      <div className="hidden lg:flex items-center gap-4 h-full overflow-hidden">
        <span className="label">Now reading</span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={active} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0 }} transition={{ duration: 0.22 }}
            className="font-display text-[26px] leading-none text-grape"
          >
            {SECTIONS[i][1]}
          </motion.span>
        </AnimatePresence>
      </div>
      <div className="ml-auto flex items-center gap-4">
        <span className="num text-[12px] text-grape/60">{two(i + 1)} / {two(SECTIONS.length)}</span>
        <Link to="/app" className="hidden lg:inline-flex btn btn-secondary btn-sm">Open workspace</Link>
        <Link to="/app/upload" className="hidden lg:inline-flex btn btn-primary btn-sm">Check an invoice <ArrowRight size={15} /></Link>
        <button type="button" className="lg:hidden btn btn-ghost btn-sm px-2 -mr-2" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu}>
          {menu ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      <motion.div className="lg:hidden absolute left-0 right-0 -bottom-px h-[2px] bg-grape origin-left" style={{ scaleX: progress }} />
    </div>
  );
}

function MobileMenu({ active, open }) {
  const { go } = useLanding();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}
          className="lg:hidden absolute inset-x-0 top-12 bottom-0 z-40 bg-paper flex flex-col"
        >
          <nav className="flex-1 overflow-y-auto" aria-label="Page sections">
            {SECTIONS.map(([id, label], i) => (
              <button key={id} type="button" onClick={() => go(id)} className={cn('w-full flex items-center gap-4 px-5 h-14 border-b border-grape/15 text-left text-[16px]', active === id ? 'bg-mist/70 font-semibold' : '')}>
                <span className="num text-[11px] text-lilac w-5">{two(i + 1)}</span>{label}
              </button>
            ))}
          </nav>
          <div className="p-5 border-t border-grape grid gap-3">
            <Link to="/app/upload" className="btn btn-primary">Check an invoice <ArrowRight size={16} /></Link>
            <Link to="/app" className="btn btn-secondary">Open workspace</Link>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- Sections ----------

function Hero() {
  const { go } = useLanding();
  return (
    <Section id="top" strip="Accounts payable · Invoice review">
      <div className={cn(PAD, 'pt-12 sm:pt-16 pb-16 sm:pb-20')}>
        <div className="grid xl:grid-cols-[1.05fr_1fr] gap-14 xl:gap-16 items-center">
          <div>
            <motion.h1
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="text-[54px] sm:text-[76px] 2xl:text-[92px] leading-[0.92] text-grape"
            >
              Every invoice, <em className="marker not-italic sm:italic">checked</em> before it’s paid.
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.6 }} className="mt-7 text-[17px] sm:text-[18px] leading-relaxed text-grape/85 max-w-[34rem]">
              {BRAND.name} reads supplier invoices, from clean PDFs to crumpled scans, then re-does the maths, validates the tax and searches every earlier invoice for duplicates. Clerks see exactly what is safe to approve, and why the rest isn’t.
            </motion.p>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-9 flex flex-wrap gap-3">
              <Link to="/app/upload" className="btn btn-primary h-12 px-6 text-[15px]">Check an invoice <ArrowRight size={17} /></Link>
              <button type="button" onClick={() => go('checks')} className="btn btn-secondary h-12 px-6 text-[15px]">See all {CHECK_COUNT} checks</button>
            </motion.div>
            <motion.dl initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="mt-12 grid grid-cols-3 max-w-lg border-t border-grape">
              {[['US · UK · IN', 'Tax rules built in'], ['0 files', 'Kept on the server'], ['100%', 'Of edits audited']].map(([k, v], i) => (
                <div key={v} className={cn('pt-4 pr-3', i > 0 && 'pl-3 border-l border-grape/20')}>
                  <dt className="font-display text-[24px] sm:text-[30px] leading-none text-grape">{k}</dt>
                  <dd className="mt-1.5 text-[12px] text-grape/70">{v}</dd>
                </div>
              ))}
            </motion.dl>
          </div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
            <Specimen />
          </motion.div>
        </div>
      </div>
      <Marquee />
    </Section>
  );
}

function Marquee() {
  const items = ['Duplicate invoice numbers', 'Totals that don’t add up', 'Changed bank details', 'Invalid VAT numbers', 'GST place of supply', 'Ambiguous dates', 'PAID stamps', 'Handwritten changes', 'Credit notes in disguise', 'Part-paid balances'];
  const row = [...items, ...items];
  return (
    <div className="bg-grape text-paper overflow-hidden" aria-hidden="true">
      <div className="flex w-max animate-marquee py-4">
        {row.map((t, i) => (
          <span key={i} className="flex items-center font-display italic text-[24px] sm:text-[28px] whitespace-nowrap px-6">
            {t}<span className="ml-12 inline-block h-2 w-2 bg-mist not-italic" />
          </span>
        ))}
      </div>
    </div>
  );
}

// The problem, told as a case file: how one invoice gets paid twice.
const CASE = [
  { when: '6 Nov', time: '09:14', what: 'Invoice NS-1042 arrives from Northgate Stationery as a PDF.', detail: 'Keyed in by hand, approved and paid: £508.20.', tag: 'Paid', tone: 'ok' },
  { when: '20 Nov', time: '16:02', what: 'A “reminder” copy arrives, scanned at an angle.', detail: 'This time the number is printed NS/1042.', why: 'To the eye, a different document. Hundreds arrive every week.' },
  { when: '21 Nov', time: '11:30', what: 'It is retyped as NS1042.', detail: 'The finance system has never seen that number, so it looks new.', why: 'Duplicate checks match exact text. A missing slash is enough.' },
  { when: '28 Nov', time: '10:00', what: 'It is paid again.', detail: '£508.20 leaves the council a second time.', tag: 'Paid twice', tone: 'stop', why: 'The only check was memory, and nobody remembers every invoice.' },
  { when: '19 Dec', time: 'Audit', what: 'Found by an auditor, not a clerk.', detail: 'Getting it back takes letters, calls and a credit note.' },
];

function Problem() {
  const { scrollRef } = useLanding();
  const lineRef = useRef(null);
  const { scrollYProgress } = useScroll({ container: scrollRef, target: lineRef, offset: ['start 75%', 'end 55%'] });
  return (
    <Section id="problem" strip="A typical case, reconstructed">
      <div className={cn(PAD, 'py-16 sm:py-24')}>
        <div className="grid xl:grid-cols-[1fr_1fr] gap-6 xl:gap-16 items-end">
          <Reveal><h2 className="text-[44px] sm:text-[60px] leading-[0.95]">Last month, one invoice was paid <em>twice</em>.</h2></Reveal>
          <Reveal delay={0.08}><p className="text-[16px] leading-relaxed text-grape/80 max-w-lg">Nobody did anything unusual. Every step below is ordinary, and that is the problem. Here is how it happens, one entry at a time.</p></Reveal>
        </div>

        <div className="mt-14 border-t border-grape">
          <div className="hidden xl:grid grid-cols-[120px_1fr_280px] label py-3 border-b border-grape/20">
            <span>When</span><span className="pl-10">What happened</span><span>Why it slipped through</span>
          </div>
          <ol ref={lineRef} className="relative">
            {/* Timeline rail, drawn as you scroll */}
            <span className="absolute top-0 bottom-0 left-[6px] sm:left-[126px] w-px bg-grape/15" aria-hidden="true" />
            <motion.span className="absolute top-0 bottom-0 left-[6px] sm:left-[126px] w-px bg-grape origin-top" style={{ scaleY: scrollYProgress }} aria-hidden="true" />
            {CASE.map((c, i) => (
              <Reveal as="li" key={c.when} delay={0.04} className="relative grid grid-cols-[1fr] sm:grid-cols-[120px_1fr] xl:grid-cols-[120px_1fr_280px] gap-x-0 gap-y-2 py-7 pl-8 sm:pl-0 border-b border-grape/15 last:border-0">
                <span className={cn('absolute left-[2px] sm:left-[122px] top-[34px] h-[9px] w-[9px] border border-grape', c.tone === 'stop' ? 'bg-stop border-stop' : c.tone === 'ok' ? 'bg-grape' : 'bg-paper')} aria-hidden="true" />
                <div>
                  <div className="font-display text-[30px] leading-none text-grape">{c.when}</div>
                  <div className="num text-[11px] text-grape/55 mt-1">{c.time}</div>
                </div>
                <div className="sm:pl-10">
                  <div className="text-[17px] font-semibold text-grape leading-snug">{c.what}</div>
                  <div className="mt-1 text-[15px] text-grape/75">{c.detail}</div>
                  {c.tag && <span className={cn('mt-3 inline-block border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-label', c.tone === 'stop' ? 'border-stop text-stop bg-stop-bg' : 'border-grape/40 text-grape')}>{c.tag}</span>}
                </div>
                {c.why ? (
                  <p className="sm:col-start-2 xl:col-start-3 sm:pl-10 xl:pl-0 mt-2 xl:mt-0 text-[14px] italic leading-snug text-lilac border-l-2 border-sage pl-3 xl:pl-4 self-start">{c.why}</p>
                ) : <span className="hidden xl:block" />}
              </Reveal>
            ))}
          </ol>
        </div>

        <Reveal className="mt-10 grid md:grid-cols-[1fr_auto] items-center gap-6 border border-grape bg-white p-6 sm:p-8 shadow-[8px_8px_0_0_#C2F8CB]">
          <div>
            <div className="label">The same reminder, read by {BRAND.name} on 20 Nov</div>
            <p className="mt-3 font-display text-[28px] sm:text-[34px] leading-[1.05] text-grape">NS/1042 reads as NS-1042: same supplier, same number, same £508.20. Paid on 6 Nov, approved by J. Okafor.</p>
          </div>
          <div className="justify-self-start md:justify-self-end pr-2"><Stamp verdict="blocked" size="lg" /></div>
        </Reveal>
      </div>
    </Section>
  );
}

// How it works: a three-station pipeline that plays itself, with a live demo for each station.
const STAGES = [
  { t: 'Read', sub: 'A vision model copies', d: 'The PDF or photo goes to a vision model that copies each field exactly as printed, with the text it came from and how sure it is. It is told never to add anything up or correct anything.' },
  { t: 'Check', sub: `${CHECK_COUNT} rules in plain code`, d: 'Ordinary code, not the model, re-adds every line, tests the tax against local rules, validates the tax ID checksum and compares the invoice with every one seen before.' },
  { t: 'Decide', sub: 'A named person approves', d: 'The clerk sees the document beside the fields, with problems highlighted. A correction re-runs every check. Every approval, override and note goes on the record.' },
];
const STAGE_MS = 7000;

const READ_ROWS = [
  ['Invoice No. NS/1042', 'invoice_number', 'NS/1042', 0.97],
  ['Date 20/11/2026', 'invoice_date', '20/11/2026', 0.98],
  ['VAT GB 999 9999 73', 'vendor_tax_id', 'GB999999973', 0.95],
  ['Total GBP £508.20', 'total', '508.20', 0.99],
];

function ReadDemo() {
  return (
    <div className="grid sm:grid-cols-[1fr_auto_1.25fr] gap-5 sm:gap-6">
      <div className="bg-white border border-grape/40 p-4 self-start">
        <div className="label mb-3">On the page</div>
        {READ_ROWS.map(([src], i) => (
          <motion.div
            key={src} className="num text-[13px] text-ink py-2 px-1.5 border-b border-ink/10 last:border-0"
            initial={{ backgroundColor: 'rgba(194,248,203,0)' }}
            animate={{ backgroundColor: ['rgba(194,248,203,0)', 'rgba(194,248,203,1)', 'rgba(194,248,203,0)'] }}
            transition={{ delay: 0.3 + i * 0.5, duration: 1 }}
          >
            {src}
          </motion.div>
        ))}
      </div>
      <div className="hidden sm:flex items-center text-grape"><ArrowRight size={20} /></div>
      <div>
        <div className="label mb-3">What the reader returns</div>
        <ul className="font-mono text-[12px]">
          {READ_ROWS.map(([, k, v, c], i) => (
            <motion.li key={k} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.55 + i * 0.5 }} className="py-2 border-b border-grape/15">
              <div className="flex justify-between gap-3"><span className="text-grape/60">{k}</span><span className="text-ink font-semibold">“{v}”</span></div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-[3px] flex-1 bg-mist"><motion.div className="h-full bg-grape origin-left" initial={{ scaleX: 0 }} animate={{ scaleX: c }} transition={{ delay: 0.75 + i * 0.5, duration: 0.5 }} /></div>
                <span className="text-[10px] text-grape/60">sure {c.toFixed(2)}</span>
              </div>
            </motion.li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] text-grape/60">Copied as printed. No sums, no corrections.</p>
      </div>
    </div>
  );
}

const RULES = [
  ['ok', 'Lines add up', '245.00 + 124.50 + 54.00 = 423.50'],
  ['ok', 'VAT matches its rate', '20% of 423.50 = 84.70'],
  ['ok', 'Total reconciles', '423.50 + 84.70 = 508.20'],
  ['ok', 'VAT number is genuine', 'GB 999 9999 73 passes mod-97'],
  ['stop', 'Already on record', 'NS/1042 = NS-1042, paid 6 Nov'],
];

function CheckDemo() {
  return (
    <div>
      <div className="label mb-3 flex justify-between"><span>Rules running</span><span className="normal-case tracking-normal num">5 of {CHECK_COUNT} shown</span></div>
      <ul className="border-t border-grape">
        {RULES.map(([tone, name, sum], i) => (
          <motion.li key={name} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 + i * 0.55 }} className={cn('grid grid-cols-[20px_1fr] sm:grid-cols-[20px_1fr_auto] gap-x-3 gap-y-0.5 items-baseline py-3 border-b border-grape/15', tone === 'stop' && 'bg-stop-bg -mx-3 px-3')}>
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.45 + i * 0.55, type: 'spring', stiffness: 500, damping: 22 }} className={cn('grid place-items-center h-4 w-4 text-white translate-y-[2px]', tone === 'ok' ? 'bg-ok' : 'bg-stop')}>
              {tone === 'ok' ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
            </motion.span>
            <span className={cn('text-[15px] font-semibold', tone === 'stop' ? 'text-stop' : 'text-grape')}>{name}</span>
            <span className="col-start-2 sm:col-start-3 font-mono text-[12px] text-ink/70">{sum}</span>
          </motion.li>
        ))}
      </ul>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3.2 }} className="mt-4 text-[13px] text-grape/75">One rule fails, so the verdict is <strong className="text-stop">Do not pay</strong>. The model never had a vote.</motion.p>
    </div>
  );
}

function DecideDemo() {
  return (
    <div className="grid sm:grid-cols-[auto_1fr] gap-8 items-start">
      <motion.div initial={{ scale: 1.5, opacity: 0, rotate: 6 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: 0.25, type: 'spring', stiffness: 260, damping: 18 }} className="pt-2">
        <Stamp verdict="blocked" size="lg" />
      </motion.div>
      <div>
        <div className="flex flex-wrap gap-2" aria-hidden="true">
          <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="btn btn-sm bg-grape text-paper border-grape pointer-events-none"><X size={14} /> Reject</motion.span>
          <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="btn btn-sm btn-secondary pointer-events-none">Escalate</motion.span>
          <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="btn btn-sm btn-secondary pointer-events-none opacity-60">Override needs a reason</motion.span>
        </div>
        <div className="mt-6 label">Audit trail</div>
        <ol className="mt-2 border-t border-grape">
          {[
            ['Asha Patel', 'Rejected', '“Duplicate of NS-1042, paid 6 Nov. Supplier told.”', 1.3],
            [BRAND.name, 'Read and checked in 6.2s', 'Verdict: Do not pay (1 blocking)', 1.0],
          ].map(([who, act, note, d]) => (
            <motion.li key={act} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: d }} className="py-3 border-b border-grape/15">
              <div className="text-[14px] font-semibold text-grape">{act}</div>
              <div className="text-[12px] text-grape/60 num">{who}</div>
              <div className="mt-1 text-[13px] text-ink/75">{note}</div>
            </motion.li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function How() {
  const { scrollRef } = useLanding();
  const stageRef = useRef(null);
  const inView = useInView(stageRef, { root: scrollRef, amount: 0.4 });
  const [step, setStep] = useState(0);
  const [hover, setHover] = useState(false);
  const paused = hover || !inView;
  useEffect(() => {
    if (paused) return undefined;
    const t = setTimeout(() => setStep((s) => (s + 1) % STAGES.length), STAGE_MS);
    return () => clearTimeout(t);
  }, [step, paused]);
  const Demo = [ReadDemo, CheckDemo, DecideDemo][step];

  return (
    <Section id="how" strip="Hover to pause · click a step to jump">
      <div className={cn(PAD, 'pt-16 sm:pt-24 pb-12')}>
        <Reveal className="max-w-3xl"><h2 className="text-[44px] sm:text-[60px] leading-[0.95]">The AI reads. Rules decide. <em>People approve.</em></h2></Reveal>
      </div>
      <div ref={stageRef} className="border-t border-grape" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <div role="tablist" aria-label="Steps" className="grid grid-cols-3 border-b border-grape">
          {STAGES.map((s, i) => (
            <button
              key={s.t} type="button" role="tab" aria-selected={step === i} onClick={() => setStep(i)}
              className={cn('relative text-left px-3 sm:px-8 xl:px-14 py-4 sm:py-5 transition-colors', i > 0 && 'border-l border-grape', step === i ? 'bg-grape text-paper' : 'text-grape hover:bg-mist/40')}
            >
              <div className="flex items-baseline gap-2 sm:gap-3">
                <span className={cn('num text-[11px]', step === i ? 'text-mist' : 'text-lilac')}>{two(i + 1)}</span>
                <span className="font-display text-[24px] sm:text-[42px] leading-none">{s.t}</span>
              </div>
              <div className={cn('mt-1.5 text-[12px] hidden sm:block', step === i ? 'text-paper/75' : 'text-grape/60')}>{s.sub}</div>
              {step === i && (
                <motion.span
                  key={`${step}-${paused}`} className="absolute left-0 bottom-0 h-[3px] w-full bg-mist origin-left"
                  initial={{ scaleX: paused ? 1 : 0 }} animate={{ scaleX: 1 }} transition={{ duration: paused ? 0 : STAGE_MS / 1000, ease: 'linear' }}
                />
              )}
            </button>
          ))}
        </div>
        <div className="grid xl:grid-cols-[0.75fr_1.25fr] min-h-[400px]">
          <div className={cn(PAD, 'py-10 xl:border-r border-b xl:border-b-0 border-grape/20 flex flex-col')}>
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                <div className="label">Step {step + 1} of 3</div>
                <h3 className="mt-3 text-[36px] leading-none">{STAGES[step].t}</h3>
                <p className="mt-4 text-[16px] leading-relaxed text-grape/85 max-w-md">{STAGES[step].d}</p>
              </motion.div>
            </AnimatePresence>
            <div className="mt-auto pt-8 flex gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStep((s) => (s + 2) % 3)} aria-label="Previous step">Back</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStep((s) => (s + 1) % 3)}>Next step <ArrowRight size={14} /></button>
            </div>
          </div>
          <div className="relative bg-white/60 p-5 sm:p-10 overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <Demo />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </Section>
  );
}

function Checks() {
  const [tab, setTab] = useState(0);
  const g = CHECK_CATALOG[tab];
  return (
    <Section id="checks" strip="Re-run on every correction">
      <div className={cn(PAD, 'py-16 sm:py-24')}>
        <div className="grid xl:grid-cols-[0.8fr_1.2fr] gap-12 xl:gap-16">
          <Reveal>
            <h2 className="text-[44px] sm:text-[60px] leading-[0.95]">{CHECK_COUNT} reasons <em>not</em> to pay an invoice.</h2>
            <p className="mt-6 text-[15px] leading-relaxed text-grape/80 max-w-md">Each rule either stops payment outright or asks for a human look. All of them run again whenever a clerk corrects a field.</p>
            <div className="mt-8 flex flex-col gap-3 text-[13px]">
              <span className="flex items-center gap-3"><span className="h-3 w-3 bg-stop" /> <strong className="text-stop">Do not pay:</strong> blocks approval unless a reason is written</span>
              <span className="flex items-center gap-3"><span className="h-3 w-3 bg-warn" /> <strong className="text-warn">Needs review:</strong> a person should look before approving</span>
            </div>
          </Reveal>
          <div>
            <div role="tablist" className="flex flex-wrap border-b border-grape">
              {CHECK_CATALOG.map((c, i) => (
                <button
                  key={c.group} role="tab" aria-selected={tab === i} type="button" onClick={() => setTab(i)}
                  className={cn('relative px-4 py-3 text-[14px] font-medium transition-colors', tab === i ? 'text-grape' : 'text-grape/60 hover:text-grape')}
                >
                  {c.group}
                  {tab === i && <motion.span layoutId="tabbar" className="absolute left-0 right-0 -bottom-px h-[3px] bg-grape" />}
                </button>
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.ul key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                {g.items.map((c) => (
                  <li key={c.name} className="grid grid-cols-[14px_1fr] sm:grid-cols-[14px_1fr_auto] gap-x-4 gap-y-1 items-baseline py-4 border-b border-mist hover:bg-mist/30 px-2 -mx-2 transition-colors">
                    <span className={cn('h-2.5 w-2.5 translate-y-[1px]', c.severity === 'stop' ? 'bg-stop' : 'bg-warn')} />
                    <span className="text-[16px] font-semibold text-grape">{c.name}</span>
                    {c.how && <span className="col-start-2 sm:col-start-3 text-[13px] text-grape/65 sm:text-right">{c.how}</span>}
                  </li>
                ))}
              </motion.ul>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </Section>
  );
}

function Verdicts() {
  const items = [
    { v: 'ready', d: 'Every check passed and every key field was read clearly. One click to approve.' },
    { v: 'review', d: 'Something deserves a look: a blurred figure, an unusual tax rate, an ambiguous date. The reason is spelled out beside the field.' },
    { v: 'blocked', d: 'A duplicate, totals that don’t reconcile, changed bank details. Approval needs a written reason, kept on record.' },
  ];
  return (
    <Section id="outcomes" className="bg-white/50">
      <div className={cn(PAD, 'pt-16 sm:pt-24')}>
        <Reveal className="max-w-2xl"><h2 className="text-[44px] sm:text-[56px] leading-[0.95]">A clear answer for <em>every</em> invoice.</h2></Reveal>
      </div>
      <div className="mt-12 grid md:grid-cols-3 border-t border-grape/20">
        {items.map((it, i) => (
          <Reveal key={it.v} delay={i * 0.08} className={cn('pt-8 pb-12', PAD, 'md:px-8 xl:px-10', i === 0 && 'md:pl-10 xl:pl-14', i > 0 && 'md:border-l border-t md:border-t-0 border-grape/20')}>
            <div className="h-20 flex items-center pl-2"><Stamp verdict={it.v} /></div>
            <p className="mt-4 text-[15px] leading-relaxed text-grape/80">{it.d}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function Regions() {
  const regions = [
    { code: 'UK', name: 'United Kingdom', rows: [['Tax', 'VAT at 0, 5 or 20%'], ['Tax ID', 'VAT number, mod-97 checksum'], ['Dates', 'Day first: 03/04 = 3 April'], ['Bank', 'Sort code + account']] },
    { code: 'US', name: 'United States', rows: [['Tax', 'State + local sales tax ≤ 11.5%'], ['Tax ID', 'EIN, IRS prefix check'], ['Dates', 'Month first: 03/04 = March 4'], ['Bank', 'Routing + account']] },
    { code: 'IN', name: 'India', rows: [['Tax', 'GST slabs, CGST/SGST/IGST'], ['Tax ID', 'GSTIN, base-36 checksum'], ['Dates', 'Day first: 03/04 = 3 April'], ['Bank', 'IFSC + account']] },
  ];
  return (
    <Section id="regions" strip="Chosen per invoice">
      <div className={cn(PAD, 'py-16 sm:py-24')}>
        <Reveal className="max-w-2xl">
          <h2 className="text-[44px] sm:text-[60px] leading-[0.95]">Local rules for <em>three</em> countries.</h2>
          <p className="mt-6 text-[15px] leading-relaxed text-grape/80">Choose the region per invoice. Tax, ID formats and even how “03/04” is read all follow it.</p>
        </Reveal>
        <div className="mt-14 grid md:grid-cols-3 gap-6">
          {regions.map((r, i) => (
            <Reveal key={r.code} delay={i * 0.08} className="border border-grape bg-white/50 hover:shadow-[6px_6px_0_0_#C2F8CB] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-[transform,box-shadow] duration-200">
              <div className="flex items-baseline justify-between px-6 pt-6 pb-4 border-b border-mist">
                <h3 className="text-[32px] leading-none">{r.name}</h3>
                <span className="num text-[12px] font-semibold text-lilac">{r.code}</span>
              </div>
              <dl className="px-6 py-4">
                {r.rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2 text-[14px] border-b border-mist/70 last:border-0">
                    <dt className="text-grape/60">{k}</dt><dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  );
}

// Built for public money: a two-column ledger of what is kept and what never is.
const KEPT = [
  ['The fields that were read', 'Vendor, number, dates, lines and totals: what a clerk would otherwise have typed.'],
  ['A fingerprint of the file', 'A SHA-256 hash, so the same file uploaded twice is caught.'],
  ['Every edit, before and after', 'Who changed which field, from what, to what, and when.'],
  ['Every decision and its reason', 'Approvals, rejections, escalations and every override note.'],
];
const NEVER = [
  ['The document itself', 'PDFs and images are read, then discarded. Previews stay in your own browser.'],
  ['Full account numbers in the log', 'Changes to bank details are recorded masked to the last four digits.'],
  ['The AI key', 'It stays on the server. The browser never sees it.'],
  ['An automatic payment', `${BRAND.name} prepares a decision. A person pays, in your finance system.`],
];

function LedgerColumn({ title, items, kept }) {
  return (
    <div className={cn(!kept && 'md:border-l border-t md:border-t-0 border-grape')}>
      <div className={cn('flex items-center justify-between h-12 border-b border-grape', PAD, 'md:px-8 xl:px-10', kept && 'md:pl-10 xl:pl-14')}>
        <span className="font-display text-[24px] text-grape">{title}</span>
        <span className="num text-[11px] text-lilac">{two(items.length)}</span>
      </div>
      <ul>
        {items.map(([t, d], i) => (
          <Reveal as="li" key={t} delay={i * 0.05} className={cn('grid grid-cols-[22px_1fr] gap-4 py-6 border-b border-grape/15 last:border-0', PAD, 'md:px-8 xl:px-10', kept && 'md:pl-10 xl:pl-14')}>
            <span className={cn('mt-[3px] grid place-items-center h-[18px] w-[18px]', kept ? 'bg-grape text-paper' : 'border border-grape text-grape')}>
              {kept ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={2.5} />}
            </span>
            <div>
              <h3 className="font-sans text-[17px] font-semibold text-grape">{t}</h3>
              <p className="mt-1 text-[14px] leading-relaxed text-grape/75">{d}</p>
            </div>
          </Reveal>
        ))}
      </ul>
    </div>
  );
}

function Trust() {
  return (
    <Section id="trust" strip="Fields, not files">
      <div className={cn(PAD, 'py-16 sm:py-24 grid xl:grid-cols-[1fr_1fr] gap-6 xl:gap-16 items-end')}>
        <Reveal><h2 className="text-[44px] sm:text-[60px] leading-[0.95]">Built for <em>public money</em>.</h2></Reveal>
        <Reveal delay={0.08}><p className="text-[16px] leading-relaxed text-grape/80 max-w-lg">A council has to show its working. So {BRAND.name} keeps the record an auditor would ask for, and nothing it doesn’t need.</p></Reveal>
      </div>
      <div className="grid md:grid-cols-2 border-t border-grape">
        <LedgerColumn title="Kept on record" items={KEPT} kept />
        <LedgerColumn title="Never kept" items={NEVER} />
      </div>
      <div className={cn('bg-grape text-paper py-10 sm:py-12 grid md:grid-cols-[1fr_auto] gap-6 items-end', PAD)}>
        <p className="font-display text-[34px] sm:text-[46px] leading-[1]">No approval without a name. <em className="text-mist">No override without a reason.</em></p>
        <p className="text-[13px] text-paper/70 max-w-[260px]">Overriding “Do not pay” needs a written reason of at least ten characters, stored with the reviewer’s name.</p>
      </div>
    </Section>
  );
}

function Cta() {
  return (
    <Section id="start">
      <div className={cn(PAD, 'py-24 sm:py-32 text-center')}>
        <Reveal>
          <h2 className="text-[54px] sm:text-[92px] leading-[0.9]">Pay every invoice <em className="marker">once</em>.</h2>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/app/upload" className="btn btn-primary h-12 px-7 text-[15px]">Check your first invoice <ArrowRight size={17} /></Link>
            <Link to="/app" className="btn btn-secondary h-12 px-7 text-[15px]">Open the workspace</Link>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

export default function Landing() {
  const scrollRef = useRef(null);
  const [active, setActive] = useState('top');
  const [menu, setMenu] = useState(false);
  const { scrollYProgress } = useScroll({ container: scrollRef });

  const go = useCallback((id) => {
    setMenu(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // Track which section is in the reading line of the scrolling column.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return undefined;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { root, rootMargin: '-30% 0px -65% 0px' },
    );
    root.querySelectorAll('[data-section]').forEach((el) => io.observe(el));
    const atEnd = () => { if (root.scrollTop + root.clientHeight >= root.scrollHeight - 4) setActive(SECTIONS[SECTIONS.length - 1][0]); };
    root.addEventListener('scroll', atEnd, { passive: true });
    return () => { io.disconnect(); root.removeEventListener('scroll', atEnd); };
  }, []);

  return (
    <LandingCtx.Provider value={{ go, scrollRef }}>
      <div className="h-[100dvh] p-2 sm:p-3 lg:p-4 bg-mist">
        <div className="relative h-full flex border border-grape bg-paper overflow-hidden">
          <Sidebar active={active} progress={scrollYProgress} />
          <main ref={scrollRef} className="frame-scroll relative flex-1 min-w-0 overflow-y-auto overscroll-contain">
            <TopBar active={active} progress={scrollYProgress} menu={menu} setMenu={setMenu} />
            <Hero />
            <Problem />
            <How />
            <Checks />
            <Verdicts />
            <Regions />
            <Trust />
            <Cta />
          </main>
          <MobileMenu active={active} open={menu} />
        </div>
      </div>
    </LandingCtx.Provider>
  );
}

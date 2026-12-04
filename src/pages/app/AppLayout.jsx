import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutGrid, Upload, Files, Building2, SlidersHorizontal, Menu, X, AlertTriangle, UserRound, ArrowUpRight } from 'lucide-react';
import { Logo } from '../../components/ui/Logo.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { api } from '../../lib/api.js';
import { setActor } from '../../lib/actor.js';
import { useActor } from '../../hooks/useActor.js';
import { cn } from '../../lib/utils.js';

const NAV = [
  { to: '/app', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/app/upload', label: 'Upload invoice', icon: Upload },
  { to: '/app/invoices', label: 'Invoices', icon: Files, count: true },
  { to: '/app/vendors', label: 'Vendors', icon: Building2 },
  { to: '/app/settings', label: 'Settings', icon: SlidersHorizontal },
];

function pageTitle(path) {
  if (/^\/app\/invoices\/.+/.test(path)) return 'Invoice review';
  const hit = NAV.find((n) => (n.end ? path === n.to || path === `${n.to}/` : path.startsWith(n.to)));
  return hit?.label || 'Workspace';
}

function NavItems({ pending, onNavigate, layoutId }) {
  return (
    <nav className="flex flex-col" aria-label="Workspace">
      {NAV.map((item, i) => (
        <NavLink
          key={item.to} to={item.to} end={item.end} onClick={onNavigate}
          className={({ isActive }) => cn('relative flex items-center gap-3 px-6 h-12 text-[14px] transition-colors', isActive ? 'text-grape font-semibold' : 'text-grape/65 hover:text-grape')}
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span layoutId={layoutId} className="absolute inset-0 bg-mist/70 border-y border-grape/15" transition={{ type: 'spring', stiffness: 520, damping: 42 }}>
                  <span className="absolute left-0 inset-y-0 w-[3px] bg-grape" />
                </motion.span>
              )}
              <span className="relative num text-[11px] w-5">{String(i + 1).padStart(2, '0')}</span>
              <item.icon size={17} strokeWidth={1.75} className="relative" />
              <span className="relative">{item.label}</span>
              {item.count && pending > 0 && <span className="relative ml-auto num text-[11px] font-semibold bg-grape text-paper px-1.5 py-0.5 min-w-[22px] text-center">{pending}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function StatusBlock({ health }) {
  if (!health) return null;
  const rows = [
    { ok: health.gemini, label: health.gemini ? `Reader: ${health.model}` : 'Reader not configured' },
    { ok: health.storage?.ok && health.storage?.persistent, label: !health.storage?.ok ? 'Database unreachable' : health.storage.persistent ? (health.storage.kind === 'turso' ? 'History: Turso (persistent)' : 'History: local database') : 'History resets on restart' },
  ];
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center gap-2 text-[12px] text-grape/75">
          <span className={cn('h-1.5 w-1.5 shrink-0', r.ok ? 'bg-ok' : 'bg-warn')} />
          <span className="truncate">{r.label}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AppLayout() {
  const [health, setHealth] = useState(null);
  const [pending, setPending] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [askName, setAskName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [actionBar, setActionBar] = useState(null); // slot at the foot of the frame for page action bars
  const scrollRef = useRef(null);
  const actor = useActor();
  const location = useLocation();
  const title = pageTitle(location.pathname);

  const refreshCounts = () => api.stats().then((s) => setPending(s.byDecision?.pending || 0)).catch(() => {});

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ gemini: false, storage: { ok: false } }));
    refreshCounts();
    if (!actor) setAskName(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { setMenuOpen(false); scrollRef.current?.scrollTo(0, 0); }, [location.pathname]);

  const banner = health && (!health.gemini || !health.storage?.ok || !health.storage?.persistent);

  const saveName = (e) => {
    e?.preventDefault();
    setActor(nameDraft || 'Clerk');
    setAskName(false);
  };

  const reviewer = (
    <button type="button" onClick={() => { setNameDraft(actor); setAskName(true); setMenuOpen(false); }} className="w-full flex items-center gap-3 text-left group">
      <span className="h-9 w-9 shrink-0 bg-grape text-paper grid place-items-center font-display text-[18px]">{(actor || 'C').slice(0, 1).toUpperCase()}</span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-grape truncate">{actor || 'Clerk'}</span>
        <span className="block text-[11px] text-lilac group-hover:underline underline-offset-2">Change reviewer</span>
      </span>
    </button>
  );

  return (
    <div className="h-[100dvh] p-2 sm:p-3 lg:p-4 bg-mist">
      <div className="relative h-full flex border border-grape bg-paper overflow-hidden">
        {/* Sidebar */}
        <aside className="hidden lg:flex w-[248px] shrink-0 flex-col border-r border-grape">
          <div className="h-16 shrink-0 flex items-center px-6 border-b border-grape"><Logo to="/" /></div>
          <div className="px-6 pt-6 pb-2 label">Workspace</div>
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar"><NavItems pending={pending} layoutId="app-nav" /></div>
          <div className="shrink-0 border-t border-grape p-6 space-y-5">
            {reviewer}
            <StatusBlock health={health} />
          </div>
        </aside>

        {/* Content column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="shrink-0 h-12 lg:h-16 border-b border-grape flex items-center gap-4 px-4 sm:px-10">
            <div className="lg:hidden"><Logo to="/" /></div>
            <div className="hidden lg:flex items-center gap-4 h-full overflow-hidden">
              <span className="label">Now viewing</span>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={title} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0 }} transition={{ duration: 0.22 }}
                  className="font-display text-[26px] leading-none text-grape"
                >
                  {title}
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <Link to="/" className="hidden lg:inline-flex items-center gap-1 text-[13px] font-medium link-draw">Home <ArrowUpRight size={14} /></Link>
              <Link to="/app/upload" className="hidden lg:inline-flex btn btn-primary btn-sm"><Upload size={15} /> Upload invoice</Link>
              <span className="lg:hidden text-[13px] font-medium text-grape/70 truncate max-w-[140px]">{title}</span>
              <button type="button" className="lg:hidden btn btn-ghost btn-sm px-2 -mr-2" onClick={() => setMenuOpen((m) => !m)} aria-label="Menu" aria-expanded={menuOpen}>
                {menuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </header>

          <main ref={scrollRef} className="frame-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {banner && (
              <div className="border-b border-warn-line bg-warn-bg text-warn px-4 sm:px-10 py-2.5 text-[13px] flex items-start gap-2">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>
                  {!health.gemini && <><strong>The AI reader is not configured.</strong> Add GEMINI_API_KEY to the server environment to read invoices. </>}
                  {health.storage && !health.storage.ok && <><strong>Database unreachable.</strong> {health.storage.error} </>}
                  {health.storage?.ok && !health.storage.persistent && <><strong>Demo storage:</strong> history (and duplicate detection) resets when the server restarts. Connect Turso for a persistent record. </>}
                  <Link to="/app/settings" className="underline underline-offset-2 font-semibold">Details</Link>
                </span>
              </div>
            )}
            <div className="mx-auto max-w-page px-4 sm:px-10 py-8 sm:py-10">
              <Outlet context={{ health, refreshCounts, actionBar, scrollRef }} />
            </div>
          </main>

          {/* Pages portal their sticky action bars here, so they sit inside the frame */}
          <div ref={setActionBar} className="shrink-0 overflow-hidden" />
        </div>

        {/* Mobile menu, inside the frame */}
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}
              className="lg:hidden absolute inset-x-0 top-12 bottom-0 z-40 bg-paper flex flex-col"
            >
              <div className="flex-1 overflow-y-auto pt-2"><NavItems pending={pending} onNavigate={() => setMenuOpen(false)} layoutId="app-nav-mobile" /></div>
              <div className="border-t border-grape p-5 space-y-5">
                {reviewer}
                <StatusBlock health={health} />
                <Link to="/" className="btn btn-secondary w-full">Back to home</Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Dialog
        open={askName}
        onOpenChange={(o) => { if (!o) saveName(); }}
        title="Who is reviewing?"
        description="Your name goes on every edit and decision in the audit trail. It's kept on this device only."
      >
        <form onSubmit={saveName} className="space-y-4">
          <div>
            <label htmlFor="clerk" className="label block mb-1.5"><UserRound size={12} className="inline -mt-0.5 mr-1" />Name</label>
            <input id="clerk" autoFocus className="input" placeholder="e.g. Priya Shah" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={60} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="btn btn-primary">Continue</button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

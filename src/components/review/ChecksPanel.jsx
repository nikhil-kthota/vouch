import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { OctagonX, AlertTriangle, Check, Info, ChevronDown, ArrowUpRight } from 'lucide-react';
import { money, date } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

const SEV = {
  stop: { icon: OctagonX, cls: 'border-l-stop bg-stop-bg/70', text: 'text-stop', label: 'Do not pay' },
  warn: { icon: AlertTriangle, cls: 'border-l-warn bg-warn-bg/70', text: 'text-warn', label: 'Review' },
  info: { icon: Info, cls: 'border-l-lilac bg-white/60', text: 'text-lilac', label: 'Note' },
};

export function focusField(path) {
  const el = document.getElementById(`field-${path}`) || document.getElementById(`field-${path.split('.')[0]}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.animate([{ backgroundColor: 'rgba(194,248,203,0.9)' }, { backgroundColor: 'rgba(194,248,203,0)' }], { duration: 1400, easing: 'ease-out' });
  el.querySelector('input,textarea,button')?.focus({ preventScroll: true });
}

export function ChecksPanel({ result, related = [], onShowField }) {
  const [showPassed, setShowPassed] = useState(false);
  const problems = result.checks.filter((c) => c.severity !== 'pass');
  const passed = result.checks.filter((c) => c.severity === 'pass');
  const relatedById = Object.fromEntries(related.map((r) => [r.id, r]));

  return (
    <div>
      {problems.length === 0 ? (
        <div className="border-l-[3px] border-l-ok bg-ok-bg/70 px-4 py-3.5 flex gap-3">
          <Check size={18} className="text-ok mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold text-ok text-[15px]">Every check passed</div>
            <div className="text-[13px] text-grape/75 mt-0.5">Fields were read clearly, the maths reconciles, tax is valid and there are no duplicates.</div>
          </div>
        </div>
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {problems.map((c, i) => {
              const s = SEV[c.severity] || SEV.info;
              return (
                <motion.li
                  key={c.id}
                  layout
                  initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className={cn('border-l-[3px] px-4 py-3', s.cls)}
                >
                  <div className="flex gap-3">
                    <s.icon size={17} className={cn('mt-0.5 shrink-0', s.text)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className={cn('font-semibold text-[14px] leading-snug', s.text)}>{c.title}</div>
                        <span className="label !text-[10px] shrink-0 mt-0.5">{c.group}</span>
                      </div>
                      {c.detail && <p className="mt-1 text-[13px] leading-relaxed text-ink/80">{c.detail}</p>}
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                        {c.fields?.length > 0 && onShowField && (
                          <button type="button" onClick={() => onShowField(c.fields[0])} className="text-[12px] font-semibold text-grape underline underline-offset-2 decoration-mist decoration-2 hover:decoration-grape">
                            Show field
                          </button>
                        )}
                        {(c.related || []).map((rid) => relatedById[rid] && (
                          <Link key={rid} to={`/app/invoices/${rid}`} className="text-[12px] font-semibold text-grape inline-flex items-center gap-0.5 underline underline-offset-2 decoration-mist decoration-2 hover:decoration-grape">
                            Open {relatedById[rid].vendorName ? `${relatedById[rid].vendorName} ` : ''}#{relatedById[rid].invoiceNumber || '?'} ({money(relatedById[rid].total, relatedById[rid].currency, relatedById[rid].region)}, {date(relatedById[rid].createdAt)}) <ArrowUpRight size={12} />
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      {passed.length > 0 && (
        <div className="mt-4">
          <button type="button" onClick={() => setShowPassed((s) => !s)} className="w-full flex items-center justify-between py-2 text-[13px] font-semibold text-grape border-b border-mist" aria-expanded={showPassed}>
            <span className="flex items-center gap-2"><Check size={14} className="text-ok" /> {passed.length} checks passed</span>
            <ChevronDown size={16} className={cn('transition-transform', showPassed && 'rotate-180')} />
          </button>
          <AnimatePresence initial={false}>
            {showPassed && (
              <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                {passed.map((c) => (
                  <li key={c.id} className="flex gap-2.5 py-2 text-[13px] text-grape/85 border-b border-mist/60 last:border-0">
                    <Check size={14} className="text-ok mt-0.5 shrink-0" />
                    <span>{c.title}</span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

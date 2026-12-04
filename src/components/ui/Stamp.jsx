import { motion } from 'framer-motion';
import { VERDICT } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

const COLORS = { ok: 'text-ok border-ok', warn: 'text-warn border-warn', stop: 'text-stop border-stop' };

/** A rubber-stamp verdict. Lands once when the verdict first appears or changes. */
export function Stamp({ verdict, className, size = 'md' }) {
  const v = VERDICT[verdict] || VERDICT.review;
  return (
    <motion.div
      key={verdict}
      initial={{ scale: 1.6, opacity: 0, rotate: -14 }}
      animate={{ scale: 1, opacity: 1, rotate: -6 }}
      transition={{ type: 'spring', stiffness: 520, damping: 22, mass: 0.7 }}
      className={cn(
        'inline-flex flex-col items-center border-[3px] px-3 py-1 font-display uppercase leading-none select-none',
        size === 'lg' ? 'text-[34px] px-5 py-2' : 'text-[22px]',
        COLORS[v.tone],
        className,
      )}
      style={{ outline: '1px solid currentColor', outlineOffset: '2px' }}
      aria-label={v.label}
    >
      {v.label}
    </motion.div>
  );
}

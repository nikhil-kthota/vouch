import { useEffect, useRef, useState } from 'react';
import { motion, useInView, animate } from 'framer-motion';
import { cn } from '../../lib/utils.js';

/** Fade-and-rise once when scrolled into view. */
export function Reveal({ children, delay = 0, className, y = 14, as = 'div' }) {
  const M = motion[as];
  return (
    <M
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </M>
  );
}

/** Counts up to a value the first time it's visible. */
export function Counter({ value, format = (n) => Math.round(n).toLocaleString(), className }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const c = animate(0, value || 0, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: setShown });
    return () => c.stop();
  }, [inView, value]);
  return <span ref={ref} className={cn('num', className)}>{format(shown)}</span>;
}

export function Skeleton({ className }) {
  return <div className={cn('bg-mist/70 animate-pulse', className)} />;
}

/** Indeterminate progress: a solid bar sliding along a hairline. */
export function BarLoader({ className }) {
  return (
    <div className={cn('relative h-[3px] w-full overflow-hidden bg-mist', className)}>
      <motion.div className="absolute inset-y-0 w-1/3 bg-grape" animate={{ x: ['-100%', '300%'] }} transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }} />
    </div>
  );
}

export function Empty({ title, children, action, icon: Icon }) {
  return (
    <div className="border border-dashed border-grape/30 px-6 py-14 text-center">
      {Icon && <Icon className="mx-auto mb-4 text-lilac" size={28} strokeWidth={1.5} />}
      <h3 className="font-display text-[28px] text-grape">{title}</h3>
      {children && <p className="mt-2 text-[14px] text-grape/75 max-w-md mx-auto">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, children, actions }) {
  return (
    <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between pb-6 border-b border-grape">
      <div>
        {eyebrow && <div className="label mb-2">{eyebrow}</div>}
        <h1 className="text-[44px] sm:text-[56px] leading-[0.95] text-grape">{title}</h1>
        {children && <p className="mt-3 text-[15px] text-grape/80 max-w-2xl">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

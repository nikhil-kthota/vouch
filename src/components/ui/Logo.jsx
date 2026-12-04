import { Link } from 'react-router-dom';
import { BRAND } from '../../lib/brand.js';
import { cn } from '../../lib/utils.js';

export function Mark({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-7 w-7 shrink-0', className)} aria-hidden="true">
      <rect width="32" height="32" fill="#5603AD" />
      <path d="M8 9h4.2l3.8 11.2L19.8 9H24l-6 15h-4z" fill="#F0FFF1" />
      <rect x="8" y="25.5" width="16" height="1.6" fill="#C2F8CB" />
    </svg>
  );
}

export function Logo({ to = '/', className, light = false }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5 group', className)} aria-label={`${BRAND.name} home`}>
      <Mark />
      <span className={cn('font-display text-[28px] leading-none tracking-tight', light ? 'text-paper' : 'text-grape')}>{BRAND.name}</span>
    </Link>
  );
}

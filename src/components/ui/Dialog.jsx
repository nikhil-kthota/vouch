import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils.js';

export function Dialog({ open, onOpenChange, title, description, children, className }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-grape-ink/40 data-[state=open]:animate-[fadeIn_.15s_ease-out]" />
        <D.Content
          className={cn(
            'fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100vw-32px)] max-w-lg bg-paper border border-grape p-6 sm:p-7',
            'shadow-[8px_8px_0_0_#5603AD] focus:outline-none',
            className,
          )}
        >
          <div className="flex items-start justify-between gap-6">
            <div>
              <D.Title className="font-display text-[30px] leading-tight text-grape">{title}</D.Title>
              {description && <D.Description className="mt-1.5 text-[14px] text-grape/80">{description}</D.Description>}
            </div>
            <D.Close className="btn btn-ghost btn-xs -mr-2 -mt-1 px-1.5" aria-label="Close"><X size={18} /></D.Close>
          </div>
          <div className="mt-5">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

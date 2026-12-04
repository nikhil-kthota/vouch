import * as S from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils.js';

export function Select({ value, onValueChange, options, className, ariaLabel, size = 'md' }) {
  return (
    <S.Root value={value} onValueChange={onValueChange}>
      <S.Trigger
        aria-label={ariaLabel}
        className={cn('input inline-flex items-center justify-between gap-2 text-left', size === 'sm' && 'h-9 text-[13px]', className)}
      >
        <S.Value />
        <S.Icon><ChevronDown size={16} className="text-lilac" /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={4} className="z-[60] min-w-[var(--radix-select-trigger-width)] bg-paper border border-grape shadow-[4px_4px_0_0_#C2F8CB]">
          <S.Viewport className="p-1">
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} className="relative flex items-center gap-2 pl-7 pr-3 py-2 text-[14px] text-grape cursor-pointer outline-none data-[highlighted]:bg-mist">
                <S.ItemIndicator className="absolute left-2"><Check size={14} /></S.ItemIndicator>
                <S.ItemText>{o.label}</S.ItemText>
                {o.hint && <span className="ml-auto pl-4 text-[12px] text-lilac">{o.hint}</span>}
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

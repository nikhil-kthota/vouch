import * as T from '@radix-ui/react-tooltip';

export const TooltipProvider = T.Provider;

export function Tooltip({ content, children, side = 'top' }) {
  if (!content) return children;
  return (
    <T.Root delayDuration={150}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="z-[70] max-w-xs bg-grape-ink text-paper text-[12px] leading-snug px-2.5 py-1.5">
          {content}
          <T.Arrow className="fill-grape-ink" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}

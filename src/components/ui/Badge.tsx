import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeTone = 'positive' | 'neutral' | 'warning' | 'info' | 'orange';

const TONES: Record<BadgeTone, string> = {
  positive: 'border-positive/35 bg-positive-wash text-positive',
  neutral: 'border-line-strong/80 bg-transparent text-muted',
  warning: 'border-warning/40 bg-warning-wash text-warning',
  info: 'border-jade/40 bg-jade-wash text-jade-text',
  orange: 'border-orange/50 bg-orange-wash text-orange-text',
};

interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

/** Compact mono status label. Tone is always backed by text, never color alone. */
export function Badge({ tone = 'neutral', dot = false, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'label-mono inline-flex items-center gap-1.5 whitespace-nowrap rounded-xs border px-2 py-0.5 text-[0.625rem]',
        TONES[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

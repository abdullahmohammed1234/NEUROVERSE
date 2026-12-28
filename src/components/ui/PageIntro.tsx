import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface PageIntroProps {
  index?: string;
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Editorial page header used by secondary pages. */
export function PageIntro({ index, eyebrow, title, lede, children, className }: PageIntroProps) {
  return (
    <header className={cn('border-b border-line', className)}>
      <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8 sm:py-16">
        <p className="label-mono flex items-center gap-2.5 text-muted">
          {index ? (
            <>
              <span className="text-orange-text">{index}</span>
              <span aria-hidden="true" className="h-px w-6 bg-line-strong" />
            </>
          ) : null}
          <span>{eyebrow}</span>
        </p>
        <h1 className="mt-5 max-w-[18ch] font-display text-[clamp(2.6rem,6.5vw,4.75rem)] leading-[0.98] tracking-[-0.02em] text-ink">
          {title}
        </h1>
        {lede ? <div className="mt-5 max-w-[62ch] text-lg leading-relaxed text-ink-soft">{lede}</div> : null}
        {children}
      </div>
    </header>
  );
}

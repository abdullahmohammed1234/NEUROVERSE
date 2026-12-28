import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface FigureFrameProps {
  /** Short plate label, for example "Fig. 1". */
  figureId: string;
  title: string;
  caption?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** Framed scientific plate: header strip, figure surface, and caption. */
export function FigureFrame({
  figureId,
  title,
  caption,
  aside,
  children,
  className,
  bodyClassName,
}: FigureFrameProps) {
  return (
    <figure className={cn('overflow-hidden rounded-sm border border-line bg-raised', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="label-mono text-orange-text">{figureId}</span>
          <span className="label-mono text-muted">{title}</span>
        </div>
        {aside}
      </div>
      <div className={cn('figure-plate relative', bodyClassName)}>{children}</div>
      {caption ? (
        <figcaption className="border-t border-line px-4 py-3 text-[0.8125rem] leading-relaxed text-ink-soft sm:px-5">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

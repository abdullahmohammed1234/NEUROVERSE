import { cn } from '@/utils/cn';

/** Quiet route-loading state for lazy-loaded pages. */
export function PageLoading({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('flex min-h-[50vh] items-center justify-center px-5 py-20', className)}
    >
      <p className="label-mono flex items-center gap-3 text-muted">
        <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange" />
        Loading
      </p>
    </div>
  );
}

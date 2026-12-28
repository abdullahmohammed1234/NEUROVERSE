import { cn } from '@/utils/cn';

/** NEUROVERSE constellation mark: a small neural circuit with one active node. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={cn('h-6 w-6', className)}
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M19 43 28 33 38 36 46 21" />
        <path d="M28 33 25 20" />
        <path d="M38 36 44 45" />
      </g>
      <circle cx="19" cy="43" r="4.5" fill="var(--jade)" />
      <circle cx="25" cy="20" r="3.5" fill="currentColor" />
      <circle cx="28" cy="33" r="4" fill="currentColor" />
      <circle cx="38" cy="36" r="4" fill="currentColor" />
      <circle cx="46" cy="21" r="5.2" fill="var(--orange)" />
      <circle cx="44" cy="45" r="3.5" fill="currentColor" />
    </svg>
  );
}

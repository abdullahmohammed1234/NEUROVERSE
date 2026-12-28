import type { ReactNode } from 'react';
import type { LaboratoryIconId } from '@/types/laboratory';

/**
 * Custom scientific line icons, one per laboratory.
 * 32px grid, 1.5px strokes, currentColor, with small solid nodes for emphasis.
 */
const LAB_GLYPHS: Record<LaboratoryIconId, ReactNode> = {
  neurogenesis: (
    <>
      <circle cx="10.5" cy="16" r="4.25" />
      <circle cx="10.5" cy="16" r="1.25" fill="currentColor" stroke="none" />
      <path d="M8.3 12.9 5.2 9.2M6.7 15.4H3.2M8.2 19l-2.9 3.2M9 11.7l-.6-5M12.3 12.6l2.2-3.9" />
      <path d="M14.75 16h14" />
      <path d="m25.6 16 3-3.2M25.6 16h3.6M25.6 16l3 3.2" />
      <circle cx="28.9" cy="12.5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="30.2" cy="16" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="28.9" cy="19.5" r="1.3" fill="currentColor" stroke="none" />
    </>
  ),
  memora: (
    <>
      <circle cx="10" cy="10" r="3.2" />
      <circle cx="22" cy="22" r="3.2" />
      <path d="M13.4 8.2c5.2-1.5 10.3 1 11.5 6.1" />
      <path d="m21.6 12.7 3.3 1.6-1.3-3.5" />
      <path d="M18.6 23.8c-5.2 1.5-10.3-1-11.5-6.1" />
      <path d="m10.4 19.3-3.3-1.6 1.3 3.5" />
      <circle cx="16" cy="16" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  neurosynth: (
    <>
      <circle cx="7" cy="9" r="2" />
      <circle cx="7" cy="16" r="2" />
      <circle cx="7" cy="23" r="2" />
      <circle cx="25" cy="11" r="2" />
      <circle cx="25" cy="21" r="2" />
      <path
        d="M9 9.6 23 10.6M9 15.2 23 12.2M9 16.8 23 19.8M9 22.4 23 21.4"
        strokeOpacity="0.7"
      />
    </>
  ),
  cognition: (
    <>
      <path d="M4 26h24" />
      <path d="M4 15.5h24" strokeDasharray="2.5 3.5" strokeOpacity="0.65" />
      <path d="M4 25c2-1 3-3.5 4.5-3s2 2 3.5.5 2-4 3.5-3.5 1.5 2.5 3 .5 2.2-6 3.8-5.5 1.3 2 2.6 0 1.9-2.6 3.1-2" />
      <circle cx="27.6" cy="12.2" r="1.9" fill="currentColor" stroke="none" />
    </>
  ),
  neuropath: (
    <>
      <path d="M3 17h4.5l2.2-6.5 3.4 13 2.3-6.5h2.6" />
      <path d="m18.9 11.2 3 11.6" strokeDasharray="2 2.4" />
      <path d="M24.5 17H29" />
      <circle cx="29" cy="17" r="1.3" fill="currentColor" stroke="none" />
    </>
  ),
  neuroscape: (
    <>
      <path d="M15.8 27.4c0-2.6-.1-4.8-.3-6.6" />
      <path d="M15.5 20.8C10.5 20.2 7.3 17 7.6 12.4 7.9 7.8 11 5 15.9 5c5 0 8.4 3 8.6 7.6.2 4.5-2.8 7.7-7.2 8.2" />
      <path d="M11.4 12.6c1.3-2.3 4.2-2.6 5.7-.9M9.8 16.8c1.2 1.3 3.1 1.5 4.6.5M18.4 9.4c1.7.3 2.9 1.4 3.3 2.9" strokeOpacity="0.75" />
    </>
  ),
  waves: (
    <>
      <path d="M3 16c2.2-9 4.3-9 6.5 0s4.3 9 6.5 0 4.3-9 6.5 0 3.8 6.5 6.5 1.5" />
    </>
  ),
  neurochem: (
    <>
      <path d="M12 8.2 16.2 10.6v4.8L12 17.8l-4.2-2.4v-4.8L12 8.2Z" />
      <path d="M16.2 10.6 21 7.8M16.2 15.4l4.8 2.8M12 17.8v5" />
      <circle cx="23" cy="6.7" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="23" cy="19.5" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="12" cy="24.5" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="12" cy="13" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  discovery: (
    <>
      <path d="M12.5 4.5h7M14.5 4.5V12L6.2 25.2a.9.9 0 0 0 .8 1.3h18a.9.9 0 0 0 .8-1.3L17.5 12V4.5" />
      <path d="M10.2 20.5h11.6" />
      <circle cx="14.8" cy="24" r="1" fill="currentColor" stroke="none" />
      <circle cx="18" cy="24" r="0.85" fill="currentColor" stroke="none" />
    </>
  ),
  neuroguide: (
    <>
      <path d="M16 9.2C13.8 7.4 10.2 6.8 5 7.5v15.8c5.2-.7 8.8-.1 11 1.7 2.2-1.8 5.8-2.4 11-1.7V7.5c-5.2-.7-8.8-.1-11 1.7Z" />
      <path d="M16 9.2v15.8" />
      <path d="M8.5 12.4c2-.1 3.7.2 5 1M8.5 16.4c2-.1 3.7.2 5 1M23.5 12.4c-2-.1-3.7.2-5 1M23.5 16.4c-2-.1-3.7.2-5 1" strokeOpacity="0.7" />
    </>
  ),
};

interface LabIconProps {
  icon: LaboratoryIconId;
  className?: string;
}

export function LabIcon({ icon, className = 'h-7 w-7' }: LabIconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {LAB_GLYPHS[icon]}
    </svg>
  );
}

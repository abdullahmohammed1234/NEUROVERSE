import { REDUCED_MOTION_QUERY } from '@/services/theme';
import { useMediaQuery } from './useMediaQuery';

/** True when the user asked the operating system to reduce motion. */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY);
}

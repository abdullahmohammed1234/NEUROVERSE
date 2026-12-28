import { Icon, type IconName } from '@/components/ui/Icon';
import { useTheme } from '@/hooks/useTheme';
import type { ThemePreference } from '@/services/theme';
import { cn } from '@/utils/cn';

const OPTIONS: readonly { value: ThemePreference; label: string; icon: IconName }[] = [
  { value: 'light', label: 'Light theme', icon: 'sun' },
  { value: 'system', label: 'System theme', icon: 'monitor' },
  { value: 'dark', label: 'Dark theme', icon: 'moon' },
];

/** Three-way theme control: light, follow system, dark. Selection persists in localStorage. */
export function ThemeToggle({ className }: { className?: string }) {
  const { preference, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Theme"
      className={cn('inline-flex items-center rounded-sm border border-line bg-paper p-0.5', className)}
    >
      {OPTIONS.map((option) => {
        const active = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => setTheme(option.value)}
            aria-pressed={active}
            aria-label={option.label}
            title={option.label}
            className={cn(
              'inline-flex h-9 w-9 items-center justify-center rounded-xs transition-colors md:h-8 md:w-9',
              active ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-deep hover:text-ink',
            )}
          >
            <Icon name={option.icon} className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
}

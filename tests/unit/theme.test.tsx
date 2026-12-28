import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { ThemeToggle } from '@/components/navigation/ThemeToggle';
import { DARK_SCHEME_QUERY, PREFERENCES_STORAGE_KEY, applyThemeToDocument, resolveTheme } from '@/services/theme';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { setMediaQueryMatches } from '../support/browserMocks';

describe('theme resolution', () => {
  it('resolves explicit preferences regardless of the system setting', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
  });

  it('follows the system setting for the "system" preference', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('applies the theme to the document root and browser chrome color', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', '#f3f0e8');
    document.head.appendChild(meta);

    applyThemeToDocument('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(meta.getAttribute('content')).toBe('#101a1f');

    applyThemeToDocument('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(meta.getAttribute('content')).toBe('#f3f0e8');

    meta.remove();
  });
});

describe('preferences store', () => {
  it('defaults to the system theme', () => {
    expect(usePreferencesStore.getState().theme).toBe('system');
  });

  it('persists the theme choice under the key the inline boot script reads', () => {
    usePreferencesStore.getState().setTheme('dark');
    const stored = JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}');
    expect(stored.state.theme).toBe('dark');
  });

  it('rehydrates a saved preference from storage', async () => {
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ state: { theme: 'dark' }, version: 0 }),
    );
    await usePreferencesStore.persist.rehydrate();
    expect(usePreferencesStore.getState().theme).toBe('dark');
  });
});

describe('theme controls', () => {
  it('switches the document theme when the user picks light, system, or dark', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(screen.getByRole('button', { name: 'System theme' }));
    act(() => setMediaQueryMatches(DARK_SCHEME_QUERY, true));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'System theme' })).toHaveAttribute('aria-pressed', 'true');

    act(() => setMediaQueryMatches(DARK_SCHEME_QUERY, false));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('keeps explicit choices when the system setting changes', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Light theme' }));
    act(() => setMediaQueryMatches(DARK_SCHEME_QUERY, true));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

import { useEffect, useRef, type RefObject } from 'react';

/**
 * Keyboard and focus handling for an inline alertdialog.
 *
 * Attach the returned ref to the alertdialog element, render it only while
 * `open` is true, and mark the safe initial button with `data-autofocus`.
 * Opening moves focus inside the dialog, Escape calls `onCancel`, and closing
 * returns focus to the trigger when that trigger still exists.
 */
export function useAlertDialogFocus(
  open: boolean,
  onCancel: () => void,
): RefObject<HTMLDivElement | null> {
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      triggerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const dialog = dialogRef.current;
      if (dialog) {
        const initial = dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog;
        initial.focus();
      }
      return;
    }
    if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      const trigger = triggerRef.current;
      triggerRef.current = null;
      if (trigger?.isConnected) trigger.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancelRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return dialogRef;
}

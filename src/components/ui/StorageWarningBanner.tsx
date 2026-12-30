import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { retryFailedStorageWrites, useStorageStatusStore, type StorageFailureReason } from '@/stores/storageStatus';

const STORAGE_KEY_LABELS: Record<string, string> = {
  'neuroverse.preferences': 'theme preference',
  'neuroverse.history': 'run history',
  'neuroverse.experiments': 'experiment library',
  'neuroverse.sweeps': 'sweep library',
  'neuroverse.protocols': 'protocol library',
  'neuroverse.challenges': 'NeuroChallenges progress',
};

function reasonGuidance(reason: StorageFailureReason): string {
  switch (reason) {
    case 'quota':
      return 'Browser storage is full. Delete saved items or export important work, then try again.';
    case 'blocked':
      return 'Your browser is blocking local storage. Check site permissions or privacy settings, then try again.';
    case 'unavailable':
      return 'Local storage is not available here. Check that your browser allows it for this site, then try again.';
    default:
      return 'The browser could not save local data. Check that local storage is allowed, then try again.';
  }
}

/**
 * Persistent, non-modal warning shown when localStorage writes fail. The alert
 * text is static while the failure state changes, so repeated failed writes do
 * not create repeated disruptive announcements.
 */
export function StorageWarningBanner() {
  const failures = useStorageStatusStore((state) => state.failures);
  const [retryNote, setRetryNote] = useState<string | null>(null);
  const [showRecovered, setShowRecovered] = useState(false);
  const hadFailureRef = useRef(false);
  const degraded = Object.keys(failures).length > 0;

  useEffect(() => {
    if (degraded) {
      hadFailureRef.current = true;
      setShowRecovered(false);
      setRetryNote(null);
      return;
    }
    if (!hadFailureRef.current) return;
    hadFailureRef.current = false;
    setShowRecovered(true);
    const timer = window.setTimeout(() => setShowRecovered(false), 8000);
    return () => window.clearTimeout(timer);
  }, [degraded]);

  if (!degraded) {
    if (!showRecovered) return null;
    return (
      <div
        role="status"
        data-testid="storage-recovered"
        className="border-b border-positive/40 bg-positive-wash px-4 py-2.5 text-sm leading-relaxed text-positive sm:px-6 print:hidden"
      >
        Local saving is available again. Your latest changes were written to this browser.
      </div>
    );
  }

  const failedKeys = Object.keys(failures);
  const reasons = failedKeys.map((key) => failures[key]);
  const primaryReason: StorageFailureReason = reasons.includes('quota')
    ? 'quota'
    : reasons.includes('blocked')
      ? 'blocked'
      : reasons.includes('unavailable')
        ? 'unavailable'
        : 'unknown';
  const notSavedLabels = failedKeys.map((key) => STORAGE_KEY_LABELS[key] ?? key);

  const handleRetry = () => {
    const recovered = retryFailedStorageWrites();
    setRetryNote(
      recovered
        ? null
        : 'Still unable to save. Free browser storage or allow local storage, then try again.',
    );
  };

  return (
    <section
      aria-label="Local storage warning"
      data-testid="storage-warning"
      className="border-b border-warning/50 bg-warning-wash text-warning print:hidden"
    >
      <div className="mx-auto flex max-w-[1600px] flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <Icon name="info" className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 space-y-1.5 text-sm leading-relaxed">
            <div role="alert" data-testid="storage-warning-alert">
              <p className="font-semibold">Changes are not being saved in this browser.</p>
              <p className="mt-0.5">
                Your latest changes are kept in memory only. They may be lost after a reload or when you close
                this browser.
              </p>
            </div>
            <p>{reasonGuidance(primaryReason)}</p>
            <p>
              Export important experiments, sweeps, or protocols from DISCOVERY before closing this tab to keep a
              copy of your work.
            </p>
            <p data-testid="storage-warning-keys" className="text-xs">
              Not saved: {notSavedLabels.join(', ')}.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
          <Button variant="secondary" size="sm" onClick={handleRetry} data-testid="storage-retry">
            Retry saving
          </Button>
          <p
            role="status"
            aria-live="polite"
            data-testid="storage-retry-status"
            className="max-w-[26rem] text-xs leading-snug"
          >
            {retryNote ?? ''}
          </p>
        </div>
      </div>
    </section>
  );
}

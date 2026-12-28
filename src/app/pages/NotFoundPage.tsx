import { ButtonLink } from '@/components/ui/Button';
import { usePageTitle } from '@/hooks/usePageTitle';

export default function NotFoundPage() {
  usePageTitle('Page not found');

  return (
    <section className="mx-auto flex w-full max-w-[820px] flex-col items-start px-5 py-20 sm:px-8 sm:py-28">
      <p className="label-mono text-orange-text">Error 404</p>
      <h1 className="mt-4 font-display text-[clamp(2.6rem,7vw,4.5rem)] leading-[0.98] tracking-[-0.02em] text-ink">
        This page is outside the map.
      </h1>
      <p className="mt-5 max-w-[54ch] text-lg leading-relaxed text-ink-soft">
        The address does not match a NEUROVERSE destination. It may be a mistyped link, or a
        laboratory that has not been added to the registry.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink to="/" size="md">
          Return to the landing page
        </ButtonLink>
        <ButtonLink to="/laboratories" variant="secondary" size="md">
          Browse laboratories
        </ButtonLink>
      </div>
    </section>
  );
}

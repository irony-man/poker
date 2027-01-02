import { LegalLinks } from '@/components/LegalLinks';

/** Play-money disclaimer shown on every page. */
export function SiteLegalFooter({ inset = false }: { inset?: boolean }) {
  return (
    <footer
      className={
        inset
          ? 'site-legal-footer mt-8 shrink-0 border-t border-line px-4 pt-4 text-center text-xs leading-snug text-muted pb-[max(1rem,env(safe-area-inset-bottom))]'
          : 'site-legal-footer mt-8 shrink-0 border-t border-line px-4 py-4 text-center text-xs leading-snug text-muted'
      }
    >
      <p>
        © {new Date().getFullYear()} pokr.site · Play money only — chips and Whuffies have no cash value. 18+.
      </p>
      <LegalLinks
        className="mt-2 text-xs text-muted"
        linkClassName="underline-offset-4 hover:text-primary hover:underline"
      />
    </footer>
  );
}

import Link from 'next/link';
import { ArtHero, ArtHeroEyebrow } from '@/components/ArtHero';
import { buttonClass } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-3xl flex-col justify-center px-4 py-12">
      <ArtHero art="/art/art-404.webp" tone="dark" height={380} artAlt="Empty poker table">
        <ArtHeroEyebrow onDark>404</ArtHeroEyebrow>
        <h1 className="mt-3 font-heading text-[36px] font-bold tracking-tight text-on-chrome md:text-[48px]">
          This seat&apos;s empty.
        </h1>
        <p className="mt-3 max-w-md text-on-chrome/80">
          That page moved or never existed. Head back to the lobby or find an open table.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/" className={buttonClass('gold', 'md', 'min-h-11 px-5')}>
            Back to lobby
          </Link>
          <Link href="/public" className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
            Find a table
          </Link>
        </div>
      </ArtHero>
    </div>
  );
}
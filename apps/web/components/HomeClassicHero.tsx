import Link from 'next/link';
import { ArtHero, ArtHeroEyebrow } from '@/components/ArtHero';
import { CharacterStrip } from '@/components/CharacterStrip';
import { ShellIcon } from '@/components/ShellIcon';
import { buttonClass } from '@/components/ui/Button';
import { authHref } from '@/lib/authRedirect';
import { SITE_DESCRIPTION } from '@/lib/site';

/** Signed-out Home hero — large knockout table art and character strip. */
export function HomeClassicHero() {
  return (
    <ArtHero
      art="home-knockout.webp"
      tone="dark"
      height={420}
      className="lobby-art-bleed mb-2 md:mb-4"
      artWidthClass="w-[78%] max-w-[800px] md:w-[68%]"
      artPosition="right"
    >
      <ArtHeroEyebrow onDark>Free · play money · 18+</ArtHeroEyebrow>
      <h1 className="mt-3 font-heading text-[30px] font-bold leading-[1.05] tracking-tight text-on-chrome md:text-[50px]">
        Poker night with friends.
        <br />
        <span className="text-brass">Free, forever.</span>
      </h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-on-chrome/80 md:text-base">
        {SITE_DESCRIPTION}
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link href={authHref('sign-up', '/')} className={buttonClass('gold', 'md', 'min-h-11 px-5')}>
          <ShellIcon name="user-plus" size={18} />
          Join free
        </Link>
        <Link href="/solo" className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
          <ShellIcon name="offline" size={18} />
          Play offline now
        </Link>
        <Link href="/play" className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
          <ShellIcon name="host" size={18} />
          Host a table
        </Link>
      </div>
      <CharacterStrip className="mt-6 hidden sm:flex" />
    </ArtHero>
  );
}
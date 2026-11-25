import { permanentRedirect } from 'next/navigation';

/** The Arcade section is now called Games. */
export default function ArcadeLegacyPage() {
  permanentRedirect('/games');
}

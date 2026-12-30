import { GadhaHub } from '@/components/gadha/GadhaHub';
import { pageJsonLd } from '@/lib/site';

const title = 'Gadha Ladan';
const description =
  'Play Gadha Ladan (Bhabhi / Thulla) against three bots. The ace of spades leads, follow suit, and avoid being the last player holding cards. Free play.';
const path = '/gadha-ladan';

export default function GadhaLadanPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageJsonLd({ path, name: title, description })),
        }}
      />
      <GadhaHub />
    </>
  );
}

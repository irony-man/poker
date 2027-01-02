import { TeenPattiHub } from '@/components/teenpatti/TeenPattiHub';
import { pageJsonLd } from '@/lib/site';

const title = 'Teen Patti';
const description =
  'Play Teen Patti with practice chips: 3 cards, 3–6 players, blind or seen. Boot, chaal, pack, side-show, and show. Play money only.';
const path = '/teen-patti';

export default function TeenPattiPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageJsonLd({ path, name: title, description })),
        }}
      />
      <TeenPattiHub />
    </>
  );
}

import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { HandFlow } from '@/components/learn/HandFlow';
import { ShellIcon } from '@/components/ShellIcon';
import { Typography } from '@/components/ui/Typography';
import { HAND_STEPS } from '@/lib/learn/catalog';
import { learnHandHowToJsonLd, pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = "How a Texas Hold'em Hand Plays Out";
const description = "One No-Limit Hold'em hand from blinds to showdown. Play money only.";
const path = '/learn/hand';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function HandPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      <JsonLd data={learnHandHowToJsonLd(HAND_STEPS)} />
      <HandFlow
        steps={
          <section aria-labelledby="hand-steps-title" className="surface-card mt-6">
            <Typography as="h2" id="hand-steps-title" variant="section" color="primary" className="mb-2">
              All {HAND_STEPS.length} steps of a Texas Hold&apos;em hand
            </Typography>
            <ol>
              {HAND_STEPS.map((step) => (
                <li key={step.n} id={`step-${step.n}`} className="border-t border-line first:border-t-0">
                  <details className="home-faq">
                    <summary>
                      <span>
                        Step {step.n}: {step.name}
                      </span>
                      <ShellIcon name="chevron-down" size={16} className="home-faq-chevron" />
                    </summary>
                    <p>{step.body}</p>
                  </details>
                </li>
              ))}
            </ol>
          </section>
        }
      />
    </>
  );
}

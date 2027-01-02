import type { ReactNode } from 'react';
import { Typography } from '@/components/ui/Typography';
import { cn } from '@/lib/cn';

export type SeoGuideSection = {
  heading: string;
  body: ReactNode;
};

/** Server-rendered explainer copy shown below a lobby page's main controls. */
export function SeoGuide({
  sections,
  className,
}: {
  sections: SeoGuideSection[];
  className?: string;
}) {
  return (
    <div className={cn('grid gap-4', sections.length > 1 && 'lg:grid-cols-2', className)}>
      {sections.map((section) => (
        <section key={section.heading} className="surface-card flex flex-col gap-2">
          <Typography as="h2" variant="section" color="primary">
            {section.heading}
          </Typography>
          <div className="flex flex-col gap-2 text-sm leading-relaxed text-muted">{section.body}</div>
        </section>
      ))}
    </div>
  );
}

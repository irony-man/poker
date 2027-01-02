import Image from 'next/image';
import type { HomeLandingFeature } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { resolvePublicImage } from '@/lib/assets';

export function HomeFeatureRows({ features }: { features: HomeLandingFeature[] }) {
  return (
    <div className="flex flex-col gap-16 sm:gap-20 lg:gap-28">
      {features.map((feature, i) => (
        <FeatureRow key={`${feature.title}-${i}`} feature={feature} index={i} />
      ))}
    </div>
  );
}

function FeatureRow({ feature, index }: { feature: HomeLandingFeature; index: number }) {
  const delayClass =
    index === 0
      ? ''
      : index === 1
        ? 'lobby-fade-up-delay-1'
        : index === 2
          ? 'lobby-fade-up-delay-2'
          : 'lobby-fade-up-delay-3';

  const imageOrder = feature.imageFirst ? 'order-1' : 'order-1 lg:order-2';
  const textOrder = feature.imageFirst ? 'order-2' : 'order-2 lg:order-1';

  return (
    <section
      className={`lobby-fade-up ${delayClass} grid items-center gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-12 xl:gap-16`}
    >
      <div
        className={`relative mx-auto w-full max-w-[20rem] sm:max-w-sm lg:max-w-none ${imageOrder}`}
      >
        <div className="relative aspect-square w-full sm:aspect-[5/4]">
          <Image
            src={resolvePublicImage(feature.image)}
            alt={feature.imageAlt || feature.title}
            fill
            unoptimized={feature.image.endsWith('.svg')}
            className="object-contain object-center drop-shadow-[0_12px_28px_rgb(29_4_50/0.12)]"
            sizes="(max-width: 1024px) 80vw, 38vw"
            loading="lazy"
          />
        </div>
      </div>

      <div className={`min-w-0 text-center sm:text-left ${textOrder}`}>
        <h2 className="font-display text-[clamp(1.85rem,3.8vw,2.85rem)] font-bold leading-[1.1] tracking-tight text-primary">
          {feature.title}
        </h2>
        <p className="mx-auto mt-3 max-w-md text-[0.98rem] leading-relaxed text-muted sm:mx-0 sm:mt-4 sm:text-lg">
          {feature.body}
        </p>
        <Button href={feature.href} variant="ink" className="mt-6 min-h-10 px-8 sm:mt-8">
          {feature.cta}
        </Button>
      </div>
    </section>
  );
}

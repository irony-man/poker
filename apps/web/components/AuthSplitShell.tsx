'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LEGAL_DOC_PATHS } from '@poker/protocol';
import { imageAssetUrl } from '@/lib/assets';
import { LEGAL_MIN_AGE } from '@/lib/site';

function PokerTableIllustration() {
  return (
    <svg
      viewBox="0 0 380 230"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="mx-auto w-full max-w-[340px] drop-shadow-[0_24px_36px_rgba(0,0,0,0.45)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="authTableFelt" x1="35" y1="68" x2="345" y2="205" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D2276" />
          <stop offset="55%" stopColor="#262A8A" />
          <stop offset="100%" stopColor="#181B63" />
        </linearGradient>
        <linearGradient id="authTableRim" x1="190" y1="62" x2="190" y2="210" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4347A8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#11134A" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      {/* Subtle table shadow */}
      <ellipse cx="190" cy="198" rx="146" ry="22" fill="#0E021A" fillOpacity="0.55" />

      {/* Table oval */}
      <rect
        x="24"
        y="66"
        width="332"
        height="136"
        rx="68"
        fill="url(#authTableFelt)"
        stroke="url(#authTableRim)"
        strokeWidth="3"
      />
      <rect
        x="36"
        y="78"
        width="308"
        height="112"
        rx="56"
        stroke="#FFFFFF"
        strokeOpacity="0.06"
        strokeWidth="1.5"
      />

      {/* Avatar 1 (Left) */}
      <g transform="translate(72, 62)">
        <circle cx="0" cy="0" r="20" fill="#2A0B45" stroke="#FFFFFF" strokeWidth="2.5" />
        <clipPath id="authAv1">
          <circle cx="0" cy="0" r="18.5" />
        </clipPath>
        <g clipPath="url(#authAv1)">
          <circle cx="0" cy="0" r="19" fill="#5EEAD4" />
          <circle cx="0" cy="-5" r="10.5" fill="#1F1616" />
          <circle cx="-7" cy="-8" r="5" fill="#1F1616" />
          <circle cx="7" cy="-8" r="5" fill="#1F1616" />
          <circle cx="0" cy="-2" r="7.5" fill="#8D5524" />
          <ellipse cx="0" cy="15" rx="12" ry="9" fill="#0F766E" />
        </g>
      </g>

      {/* Avatar 2 (Center) */}
      <g transform="translate(190, 40)">
        <circle cx="0" cy="0" r="20" fill="#2A0B45" stroke="#FFFFFF" strokeWidth="2.5" />
        <clipPath id="authAv2">
          <circle cx="0" cy="0" r="18.5" />
        </clipPath>
        <g clipPath="url(#authAv2)">
          <circle cx="0" cy="0" r="19" fill="#FDE68A" />
          <path d="M-11 -3 C-11 -14 11 -14 11 -3 L12 8 L-12 8 Z" fill="#4A2C2A" />
          <circle cx="0" cy="-2" r="7.5" fill="#D99B72" />
          <ellipse cx="0" cy="15" rx="12" ry="9" fill="#0D9488" />
        </g>
      </g>

      {/* Avatar 3 (Right) */}
      <g transform="translate(308, 62)">
        <circle cx="0" cy="0" r="20" fill="#2A0B45" stroke="#FFFFFF" strokeWidth="2.5" />
        <clipPath id="authAv3">
          <circle cx="0" cy="0" r="18.5" />
        </clipPath>
        <g clipPath="url(#authAv3)">
          <circle cx="0" cy="0" r="19" fill="#F9A8D4" />
          <circle cx="0" cy="-1" r="7.5" fill="#B97A56" />
          <path d="M-9 -6 C-8 -15 8 -15 9 -6 C6 -9 -6 -9 -9 -6 Z" fill="#7E22CE" />
          <ellipse cx="0" cy="15" rx="12" ry="9" fill="#0F766E" />
        </g>
      </g>

      {/* Playing cards: A♠, A♥, K♦ */}
      <g transform="translate(116, 102)">
        <rect x="0" y="0" width="40" height="56" rx="5.5" fill="#FFFFFF" />
        <text x="6" y="15" fill="#111827" fontSize="13" fontWeight="700" fontFamily="system-ui, sans-serif">
          A
        </text>
        <text x="20" y="42" textAnchor="middle" fill="#111827" fontSize="22" fontFamily="system-ui, sans-serif">
          ♠
        </text>
      </g>
      <g transform="translate(162, 102)">
        <rect x="0" y="0" width="40" height="56" rx="5.5" fill="#FFFFFF" />
        <text x="6" y="15" fill="#DC2626" fontSize="13" fontWeight="700" fontFamily="system-ui, sans-serif">
          A
        </text>
        <text x="20" y="42" textAnchor="middle" fill="#DC2626" fontSize="22" fontFamily="system-ui, sans-serif">
          ♥
        </text>
      </g>
      <g transform="translate(208, 102)">
        <rect x="0" y="0" width="40" height="56" rx="5.5" fill="#FFFFFF" />
        <text x="6" y="15" fill="#DC2626" fontSize="13" fontWeight="700" fontFamily="system-ui, sans-serif">
          K
        </text>
        <text x="20" y="42" textAnchor="middle" fill="#DC2626" fontSize="22" fontFamily="system-ui, sans-serif">
          ♦
        </text>
      </g>

      {/* Poker chip stacks (bottom right) */}
      {/* Red short stack */}
      <g transform="translate(262, 182)">
        <ellipse cx="0" cy="10" rx="18" ry="8" fill="#991B1B" />
        <rect x="-18" y="4" width="36" height="6" fill="#B91C1C" />
        <ellipse cx="0" cy="4" rx="18" ry="8" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="5 4" />
        <ellipse cx="0" cy="4" rx="10" ry="4.2" fill="#EF4444" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1" />
      </g>

      {/* Teal tall stack */}
      <g transform="translate(302, 150)">
        {[28, 22, 16, 10, 4].map((y) => (
          <g key={y}>
            <ellipse cx="0" cy={y + 5} rx="18" ry="8" fill="#0F766E" />
            <rect x="-18" y={y} width="36" height="5" fill="#115E59" />
          </g>
        ))}
        <ellipse cx="0" cy="4" rx="18" ry="8" fill="#14B8A6" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="5 4" />
        <ellipse cx="0" cy="4" rx="10" ry="4.2" fill="#2DD4BF" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1" />
      </g>

      {/* Gold medium stack */}
      <g transform="translate(334, 170)">
        {[16, 10, 4].map((y) => (
          <g key={y}>
            <ellipse cx="0" cy={y + 5} rx="17" ry="7.5" fill="#B45309" />
            <rect x="-17" y={y} width="34" height="5" fill="#D97706" />
          </g>
        ))}
        <ellipse cx="0" cy="4" rx="17" ry="7.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="5 4" />
        <ellipse cx="0" cy="4" rx="9.5" ry="4" fill="#FBBF24" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1" />
      </g>
    </svg>
  );
}

export function AuthSplitShell({
  mode,
  title,
  subtitle,
  heroTitle = mode === 'sign-in' ? "Welcome back. Your seat's warm." : 'Your seat is waiting.',
  heroSubtitle = mode === 'sign-in'
    ? 'Sign in to rejoin your tables, friends and contests.'
    : "Free No-Limit Hold'em with friends. Play money only — no deposits, ever.",
  contextNote,
  children,
}: {
  mode: 'sign-in' | 'sign-up';
  title: string;
  subtitle: string;
  heroTitle?: string;
  heroSubtitle?: string;
  contextNote?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-[100dvh] w-full grid-cols-1 lg:grid-cols-[minmax(360px,42%)_1fr]">
      {/* Left brand panel (desktop full column, mobile compact top bar) */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[radial-gradient(circle_at_85%_12%,rgba(124,58,237,0.34),transparent_42%),linear-gradient(180deg,#3B0757_0%,#28043F_55%,#180227_100%)] px-6 py-5 text-white lg:px-10 lg:py-9">
        {/* Top brand mark */}
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 focus-visible:rounded-md">
            <Image
              src={imageAssetUrl('pokr-logo.webp')}
              alt="POKR"
              width={116}
              height={34}
              className="h-8 w-auto lg:h-9"
              priority
            />
          </Link>
          <Link
            href="/offline"
            className="text-xs font-medium text-white/75 transition hover:text-white lg:hidden"
          >
            Offline arena →
          </Link>
        </div>

        {/* Center illustration + hero copy (mobile + desktop) */}
        <div className="my-auto py-5 lg:py-10">
          <div className="relative mx-auto aspect-[4/3] max-w-[280px] lg:max-w-[340px]">
            <Image
              src="/home-host.webp"
              alt=""
              fill
              className="object-contain object-center"
              sizes="(max-width: 1024px) 240px, 340px"
              priority
            />
          </div>
          <div className="mt-4 max-w-sm lg:mt-10">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white lg:text-3xl xl:text-[34px]">
              {heroTitle}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/75 lg:mt-3 lg:text-sm lg:text-white/70">
              {heroSubtitle}
            </p>
          </div>
        </div>

        {/* Bottom legal footer (desktop) */}
        <footer className="hidden flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/55 lg:flex">
          <span>Play money only</span>
          <span aria-hidden="true">·</span>
          <span>{LEGAL_MIN_AGE}+</span>
          <span aria-hidden="true">·</span>
          <Link href={LEGAL_DOC_PATHS.privacy} className="transition hover:text-white">
            Privacy
          </Link>
          <Link href={LEGAL_DOC_PATHS.terms} className="transition hover:text-white">
            Terms
          </Link>
        </footer>
      </aside>

      {/* Right form panel */}
      <section className="auth-form-pane flex flex-col items-center justify-center bg-[rgb(var(--bg-page))] px-5 py-7 sm:px-10 lg:px-14">
        <div className="w-full max-w-[440px]">
          {contextNote ? (
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D9CDD5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2A0440] shadow-sm">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#E8C15A]" aria-hidden />
              <span>{contextNote}</span>
            </div>
          ) : null}
          <header className="mb-6">
            <h1 className="font-display text-[26px] font-bold tracking-tight text-[#2A0440] sm:text-[32px]">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
          </header>

          {children}

          {/* Mobile legal footer */}
          <footer className="mt-8 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-muted lg:hidden">
            <span>Play money only</span>
            <span aria-hidden="true">·</span>
            <span>{LEGAL_MIN_AGE}+</span>
            <span aria-hidden="true">·</span>
            <Link href={LEGAL_DOC_PATHS.privacy} className="hover:text-primary hover:underline">
              Privacy
            </Link>
            <Link href={LEGAL_DOC_PATHS.terms} className="hover:text-primary hover:underline">
              Terms
            </Link>
          </footer>
        </div>
      </section>
    </div>
  );
}

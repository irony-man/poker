import Link from 'next/link';
import { LEGAL_DOC_PATHS, type LegalDoc, type LegalDocKey } from '@poker/protocol';
import { LegalToc, type LegalTocItem } from '@/components/LegalToc';
import { parseLegalMarkdown, type LegalInline, type LegalTokenValues } from '@/lib/legalMarkdown';
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_JURISDICTION,
  LEGAL_MIN_AGE,
  LEGAL_OPERATOR_NAME,
  SITE_NAME,
} from '@/lib/site';

const TOKEN_VALUES: LegalTokenValues = {
  siteName: SITE_NAME,
  operatorName: LEGAL_OPERATOR_NAME,
  contactEmail: LEGAL_CONTACT_EMAIL,
  jurisdiction: LEGAL_JURISDICTION,
  minAge: String(LEGAL_MIN_AGE),
};

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function estimateReadMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function Inlines({ inlines }: { inlines: LegalInline[] }) {
  return (
    <>
      {inlines.map((node, i) => {
        if (node.type === 'bold') {
          return (
            <strong key={i} className="font-semibold text-[#2A0440]">
              {node.text}
            </strong>
          );
        }
        if (node.type === 'link') {
          return node.href.startsWith('/') ? (
            <Link key={i} href={node.href} className="link-sidebar">
              {node.text}
            </Link>
          ) : (
            <a
              key={i}
              href={node.href}
              className="link-sidebar"
              {...(node.href.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              {node.text}
            </a>
          );
        }
        return <span key={i}>{node.text}</span>;
      })}
    </>
  );
}

export function LegalDocument({ docKey, doc }: { docKey: LegalDocKey; doc: LegalDoc }) {
  const blocks = parseLegalMarkdown(doc.body, TOKEN_VALUES);
  const otherKey: LegalDocKey = docKey === 'privacy' ? 'terms' : 'privacy';
  const readMinutes = estimateReadMinutes(doc.body);

  let sectionIndex = 0;
  const tocItems: LegalTocItem[] = [];
  const numberedHeadingByBlockIndex = new Map<number, string>();

  blocks.forEach((block, i) => {
    if (block.type === 'h2') {
      sectionIndex += 1;
      const alreadyNumbered = /^\d+\.\s/.test(block.text);
      const label = alreadyNumbered ? block.text : `${sectionIndex}. ${block.text}`;
      numberedHeadingByBlockIndex.set(i, label);
      tocItems.push({ id: block.id, label });
    }
  });

  return (
    <article className="lobby-page-intro max-w-5xl pb-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-xs text-muted">
        <span>Legal</span>
        <span aria-hidden="true">›</span>
        <span className="font-medium text-primary/80">{doc.title}</span>
      </nav>

      {/* Header row */}
      <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#2A0440] sm:text-4xl">
            {doc.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white/75 px-3 py-1 text-xs font-medium text-muted">
              <svg
                className="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                <line x1="16" x2="16" y1="2" y2="6" />
                <line x1="8" x2="8" y1="2" y2="6" />
                <line x1="3" x2="21" y1="10" y2="10" />
              </svg>
              Last updated <time dateTime={doc.lastUpdated}>{formatDate(doc.lastUpdated)}</time>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white/75 px-3 py-1 text-xs font-medium text-muted">
              <svg
                className="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              {readMinutes} min read
            </span>

            <span className="inline-flex items-center rounded-full bg-[#FCE786] px-3 py-1 text-xs font-semibold text-[#4A3500]">
              Play money only · {LEGAL_MIN_AGE}+
            </span>
          </div>
        </div>

        <Link
          href={LEGAL_DOC_PATHS[otherKey]}
          className="inline-flex w-fit items-center gap-2 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-semibold text-[#2A0440] shadow-sm transition hover:bg-white/80"
        >
          <svg
            className="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" x2="8" y1="13" y2="13" />
            <line x1="16" x2="8" y1="17" y2="17" />
          </svg>
          {otherKey === 'privacy' ? 'Privacy' : 'Terms'}
        </Link>
      </header>

      {/* Two-column layout: sticky TOC + warm-white document card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
        <LegalToc items={tocItems} contactEmail={LEGAL_CONTACT_EMAIL} />

        <div className="rounded-3xl border border-black/5 bg-[#FCF9F8] p-6 shadow-[0_2px_16px_rgba(42,4,64,0.04)] sm:p-8 lg:p-10">
          <div className="space-y-4 text-sm leading-relaxed text-[#4A3E48] sm:text-[15px]">
            {blocks.map((block, i) => {
              switch (block.type) {
                case 'h2':
                  return (
                    <h2
                      key={i}
                      id={block.id}
                      className="scroll-mt-6 pt-5 font-display text-lg font-bold tracking-tight text-[#2A0440] first:pt-0 sm:text-xl"
                    >
                      {numberedHeadingByBlockIndex.get(i) ?? block.text}
                    </h2>
                  );
                case 'h3':
                  return (
                    <h3 key={i} className="pt-2 font-display text-base font-bold text-[#2A0440]">
                      {block.text}
                    </h3>
                  );
                case 'ul':
                  return (
                    <ul key={i} className="list-disc space-y-2 pl-5 marker:text-[#2A0440]/60">
                      {block.items.map((item, j) => (
                        <li key={j}>
                          <Inlines inlines={item} />
                        </li>
                      ))}
                    </ul>
                  );
                default:
                  return (
                    <p key={i}>
                      <Inlines inlines={block.inlines} />
                    </p>
                  );
              }
            })}
          </div>
        </div>
      </div>
    </article>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { analyzeHand, type AnalysisStreet, type HandAnalysis, type StreetAction } from '@poker/engine';
import { PlayingCard } from '@/components/PlayingCard';
import { sortCards } from '@/lib/sortCards';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button, RangeField, Table } from '@/components/ui';
import { formatMoneyAmount } from '@/lib/currency';
import { cn } from '@/lib/cn';
import { shareOrCopy } from '@/lib/share';
import { formatHandWhen } from '@/features/progress/playedHand';
import { AnalyseButton } from './AnalyseButton';
import {
  actionVerb,
  ANALYSIS_PANEL,
  collectOpponents,
  playersHeading,
  STREET_LABEL,
  viewerMoney,
  type AnalysisHandRow,
} from './analysisHand';
import { biggestSwing, EquityTimeline, formatPct } from './EquityTimeline';
import { SignedChips } from './SignedChips';
import { coachScoreFromAnalysis } from '@/lib/coachScore';

type StepStreet = AnalysisStreet | 'showdown';

type ReplayStep = {
  id: string;
  street: StepStreet;
  board: string[];
  pot: number;
  banner: string;
  highlightKey: string | null;
  action: StreetAction | null;
};

export type SessionHandChip = {
  handId: string;
  number: number;
  net: number | null;
  note: string;
  title: string;
};

const STREET_TABS: AnalysisStreet[] = ['preflop', 'flop', 'turn', 'river'];

function buildSteps(analysis: HandAnalysis, hand: AnalysisHandRow): ReplayStep[] {
  const steps: ReplayStep[] = [];
  for (const street of analysis.streets) {
    steps.push({
      id: `${street.street}-deal`,
      street: street.street,
      board: street.board,
      pot: street.potStart,
      banner: street.board.length
        ? `${STREET_LABEL[street.street]} dealt`
        : `${STREET_LABEL[street.street]} · no board yet`,
      highlightKey: null,
      action: null,
    });
    street.actions.forEach((action, index) => {
      const name = action.isViewer ? 'You' : action.name;
      steps.push({
        id: `${street.street}-${index}`,
        street: street.street,
        board: street.board,
        pot: action.potAfter,
        banner: `${name} ${actionVerb(action)}`,
        highlightKey: `${street.street}-${action.seat}-${index}`,
        action,
      });
    });
  }
  const { played } = hand;
  const handName = played.handName && played.handName !== 'Uncontested' ? played.handName : null;
  const showed = played.shownPlayers.some((p) => !p.isViewer && p.holeCards);
  if (showed || handName) {
    const who = played.won ? 'You win' : played.winnerName ? `${played.winnerName} wins` : 'Showdown';
    steps.push({
      id: 'showdown',
      street: 'showdown',
      board: played.community,
      pot: steps.length ? steps[steps.length - 1]!.pot : 0,
      banner: handName ? `${who} with ${handName}` : who,
      highlightKey: null,
      action: null,
    });
  }
  return steps;
}

function place(isViewer: boolean, index: number, count: number): { left: string; top: string } {
  if (isViewer || count === 0) return { left: '50%', top: '78%' };
  if (count === 1) return { left: '50%', top: '18%' };
  const start = 210;
  const end = 330;
  const deg = start + ((end - start) * index) / (count - 1);
  const rad = (deg * Math.PI) / 180;
  return { left: `${50 + 34 * Math.cos(rad)}%`, top: `${46 + 30 * Math.sin(rad)}%` };
}

function streetEquity(analysis: HandAnalysis, street: AnalysisStreet): number | null {
  const snap = analysis.streets.find((s) => s.street === street);
  return snap?.players.find((p) => p.isViewer)?.winPct ?? null;
}

export function HandDetail({
  hand,
  handNumber,
  handCount,
  userId,
  review,
  coached,
  pending = false,
  sessionHands = [],
  tableTitle,
  onAnalyse,
  onOpenHand,
  onPrev,
  onNext,
}: {
  hand: AnalysisHandRow;
  handNumber: number;
  handCount: number;
  userId: string;
  review?: string | null;
  coached: boolean;
  pending?: boolean;
  sessionHands?: SessionHandChip[];
  tableTitle?: string | null;
  onAnalyse: () => void;
  onOpenHand?: (handId: string) => void;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const [analysis, setAnalysis] = useState<HandAnalysis | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [expandLog, setExpandLog] = useState(false);
  const [copied, setCopied] = useState(false);
  const { played } = hand;

  useEffect(() => {
    setAnalysis(null);
    setPlaying(false);
    const id = window.setTimeout(() => {
      setAnalysis(analyzeHand(hand.result, userId, { seed: hand.row.id }));
    }, 0);
    return () => window.clearTimeout(id);
  }, [hand, userId]);

  const steps = useMemo(() => (analysis ? buildSteps(analysis, hand) : []), [analysis, hand]);

  useEffect(() => {
    if (!analysis || steps.length === 0) return;
    const swing = biggestSwing(analysis);
    const start = swing ? steps.findIndex((step) => step.street === swing.street) : steps.length - 1;
    setIndex(start < 0 ? 0 : start);
  }, [analysis, steps]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setIndex((current) => {
        if (current >= steps.length - 1) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, speed === 2 ? 450 : 900);
    return () => window.clearInterval(id);
  }, [playing, speed, steps.length]);

  const opponents = collectOpponents([hand], userId);
  const when = formatHandWhen(played.startedAt);
  const money = viewerMoney(hand.result, userId);
  const won = played.won;
  const outcome = won ? 'You won' : money && money.net < 0 ? 'You lost' : played.winnerName ? `${played.winnerName} won` : 'Hand complete';
  const handName = played.handName && played.handName !== 'Uncontested' ? played.handName : null;
  const step = steps[index] ?? null;
  const multiway = (analysis?.streets[0]?.players.length ?? opponents.length + 1) >= 3;
  const seats = analysis?.streets[0]?.players.length ?? opponents.length + 1;
  const riverEq = analysis ? streetEquity(analysis, analysis.streets.at(-1)?.street ?? 'river') : null;
  const coachScore = analysis ? coachScoreFromAnalysis(analysis) : null;

  const blinds = analysis?.streets[0]?.actions ?? [];
  const sb = blinds.find((a) => a.kind === 'small_blind')?.amount;
  const bb = blinds.find((a) => a.kind === 'big_blind')?.amount;

  const folded = new Map<number, StepStreet>();
  const stacks = new Map<number, number | null>();
  for (const player of analysis?.streets[0]?.players ?? []) stacks.set(player.seat, player.stack);
  for (let i = 0; i <= index; i++) {
    const action = steps[i]?.action;
    if (!action) continue;
    if (action.stackAfter != null) stacks.set(action.seat, action.stackAfter);
    if (action.kind === 'fold') folded.set(action.seat, steps[i]!.street);
  }

  const jumpStreet = (street: StepStreet) => {
    const next = steps.findIndex((item) => item.street === street);
    if (next >= 0) {
      setPlaying(false);
      setIndex(next);
    }
  };

  const share = async () => {
    const result = await shareOrCopy({
      url: window.location.href,
      title: `Hand #${handNumber}`,
      text: `Hand #${handNumber} on POKR`,
    });
    if (result === 'copied') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="pb-8">
      <section className="lobby-art-bleed mb-5 bg-[#1E0536] px-4 pb-6 pt-5 text-white md:px-10 md:pb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#E8C15A]">
          Hand analysis{tableTitle ? ` · ${tableTitle}` : ''}
        </p>
        <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="font-heading text-[32px] font-bold leading-none tracking-tight md:text-[42px]">
              Hand #{handNumber}
            </h1>
            <p className="mt-2 text-sm text-white/75">
              {when || 'Unknown time'}
              {opponents.length ? ` · ${playersHeading(opponents.map((p) => p.name), 4)}` : ''}
              {` · ${multiway ? `${seats}-handed` : 'Heads-up'}`}
              {sb != null && bb != null ? ` · Blinds ${formatMoneyAmount(sb)}/${formatMoneyAmount(bb)}` : ''}
            </p>
            <div className="mt-4 flex flex-wrap gap-5">
              <div>
                {money ? <SignedChips amount={money.net} className="text-2xl text-white" /> : <p className="font-display text-2xl font-bold">—</p>}
                <p className="text-[11px] text-white/65">net chips</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums">{formatPct(riverEq)}</p>
                <p className="text-[11px] text-white/65">river equity</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums">
                  {coachScore == null ? '—' : coachScore}
                </p>
                <p className="text-[11px] text-white/65">coach score</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {!coached ? (
                <AnalyseButton size="md" label="Ask the coach" onClick={onAnalyse} />
              ) : (
                <Button
                  href="/chat"
                  variant="gold"
                  className="min-h-11 px-4"
                >
                  Ask the coach
                </Button>
              )}
              <Button type="button" variant="chrome" onClick={() => void share()}>
                {copied ? 'Link copied' : 'Share hand'}
              </Button>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1 rounded-full bg-white/10 p-1">
            {STREET_TABS.map((street) => {
              const present = analysis?.streets.some((s) => s.street === street);
              const on = step?.street === street;
              return (
                <Button
                  variant={on ? 'choiceOnChromeSelected' : 'choiceOnChrome'}
                  key={street}
                  type="button"
                  disabled={!present}
                  onClick={() => jumpStreet(street)}
                  className="h-8 px-3 text-xs"
                >
                  {STREET_LABEL[street]}
                </Button>
              );
            })}
          </div>
        </div>

        {!analysis || !step ? (
          <p className="mt-6 text-sm text-white/70">Working out the win chance…</p>
        ) : (
          <>
            <div className="relative mx-auto mt-6 aspect-[16/9] w-full max-w-3xl overflow-hidden rounded-[999px] bg-[#F6EBE9] text-[#1E0536]">
              <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
                <div className="flex gap-1">
                  {step.board.map((code) => (
                    <PlayingCard key={code} code={code} size="board" dealDelay={0} />
                  ))}
                  {Array.from({ length: Math.max(0, 5 - step.board.length) }).map((_, i) => (
                    <span key={i} className="h-[3.375rem] w-9 rounded-md border border-dashed border-[#1E0536]/25" />
                  ))}
                </div>
                <p className="rounded-full bg-[#1E0536] px-3 py-1 text-xs font-bold text-white">
                  Pot {formatMoneyAmount(step.pot)}
                </p>
              </div>
              {(analysis.streets[0]?.players ?? []).map((player) => {
                const others = (analysis.streets[0]?.players ?? []).filter((p) => !p.isViewer);
                const otherIndex = others.findIndex((p) => p.seat === player.seat);
                const pos = place(player.isViewer, otherIndex, others.length);
                const foldStreet = folded.get(player.seat);
                const stack = stacks.get(player.seat);
                return (
                  <div
                    key={player.seat}
                    className="absolute w-28 -translate-x-1/2 -translate-y-1/2 text-center"
                    style={pos}
                  >
                    <div
                      className={cn(
                        'rounded-xl bg-white px-2 py-1 shadow-elev-sm',
                        player.isViewer && 'ring-2 ring-[#E8C15A]',
                        foldStreet && 'opacity-70',
                      )}
                    >
                      <p className="truncate text-xs font-bold">{player.isViewer ? 'You' : player.name}</p>
                      <p className="text-[10px] tabular-nums text-muted">
                        {stack != null ? formatMoneyAmount(stack) : '—'}
                      </p>
                    </div>
                    <div className="mt-1 flex justify-center gap-0.5">
                      {foldStreet ? (
                        <p className="text-[10px] font-semibold text-[#1E0536]/70">
                          Folded {foldStreet === 'showdown' ? '' : STREET_LABEL[foldStreet].toLowerCase()}
                        </p>
                      ) : (
                        <>
                          {(player.holeCards ? sortCards(player.holeCards) : [undefined, undefined]).map((code, i) => (
                            <PlayingCard key={i} code={code} faceDown={!player.holeCards} size="peek" dealDelay={0} />
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {handName ? (
              <p className="mt-3 text-center text-sm font-semibold text-[#E8C15A]">You · {handName}</p>
            ) : (
              <p className="mt-3 text-center text-sm font-semibold text-white/80">{step.banner}</p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button type="button" variant="chrome" size="sm" onClick={() => setIndex(0)} aria-label="First action">
                First
              </Button>
              <Button
                type="button"
                variant="chrome"
                size="sm"
                onClick={() => setIndex((n) => Math.max(0, n - 1))}
                aria-label="Previous action"
              >
                <ShellIcon name="chevron-right" size={14} className="-scale-x-100" />
              </Button>
              <Button
                type="button"
                variant="gold"
                size="sm"
                onClick={() => setPlaying((value) => !value)}
                aria-label={playing ? 'Pause' : 'Play'}
              >
                {playing ? 'Pause' : 'Play'}
              </Button>
              <Button
                type="button"
                variant="chrome"
                size="sm"
                onClick={() => setIndex((n) => Math.min(steps.length - 1, n + 1))}
                aria-label="Next action"
              >
                <ShellIcon name="chevron-right" size={14} />
              </Button>
              <Button
                type="button"
                variant="chrome"
                size="sm"
                onClick={() => setIndex(steps.length - 1)}
                aria-label="Last action"
              >
                Last
              </Button>
              <Button
                variant="choiceOnChrome"
                type="button"
                className="ml-auto h-9 px-3 text-xs"
                onClick={() => setSpeed((value) => (value === 1 ? 2 : 1))}
              >
                {speed}×
              </Button>
              <p className="text-xs text-white/70">
                {step.street === 'showdown' ? 'Showdown' : STREET_LABEL[step.street]} · {Math.min(index + 1, steps.length)}/{steps.length}
              </p>
            </div>
            <RangeField
              min={0}
              max={Math.max(0, steps.length - 1)}
              value={index}
              onChange={(event) => {
                setPlaying(false);
                setIndex(Number(event.target.value));
              }}
              aria-label="Action"
              className="mt-3 w-full accent-[#E8C15A]"
            />
            <div className="mt-3 flex shrink-0 gap-2">
              <Button type="button" variant="chrome" size="sm" disabled={!onPrev} onClick={onPrev ?? undefined}>
                <ShellIcon name="chevron-right" size={14} className="-scale-x-100" />
                {handNumber > 1 ? `Hand #${handNumber - 1}` : 'Previous'}
              </Button>
              <Button type="button" variant="chrome" size="sm" disabled={!onNext} onClick={onNext ?? undefined}>
                {handNumber < handCount ? `Hand #${handNumber + 1}` : 'Next'}
                <ShellIcon name="chevron-right" size={14} />
              </Button>
            </div>
          </>
        )}
      </section>

      {analysis && step ? (
        <div className="mb-4 grid grid-cols-4 gap-2 lg:hidden">
          {STREET_TABS.map((street) => {
            const present = analysis.streets.some((s) => s.street === street);
            const on = step.street === street || (step.street === 'showdown' && street === 'river');
            const eq = streetEquity(analysis, street);
            return (
              <Button
                key={street}
                type="button"
                variant={on ? 'choiceCardSelected' : 'choiceCard'}
                disabled={!present}
                onClick={() => jumpStreet(street)}
                className="px-1 py-2 text-center"
              >
                <p className="text-[11px] font-bold">{STREET_LABEL[street]}</p>
                <p className="font-display text-sm font-bold tabular-nums">{formatPct(eq)}</p>
              </Button>
            );
          })}
        </div>
      ) : null}

      {analysis && step ? (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <section className={`${ANALYSIS_PANEL} bg-white p-4`}>
            <h2 className="font-display text-base font-bold text-[#1E0536]">Street by street</h2>
            <ul className="mt-3 divide-y divide-line">
              {analysis.streets.map((street) => {
                const eq = street.players.find((p) => p.isViewer)?.winPct ?? null;
                return (
                  <li key={street.street} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-caption">{STREET_LABEL[street.street]}</p>
                        <div className="mt-1 flex gap-0.5">
                          {street.board.length
                            ? street.board.map((code) => <PlayingCard key={code} code={code} size="peek" dealDelay={0} />)
                            : null}
                        </div>
                        <ol className="mt-2 space-y-0.5">
                          {street.actions.map((action, actionIndex) => {
                            const key = `${street.street}-${action.seat}-${actionIndex}`;
                            return (
                              <li key={key}>
                                <Button
                                  type="button"
                                  variant={key === step.highlightKey ? 'rowSelected' : 'row'}
                                  onClick={() => {
                                    const next = steps.findIndex((item) => item.highlightKey === key);
                                    if (next >= 0) {
                                      setPlaying(false);
                                      setIndex(next);
                                    }
                                  }}
                                  className="w-full px-1 py-0.5 text-xs"
                                >
                                  <span className="font-semibold text-[#1E0536]">{action.isViewer ? 'You' : action.name}</span>{' '}
                                  <span className="text-muted">{actionVerb(action)}</span>
                                </Button>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                      <p className="shrink-0 font-display text-lg font-bold tabular-nums text-[#1E0536]">{formatPct(eq)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={`${ANALYSIS_PANEL} bg-white p-4`}>
            <h2 className="font-display text-base font-bold text-[#1E0536]">Equity</h2>
            <EquityTimeline
              analysis={analysis}
              activeStreet={step.street === 'showdown' ? 'river' : step.street}
              onStreet={jumpStreet}
            />
            {review ? (
              <div className="mt-3 rounded-2xl bg-[#F6EBE9] p-3">
                <p className="text-xs font-bold text-[#1E0536]">Coach note</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#1E0536]">{review}</p>
              </div>
            ) : pending ? (
              <p className="mt-3 text-sm text-muted">Coach is reviewing this table. Notes appear here when they are ready.</p>
            ) : !coached ? (
              <div className="mt-3">
                <p className="text-sm text-muted">Win chance is free. The coach writes a note for the table.</p>
                <AnalyseButton className="mt-3 w-full" size="md" label="Ask the coach" onClick={onAnalyse} />
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">No note was saved for this hand.</p>
            )}
          </section>

          <section className={`${ANALYSIS_PANEL} bg-white p-4`}>
            <h2 className="font-display text-base font-bold text-[#1E0536]">This session</h2>
            <ul className="mt-3 space-y-1">
              {sessionHands.map((row) => {
                const current = row.handId === hand.row.handId;
                return (
                  <li key={row.handId}>
                    <Button
                      type="button"
                      variant={current ? 'rowSelected' : 'row'}
                      onClick={() => onOpenHand?.(row.handId)}
                      className="w-full justify-between px-2 py-2"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#1E0536]">#{row.number}</span>
                        <span className="block truncate text-xs text-muted">{row.note}</span>
                      </span>
                      {row.net != null ? <SignedChips amount={row.net} className="shrink-0 text-sm" /> : null}
                    </Button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-center text-xs font-semibold text-muted">All {handCount} hands</p>
          </section>
        </div>
      ) : null}

      {analysis && step ? (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          <section
            className={cn(
              ANALYSIS_PANEL,
              'bg-white p-4',
              won ? 'border-positive/40' : money && money.net < 0 ? 'border-danger/40' : '',
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-bold',
                  won ? 'bg-positive/15 text-positive' : 'bg-danger/15 text-danger',
                )}
              >
                {outcome}
              </span>
              {money ? <p className="text-xs text-muted">Pot {formatMoneyAmount(money.pot)}</p> : null}
            </div>
            {money ? (
              <p className="mt-2">
                <SignedChips amount={money.net} showChips className="text-3xl" />
                <span className="ml-2 text-sm text-muted">chips net</span>
              </p>
            ) : (
              <p className="mt-2 text-sm text-muted">Chip total was not saved for this hand.</p>
            )}
            {handName ? <p className="mt-2 text-sm font-semibold text-primary">{handName}</p> : null}
            {!won && played.winnerName ? (
              <p className="mt-1 text-sm text-muted">
                {played.winnerName} won{handName ? ` with ${handName}` : ''}.
              </p>
            ) : null}
          </section>
          {multiway ? (
            <ByPlayer analysis={analysis} />
          ) : (
            <ActionLog
              analysis={analysis}
              activeKey={step.highlightKey}
              activeStreet={step.street}
              expand={expandLog}
              onExpand={() => setExpandLog((value) => !value)}
              onJump={(key) => {
                const next = steps.findIndex((item) => item.highlightKey === key);
                if (next >= 0) {
                  setPlaying(false);
                  setIndex(next);
                }
              }}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

function ByPlayer({ analysis }: { analysis: HandAnalysis }) {
  const players = [...(analysis.streets[0]?.players ?? [])].sort((a, b) => {
    if (a.isViewer !== b.isViewer) return a.isViewer ? -1 : 1;
    return a.seat - b.seat;
  });
  return (
    <section className={`${ANALYSIS_PANEL} overflow-x-auto overflow-y-hidden bg-white p-4`}>
      <h2 className="font-display text-base font-bold text-primary">By player</h2>
      <Table framed={false} className="mt-3 min-w-[18rem] text-xs">
        <thead>
          <tr className="text-[11px] font-bold uppercase tracking-wide text-caption">
            <th className="py-1 pr-2 font-bold">Player</th>
            {STREET_TABS.map((street) => (
              <th key={street} className="px-1 py-1 text-right font-bold">
                {STREET_LABEL[street].slice(0, 4)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {players.map((player) => (
            <tr key={player.seat} className="border-t border-line">
              <td className="py-2 pr-2">
                <span className="flex items-center gap-2">
                  <PlayerAvatar userId={player.userId} size={22} title={player.name} />
                  <span className={cn('truncate font-semibold', player.isViewer ? 'text-primary' : 'text-muted')}>
                    {player.isViewer ? 'You' : player.name}
                  </span>
                </span>
              </td>
              {STREET_TABS.map((street) => {
                const snap = analysis.streets.find((s) => s.street === street);
                const row = snap?.players.find((p) => p.seat === player.seat);
                if (!snap || !row) return <td key={street} className="px-1 text-right text-muted">—</td>;
                if (row.folded && !row.foldsThisStreet) return <td key={street} className="px-1 text-right text-muted">—</td>;
                if (row.foldsThisStreet) {
                  return (
                    <td key={street} className="px-1 text-right text-muted">
                      Folded
                    </td>
                  );
                }
                return (
                  <td key={street} className="px-1 text-right font-semibold tabular-nums text-primary">
                    {formatPct(row.winPct)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="mt-2 text-[11px] text-muted">Win chance when that street was dealt. Folded means they folded on that street.</p>
    </section>
  );
}

function ActionLog({
  analysis,
  activeKey,
  activeStreet,
  expand,
  onExpand,
  onJump,
}: {
  analysis: HandAnalysis;
  activeKey: string | null;
  activeStreet: StepStreet;
  expand: boolean;
  onExpand: () => void;
  onJump: (key: string) => void;
}) {
  return (
    <section className={`${ANALYSIS_PANEL} bg-white p-3 sm:p-4`}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-primary">Action log</h2>
        <Button variant="textBrass" type="button" className="text-xs lg:hidden" onClick={onExpand}>
          {expand ? 'Collapse' : 'Expand all'}
        </Button>
      </div>
      <div className="space-y-3">
        {analysis.streets.map((street) => {
          const open = expand || street.street === activeStreet || activeStreet === 'showdown';
          const pot = street.actions.length ? street.actions[street.actions.length - 1]!.potAfter : street.potStart;
          return (
            <div key={street.street}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-caption">{STREET_LABEL[street.street]}</p>
                  <div className="flex gap-0.5">
                    {street.board.length ? (
                      street.board.map((code) => <PlayingCard key={code} code={code} size="peek" dealDelay={0} />)
                    ) : (
                      <span className="text-[11px] text-muted">No board yet</span>
                    )}
                  </div>
                </div>
                <p className="text-[11px] font-semibold text-muted">Pot {formatMoneyAmount(pot)}</p>
              </div>
              <ol className={cn('mt-1', !open && 'max-lg:hidden')}>
                {street.actions.length === 0 ? (
                  <li className="px-2 py-1 text-xs text-muted">No betting on this street</li>
                ) : (
                  street.actions.map((action, actionIndex) => {
                    const key = `${street.street}-${action.seat}-${actionIndex}`;
                    return (
                      <li key={key}>
                        <Button
                          variant={key === activeKey ? 'rowSelected' : 'row'}
                          type="button"
                          onClick={() => onJump(key)}
                          className="grid w-full grid-cols-[minmax(0,1fr)_4.5rem_4rem] items-baseline gap-2 px-2 py-1 text-xs"
                        >
                          <span className="min-w-0">
                            <span className={action.isViewer ? 'font-bold text-primary' : 'font-semibold text-primary'}>
                              {action.isViewer ? 'You' : action.name}
                            </span>{' '}
                            <span className="text-muted">{actionVerb(action)}</span>
                          </span>
                          <span className="text-right font-mono tabular-nums text-primary">
                            {action.stackAfter != null ? formatMoneyAmount(action.stackAfter) : '—'}
                          </span>
                          <span className="text-right font-mono tabular-nums text-muted">{formatMoneyAmount(action.potAfter)}</span>
                        </Button>
                      </li>
                    );
                  })
                )}
              </ol>
            </div>
          );
        })}
      </div>
    </section>
  );
}

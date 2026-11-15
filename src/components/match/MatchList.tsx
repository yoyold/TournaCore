import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { FlagIcon } from '@components/ui/FlagIcon';
import { matchScore, type Match, type MatchId, type Team } from '@models/index';
import { cn } from '@utils/cn';

import { slotLabel, type MatchNumbers, type SeedOrigins } from './slotLabel';

import type { ResolvedMatch, ResolvedSlot } from '@domain/formats/types';
import type { TFunction } from 'i18next';

export interface MatchListProps {
  matches: readonly ResolvedMatch[];
  storedMatches: ReadonlyMap<MatchId, Match>;
  teamOf: (participantId: string) => Team | undefined;
  /** Numbers for this tournament, so every fixture can be referred to. */
  matchNumbers?: MatchNumbers | undefined;
  /** What the stage's own entry slots are waiting for, so they can be named. */
  seedOrigins?: SeedOrigins | undefined;
  onSelectMatch?: ((match: ResolvedMatch) => void) | undefined;
  selectedMatchId?: MatchId | undefined;
}

/**
 * Fixtures grouped by round.
 *
 * A round robin has no bracket to click through — every pairing is fixed from
 * the start — so the schedule itself is the way in to entering results.
 */
export function MatchList({
  matches,
  storedMatches,
  teamOf,
  matchNumbers,
  seedOrigins,
  onSelectMatch,
  selectedMatchId,
}: MatchListProps) {
  const { t } = useTranslation();

  const rounds = useMemo(() => {
    const byRound = new Map<number, ResolvedMatch[]>();
    for (const match of matches) {
      if (match.isBye) continue;
      const list = byRound.get(match.position.round) ?? [];
      list.push(match);
      byRound.set(match.position.round, list);
    }
    return [...byRound.entries()]
      .sort(([a], [b]) => a - b)
      .map(([round, list]) => ({
        round,
        matches: list.sort((a, b) => a.position.indexInRound - b.position.indexInRound),
      }));
  }, [matches]);

  if (rounds.length === 0) {
    return (
      <p className="rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center text-sm text-fg-muted">
        {t('bracket.empty')}
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      {rounds.map(({ round, matches: list }) => (
        <section key={round}>
          <h3 className="mb-2 text-xs font-medium tracking-wide text-fg-muted uppercase">
            {t('standings.round', { round: round + 1 })}
          </h3>
          <ul className="grid gap-1.5">
            {list.map((match) => {
              const stored = storedMatches.get(match.id);
              const score = stored ? matchScore(stored.games) : undefined;
              const decided = match.outcome !== undefined;
              const interactive = onSelectMatch !== undefined;
              const number = matchNumbers?.get(match.id);

              return (
                <li key={match.id}>
                  <div
                    className={cn(
                      'flex items-center gap-2 rounded-[var(--radius-control)] border bg-surface px-3 py-2',
                      'transition-colors',
                      selectedMatchId === match.id ? 'border-accent' : 'border-line',
                      interactive && 'cursor-pointer hover:border-line-strong',
                    )}
                    {...(interactive
                      ? {
                          role: 'button',
                          tabIndex: 0,
                          'aria-label': accessibleName(match, teamOf, t, matchNumbers, seedOrigins),
                          onClick: () => {
                            onSelectMatch(match);
                          },
                          onKeyDown: (event: React.KeyboardEvent) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onSelectMatch(match);
                            }
                          },
                        }
                      : {})}
                  >
                    <span className="tabular w-14 shrink-0 text-2xs text-fg-muted">
                      {number === undefined ? '' : t('bracket.matchNumber', { number })}
                    </span>

                    <Side
                      slot={match.slotA}
                      teamOf={teamOf}
                      matchNumbers={matchNumbers}
                      seedOrigins={seedOrigins}
                      score={score?.a}
                      won={decided && match.outcome?.winner === 'A'}
                      dimmed={decided && match.outcome?.winner === 'B'}
                      align="right"
                    />

                    <span className="shrink-0 text-2xs text-fg-muted">
                      {decided ? '–' : t('standings.vs')}
                    </span>

                    <Side
                      slot={match.slotB}
                      teamOf={teamOf}
                      matchNumbers={matchNumbers}
                      seedOrigins={seedOrigins}
                      score={score?.b}
                      won={decided && match.outcome?.winner === 'B'}
                      dimmed={decided && match.outcome?.winner === 'A'}
                      align="left"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Side({
  slot,
  teamOf,
  matchNumbers,
  seedOrigins,
  score,
  won,
  dimmed,
  align,
}: {
  slot: ResolvedSlot;
  teamOf: (participantId: string) => Team | undefined;
  matchNumbers: MatchNumbers | undefined;
  seedOrigins: SeedOrigins | undefined;
  score: number | undefined;
  won: boolean;
  dimmed: boolean;
  align: 'left' | 'right';
}) {
  const { t } = useTranslation();
  const team = slot.kind === 'participant' ? teamOf(slot.participantId) : undefined;
  const name = slotLabel({ slot, team, t, matchNumbers, seedOrigins });

  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 items-center gap-2 text-sm',
        align === 'right' && 'flex-row-reverse',
        dimmed && 'opacity-55',
      )}
    >
      <span
        className={cn(
          'tabular w-4 shrink-0 text-center',
          won ? 'font-semibold text-fg' : 'text-fg-muted',
        )}
      >
        {score ?? ''}
      </span>
      <span className={cn('min-w-0 truncate', won ? 'font-semibold text-fg' : 'text-fg-secondary')}>
        {name}
      </span>
      {team?.countryCode !== undefined && <FlagIcon countryCode={team.countryCode} width={14} />}
    </span>
  );
}

function accessibleName(
  match: ResolvedMatch,
  teamOf: (participantId: string) => Team | undefined,
  t: TFunction,
  matchNumbers: MatchNumbers | undefined,
  seedOrigins: SeedOrigins | undefined,
): string {
  const nameOf = (slot: ResolvedSlot): string =>
    slotLabel({
      slot,
      team: slot.kind === 'participant' ? teamOf(slot.participantId) : undefined,
      t,
      matchNumbers,
      seedOrigins,
    });

  const number = matchNumbers?.get(match.id);
  // The number goes last, so anything reading the pairing off the front still can.
  return [
    `${nameOf(match.slotA)} ${t('bracket.versus')} ${nameOf(match.slotB)}`,
    number === undefined ? undefined : t('bracket.matchNumber', { number }),
  ]
    .filter((part) => part !== undefined)
    .join(' · ');
}

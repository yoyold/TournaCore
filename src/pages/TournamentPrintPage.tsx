import { ArrowLeft, Printer } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';

import { slotLabel } from '@components/match/slotLabel';
import { Button } from '@components/ui/Button';
import { useDerivedTournament } from '@hooks/useDerivedTournament';
import { asId, matchScore, type Match, type MatchId, type TournamentId } from '@models/index';
import { useDataStore } from '@store/slices/dataSlice';

import { printSections, type PrintRound, type PrintStage } from './printSections';

import type { ResolvedMatch } from '@domain/formats/types';
import type { TFunction } from 'i18next';

/** A, B, C … for group captions. */
const groupLabel = (index: number): string => String.fromCharCode(65 + index);

/**
 * The tournament as a sheet to fill in by hand.
 *
 * A tournament is run in a hall, often with no screen at the desk and sometimes
 * with no network at all. What that desk needs is paper: every fixture on one
 * line, with room to write the score next to it.
 *
 * The part that makes it work afterwards is the match number. A fixture whose
 * participants are still being played for cannot be named by its teams — but it
 * can be named by its number, and by the matches that decide who turns up. So
 * the line is printed anyway, and whoever fills it in has the number to enter
 * the result under later.
 *
 * Deliberately outside the application shell: a printed page has no use for a
 * sidebar, and keeping it off the page beats hiding it in print styles.
 */
export function TournamentPrintPage() {
  const { t, i18n } = useTranslation();
  const params = useParams<{ id: string }>();
  const tournamentId = params.id ? asId<TournamentId>(params.id) : undefined;

  const hydrated = useDataStore((s) => s.hydrated);
  const tournament = useDataStore((s) => (tournamentId ? s.tournaments[tournamentId] : undefined));
  const matches = useDataStore((s) => s.matches);
  const { state, teamOf } = useDerivedTournament(tournamentId);

  const storedMatches = useMemo(
    () => new Map(Object.entries(matches) as [MatchId, Match][]),
    [matches],
  );

  const sections = useMemo(() => (state ? printSections(state.stages) : []), [state]);

  if (!hydrated) return <p className="p-6 text-sm text-fg-muted">{t('common.loading')}</p>;
  if (!tournament || !state) {
    return <p className="p-6 text-sm text-fg-muted">{t('tournaments.notFound')}</p>;
  }

  const nameOf = (match: ResolvedMatch, side: 'A' | 'B', section: PrintStage): string => {
    const slot = side === 'A' ? match.slotA : match.slotB;
    return slotLabel({
      slot,
      team: slot.kind === 'participant' ? teamOf(slot.participantId) : undefined,
      t,
      matchNumbers: state.matchNumbers,
      seedOrigins: section.seedOrigins,
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 print:max-w-none print:px-0 print:py-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to={`/tournaments/${tournament.id}`}
          className="inline-flex items-center gap-1.5 text-sm text-fg-secondary hover:text-fg"
        >
          <ArrowLeft size={16} aria-hidden />
          {t('print.back')}
        </Link>
        <Button
          variant="primary"
          icon={<Printer size={16} aria-hidden />}
          onClick={() => {
            window.print();
          }}
        >
          {t('print.action')}
        </Button>
      </div>

      <header className="mb-5 border-b border-line-strong pb-3">
        <h1 className="text-xl font-semibold text-fg">{tournament.name}</h1>
        <p className="mt-1 text-xs text-fg-secondary">
          {t('tournaments.participantCount', { count: tournament.participants.length })} ·{' '}
          {t('print.generatedAt', { date: new Date().toLocaleDateString(i18n.language) })}
        </p>
        <p className="mt-2 max-w-2xl text-xs text-fg-muted">{t('print.hint')}</p>
      </header>

      {sections.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('print.empty')}</p>
      ) : (
        sections.map((section) => (
          <section key={section.name} className="mb-6 break-inside-auto">
            <h2 className="mb-2 text-sm font-semibold text-fg">{section.name}</h2>

            <table className="w-full border-collapse text-sm">
              {/*
                A printed table runs over pages, so the head is repeated by the
                browser on each of them — which only helps if it is a real
                <thead>.
              */}
              <thead>
                <tr className="border-b border-line-strong text-left text-2xs text-fg-muted">
                  <th scope="col" className="w-12 py-1 pr-2 font-medium">
                    {t('print.number')}
                  </th>
                  {section.hasGroups && (
                    <th scope="col" className="w-14 py-1 pr-2 font-medium">
                      {t('print.group')}
                    </th>
                  )}
                  <th scope="col" className="py-1 pr-2 font-medium">
                    {t('print.sideA')}
                  </th>
                  <th scope="col" className="w-28 py-1 pr-2 text-center font-medium">
                    {t('print.result')}
                  </th>
                  <th scope="col" className="py-1 pr-2 font-medium">
                    {t('print.sideB')}
                  </th>
                  <th scope="col" className="w-12 py-1 text-right font-medium">
                    {t('print.mode')}
                  </th>
                </tr>
              </thead>

              {section.rounds.map((block) => (
                <tbody key={block.key}>
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={section.hasGroups ? 6 : 5}
                      className="pt-3 pb-1 text-left text-2xs font-medium tracking-wide text-fg-muted uppercase"
                    >
                      {blockHeading(block, section, t)}
                    </th>
                  </tr>

                  {block.matches.map((match) => {
                    const number = state.matchNumbers.get(match.id);
                    const stored = storedMatches.get(match.id);
                    const score = match.outcome && stored ? matchScore(stored.games) : undefined;

                    return (
                      <tr key={match.id} className="break-inside-avoid border-b border-line">
                        <td className="tabular py-2 pr-2 align-middle font-semibold text-fg print:py-3">
                          {number ?? ''}
                        </td>
                        {section.hasGroups && (
                          <td className="py-2 pr-2 align-middle text-xs text-fg-secondary print:py-3">
                            {match.position.groupIndex === undefined
                              ? ''
                              : groupLabel(match.position.groupIndex)}
                          </td>
                        )}
                        <SideCell
                          name={nameOf(match, 'A', section)}
                          known={match.slotA.kind !== 'tbd'}
                        />
                        <td className="py-2 pr-2 text-center align-middle print:py-3">
                          <Score score={score} />
                        </td>
                        <SideCell
                          name={nameOf(match, 'B', section)}
                          known={match.slotB.kind !== 'tbd'}
                        />
                        <td className="tabular py-2 text-right align-middle text-2xs text-fg-muted print:py-3">
                          {match.format.kind === 'single_game'
                            ? 'BO1'
                            : `BO${String(match.format.games)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </section>
        ))
      )}
    </div>
  );
}

/**
 * What a block of the sheet is called.
 *
 * A single elimination has one tree, so its rounds need no further
 * qualification. A double elimination has two running side by side, where
 * "round 2" on its own would name two different blocks.
 */
function blockHeading(block: PrintRound, section: PrintStage, t: TFunction): string {
  if (block.bracket === 'grand_final') {
    // The second one is the reset, played only if the loser bracket wins the first.
    return block.round === 0 ? t('print.block.grandFinal') : t('print.block.bracketReset');
  }
  if (block.bracket === 'third_place') return t('print.block.thirdPlace');

  const round = block.round + 1;
  if (section.hasLoserBracket && block.bracket === 'loser') {
    return t('print.block.loser', { round });
  }
  if (section.hasLoserBracket && block.bracket === 'winner') {
    return t('print.block.winner', { round });
  }

  return t('standings.round', { round });
}

/**
 * One side of a fixture.
 *
 * A side that is still being played for prints what it is waiting on rather than
 * a blank — "winner of match 10" is the only name it has — and a rule beside it
 * to write the team on once that match is over.
 */
function SideCell({ name, known }: { name: string; known: boolean }) {
  if (known) {
    return <td className="py-2 pr-2 align-middle text-fg print:py-3">{name}</td>;
  }

  return (
    <td className="py-2 pr-2 align-bottom print:py-3">
      <span className="flex items-end gap-2">
        <span className="shrink-0 text-xs text-fg-muted italic">{name}</span>
        <span aria-hidden className="min-w-12 flex-1 border-b border-line" />
      </span>
    </td>
  );
}

/** The recorded score, or two rules to write one on. */
function Score({ score }: { score: { a: number; b: number } | undefined }) {
  if (score) {
    return (
      <span className="tabular font-semibold text-fg">
        {score.a} : {score.b}
      </span>
    );
  }

  return (
    <span aria-hidden className="inline-flex items-end justify-center gap-1.5 text-fg-muted">
      <span className="inline-block w-7 border-b border-line-strong" />:
      <span className="inline-block w-7 border-b border-line-strong" />
    </span>
  );
}

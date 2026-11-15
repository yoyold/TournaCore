import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  asId,
  now,
  type MatchId,
  type ParticipantId,
  type StageId,
  type Team,
  type TeamId,
} from '@models/index';

import { MatchNode } from './MatchNode';

import type { ResolvedMatch } from '@domain/formats/types';

const team = (id: string, name: string, tag: string): Team => ({
  id: asId<TeamId>(id),
  name,
  tag,
  socials: [],
  archived: false,
  createdAt: now(),
  updatedAt: now(),
});

const TEAMS: Record<string, Team> = {
  p1: team('t1', 'Nova Collective', 'NOV'),
  p2: team('t2', 'Iron Meridian', 'IRM'),
};

const teamOf = (participantId: string): Team | undefined => TEAMS[participantId];

function match(overrides: Partial<ResolvedMatch> = {}): ResolvedMatch {
  return {
    id: asId<MatchId>('m1'),
    position: { bracket: 'winner', round: 0, indexInRound: 0 },
    format: { kind: 'bo', games: 3 },
    slotA: { kind: 'participant', participantId: asId<ParticipantId>('p1') },
    slotB: { kind: 'participant', participantId: asId<ParticipantId>('p2') },
    status: 'ready',
    isBye: false,
    ...overrides,
  };
}

describe('MatchNode', () => {
  it('shows both team names', () => {
    render(<MatchNode match={match()} teamOf={teamOf} />);

    expect(screen.getByText('Nova Collective')).toBeInTheDocument();
    expect(screen.getByText('Iron Meridian')).toBeInTheDocument();
  });

  it('shows the map score of a played match', () => {
    render(<MatchNode match={match()} score={{ a: 2, b: 1 }} teamOf={teamOf} />);

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  /**
   * Regression guard. A stored result can survive on a match that later became a
   * bye — after the participant list changed, for instance. The engine ignores
   * it, and the display must too, rather than claiming maps were played against
   * an empty slot.
   */
  it('never shows a score on a bye, even when one is passed in', () => {
    render(
      <MatchNode
        match={match({ isBye: true, slotB: { kind: 'bye' }, status: 'walkover' })}
        score={{ a: 2, b: 1 }}
        teamOf={teamOf}
      />,
    );

    expect(screen.queryByText('2')).not.toBeInTheDocument();
    expect(screen.queryByText('1')).not.toBeInTheDocument();
    expect(screen.getAllByText('Freilos').length).toBeGreaterThan(0);
  });

  it('labels an undetermined slot rather than leaving it blank', () => {
    render(
      <MatchNode
        match={match({ slotB: { kind: 'tbd', source: { kind: 'tbd' } }, status: 'pending' })}
        teamOf={teamOf}
      />,
    );

    expect(screen.getByText('Offen')).toBeInTheDocument();
  });

  it('carries its own number', () => {
    render(
      <MatchNode
        match={match()}
        teamOf={teamOf}
        matchNumbers={new Map([[asId<MatchId>('m1'), 12]])}
      />,
    );

    expect(screen.getByText(/Spiel 12/)).toBeInTheDocument();
  });

  /**
   * The point of drawing a bracket before it is played: a fixture nobody has
   * reached can still say which two matches decide who turns up.
   */
  it('names the matches a future fixture is waiting on', () => {
    render(
      <MatchNode
        match={match({
          slotA: { kind: 'tbd', source: { kind: 'winner_of', matchId: asId<MatchId>('a') } },
          slotB: { kind: 'tbd', source: { kind: 'winner_of', matchId: asId<MatchId>('b') } },
          status: 'pending',
        })}
        teamOf={teamOf}
        matchNumbers={
          new Map([
            [asId<MatchId>('a'), 47],
            [asId<MatchId>('b'), 48],
          ])
        }
      />,
    );

    expect(screen.getByText('Sieger Spiel 47')).toBeInTheDocument();
    expect(screen.getByText('Sieger Spiel 48')).toBeInTheDocument();
  });

  it('names a loser bracket entrant by where it drops from', () => {
    render(
      <MatchNode
        match={match({
          slotB: { kind: 'tbd', source: { kind: 'loser_of', matchId: asId<MatchId>('a') } },
          status: 'pending',
        })}
        teamOf={teamOf}
        matchNumbers={new Map([[asId<MatchId>('a'), 9]])}
      />,
    );

    expect(screen.getByText('Verlierer Spiel 9')).toBeInTheDocument();
  });

  /** A bye produces no loser, so there is no match to point at. */
  it('falls back to the plain wording when the source has no number', () => {
    render(
      <MatchNode
        match={match({
          slotB: { kind: 'tbd', source: { kind: 'loser_of', matchId: asId<MatchId>('bye') } },
          status: 'pending',
        })}
        teamOf={teamOf}
        matchNumbers={new Map()}
      />,
    );

    expect(screen.getByText('Offen')).toBeInTheDocument();
  });

  /**
   * The first round of a playoff has no feeder match to point at — it is fed by
   * the group stage, and that is what the slot can be named by instead.
   */
  it('names an entry slot by the seeding rule that will fill it', () => {
    render(
      <MatchNode
        match={match({
          slotA: { kind: 'tbd', source: { kind: 'seeded', slotIndex: 1 } },
          slotB: { kind: 'tbd', source: { kind: 'seeded', slotIndex: 8 } },
          status: 'pending',
        })}
        teamOf={teamOf}
        seedOrigins={
          new Map([
            [1, { kind: 'group_place', stageId: asId<StageId>('groups'), place: 1, groupIndex: 0 }],
            [8, { kind: 'group_place', stageId: asId<StageId>('groups'), place: 2, groupIndex: 3 }],
          ])
        }
      />,
    );

    expect(screen.getByText('1. der Gruppe A')).toBeInTheDocument();
    expect(screen.getByText('2. der Gruppe D')).toBeInTheDocument();
  });

  it('falls back to the plain wording for a slot no rule describes', () => {
    render(
      <MatchNode
        match={match({
          slotB: { kind: 'tbd', source: { kind: 'seeded', slotIndex: 4 } },
          status: 'pending',
        })}
        teamOf={teamOf}
        seedOrigins={new Map()}
      />,
    );

    expect(screen.getByText('Offen')).toBeInTheDocument();
  });

  it('gives a bye no number, having nothing to play', () => {
    render(
      <MatchNode
        match={match({ isBye: true, slotB: { kind: 'bye' }, status: 'walkover' })}
        teamOf={teamOf}
        matchNumbers={new Map([[asId<MatchId>('m1'), 12]])}
      />,
    );

    expect(screen.queryByText(/Spiel 12/)).not.toBeInTheDocument();
  });

  it('states the match status in words, not only through colour', () => {
    render(
      <MatchNode
        match={match({
          status: 'completed',
          outcome: { winner: 'A', reason: 'played', decidedAt: now() },
        })}
        teamOf={teamOf}
      />,
    );

    expect(screen.getByText(/Beendet/)).toBeInTheDocument();
  });

  it('is not operable when it represents a bye', () => {
    const { container } = render(
      <MatchNode
        match={match({ isBye: true, slotB: { kind: 'bye' } })}
        teamOf={teamOf}
        onSelect={() => undefined}
      />,
    );

    expect(container.querySelector('[role="button"]')).toBeNull();
  });

  it('is keyboard operable when selectable', () => {
    render(<MatchNode match={match()} teamOf={teamOf} onSelect={() => undefined} />);

    const node = screen.getByRole('button');
    expect(node).toHaveAttribute('tabindex', '0');
  });

  /**
   * The visible text sits in nested spans, several of them hidden, so without an
   * explicit label the node is an anonymous button — indistinguishable from the
   * dozen others in a bracket.
   */
  it('names the pairing for assistive technology', () => {
    render(<MatchNode match={match()} teamOf={teamOf} onSelect={() => undefined} />);

    const node = screen.getByRole('button', {
      name: /Nova Collective gegen Iron Meridian/i,
    });
    expect(node).toBeInTheDocument();
    expect(node.getAttribute('aria-label')).toContain('Bereit');
  });

  it('names an undetermined side rather than leaving a gap', () => {
    render(
      <MatchNode
        match={match({ slotB: { kind: 'tbd', source: { kind: 'tbd' } }, status: 'pending' })}
        teamOf={teamOf}
        onSelect={() => undefined}
      />,
    );

    expect(
      screen.getByRole('button', { name: /Nova Collective gegen Offen/i }),
    ).toBeInTheDocument();
  });
});

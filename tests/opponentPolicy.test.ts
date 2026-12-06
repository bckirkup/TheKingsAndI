import { describe, expect, it } from 'vitest';

import { LivingBoard } from '../src/chess';
import { createSeededRandom } from '../src/core/random';
import {
  ARCHETYPE_CAPTURE_RISK,
  chooseOpponentMove,
  LEADER_POLICY_CONFIG,
  legalScoredMoves,
  pickByScore,
  scoreLeaderMove,
  tacticalScore,
} from '../src/orchestration/leaderPolicy';
import { DEFAULT_OPPONENT, parseArguments } from '../sim/cli';
import { leaderPolicy } from '../sim/leaders';
import { parseSweepArgs } from '../sim/sweep';
import { plainChessMeanWinScore } from '../sim/baseline';

const LEADER_CONTEXT = {
  matchIndex: 1,
  campaignMatch: 1,
  ply: 1,
  redeemerSwitchMatch: 10,
  observation: {
    matchesObserved: 0,
    refusalPermille: 0,
    desertions: 0,
    survivors: 16,
    winScore: 50,
  },
} as const;

describe('DEFAULT_OPPONENT', () => {
  it('is the punishing peer used by sim and sim:sweep', () => {
    expect(DEFAULT_OPPONENT).toBe('tyrannical');
    expect(
      parseArguments(['--matches=4', '--leader=supportive']).opponent,
    ).toBe('tyrannical');
    expect(
      parseSweepArgs(['--matches=4', '--leader=supportive']).opponent,
    ).toBe('tyrannical');
  });

  it('still accepts an explicit --opponent= override', () => {
    expect(
      parseArguments([
        '--matches=4',
        '--leader=supportive',
        '--opponent=random',
      ]).opponent,
    ).toBe('random');
    expect(
      parseSweepArgs([
        '--matches=4',
        '--leader=supportive',
        '--opponent=random',
      ]).opponent,
    ).toBe('random');
  });
});

describe('shared opponent + leader move scoring', () => {
  it('sensitivity: repetitionPenalty grades chooseOpponentMove away from repeats', () => {
    const board = LivingBoard.standard();
    for (const intent of [
      { from: 'g1', to: 'f3' },
      { from: 'g8', to: 'f6' },
      { from: 'f3', to: 'g1' },
      { from: 'f6', to: 'g8' },
      { from: 'g1', to: 'f3' },
      { from: 'g8', to: 'f6' },
      { from: 'f3', to: 'g1' },
      { from: 'f6', to: 'g8' },
    ] as const) {
      board.applyMove(intent);
    }
    const moves = legalScoredMoves(board);
    const repeating = moves.find(
      (move) => board.repetitionCountAfter(move.intent) >= 3,
    );
    expect(repeating).toBeDefined();
    if (repeating === undefined) return;

    const zeroPenalty = scoreLeaderMove(board, repeating, () => 0, {
      repetitionPenalty: 0,
      pawnAdvanceWeight: 0,
    });
    const livePenalty = scoreLeaderMove(board, repeating, () => 0, {
      repetitionPenalty: LEADER_POLICY_CONFIG.repetitionPenalty,
      pawnAdvanceWeight: 0,
    });
    expect(livePenalty).toBeLessThan(zeroPenalty);
    expect(zeroPenalty - livePenalty).toBeGreaterThan(100);
  });

  it('sensitivity: pawnAdvanceWeight grades chooseOpponentMove toward advances', () => {
    const board = LivingBoard.standard();
    const move = legalScoredMoves(board).find(
      (candidate) =>
        candidate.intent.from === 'e2' && candidate.intent.to === 'e4',
    );
    expect(move).toBeDefined();
    if (move === undefined) return;
    const without = scoreLeaderMove(board, move, () => 0, {
      repetitionPenalty: 0,
      pawnAdvanceWeight: 0,
    });
    const withWeight = scoreLeaderMove(board, move, () => 0, {
      repetitionPenalty: 0,
      pawnAdvanceWeight: LEADER_POLICY_CONFIG.pawnAdvanceWeight,
    });
    expect(withWeight).toBeGreaterThan(without);
  });

  it('uses the same capture-risk weights as the white harness styles', () => {
    expect(ARCHETYPE_CAPTURE_RISK.tyrannical).toBe(2);
    expect(ARCHETYPE_CAPTURE_RISK.supportive).toBe(25);
    const board = LivingBoard.standard();
    const moves = legalScoredMoves(board);
    const random = createSeededRandom(7);
    const shared = pickByScore(board, moves, random, (feature) =>
      tacticalScore(feature, ARCHETYPE_CAPTURE_RISK.tyrannical),
    );
    const viaChooser = chooseOpponentMove(
      board,
      createSeededRandom(7),
      'tyrannical',
    );
    expect(viaChooser).toBe(shared?.features.san);
  });

  it('tyrannical chooseOpponentMove agrees with the white tyrannical policy', () => {
    const board = LivingBoard.standard();
    const moves = legalScoredMoves(board);
    const policyChoice = leaderPolicy('tyrannical').chooseMove(
      board,
      moves,
      createSeededRandom(11),
      LEADER_CONTEXT,
    );
    const opponentSan = chooseOpponentMove(
      board,
      createSeededRandom(11),
      'tyrannical',
    );
    expect(opponentSan).toBe(policyChoice?.features.san);
  });
});

describe('matched plain-chess opponent', () => {
  it('records control win score against the same black leader as the psychology arm', () => {
    // ADR 0030 matched-strength: plain_chess_win_delta is only interpretable
    // when blackLeader === opponent. Sweep/cli already pass options.opponent;
    // this probe guards the contract directly.
    const matched = plainChessMeanWinScore({
      matches: 8,
      seed: 3,
      whiteLeader: 'supportive',
      blackLeader: 'tyrannical',
    });
    const mismatched = plainChessMeanWinScore({
      matches: 8,
      seed: 3,
      whiteLeader: 'supportive',
      blackLeader: 'random',
    });
    expect(Math.abs(matched - mismatched)).toBeGreaterThan(5);
  });
});

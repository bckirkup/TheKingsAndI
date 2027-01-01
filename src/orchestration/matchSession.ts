import {
  extractMoveFeatures,
  LivingBoard,
  type LivingBoardCheckpoint,
  type MoveFeatures,
  type MoveIntent,
  type Side,
  type Square,
} from '../chess';
import { objectionStrengthWord } from '../core/qualitativeBands';
import {
  createSeededRandom,
  type RandomState,
  type SeededRandom,
} from '../core/random';
import { SHARED_SEARCH_D_MAX } from '../engine';
import type { EngineAuditEntry, EnginePort } from '../engine/types';
import {
  appendJournalEntry,
  humanAgent,
  optionsForMove,
  OVERRIDE_OPTIONS,
  type AgentIdentity,
  type JournalEntry,
} from './journal';
import {
  projectMoveObservation,
  projectOverrideObservation,
} from './observation';
import {
  applyRepairSignal,
  courageForMove,
  guiltForMove,
  isRegardEligible,
  ENGINE_CONFIG,
  applyNeglectSignal,
  applyCaptureInjury,
  applyFatalisticComplianceCosts,
  applyAweShift,
  evaluateMoveResponse,
  normalizePieceState,
  panicOnsetForPly,
  reliefEventsForPly,
  applyOverride,
  justifiedRefusalObviousness,
  shouldDesert,
  type CandidateMoveEvaluation,
  type DesertionDecisionTerms,
  type MatchEvent,
  type MoveDecisionOutcome,
  type MoveResponseVerdict,
  type PieceState,
  type PromotionHopeState,
} from '../psychology';

import { insightToEvaluation, isVindicatedMove } from './evaluation';
import { engineAuditEntry, heroismNomination } from './heroism';
import {
  evaluateDismissal,
  selectSuccessorLeader,
  type DismissalCause,
} from './campaignPolicy';
import {
  createInsightRoundHandle,
  resolveAuditPositionScore,
  resolveBestAuditMoveScore,
  resolveAuditMoveScore,
  resolveMoverInsights,
  type InsightRoundHandle,
} from './insight';
import { chooseKingCommandMove } from './kingCommand';
import { type OpponentArchetype } from './leaderPolicy';
import { applyEnemyTurn } from './enemyTurn';
import { applyMoveTrauma, type DreadExposureByPiece } from './trauma';
import { scoreMatchOutcome } from './outcomeScore';
import {
  applyDesertionWithCascade,
  applyHeededAbilityGrade,
  applyPostMoveCredence,
  applyRegardToPiece,
  applyPosthumousClassCredit,
  applyRosterAbilityObservations,
  applyRefusalAuthorityCost,
  applySacrificeWitnesses,
  applyDeclinedSacrificeSignal,
  applyCostlySignalsToRoster,
  attributeSacrifice,
  desertionContextFor,
  detectDeclinedSacrificeCostlySignal,
  detectKingEndangermentCostlySignal,
  isAvengedCapture,
} from './psychologyHooks';
import { createStartingRoster } from './roster';
import { kingExposureAfterWithdrawals } from './kingExposure';
import { applyPromotion } from './promotion';
import { advancePromotionHope, initialPromotionHope } from './promotionHope';
import { lineupPieceIdFactory } from './lineup';

export type MatchPhase =
  | 'playing'
  | 'thinking'
  | 'awaiting_player'
  | 'game_over'
  | 'rout'
  | 'succession_spectate';

export interface PendingVerdict {
  readonly intent: MoveIntent;
  readonly san: string;
  readonly actor: PieceState;
  readonly features: MoveFeatures;
  readonly moveEval: CandidateMoveEvaluation;
  readonly orderQualityCp: number;
  readonly audit: EngineAuditEntry;
  readonly objectivelyGood: boolean;
  readonly justified: boolean;
  readonly outcome: MoveDecisionOutcome;
  readonly verdict: 'MORAL_REFUSAL' | 'DESERTION_MUTINY';
  readonly desertionTerms: DesertionDecisionTerms;
  readonly desertionUStay: number;
  readonly desertionUDesert: number;
  readonly desertionMoveEvals: Readonly<
    Record<string, CandidateMoveEvaluation>
  >;
  readonly declinedSacrificeOpportunity:
    | {
        readonly sacrificedPieceId: string;
        readonly preferredMove: string;
        readonly preferredScoreCp: number;
      }
    | undefined;
}

export interface DialogueCue {
  readonly eventKind:
    | 'refusal'
    | 'override'
    | 'desertion'
    | 'quiet_quit'
    | 'compliant'
    | 'heroic'
    | 'rout'
    | 'dismissal'
    | 'capture'
    | 'promotion'
    | 'victory'
    | 'defeat'
    | 'mourning';
  readonly pieceId: string;
  readonly san: string;
  readonly verdict?: MoveResponseVerdict;
  readonly grievance?: 'after_override' | 'after_casualty' | 'despair';
  readonly captureBeat?: 'taken' | 'struck';
}

export interface MatchSessionSnapshot {
  readonly board: LivingBoard;
  readonly roster: readonly PieceState[];
  /** Enemy psych state — never expose via gauges (ADR 0025); tests only. */
  readonly enemyRoster: readonly PieceState[];
  readonly events: readonly MatchEvent[];
  readonly ply: number;
  readonly phase: MatchPhase;
  readonly pending: PendingVerdict | null;
  readonly dialogueCue: DialogueCue | null;
  readonly playerSide: Side;
  readonly seed: number;
  readonly selectedPieceId: string | null;
  readonly rout: boolean;
  readonly enemyRout: boolean;
  readonly winScore: number;
  readonly lastMove: readonly [Square, Square] | null;
  readonly dismissed: boolean;
  readonly dismissalCause: DismissalCause | null;
  readonly successorLeaderId: string | null;
  readonly kingTauAbil: number;
  readonly determinismId: string;
  readonly engineAudit: readonly EngineAuditEntry[];
  readonly journal: readonly JournalEntry[];
}

/**
 * Serializable match state for save/resume. Presentation never reads this;
 * the loader restores the real session the player left.
 */
export interface MatchSessionCheckpoint {
  readonly version: 1;
  readonly board: LivingBoardCheckpoint;
  readonly roster: readonly PieceState[];
  readonly enemyRoster: readonly PieceState[];
  readonly events: readonly MatchEvent[];
  readonly ply: number;
  readonly phase: MatchPhase;
  readonly pending: PendingVerdict | null;
  readonly dialogueCue: DialogueCue | null;
  readonly playerSide: Side;
  readonly seed: number;
  readonly random: RandomState;
  readonly selectedPieceId: string | null;
  readonly rout: boolean;
  readonly enemyRout: boolean;
  readonly lastMove: readonly [Square, Square] | null;
  readonly dismissed: boolean;
  readonly dismissalCause: DismissalCause | null;
  readonly successorLeaderId: string | null;
  readonly kingTauAbil: number;
  readonly engineAudit: readonly EngineAuditEntry[];
  readonly journal: readonly JournalEntry[];
  readonly lastFriendlyCapturePly: number | undefined;
  readonly abilityDripStreakByPiece: Readonly<Record<string, number>>;
  readonly regardStreakByPiece: Readonly<Record<string, number>>;
  readonly dreadExposureByPiece: DreadExposureByPiece;
  readonly enemyDreadExposureByPiece: DreadExposureByPiece;
  readonly enemyRegardStreakByPiece: Readonly<Record<string, number>>;
  readonly promotionHope: PromotionHopeState;
}

export interface MatchSessionConfig {
  readonly engine: EnginePort;
  readonly seed?: number;
  readonly playerSide?: Side;
  readonly initialBoard?: LivingBoard;
  readonly initialTrust?: number;
  readonly initialRoster?: readonly PieceState[];
  readonly initialLineup?: readonly PieceState[];
  readonly initialEnemyRoster?: readonly PieceState[];
  readonly opponentArchetype?: OpponentArchetype;
  readonly rosterPreamble?: readonly MatchEvent[];
  readonly kingTauAbil?: number;
  readonly rivalLeaderId?: string;
  /**
   * Present makes the session a journal writer (ADR 0079 D219): every move
   * ask and override ask is appended as a JournalEntry under this identity.
   */
  readonly journal?: {
    readonly match: number;
    readonly agent?: AgentIdentity;
  };
  /** When present, the session is restored instead of started fresh. */
  readonly checkpoint?: MatchSessionCheckpoint;
}

function updatePiece(
  roster: PieceState[],
  pieceId: string,
  updater: (piece: PieceState) => PieceState,
): PieceState[] {
  return roster.map((piece) =>
    piece.id === pieceId ? normalizePieceState(updater(piece)) : piece,
  );
}

function syncRoster(
  board: LivingBoard,
  roster: PieceState[],
  side: Side,
): PieceState[] {
  const activeIds = new Set(board.piecesOf(side).map((piece) => piece.id));
  return roster.filter((piece) => activeIds.has(piece.id));
}

export class MatchSession {
  private board: LivingBoard;
  private roster: PieceState[];
  private enemyRoster: PieceState[];
  private readonly events: MatchEvent[] = [];
  private ply = 1;
  private phase: MatchPhase = 'playing';
  private pending: PendingVerdict | null = null;
  private dialogueCue: DialogueCue | null = null;
  private readonly random: SeededRandom;
  private readonly matchSeed: number;
  private readonly playerSide: Side;
  private selectedPieceId: string | null = null;
  private rout = false;
  private enemyRout = false;
  private lastMove: readonly [Square, Square] | null = null;
  private dismissed = false;
  private dismissalCause: DismissalCause | null = null;
  private successorLeaderId: string | null = null;
  private kingTauAbil: number;
  private readonly rivalLeaderId: string;
  private readonly opponentArchetype: OpponentArchetype;
  private readonly engine: EnginePort;
  private readonly insight: InsightRoundHandle;
  private lastFriendlyCapturePly: number | undefined;
  private abilityDripStreakByPiece: Readonly<Record<string, number>> = {};
  private regardStreakByPiece: Readonly<Record<string, number>> = {};
  private dreadExposureByPiece: DreadExposureByPiece = {};
  private enemyDreadExposureByPiece: DreadExposureByPiece = {};
  private enemyRegardStreakByPiece: Readonly<Record<string, number>> = {};
  private readonly engineAudit: EngineAuditEntry[] = [];
  private promotionHope: PromotionHopeState;
  private readonly journalEntries: JournalEntry[] = [];
  private readonly journalAgent: AgentIdentity;
  private readonly journalMatch: number | undefined;
  /** In-flight player, opponent, or succession work. Display phase can lag. */
  private turnWork = 0;
  /**
   * Older saves could persist an opponent-to-move position. Saving stays
   * blocked until `settleRestoredTurn` finishes that ply.
   */
  private restoredNeedsSettle = false;

  constructor(config: MatchSessionConfig) {
    const seed = config.seed ?? 1;
    this.matchSeed = seed;
    this.random = createSeededRandom(seed);
    this.playerSide = config.playerSide ?? 'w';
    // Persistence supplies the career archetype; omitted stays the thin
    // refusal-visible fallback. Harness defaults live in `DEFAULT_OPPONENT`.
    this.opponentArchetype = config.opponentArchetype ?? 'random';
    this.journalMatch = config.journal?.match;
    this.journalAgent = config.journal?.agent ?? humanAgent();
    this.engine = config.engine;
    this.insight = createInsightRoundHandle();
    this.kingTauAbil = config.kingTauAbil ?? 50;
    this.rivalLeaderId =
      config.rivalLeaderId ?? `opponent:${this.opponentArchetype}`;
    this.board =
      config.initialBoard ??
      (config.initialLineup === undefined
        ? LivingBoard.standard()
        : LivingBoard.standard(
            lineupPieceIdFactory({ [this.playerSide]: config.initialLineup }),
          ));
    this.promotionHope = initialPromotionHope(this.board);
    this.roster =
      config.initialRoster !== undefined
        ? config.initialRoster.map(normalizePieceState)
        : createStartingRoster(
            this.board,
            this.playerSide,
            config.initialTrust ?? 20,
            this.random.nextInt(10_000) / 10_000,
          );
    const enemySide = this.playerSide === 'w' ? 'b' : 'w';
    this.enemyRoster =
      config.initialEnemyRoster !== undefined
        ? config.initialEnemyRoster.map(normalizePieceState)
        : createStartingRoster(
            this.board,
            enemySide,
            config.initialTrust ?? 20,
            this.random.nextInt(10_000) / 10_000,
          );
    if (config.rosterPreamble !== undefined) {
      this.events.push(...config.rosterPreamble);
    }
    if (config.checkpoint !== undefined) {
      this.applyCheckpoint(config.checkpoint);
      this.restoredNeedsSettle = this.needsRestoredSettle();
    }
  }

  /**
   * A save is legal only at a settled ply. An in-flight search is abandoned
   * rather than persisted (ADR 0034).
   */
  canCheckpoint(): boolean {
    return (
      this.turnWork === 0 &&
      !this.restoredNeedsSettle &&
      this.phase !== 'thinking'
    );
  }

  private needsRestoredSettle(): boolean {
    if (this.board.isGameOver() || this.rout) return false;
    if (this.phase !== 'playing' && this.phase !== 'succession_spectate') {
      return false;
    }
    return this.board.turn() !== this.playerSide;
  }

  /**
   * After a restore, finish an opponent or succession ply that was in flight
   * when an older save was written. Settled player turns are left alone.
   */
  async settleRestoredTurn(): Promise<void> {
    if (this.turnWork > 0) return;
    this.restoredNeedsSettle = false;
    if (this.board.isGameOver() || this.rout) return;
    if (this.phase === 'succession_spectate') {
      if (this.board.turn() === this.playerSide) return;
      this.turnWork += 1;
      try {
        await this.runOpponentTurn();
        if (this.board.isGameOver()) this.phase = 'game_over';
      } finally {
        this.turnWork -= 1;
      }
      return;
    }
    if (this.phase !== 'playing') return;
    if (this.board.turn() === this.playerSide) return;
    this.turnWork += 1;
    try {
      await this.runOpponentTurn();
      this.maybeTriggerDismissal();
    } finally {
      this.turnWork -= 1;
    }
  }

  checkpoint(): MatchSessionCheckpoint {
    if (!this.canCheckpoint()) {
      throw new Error(
        'Cannot save a match while an order is still being judged.',
      );
    }
    return {
      version: 1,
      board: this.board.checkpoint(),
      roster: this.roster.map(normalizePieceState),
      enemyRoster: this.enemyRoster.map(normalizePieceState),
      events: [...this.events],
      ply: this.ply,
      phase: this.phase,
      pending: this.pending,
      dialogueCue: this.dialogueCue,
      playerSide: this.playerSide,
      seed: this.matchSeed,
      random: this.random.snapshot(),
      selectedPieceId: this.selectedPieceId,
      rout: this.rout,
      enemyRout: this.enemyRout,
      lastMove: this.lastMove,
      dismissed: this.dismissed,
      dismissalCause: this.dismissalCause,
      successorLeaderId: this.successorLeaderId,
      kingTauAbil: this.kingTauAbil,
      engineAudit: [...this.engineAudit],
      journal: [...this.journalEntries],
      lastFriendlyCapturePly: this.lastFriendlyCapturePly,
      abilityDripStreakByPiece: { ...this.abilityDripStreakByPiece },
      regardStreakByPiece: { ...this.regardStreakByPiece },
      dreadExposureByPiece: { ...this.dreadExposureByPiece },
      enemyDreadExposureByPiece: { ...this.enemyDreadExposureByPiece },
      enemyRegardStreakByPiece: { ...this.enemyRegardStreakByPiece },
      promotionHope: {
        prospects: { ...this.promotionHope.prospects },
      },
    };
  }

  applyCheckpoint(checkpoint: MatchSessionCheckpoint): void {
    if (checkpoint.version !== 1) {
      throw new Error(
        `Unsupported match checkpoint version ${String(checkpoint.version)}.`,
      );
    }
    if (checkpoint.seed !== this.matchSeed) {
      throw new Error('Match checkpoint seed does not match this session.');
    }
    if (checkpoint.playerSide !== this.playerSide) {
      throw new Error('Match checkpoint side does not match this session.');
    }
    if (checkpoint.phase === 'thinking') {
      throw new Error('Cannot restore a match from an unfinished search.');
    }
    this.board = LivingBoard.restore(checkpoint.board);
    this.roster = checkpoint.roster.map(normalizePieceState);
    this.enemyRoster = checkpoint.enemyRoster.map(normalizePieceState);
    this.events.length = 0;
    this.events.push(...checkpoint.events);
    this.ply = checkpoint.ply;
    this.phase = checkpoint.phase;
    this.pending = checkpoint.pending;
    this.dialogueCue = checkpoint.dialogueCue;
    this.random.restore(checkpoint.random);
    this.selectedPieceId = checkpoint.selectedPieceId;
    this.rout = checkpoint.rout;
    this.enemyRout = checkpoint.enemyRout;
    this.lastMove = checkpoint.lastMove;
    this.dismissed = checkpoint.dismissed;
    this.dismissalCause = checkpoint.dismissalCause;
    this.successorLeaderId = checkpoint.successorLeaderId;
    this.kingTauAbil = checkpoint.kingTauAbil;
    this.engineAudit.length = 0;
    this.engineAudit.push(...checkpoint.engineAudit);
    this.journalEntries.length = 0;
    this.journalEntries.push(...checkpoint.journal);
    this.lastFriendlyCapturePly = checkpoint.lastFriendlyCapturePly;
    this.abilityDripStreakByPiece = { ...checkpoint.abilityDripStreakByPiece };
    this.regardStreakByPiece = { ...checkpoint.regardStreakByPiece };
    this.dreadExposureByPiece = { ...checkpoint.dreadExposureByPiece };
    this.enemyDreadExposureByPiece = {
      ...checkpoint.enemyDreadExposureByPiece,
    };
    this.enemyRegardStreakByPiece = {
      ...checkpoint.enemyRegardStreakByPiece,
    };
    this.promotionHope = {
      prospects: { ...checkpoint.promotionHope.prospects },
    };
  }

  snapshot(): MatchSessionSnapshot {
    return {
      board: this.board,
      roster: this.roster.map(normalizePieceState),
      enemyRoster: this.enemyRoster.map(normalizePieceState),
      events: [...this.events],
      ply: this.ply,
      phase: this.phase,
      pending: this.pending,
      dialogueCue: this.dialogueCue,
      playerSide: this.playerSide,
      seed: this.matchSeed,
      selectedPieceId: this.selectedPieceId,
      rout: this.rout,
      enemyRout: this.enemyRout,
      winScore: this.winScore(),
      lastMove: this.lastMove,
      dismissed: this.dismissed,
      dismissalCause: this.dismissalCause,
      successorLeaderId: this.successorLeaderId,
      kingTauAbil: this.kingTauAbil,
      determinismId: this.engine.determinismId,
      engineAudit: [...this.engineAudit],
      journal: [...this.journalEntries],
    };
  }

  winScore(): number {
    return scoreMatchOutcome(
      this.board,
      this.playerSide,
      this.rout,
      this.enemyRout,
    );
  }

  selectPiece(pieceId: string | null): void {
    this.selectedPieceId = pieceId;
    this.dialogueCue = null;
  }

  clearDialogue(): void {
    this.dialogueCue = null;
  }

  async submitPlayerIntent(intent: MoveIntent): Promise<boolean> {
    if (this.phase !== 'playing' || this.board.turn() !== this.playerSide) {
      return false;
    }
    this.turnWork += 1;
    try {
      return await this.submitPlayerIntentUnlocked(intent);
    } finally {
      this.turnWork -= 1;
    }
  }

  private async submitPlayerIntentUnlocked(
    intent: MoveIntent,
  ): Promise<boolean> {
    if (this.phase !== 'playing' || this.board.turn() !== this.playerSide) {
      return false;
    }
    if (!this.board.isLegal(intent)) return false;

    const mover = this.board.pieceAt(intent.from);
    if (mover?.side !== this.playerSide) return false;

    const actor = this.roster.find((piece) => piece.id === mover.id);
    if (actor === undefined) return false;

    this.phase = 'thinking';
    const features = extractMoveFeatures(this.board, intent);
    this.recordMoveDecision(features.san);
    const insights = await resolveMoverInsights(
      this.engine,
      this.board,
      intent,
      actor,
      this.insight,
      this.roster,
      features,
    );
    const moveEval = insightToEvaluation(
      features,
      insights.actor,
      insights.leader,
      0,
      insights.actorPrivateScoreCp,
    );
    const desertionMoveEvals = {
      ...insights.desertionMoveEvals,
      [actor.id]: moveEval,
    };
    const orderQualityCp = await resolveAuditMoveScore(
      this.engine,
      this.board,
      intent,
      this.insight,
    );
    const bestAuditScore = await resolveBestAuditMoveScore(
      this.engine,
      this.board,
      this.insight,
    );
    const audit = engineAuditEntry({
      ply: this.ply,
      pieceId: actor.id,
      san: features.san,
      preMoveScoreCp: await resolveAuditPositionScore(
        this.engine,
        this.board,
        this.insight,
      ),
      scoreCp: orderQualityCp,
      bestScoreCp: bestAuditScore,
      preMoveDepth: SHARED_SEARCH_D_MAX,
      scoreDepth: 8,
      bestScoreDepth: SHARED_SEARCH_D_MAX,
    });
    this.engineAudit.push(audit);
    const justified = moveEval.deltaV_board < 0 && orderQualityCp < 0;
    const desertionContext = desertionContextFor(actor, moveEval, this.roster);
    const outcome = evaluateMoveResponse(
      actor,
      moveEval,
      this.roster,
      desertionContext,
    );
    const objectivelyGood = isVindicatedMove(
      orderQualityCp,
      bestAuditScore,
      bestAuditScore,
      outcome.perceivedValue,
    );
    if (outcome.verdict === 'MORAL_REFUSAL') {
      const desertionDecision = shouldDesert(
        actor,
        desertionContext,
        this.roster,
      );
      this.pending = {
        intent,
        san: features.san,
        actor,
        features,
        moveEval,
        orderQualityCp,
        audit,
        objectivelyGood,
        justified,
        outcome,
        verdict: 'MORAL_REFUSAL',
        desertionTerms: desertionDecision.terms,
        desertionUStay: desertionDecision.uStay,
        desertionUDesert: desertionDecision.uDesert,
        desertionMoveEvals,
        declinedSacrificeOpportunity: insights.declinedSacrificeOpportunity,
      };
      this.phase = 'awaiting_player';
      this.dialogueCue = {
        eventKind: 'refusal',
        pieceId: actor.id,
        san: features.san,
        verdict: outcome.verdict,
      };
      return true;
    }

    if (outcome.verdict === 'DESERTION_MUTINY') {
      const desertionDecision = shouldDesert(
        actor,
        desertionContext,
        this.roster,
      );
      this.pending = {
        intent,
        san: features.san,
        actor,
        features,
        moveEval,
        orderQualityCp,
        audit,
        objectivelyGood,
        justified,
        outcome,
        verdict: 'DESERTION_MUTINY',
        desertionTerms: desertionDecision.terms,
        desertionUStay: desertionDecision.uStay,
        desertionUDesert: desertionDecision.uDesert,
        desertionMoveEvals,
        declinedSacrificeOpportunity: insights.declinedSacrificeOpportunity,
      };
      this.phase = 'awaiting_player';
      this.dialogueCue = {
        eventKind: 'desertion',
        pieceId: actor.id,
        san: features.san,
        verdict: outcome.verdict,
        grievance: this.desertionGrievance(actor.id),
      };
      return true;
    }

    this.commitPlayerMove(
      intent,
      features.san,
      actor,
      outcome,
      moveEval,
      orderQualityCp,
      audit,
      objectivelyGood,
      features,
      insights.declinedSacrificeOpportunity,
      desertionMoveEvals,
      bestAuditScore,
    );
    await this.runOpponentTurn();
    this.maybeTriggerDismissal();
    if (this.phase === 'thinking') {
      this.phase = 'playing';
    }
    return true;
  }

  replanAfterRefusal(): void {
    const pending = this.pending;
    if (pending?.verdict !== 'MORAL_REFUSAL') return;
    this.recordOverrideDecision(pending, 1);
    const justified = pending.justified;

    const refusalEvent: Extract<MatchEvent, { t: 'REFUSAL' }> = {
      t: 'REFUSAL',
      ply: this.ply,
      pieceId: pending.actor.id,
      utility: pending.outcome.utilityScore,
      threshold: pending.outcome.refusalThreshold,
      perceivedValue: pending.outcome.perceivedValue,
      privateViewLoss: justified ? -pending.moveEval.deltaV_board : 0,
      obviousness: justified
        ? justifiedRefusalObviousness(pending.moveEval.deltaV_board, true)
        : 0,
      authorityLoss: 0,
      justified,
    };
    this.events.push(refusalEvent);
    const authority = applyRefusalAuthorityCost(
      this.roster,
      pending.actor.id,
      pending.moveEval.deltaV_board,
      justified,
    );
    this.events[this.events.length - 1] = {
      ...refusalEvent,
      authorityLoss: authority.authorityLoss,
    };
    this.roster = authority.roster;
    this.roster = updatePiece(this.roster, pending.actor.id, (piece) => ({
      ...piece,
      credence: applyNeglectSignal(piece.credence),
    }));
    const heeded = applyHeededAbilityGrade(
      this.roster,
      pending.actor.id,
      justified,
      this.ply,
    );
    this.roster = heeded.roster;
    this.events.push(...heeded.events);
    const repair = applyRepairSignal(
      this.roster.find((piece) => piece.id === pending.actor.id)?.credence ??
        pending.actor.credence,
      this.roster.find((piece) => piece.id === pending.actor.id)
        ?.bitternessPermille ??
        pending.actor.bitternessPermille ??
        0,
    );
    if (repair.repaid > 0) {
      this.roster = updatePiece(this.roster, pending.actor.id, (piece) => ({
        ...piece,
        credence: repair.credence,
      }));
      this.events.push({
        t: 'REPAIR',
        ply: this.ply,
        pieceId: pending.actor.id,
        repaid: repair.repaid,
      });
    }
    this.pending = null;
    this.phase = 'playing';
  }

  async confirmOverride(): Promise<void> {
    this.turnWork += 1;
    try {
      await this.confirmOverrideUnlocked();
    } finally {
      this.turnWork -= 1;
    }
  }

  private async confirmOverrideUnlocked(): Promise<void> {
    const pending = this.pending;
    if (pending?.verdict !== 'MORAL_REFUSAL') return;
    this.recordOverrideDecision(pending, 0);

    const witnesses = this.roster.filter(
      (piece) => piece.id !== pending.actor.id,
    );
    const override = applyOverride(
      pending.actor,
      witnesses,
      this.ply,
      pending.san,
      pending.objectivelyGood,
    );
    this.events.push(
      {
        ...override.event,
        authorityGain: 0,
      } as Extract<MatchEvent, { t: 'OVERRIDE' }>,
      ...override.witnessEvents,
      ...(override.shameEvent === undefined ? [] : [override.shameEvent]),
    );
    if (override.bitternessEvent !== undefined) {
      this.events.push(override.bitternessEvent);
    }
    this.roster = this.roster.map((piece) => {
      if (piece.id === override.overriddenPiece.id) {
        return normalizePieceState(override.overriddenPiece);
      }
      const witness = override.witnesses.find((w) => w.id === piece.id);
      return witness === undefined ? piece : normalizePieceState(witness);
    });

    this.commitPlayerMove(
      pending.intent,
      pending.san,
      override.overriddenPiece,
      { ...pending.outcome, verdict: 'COMPLIANT_EXECUTION' },
      pending.moveEval,
      pending.orderQualityCp,
      pending.audit,
      pending.objectivelyGood,
      pending.features,
      pending.declinedSacrificeOpportunity,
      pending.desertionMoveEvals,
      pending.orderQualityCp,
    );
    this.pending = null;
    this.phase = 'playing';
    this.dialogueCue = {
      eventKind: 'override',
      pieceId: pending.actor.id,
      san: pending.san,
      verdict: 'COMPLIANT_EXECUTION',
    };
    await this.runOpponentTurn();
    this.maybeTriggerDismissal();
  }

  async acknowledgeDesertion(): Promise<void> {
    this.turnWork += 1;
    try {
      await this.acknowledgeDesertionUnlocked();
    } finally {
      this.turnWork -= 1;
    }
  }

  private async acknowledgeDesertionUnlocked(): Promise<void> {
    const pending = this.pending;
    if (pending?.verdict !== 'DESERTION_MUTINY') return;

    const cascade = applyDesertionWithCascade(
      this.roster,
      {
        actor: pending.actor,
        refusedMove: pending.san,
        refusedMoveEval: pending.moveEval,
        moveEvalByPiece: pending.desertionMoveEvals,
        uStay: pending.desertionUStay,
        uDesert: pending.desertionUDesert,
        terms: pending.desertionTerms,
      },
      this.ply,
    );
    this.events.push(...cascade.events);
    for (const event of cascade.events) {
      if (event.t === 'DESERTION') {
        this.board.withdrawPiece(event.pieceId);
      }
    }
    const exposure = kingExposureAfterWithdrawals(
      this.board,
      this.board.turn(),
    );
    if (exposure !== undefined) {
      this.events.push({
        t: 'KING_EXPOSED_TURN_CEDED',
        ply: this.ply,
        exposedKingId: exposure.kingId,
        attackerSide: exposure.attackerSide,
      });
      this.board.cedeTurn();
    }
    this.roster = cascade.roster;
    this.pending = null;
    this.phase = 'playing';
    this.ply += 1;

    if (cascade.rout) {
      this.rout = true;
      this.phase = 'rout';
      this.dialogueCue = {
        eventKind: 'rout',
        pieceId: pending.actor.id,
        san: pending.san,
      };
      return;
    }
    this.dialogueCue = {
      eventKind: 'desertion',
      pieceId: pending.actor.id,
      san: pending.san,
      verdict: 'DESERTION_MUTINY',
      grievance: this.desertionGrievance(pending.actor.id),
    };
    await this.runOpponentTurn();
    this.maybeTriggerDismissal();
  }

  /** Advance one King command ply under succession (ADR 0022 spectate). */
  async stepSuccession(): Promise<void> {
    this.turnWork += 1;
    try {
      await this.stepSuccessionUnlocked();
    } finally {
      this.turnWork -= 1;
    }
  }

  private async stepSuccessionUnlocked(): Promise<void> {
    if (this.phase !== 'succession_spectate' || this.board.isGameOver()) {
      return;
    }
    if (this.board.turn() === this.playerSide) {
      if (!this.applyKingCommandPly()) {
        this.phase = 'game_over';
        return;
      }
    } else {
      await this.runOpponentTurn();
    }
    if (this.board.isGameOver()) {
      this.phase = 'game_over';
    }
  }

  /** Fast-forward remainder under the King after dismissal (ADR 0022). */
  async fastForwardSuccession(): Promise<void> {
    this.turnWork += 1;
    try {
      if (
        !this.dismissed ||
        this.phase === 'rout' ||
        this.phase === 'game_over'
      ) {
        return;
      }
      await this.playUnderKingCommand();
    } finally {
      this.turnWork -= 1;
    }
  }

  private recordMoveDecision(san: string): void {
    if (this.journalMatch === undefined) return;
    const observation = projectMoveObservation({
      board: this.board,
      side: this.playerSide,
      ply: this.ply,
      roster: this.roster,
    });
    const optionSet = optionsForMove(this.board, this.playerSide);
    const chosen = optionSet.findIndex(
      (option) => option.kind === 'move' && option.san === san,
    );
    appendJournalEntry({
      entries: this.journalEntries,
      at: {
        match: this.journalMatch,
        ply: this.ply,
        kind: 'move',
        side: this.playerSide,
      },
      observation,
      options: optionSet,
      chosen,
      agent: this.journalAgent,
    });
  }

  private recordOverrideDecision(
    pending: PendingVerdict,
    chosen: number,
  ): void {
    if (this.journalMatch === undefined) return;
    const observation = projectOverrideObservation({
      board: this.board,
      side: this.playerSide,
      ply: this.ply,
      roster: this.roster,
      refusingPieceId: pending.actor.id,
      candidateSan: pending.san,
      objectionStrength: objectionStrengthWord(
        pending.outcome.refusalThreshold - pending.outcome.utilityScore,
      ),
    });
    appendJournalEntry({
      entries: this.journalEntries,
      at: {
        match: this.journalMatch,
        ply: this.ply,
        kind: 'override',
        side: this.playerSide,
      },
      observation,
      options: OVERRIDE_OPTIONS,
      chosen,
      agent: this.journalAgent,
    });
  }

  private maybeTriggerDismissal(): void {
    if (this.dismissed || this.rout || this.phase === 'game_over') return;
    const decision = evaluateDismissal(this.roster, this.kingTauAbil);
    if (!decision.dismiss) return;
    this.dismissed = true;
    this.dismissalCause = decision.cause;
    this.successorLeaderId = selectSuccessorLeader({
      rivalLeaderId: this.rivalLeaderId,
      kingLeaderId: 'king:field-command',
      rivalAvailable: decision.cause === 'dismissed_by_king',
    });
    this.phase = 'succession_spectate';
    this.dialogueCue = {
      eventKind: 'dismissal',
      pieceId: this.roster[0]?.id ?? 'w:K:e1',
      san: '—',
    };
  }

  /**
   * Why this desertion happened, mirroring the audit's trigger clause (ADR
   * 0018 — the cause must be actable): a recent forced override of this piece,
   * else a recent capture it witnessed, else ambient despair.
   */
  private desertionGrievance(
    actorId: string,
  ): 'after_override' | 'after_casualty' | 'despair' {
    const window = 4;
    const forced = this.events.some(
      (event) =>
        event.t === 'OVERRIDE' &&
        event.pieceId === actorId &&
        event.ply <= this.ply &&
        this.ply - event.ply <= window,
    );
    if (forced) return 'after_override';
    const witnessed = this.events.some(
      (event) =>
        event.t === 'CAPTURE' &&
        event.ply <= this.ply &&
        this.ply - event.ply <= window,
    );
    return witnessed ? 'after_casualty' : 'despair';
  }

  private async playUnderKingCommand(): Promise<void> {
    while (
      this.phase === 'succession_spectate' &&
      !this.board.isGameOver() &&
      !this.rout
    ) {
      if (this.board.turn() === this.playerSide) {
        if (!this.applyKingCommandPly()) {
          this.phase = 'game_over';
          return;
        }
      } else {
        await this.runOpponentTurn();
      }
      if (this.board.isGameOver()) {
        this.phase = 'game_over';
      }
    }
  }

  /** Applies one King-command ply during succession spectate. */
  private applyKingCommandPly(): boolean {
    const san = chooseKingCommandMove(this.board, this.random);
    if (san === undefined) {
      return false;
    }
    const applied = this.board.applySan(san);
    this.lastMove = [applied.from, applied.to];
    this.events.push({
      t: 'MOVE',
      ply: this.ply,
      san,
      pieceId: applied.moverId,
      verdict: 'COMPLIANT_EXECUTION',
      orderQualityCp: 40,
    });
    if (applied.capture !== undefined) {
      this.events.push({
        t: 'CAPTURE',
        ply: this.ply,
        victim: applied.capture.pieceId,
        by: applied.moverId,
      });
    }
    if (applied.promotion !== undefined) {
      const promotion = applyPromotion(
        this.roster,
        applied.promotion,
        this.ply,
      );
      this.roster = promotion.roster;
      this.events.push(promotion.event);
    }
    const hope = advancePromotionHope(
      this.board,
      this.promotionHope,
      this.ply,
      applied.capture?.role === 'P' ? [applied.capture.pieceId] : [],
      applied.promotion === undefined ? [] : [applied.promotion.pieceId],
    );
    this.promotionHope = hope.state;
    this.events.push(...hope.events);
    this.roster = syncRoster(this.board, this.roster, this.playerSide);
    this.ply += 1;
    if (applied.promotion !== undefined) {
      this.dialogueCue = {
        eventKind: 'promotion',
        pieceId: applied.moverId,
        san,
      };
    } else if (applied.capture !== undefined) {
      this.dialogueCue = {
        eventKind: 'capture',
        pieceId: applied.moverId,
        san,
        captureBeat: 'struck',
      };
    }
    if (this.board.isGameOver()) {
      this.speakMatchClose(san);
    }
    return true;
  }

  private commitPlayerMove(
    intent: MoveIntent,
    san: string,
    actor: PieceState,
    outcome: MoveDecisionOutcome,
    moveEval: CandidateMoveEvaluation,
    orderQualityCp: number,
    audit: EngineAuditEntry,
    objectivelyGood: boolean,
    features?: MoveFeatures,
    declinedSacrificeOpportunity?: PendingVerdict['declinedSacrificeOpportunity'],
    desertionMoveEvals: Readonly<Record<string, CandidateMoveEvaluation>> = {},
    bestAuditScore = orderQualityCp,
  ): void {
    const applied = this.board.applyMove(intent);
    this.lastMove = [applied.from, applied.to];
    this.events.push({
      t: 'MOVE',
      ply: this.ply,
      san,
      pieceId: actor.id,
      verdict: outcome.verdict,
      orderQualityCp,
      ...(actor.role === 'King'
        ? {}
        : (() => {
            const courage = courageForMove(outcome, moveEval);
            const guilt = guiltForMove(moveEval);
            return {
              ...(courage === undefined ? {} : { courage }),
              ...(guilt === undefined ? {} : { guilt }),
            };
          })()),
    });
    if (applied.promotion !== undefined) {
      const promotion = applyPromotion(
        this.roster,
        applied.promotion,
        this.ply,
      );
      this.roster = promotion.roster;
      this.events.push(promotion.event);
    }
    if (applied.capture !== undefined) {
      this.events.push({
        t: 'CAPTURE',
        ply: this.ply,
        victim: applied.capture.pieceId,
        by: applied.moverId,
      });
      const captured = this.enemyRoster.find(
        (piece) => piece.id === applied.capture?.pieceId,
      );
      if (captured !== undefined) {
        const credit = applyPosthumousClassCredit(
          this.enemyRoster,
          captured,
          this.events,
          this.ply,
        );
        this.enemyRoster = credit.roster;
        this.events.push(...credit.events);
      }
    }
    const nomination = heroismNomination(this.events, moveEval, audit);
    if (nomination !== undefined) {
      this.events.push(nomination);
      if (ENGINE_CONFIG.AWE_AFFINITY_SHIFT !== 0) {
        this.roster = applyAweShift(this.roster, actor.id);
      }
    }
    if (applied.capture !== undefined) {
      this.enemyRoster = this.enemyRoster.map((piece) => {
        if (piece.id !== applied.capture?.pieceId) return piece;
        const injured = applyCaptureInjury(piece);
        this.events.push({
          t: 'PSYCH_DELTA',
          ply: this.ply,
          pieceId: piece.id,
          field: 'B_i',
          delta: injured.B_i - piece.B_i,
        });
        return injured;
      });
    }

    const moveFeatures = features;
    this.applyPostCommitPsychology(
      actor,
      outcome,
      moveEval,
      moveFeatures,
      applied.capture !== undefined,
      declinedSacrificeOpportunity,
      orderQualityCp,
      objectivelyGood,
      desertionMoveEvals,
      bestAuditScore,
    );

    this.roster = syncRoster(this.board, this.roster, this.playerSide);
    const hope = advancePromotionHope(
      this.board,
      this.promotionHope,
      this.ply,
      applied.capture?.role === 'P' ? [applied.capture.pieceId] : [],
      applied.promotion === undefined ? [] : [applied.promotion.pieceId],
    );
    this.promotionHope = hope.state;
    this.events.push(...hope.events);
    this.ply += 1;
    this.selectedPieceId = null;

    if (outcome.verdict === 'QUIET_QUITTING') {
      this.dialogueCue = {
        eventKind: 'quiet_quit',
        pieceId: actor.id,
        san,
        verdict: outcome.verdict,
      };
    } else if (outcome.verdict === 'FATALISTIC_COMPLIANCE') {
      // Full effort with no faith — presented as compliance, cost is off-move.
      this.dialogueCue = {
        eventKind: 'compliant',
        pieceId: actor.id,
        san,
        verdict: outcome.verdict,
      };
    } else if (outcome.verdict === 'HEROIC_EXECUTION') {
      this.dialogueCue = {
        eventKind: 'heroic',
        pieceId: actor.id,
        san,
        verdict: outcome.verdict,
      };
    } else if (applied.promotion !== undefined) {
      this.dialogueCue = {
        eventKind: 'promotion',
        pieceId: actor.id,
        san,
        verdict: outcome.verdict,
      };
    } else if (applied.capture !== undefined) {
      this.dialogueCue = {
        eventKind: 'capture',
        pieceId: actor.id,
        san,
        verdict: outcome.verdict,
        captureBeat: 'struck',
      };
    } else {
      this.dialogueCue = {
        eventKind: 'compliant',
        pieceId: actor.id,
        san,
        verdict: outcome.verdict,
      };
    }

    if (this.board.isGameOver()) {
      this.phase = 'game_over';
      this.speakMatchClose(san);
    } else if (this.phase === 'thinking') {
      this.phase = 'playing';
    }
  }

  private applyPostCommitPsychology(
    actor: PieceState,
    outcome: MoveDecisionOutcome,
    moveEval: CandidateMoveEvaluation,
    features: MoveFeatures | undefined,
    captured: boolean,
    declinedSacrificeOpportunity: PendingVerdict['declinedSacrificeOpportunity'],
    orderQualityCp: number,
    objectivelyGood: boolean,
    desertionMoveEvals: Readonly<Record<string, CandidateMoveEvaluation>>,
    bestAuditScore: number,
  ): void {
    const abilityObservations = applyRosterAbilityObservations(
      this.roster,
      desertionMoveEvals,
      orderQualityCp,
      bestAuditScore,
      bestAuditScore,
      this.ply,
      actor.id,
      false,
      moveEval.deltaV_board >= 0,
      this.abilityDripStreakByPiece,
    );
    this.events.push(...abilityObservations.events);
    this.abilityDripStreakByPiece = abilityObservations.dripStreakByPiece;
    const regardStreak = isRegardEligible(
      moveEval.P_captured,
      moveEval.deltaV_board,
    )
      ? (this.regardStreakByPiece[actor.id] ?? 0) + 1
      : 0;
    const regardApplied =
      regardStreak >= ENGINE_CONFIG.BENEV_REGARD_STREAK_PLIES;
    this.roster = abilityObservations.roster.map((piece) => {
      if (piece.id !== actor.id) return piece;
      const postMove = applyPostMoveCredence(
        { ...piece, engagementFactor: outcome.engagementFactor },
        moveEval,
        objectivelyGood,
      );
      const regarded = applyRegardToPiece(postMove, regardStreak, this.ply);
      if (regarded.event !== undefined) this.events.push(regarded.event);
      return regarded.piece;
    });
    this.regardStreakByPiece = {
      ...this.regardStreakByPiece,
      [actor.id]: regardApplied ? 0 : regardStreak,
    };

    if (outcome.verdict === 'FATALISTIC_COMPLIANCE') {
      const fatalistic = applyFatalisticComplianceCosts(
        this.roster,
        actor.id,
        this.ply,
      );
      this.roster = fatalistic.roster;
      this.events.push(...fatalistic.events);
    }

    const kingDanger =
      features !== undefined && detectKingEndangermentCostlySignal(features);
    if (features !== undefined) {
      const attribution = attributeSacrifice(
        features,
        moveEval.deltaV_board * 100,
      );
      const hero = this.roster.find((piece) => piece.id === actor.id) ?? actor;
      const sacrifice = applySacrificeWitnesses(
        this.roster,
        hero,
        attribution,
        this.ply,
      );
      this.roster = sacrifice.roster;
      this.events.push(...sacrifice.events);
      if (
        detectDeclinedSacrificeCostlySignal(
          declinedSacrificeOpportunity,
          features.san,
          orderQualityCp,
        )
      ) {
        const costly = applyDeclinedSacrificeSignal(
          this.roster,
          declinedSacrificeOpportunity?.sacrificedPieceId ?? '',
          this.ply,
        );
        this.roster = costly.roster;
        this.events.push(...costly.events);
      }

      const kinds: Array<
        'king_endangerment' | 'declined_sacrifice' | 'avenged_capture'
      > = [];
      if (kingDanger) {
        kinds.push('king_endangerment');
      }
      if (captured && isAvengedCapture(this.lastFriendlyCapturePly, this.ply)) {
        kinds.push('avenged_capture');
      }
      const costly = applyCostlySignalsToRoster(this.roster, kinds, this.ply);
      this.roster = costly.roster;
      this.events.push(...costly.events);
    }

    const captureRiskByPiece = Object.fromEntries(
      Object.entries(desertionMoveEvals).map(([id, evaluation]) => [
        id,
        evaluation.P_captured,
      ]),
    );
    const previousExposure = this.dreadExposureByPiece;
    const trauma = applyMoveTrauma(
      this.roster,
      previousExposure,
      captureRiskByPiece,
      undefined,
      this.ply,
    );
    this.roster = trauma.roster;
    this.dreadExposureByPiece = trauma.exposure;
    this.events.push(...trauma.events);
    const panic = panicOnsetForPly({
      ply: this.ply,
      side: this.playerSide,
      captureRiskByPiece,
      kingDanger,
    });
    if (panic !== undefined) this.events.push(panic);
    this.events.push(
      ...reliefEventsForPly({
        ply: this.ply,
        previousExposure,
        captureRiskByPiece,
      }),
    );

    if (captured) {
      // Opponent captured on prior ply is tracked when we lose a piece; here
      // a player capture may avenge. Friendly loss is recorded on opponent turn.
      this.lastFriendlyCapturePly = undefined;
    }
  }

  private async runOpponentTurn(): Promise<void> {
    if (this.phase === 'rout' || this.phase === 'game_over') return;
    if (this.board.turn() === this.playerSide) return;

    const enemySide = this.playerSide === 'w' ? 'b' : 'w';
    const beforeFriendly = new Set(
      this.board.piecesOf(this.playerSide).map((piece) => piece.id),
    );
    const result = await applyEnemyTurn({
      board: this.board,
      enemyRoster: this.enemyRoster,
      enemySide,
      random: this.random,
      archetype: this.opponentArchetype,
      ply: this.ply,
      engine: this.engine,
      insight: this.insight,
      overrideRefusals: this.opponentArchetype === 'tyrannical',
      dreadExposureByPiece: this.enemyDreadExposureByPiece,
      regardStreakByPiece: this.enemyRegardStreakByPiece,
    });
    this.enemyRoster = result.enemyRoster;
    this.enemyDreadExposureByPiece = result.dreadExposureByPiece;
    this.enemyRegardStreakByPiece = result.regardStreakByPiece;
    this.engineAudit.push(...(result.engineAudit ?? []));
    this.events.push(...result.events);
    const hope = advancePromotionHope(
      this.board,
      this.promotionHope,
      result.ply - 1,
      result.capturedPieceId !== undefined &&
        this.roster.find((piece) => piece.id === result.capturedPieceId)
          ?.role === 'Pawn'
        ? [result.capturedPieceId]
        : [],
      this.events
        .filter(
          (event): event is Extract<MatchEvent, { t: 'PROMOTION' }> =>
            event.t === 'PROMOTION' && event.ply === result.ply - 1,
        )
        .map((event) => event.pieceId),
    );
    this.promotionHope = hope.state;
    this.events.push(...hope.events);
    if (result.capturedPieceId !== undefined) {
      const captured = this.roster.find(
        (piece) => piece.id === result.capturedPieceId,
      );
      if (captured !== undefined) {
        const credit = applyPosthumousClassCredit(
          this.roster,
          captured,
          this.events,
          result.ply - 1,
        );
        this.roster = credit.roster;
        this.events.push(...credit.events);
      }
      this.roster = this.roster.map((piece) => {
        if (piece.id !== result.capturedPieceId) return piece;
        const injured = applyCaptureInjury(piece);
        this.events.push({
          t: 'PSYCH_DELTA',
          ply: result.ply - 1,
          pieceId: piece.id,
          field: 'B_i',
          delta: injured.B_i - piece.B_i,
        });
        return injured;
      });
    }
    this.ply = result.ply;
    this.enemyRout ||= result.enemyRout;
    if (result.lastMove !== null) {
      this.lastMove = result.lastMove;
    }
    const afterFriendly = new Set(
      this.board.piecesOf(this.playerSide).map((piece) => piece.id),
    );
    for (const id of beforeFriendly) {
      if (!afterFriendly.has(id)) {
        this.lastFriendlyCapturePly = this.ply - 1;
        break;
      }
    }
    this.roster = syncRoster(this.board, this.roster, this.playerSide);
    const lostFriendly = [...beforeFriendly].find(
      (id) => !afterFriendly.has(id),
    );
    const enemySan = this.lastSan();
    if (result.enemyRout) {
      this.phase = 'game_over';
      this.speakMatchClose(enemySan);
      return;
    }
    if (this.board.isGameOver()) {
      this.phase = 'game_over';
      this.speakMatchClose(enemySan);
      return;
    }
    if (lostFriendly !== undefined) {
      this.dialogueCue = {
        eventKind: 'capture',
        pieceId: lostFriendly,
        san: enemySan,
        captureBeat: 'taken',
      };
      this.speakFallenMourning(lostFriendly, enemySan);
      return;
    }
    this.speakProjectedGrief(enemySan);
  }

  /**
   * A fallen soldier is mourned. Walking off is desertion, which already has
   * its own cue and must not be recast as mourning.
   */
  private speakFallenMourning(fallenId: string, san: string): void {
    const mournerId = this.speakerId();
    this.events.push({
      t: 'GRIEF_MOURNING',
      ply: Math.max(1, this.ply - 1),
      pieceId: mournerId,
      mournedId: fallenId,
      cause: 'captured',
      weekOrMatch: 0,
    });
    this.dialogueCue = {
      eventKind: 'mourning',
      pieceId: mournerId,
      san,
    };
  }

  private speakProjectedGrief(san: string): void {
    const grief = [...this.events]
      .reverse()
      .find(
        (event): event is Extract<MatchEvent, { t: 'GRIEF_MOURNING' }> =>
          event.t === 'GRIEF_MOURNING' &&
          event.cause === 'captured' &&
          event.ply >= this.ply - 2 &&
          this.roster.some((piece) => piece.id === event.pieceId),
      );
    if (grief === undefined) return;
    this.dialogueCue = {
      eventKind: 'mourning',
      pieceId: grief.pieceId,
      san,
    };
  }

  private lastSan(): string {
    for (let i = this.events.length - 1; i >= 0; i -= 1) {
      const event = this.events[i];
      if (event !== undefined && event.t === 'MOVE') return event.san;
    }
    return '—';
  }

  private speakerId(): string {
    return (
      this.roster.find((piece) => piece.role === 'King')?.id ??
      this.roster[0]?.id ??
      'w:K:e1'
    );
  }

  private speakMatchClose(san: string): void {
    const score = this.winScore();
    if (score >= 100) {
      this.dialogueCue = {
        eventKind: 'victory',
        pieceId: this.speakerId(),
        san,
      };
      return;
    }
    if (score <= 0) {
      this.dialogueCue = {
        eventKind: 'defeat',
        pieceId: this.speakerId(),
        san,
      };
    }
  }
}

export function squareKey(square: Square): string {
  return square;
}

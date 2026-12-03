import type { PlayerSummary, ProgressSnapshot, RefereeVerdict, ScoreEntry, ScoreSubmission } from '../../../shared/types';
import type { Database } from '../db/database';
import type { Logger } from '../logging/logger';
import { freshRun, judgeScore, judgeSnapshot, type Judgement } from './referee';
import { type Correlation, PlayerRepository, ScoreRepository } from './repositories';

/**
 * Runs the referee on each request, stores the run and its trace atomically,
 * and reports every broken rule to the log pipeline, where Chronoscope groups them into issues.
 */
export class RefereeService {
  readonly players: PlayerRepository;
  readonly scores: ScoreRepository;

  constructor(
    private readonly db: Database,
    private readonly logger: Logger,
    readonly now: () => Date = () => new Date(),
  ) {
    this.players = new PlayerRepository(db);
    this.scores = new ScoreRepository(db);
  }

  progress(playerId: string, snapshot: ProgressSnapshot, correlation: Correlation = {}): RefereeVerdict {
    const now = this.now();
    const prev = this.players.find(playerId);
    const judgement = judgeSnapshot(prev, playerId, snapshot, now);
    this.store(playerId, judgement, now, correlation);
    if (judgement.next.finishedAt && !prev?.finishedAt && judgement.verdict !== 'rejected') {
      this.logger.with(correlation).info('backend.progress', 'Player repaired the prototype (2046 ending)', {
        playerId,
        verified: judgement.next.verified,
      });
    }
    return this.answer(playerId, judgement);
  }

  score(playerId: string, submission: ScoreSubmission, correlation: Correlation = {}): RefereeVerdict {
    const now = this.now();
    const judgement = judgeScore(this.players.find(playerId), playerId, submission, now);
    let entry: ScoreEntry | undefined;
    this.db.transaction(() => {
      entry = this.scores.insert(playerId, submission, judgement.verdict, now);
      this.write(playerId, judgement, now, correlation);
    });
    this.report(playerId, judgement, correlation);
    return { ...this.answer(playerId, judgement), entry };
  }

  /** The run as the referee sees it; a player never seen starts in 2006. */
  summary(playerId: string): PlayerSummary {
    return this.players.summary(playerId) ?? toSummary(freshRun(playerId, this.now().toISOString(), false));
  }

  private store(playerId: string, judgement: Judgement, now: Date, correlation: Correlation) {
    this.db.transaction(() => this.write(playerId, judgement, now, correlation));
    this.report(playerId, judgement, correlation);
  }

  private write(playerId: string, judgement: Judgement, now: Date, correlation: Correlation) {
    this.players.save(judgement.next);
    this.players.addMoves(playerId, now.toISOString(), judgement.moves, correlation);
  }

  private report(playerId: string, judgement: Judgement, correlation: Correlation) {
    const log = this.logger.with(correlation);
    for (const move of judgement.moves) {
      for (const finding of move.findings) {
        const verb = finding.verdict === 'rejected' ? 'Refused' : 'Suspicious';
        log.warn('backend.anticheat', `${verb} move: ${finding.rule}`, {
          playerId,
          rule: finding.rule,
          verdict: finding.verdict,
          detail: finding.detail,
          move: move.kind,
          era: move.era,
          ...(move.subject ? { subject: move.subject } : {}),
        });
      }
    }
  }

  private answer(playerId: string, judgement: Judgement): RefereeVerdict {
    return { verdict: judgement.verdict, findings: judgement.findings, player: this.summary(playerId) };
  }
}

function toSummary(run: ReturnType<typeof freshRun>): PlayerSummary {
  return {
    playerId: run.playerId,
    currentEra: 'e2006',
    discovered: [],
    componentsEarned: [],
    aiEnabled: run.aiEnabled,
    finished: false,
    verified: run.verified,
    firstSeen: run.firstSeen,
    lastSeen: run.lastSeen,
    moves: 0,
    suspicious: 0,
    rejected: 0,
    trust: 'clean',
  };
}

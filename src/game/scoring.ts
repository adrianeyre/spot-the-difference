/** All scoring constants live here (PRD §5.4). */
export const SCORING = {
  findPoints: 100,
  missPenalty: 50,
  maxTimeBonus: 1000,
  /** Fraction of the maximum level score needed for 2 and 3 stars (S7). */
  twoStarFraction: 0.6,
  threeStarFraction: 0.85,
} as const;

export type Stars = 1 | 2 | 3;

/** Score shown during play: finds minus misses, floored at 0 (S5). */
export function runningScore(finds: number, misses: number): number {
  return Math.max(0, finds * SCORING.findPoints - misses * SCORING.missPenalty);
}

/** Time bonus = maxBonus × max(0, 1 − elapsed / parTime), rounded to whole points (S3). */
export function timeBonus(elapsedSeconds: number, parTimeSeconds: number): number {
  if (parTimeSeconds <= 0) return 0;
  return Math.round(SCORING.maxTimeBonus * Math.max(0, 1 - elapsedSeconds / parTimeSeconds));
}

/** Maximum possible level score = differences × 100 + 1000 (S6). */
export function maxLevelScore(differences: number): number {
  return differences * SCORING.findPoints + SCORING.maxTimeBonus;
}

export interface LevelResult {
  finds: number;
  misses: number;
  elapsedSeconds: number;
  timeBonus: number;
  findPoints: number;
  missPoints: number;
  score: number;
  maxScore: number;
  stars: Stars;
}

/** Level score = finds × 100 + time bonus − misses × 50, floored at 0 (S5). */
export function scoreLevel(input: {
  finds: number;
  misses: number;
  elapsedSeconds: number;
  parTimeSeconds: number;
  differences: number;
}): LevelResult {
  const bonus = timeBonus(input.elapsedSeconds, input.parTimeSeconds);
  const findPoints = input.finds * SCORING.findPoints;
  const missPoints = input.misses * SCORING.missPenalty;
  const score = Math.max(0, findPoints + bonus - missPoints);
  const maxScore = maxLevelScore(input.differences);
  return {
    finds: input.finds,
    misses: input.misses,
    elapsedSeconds: input.elapsedSeconds,
    timeBonus: bonus,
    findPoints,
    missPoints,
    score,
    maxScore,
    stars: starsFor(score, maxScore),
  };
}

/** 1 star for completion; 2 at ≥ 60% of max; 3 at ≥ 85% (S7). */
export function starsFor(score: number, maxScore: number): Stars {
  if (score >= maxScore * SCORING.threeStarFraction) return 3;
  if (score >= maxScore * SCORING.twoStarFraction) return 2;
  return 1;
}

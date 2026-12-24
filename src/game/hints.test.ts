import { describe, expect, it } from 'vitest';
import { emptySave, migrate } from '../persistence/schema';
import exported from '../../e2e/fixtures/exported/classic-001.json';
import type { Difference } from '../levels/types';
import { HINTS_TOTAL, hintsLeft, hintTarget, spendHint } from './hints';

describe('hints', () => {
  it('gives ten hints for the whole game and spends one at a time', () => {
    let save = emptySave(1);
    expect(HINTS_TOTAL).toBe(10);
    expect(hintsLeft(save)).toBe(10);
    save = spendHint(save);
    expect(hintsLeft(save)).toBe(9);
    for (let i = 0; i < 20; i++) save = spendHint(save);
    expect(hintsLeft(save)).toBe(0);
    expect(save.hintsUsed).toBe(10);
  });

  it('reveals a difference that has not been found yet', () => {
    const differences = exported.differences as unknown as Difference[];
    const [first, second] = differences;
    expect(hintTarget(differences, new Set())).toBe(first);
    expect(hintTarget(differences, new Set([first!.id]))).toBe(second);
    expect(hintTarget(differences, new Set(differences.map((d) => d.id)))).toBeNull();
  });

  it('keeps hints used in the save, clamped to the allowance', () => {
    expect(migrate({ schemaVersion: 1, hintsUsed: 3 }, 1).hintsUsed).toBe(3);
    expect(migrate({ schemaVersion: 1, hintsUsed: 99 }, 1).hintsUsed).toBe(10);
    expect(migrate({ schemaVersion: 1, hintsUsed: -2 }, 1).hintsUsed).toBe(0);
    expect(migrate({ schemaVersion: 1 }, 1).hintsUsed).toBe(0);
  });
});

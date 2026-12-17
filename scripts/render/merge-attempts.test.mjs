import { describe, expect, it } from 'vitest';
import { mergeRecords } from './merge-attempts.mjs';

const records = (attempts, levels) => ({
  attempts,
  snapshot: { generatorVersion: 2, levels },
});

describe('merging render shards (render.yml publish)', () => {
  const base = records(
    { 'classic-002': 3 },
    {
      'classic-001': '0:aa',
      'classic-002': '3:bb',
      'classic-101': '0:cc',
      'perspective-091': '15:dd',
    },
  );

  it("keeps what each shard recomposed, whatever order the shards' copies come in", () => {
    const shard1 = records(
      { 'classic-002': 3, 'classic-101': 8 },
      { ...base.snapshot.levels, 'classic-101': '8:c8' },
    );
    const shard2 = records(
      { 'classic-002': 3, 'perspective-091': 34 },
      { ...base.snapshot.levels, 'perspective-091': '34:d3' },
    );
    for (const shards of [
      [shard1, shard2],
      [shard2, shard1],
    ]) {
      const merged = mergeRecords(base, base, shards);
      expect(merged.attempts).toEqual({
        'classic-002': 3,
        'classic-101': 8,
        'perspective-091': 34,
      });
      expect(merged.snapshot.levels).toEqual({
        'classic-001': '0:aa',
        'classic-002': '3:bb',
        'classic-101': '8:c8',
        'perspective-091': '34:d3',
      });
    }
  });

  it('changes nothing when no shard recomposed anything', () => {
    expect(mergeRecords(base, base, [base, base])).toEqual(base);
  });
});

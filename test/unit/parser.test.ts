import { describe, expect, it } from 'vitest';
import { parseGitLog } from '../../src/git/parser';

describe('parseGitLog', () => {
  it('parses commit records with files and parents', () => {
    const raw =
      '\x1eaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\x1fabcd123\x1fbbbb cccc\x1fAlice\x1falice@example.com\x1f2026-01-01T10:00:00+00:00\x1ffeat: add x\x1fbody line\nM\tsrc/a.ts\nA\tREADME.md\n';

    const parsed = parseGitLog(raw);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].hash).toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    expect(parsed[0].parents).toEqual(['bbbb', 'cccc']);
    expect(parsed[0].files).toEqual([
      { status: 'M', path: 'src/a.ts' },
      { status: 'A', path: 'README.md' }
    ]);
  });
});

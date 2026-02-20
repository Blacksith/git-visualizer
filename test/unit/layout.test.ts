import { describe, expect, it } from 'vitest';
import { assignLanes } from '../../src/graph/layout';
import { CommitNode } from '../../src/git/types';

function c(hash: string, parents: string[]): CommitNode {
  return {
    hash,
    shortHash: hash.slice(0, 7),
    parents,
    authorName: 'x',
    authorEmail: 'x@y',
    dateIso: '2026-01-01T00:00:00Z',
    subject: hash,
    body: '',
    refs: [],
    files: []
  };
}

describe('assignLanes', () => {
  it('assigns stable lanes and creates merge edges', () => {
    const commits = [
      c('A', ['B', 'C']),
      c('B', ['D']),
      c('C', ['D']),
      c('D', [])
    ];

    const out = assignLanes(commits);
    const a = out.nodes.find((n) => n.hash === 'A');
    const mergeEdge = out.edges.find((e) => e.from === 'A' && e.to === 'C');

    expect(a?.lane).toBeTypeOf('number');
    expect(mergeEdge).toBeTruthy();
    expect(out.edges).toHaveLength(4);
  });
});

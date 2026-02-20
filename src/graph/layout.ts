import { CommitNode, GraphEdge } from '../git/types';

function firstFreeLane(active: Array<string | null>): number {
  const idx = active.findIndex((item) => item === null);
  if (idx >= 0) {
    return idx;
  }
  active.push(null);
  return active.length - 1;
}

export function assignLanes(commits: CommitNode[]): {
  nodes: CommitNode[];
  edges: GraphEdge[];
} {
  const active: Array<string | null> = [];
  const laneByHash = new Map<string, number>();

  for (const commit of commits) {
    let lane = active.indexOf(commit.hash);
    if (lane < 0) {
      lane = firstFreeLane(active);
    }

    commit.lane = lane;
    laneByHash.set(commit.hash, lane);

    active[lane] = null;

    if (commit.parents.length > 0) {
      active[lane] = commit.parents[0];
      for (const parent of commit.parents.slice(1)) {
        const existing = active.indexOf(parent);
        const parentLane = existing >= 0 ? existing : firstFreeLane(active);
        active[parentLane] = parent;
      }
    }

    while (active.length > 0 && active[active.length - 1] === null) {
      active.pop();
    }
  }

  const edges: GraphEdge[] = [];
  for (const commit of commits) {
    const fromLane = commit.lane ?? 0;
    for (const parent of commit.parents) {
      edges.push({
        from: commit.hash,
        to: parent,
        fromLane,
        toLane: laneByHash.get(parent) ?? fromLane
      });
    }
  }

  return { nodes: commits, edges };
}

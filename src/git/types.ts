export interface CommitFile {
  path: string;
  status: string;
}

export interface CommitNode {
  hash: string;
  shortHash: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  dateIso: string;
  subject: string;
  body: string;
  refs: string[];
  files: CommitFile[];
  lane?: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  fromLane: number;
  toLane: number;
}

export interface BranchRef {
  name: string;
  headHash: string;
}

export interface CommitsPage {
  nodes: CommitNode[];
  edges: GraphEdge[];
  nextCursor: string | null;
  total: number;
}

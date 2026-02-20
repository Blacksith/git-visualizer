import path from 'node:path';
import { GitVizConfig } from '../config';
import { assignLanes } from '../graph/layout';
import { parseGitLog } from './parser';
import { runGit } from './runner';
import { BranchRef, CommitNode, CommitsPage } from './types';

interface CachedGraph {
  commits: CommitNode[];
  edges: ReturnType<typeof assignLanes>['edges'];
  indexByHash: Map<string, number>;
}

export class GitService {
  private cache = new Map<string, CachedGraph>();

  constructor(
    private readonly repoPath: string,
    private readonly config: GitVizConfig
  ) {}

  async getMeta() {
    const [head, root, defaultBranch] = await Promise.all([
      runGit(this.repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']),
      runGit(this.repoPath, ['rev-parse', '--show-toplevel']),
      this.getDefaultBranch()
    ]);

    return {
      repoPath: path.resolve(this.repoPath),
      rootPath: root.trim(),
      head: head.trim(),
      defaultBranch
    };
  }

  async getBranches(): Promise<BranchRef[]> {
    const out = await runGit(this.repoPath, [
      'for-each-ref',
      '--format=%(refname:short)|%(objectname)',
      'refs/heads'
    ]);

    return out
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, headHash] = line.split('|');
        return { name, headHash };
      })
      .filter((branch) => !this.shouldIgnoreRef(branch.name));
  }

  async getCommitsPage(params: {
    branch?: string;
    since?: string;
    cursor?: string;
    limit: number;
    maxCommits?: number;
  }): Promise<CommitsPage> {
    const graph = await this.getOrBuildGraph(params.branch, params.since, params.maxCommits);

    let start = 0;
    if (params.cursor) {
      const idx = graph.indexByHash.get(params.cursor);
      start = idx !== undefined ? idx + 1 : 0;
    }

    const end = Math.min(start + params.limit, graph.commits.length);
    const nodes = graph.commits.slice(start, end);
    const selectedHashes = new Set(nodes.map((node) => node.hash));
    const edges = graph.edges.filter(
      (edge) => selectedHashes.has(edge.from) || selectedHashes.has(edge.to)
    );

    return {
      nodes,
      edges,
      nextCursor: end < graph.commits.length ? graph.commits[end - 1]?.hash ?? null : null,
      total: graph.commits.length
    };
  }

  async getCommit(hash: string): Promise<CommitNode | null> {
    const graph = await this.getOrBuildGraph(undefined, undefined, undefined);
    const cached = graph.commits.find((commit) => commit.hash.startsWith(hash));
    if (cached) {
      return cached;
    }

    const raw = await runGit(this.repoPath, [
      'show',
      '--date=iso-strict',
      '--pretty=format:%x1e%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%ad%x1f%s%x1f%b',
      '--name-status',
      '--no-color',
      hash
    ]);

    const parsed = parseGitLog(raw);
    return parsed[0] ?? null;
  }

  async getCommitDiffSummary(hash: string): Promise<string> {
    const out = await runGit(this.repoPath, [
      'show',
      '--shortstat',
      '--format=',
      '--no-color',
      hash
    ]);

    const summary = out
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0);

    return summary ?? 'No textual diff summary available';
  }

  async getDiff(hash: string): Promise<{ text: string; truncated: boolean }> {
    const out = await runGit(this.repoPath, [
      'show',
      '--format=',
      '--patch',
      '--find-renames',
      '--no-color',
      hash
    ]);

    const lines = out.split('\n');
    const maxLines = 2000;
    const maxBytes = this.config.diffMaxBytes;

    let bytes = 0;
    const kept: string[] = [];
    for (const line of lines) {
      const nextBytes = Buffer.byteLength(line + '\n', 'utf-8');
      if (kept.length >= maxLines || bytes + nextBytes > maxBytes) {
        return {
          text: `${kept.join('\n')}\n\n... diff truncated ...`,
          truncated: true
        };
      }
      kept.push(line);
      bytes += nextBytes;
    }

    return { text: out, truncated: false };
  }

  async searchCommits(params: {
    query: string;
    branch?: string;
    since?: string;
    maxCommits?: number;
    limit: number;
  }): Promise<CommitNode[]> {
    const q = params.query.trim().toLowerCase();
    if (!q) {
      return [];
    }

    const graph = await this.getOrBuildGraph(params.branch, params.since, params.maxCommits);
    const results: CommitNode[] = [];
    const capped = Math.max(1, Math.min(200, params.limit));

    for (const commit of graph.commits) {
      const hit = [
        commit.hash,
        commit.shortHash,
        commit.subject,
        commit.body,
        commit.authorName,
        commit.authorEmail
      ].some((value) => value.toLowerCase().includes(q));

      if (hit) {
        results.push(commit);
      }

      if (results.length >= capped) {
        break;
      }
    }

    return results;
  }

  private cacheKey(branch?: string, since?: string, maxCommits?: number): string {
    return `${branch ?? 'HEAD'}|${since ?? 'none'}|${maxCommits ?? this.config.maxCommitsDefault}`;
  }

  private async getOrBuildGraph(
    branch?: string,
    since?: string,
    maxCommits?: number
  ): Promise<CachedGraph> {
    const key = this.cacheKey(branch, since, maxCommits);
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const effectiveMax = maxCommits ?? this.config.maxCommitsDefault;
    const range = branch ?? 'HEAD';

    const args = [
      'log',
      '--topo-order',
      '--date=iso-strict',
      '--pretty=format:%x1e%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%ad%x1f%s%x1f%b',
      '--name-status',
      '--no-color',
      `--max-count=${effectiveMax}`
    ];

    if (since) {
      args.push(`--since=${since}`);
    }

    args.push(range);

    const raw = await runGit(this.repoPath, args, 60000);
    const commits = parseGitLog(raw);

    const refsRaw = await runGit(this.repoPath, [
      'for-each-ref',
      '--format=%(objectname)|%(refname:short)',
      'refs/heads',
      'refs/tags'
    ]);

    const refsByHash = new Map<string, string[]>();
    for (const row of refsRaw.split('\n').map((line) => line.trim()).filter(Boolean)) {
      const [hash, ref] = row.split('|');
      if (!ref || this.shouldIgnoreRef(ref)) {
        continue;
      }
      const list = refsByHash.get(hash) ?? [];
      list.push(ref);
      refsByHash.set(hash, list);
    }

    for (const commit of commits) {
      commit.refs = refsByHash.get(commit.hash) ?? [];
    }

    const laidOut = assignLanes(commits);
    const indexByHash = new Map<string, number>();
    laidOut.nodes.forEach((node, idx) => indexByHash.set(node.hash, idx));

    const graph: CachedGraph = {
      commits: laidOut.nodes,
      edges: laidOut.edges,
      indexByHash
    };

    this.cache.set(key, graph);
    return graph;
  }

  private async getDefaultBranch(): Promise<string> {
    const remoteHead = await runGit(this.repoPath, [
      'symbolic-ref',
      '--short',
      'refs/remotes/origin/HEAD'
    ]).catch(() => '');

    const cleanedRemote = remoteHead.trim().replace(/^origin\//, '');
    if (cleanedRemote) {
      return cleanedRemote;
    }

    const localHead = await runGit(this.repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(
      () => ''
    );
    const cleanedLocal = localHead.trim();
    if (cleanedLocal && cleanedLocal !== 'HEAD') {
      return cleanedLocal;
    }

    const branches = await this.getBranches().catch(() => []);
    return branches[0]?.name ?? 'HEAD';
  }

  private shouldIgnoreRef(ref: string): boolean {
    return this.config.ignoreRefs.some((pattern) => this.matchesGlob(ref, pattern));
  }

  private matchesGlob(value: string, pattern: string): boolean {
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const regex = new RegExp(`^${escaped}$`);
    return regex.test(value);
  }
}

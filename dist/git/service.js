"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GitService = void 0;
const node_path_1 = __importDefault(require("node:path"));
const layout_1 = require("../graph/layout");
const parser_1 = require("./parser");
const runner_1 = require("./runner");
class GitService {
    constructor(repoPath, config) {
        this.repoPath = repoPath;
        this.config = config;
        this.cache = new Map();
    }
    async getMeta() {
        const [head, root, defaultBranch] = await Promise.all([
            (0, runner_1.runGit)(this.repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']),
            (0, runner_1.runGit)(this.repoPath, ['rev-parse', '--show-toplevel']),
            this.getDefaultBranch()
        ]);
        return {
            repoPath: node_path_1.default.resolve(this.repoPath),
            rootPath: root.trim(),
            head: head.trim(),
            defaultBranch
        };
    }
    async getBranches() {
        const out = await (0, runner_1.runGit)(this.repoPath, [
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
    async getCommitsPage(params) {
        const graph = await this.getOrBuildGraph(params.branch, params.since, params.maxCommits);
        let start = 0;
        if (params.cursor) {
            const idx = graph.indexByHash.get(params.cursor);
            start = idx !== undefined ? idx + 1 : 0;
        }
        const end = Math.min(start + params.limit, graph.commits.length);
        const nodes = graph.commits.slice(start, end);
        const selectedHashes = new Set(nodes.map((node) => node.hash));
        const edges = graph.edges.filter((edge) => selectedHashes.has(edge.from) || selectedHashes.has(edge.to));
        return {
            nodes,
            edges,
            nextCursor: end < graph.commits.length ? graph.commits[end - 1]?.hash ?? null : null,
            total: graph.commits.length
        };
    }
    async getCommit(hash) {
        const graph = await this.getOrBuildGraph(undefined, undefined, undefined);
        const cached = graph.commits.find((commit) => commit.hash.startsWith(hash));
        if (cached) {
            return cached;
        }
        const raw = await (0, runner_1.runGit)(this.repoPath, [
            'show',
            '--date=iso-strict',
            '--pretty=format:%x1e%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%ad%x1f%s%x1f%b',
            '--name-status',
            '--no-color',
            hash
        ]);
        const parsed = (0, parser_1.parseGitLog)(raw);
        return parsed[0] ?? null;
    }
    async getCommitDiffSummary(hash) {
        const out = await (0, runner_1.runGit)(this.repoPath, [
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
    async getDiff(hash) {
        const out = await (0, runner_1.runGit)(this.repoPath, [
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
        const kept = [];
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
    async searchCommits(params) {
        const q = params.query.trim().toLowerCase();
        if (!q) {
            return [];
        }
        const graph = await this.getOrBuildGraph(params.branch, params.since, params.maxCommits);
        const results = [];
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
    cacheKey(branch, since, maxCommits) {
        return `${branch ?? 'HEAD'}|${since ?? 'none'}|${maxCommits ?? this.config.maxCommitsDefault}`;
    }
    async getOrBuildGraph(branch, since, maxCommits) {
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
        const raw = await (0, runner_1.runGit)(this.repoPath, args, 60000);
        const commits = (0, parser_1.parseGitLog)(raw);
        const refsRaw = await (0, runner_1.runGit)(this.repoPath, [
            'for-each-ref',
            '--format=%(objectname)|%(refname:short)',
            'refs/heads',
            'refs/tags'
        ]);
        const refsByHash = new Map();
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
        const laidOut = (0, layout_1.assignLanes)(commits);
        const indexByHash = new Map();
        laidOut.nodes.forEach((node, idx) => indexByHash.set(node.hash, idx));
        const graph = {
            commits: laidOut.nodes,
            edges: laidOut.edges,
            indexByHash
        };
        this.cache.set(key, graph);
        return graph;
    }
    async getDefaultBranch() {
        const remoteHead = await (0, runner_1.runGit)(this.repoPath, [
            'symbolic-ref',
            '--short',
            'refs/remotes/origin/HEAD'
        ]).catch(() => '');
        const cleanedRemote = remoteHead.trim().replace(/^origin\//, '');
        if (cleanedRemote) {
            return cleanedRemote;
        }
        const localHead = await (0, runner_1.runGit)(this.repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => '');
        const cleanedLocal = localHead.trim();
        if (cleanedLocal && cleanedLocal !== 'HEAD') {
            return cleanedLocal;
        }
        const branches = await this.getBranches().catch(() => []);
        return branches[0]?.name ?? 'HEAD';
    }
    shouldIgnoreRef(ref) {
        return this.config.ignoreRefs.some((pattern) => this.matchesGlob(ref, pattern));
    }
    matchesGlob(value, pattern) {
        const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
        const regex = new RegExp(`^${escaped}$`);
        return regex.test(value);
    }
}
exports.GitService = GitService;

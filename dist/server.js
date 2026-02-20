"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const node_path_1 = __importDefault(require("node:path"));
const service_1 = require("./git/service");
function createApp(options) {
    const app = (0, express_1.default)();
    const git = new service_1.GitService(options.repoPath, options.config);
    app.get('/api/meta', async (_req, res) => {
        try {
            const meta = await git.getMeta();
            res.json({
                ...meta,
                defaultBranch: options.defaultBranch ?? meta.defaultBranch,
                since: options.since ?? null,
                maxCommits: options.maxCommits ?? options.config.maxCommitsDefault
            });
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
    app.get('/api/branches', async (_req, res) => {
        try {
            res.json({ branches: await git.getBranches() });
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
    app.get('/api/commits', async (req, res) => {
        try {
            const fallbackBranch = options.defaultBranch ?? (await git.getMeta()).defaultBranch ?? 'HEAD';
            const limit = Number(req.query.limit ?? 500);
            const page = await git.getCommitsPage({
                branch: String(req.query.branch ?? fallbackBranch),
                since: req.query.since ? String(req.query.since) : options.since,
                cursor: req.query.cursor ? String(req.query.cursor) : undefined,
                limit: Number.isFinite(limit) ? Math.max(1, Math.min(1000, limit)) : 500,
                maxCommits: req.query.maxCommits
                    ? Number(req.query.maxCommits)
                    : options.maxCommits
            });
            res.json(page);
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
    app.get('/api/commit/:hash', async (req, res) => {
        try {
            const [commit, diffSummary] = await Promise.all([
                git.getCommit(req.params.hash),
                git.getCommitDiffSummary(req.params.hash)
            ]);
            if (!commit) {
                res.status(404).json({ error: 'commit not found' });
                return;
            }
            res.json({ commit, diffSummary });
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
    app.get('/api/search', async (req, res) => {
        try {
            const fallbackBranch = options.defaultBranch ?? (await git.getMeta()).defaultBranch ?? 'HEAD';
            const q = String(req.query.q ?? '').trim();
            const limit = Number(req.query.limit ?? 30);
            if (!q) {
                res.json({ results: [] });
                return;
            }
            const results = await git.searchCommits({
                query: q,
                branch: String(req.query.branch ?? fallbackBranch),
                since: req.query.since ? String(req.query.since) : options.since,
                maxCommits: req.query.maxCommits ? Number(req.query.maxCommits) : options.maxCommits,
                limit: Number.isFinite(limit) ? limit : 30
            });
            res.json({ results });
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
    app.get('/api/diff/:hash', async (req, res) => {
        try {
            const diff = await git.getDiff(req.params.hash);
            res.json(diff);
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
    const publicDir = node_path_1.default.join(__dirname, 'ui');
    app.use(express_1.default.static(publicDir));
    app.get('*', (_req, res) => {
        res.sendFile(node_path_1.default.join(publicDir, 'index.html'));
    });
    return app;
}

import express from 'express';
import path from 'node:path';
import { GitVizConfig } from './config';
import { GitService } from './git/service';

interface ServerOptions {
  repoPath: string;
  config: GitVizConfig;
  defaultBranch?: string;
  since?: string;
  maxCommits?: number;
}

export function createApp(options: ServerOptions) {
  const app = express();
  const git = new GitService(options.repoPath, options.config);

  app.get('/api/meta', async (_req, res) => {
    try {
      const meta = await git.getMeta();
      res.json({
        ...meta,
        defaultBranch: options.defaultBranch ?? meta.defaultBranch,
        since: options.since ?? null,
        maxCommits: options.maxCommits ?? options.config.maxCommitsDefault
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.get('/api/branches', async (_req, res) => {
    try {
      res.json({ branches: await git.getBranches() });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.get('/api/commits', async (req, res) => {
    try {
      const fallbackBranch =
        options.defaultBranch ?? (await git.getMeta()).defaultBranch ?? 'HEAD';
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
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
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
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.get('/api/search', async (req, res) => {
    try {
      const fallbackBranch =
        options.defaultBranch ?? (await git.getMeta()).defaultBranch ?? 'HEAD';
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
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.get('/api/diff/:hash', async (req, res) => {
    try {
      const diff = await git.getDiff(req.params.hash);
      res.json(diff);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  const publicDir = path.join(__dirname, 'ui');
  app.use(express.static(publicDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  return app;
}

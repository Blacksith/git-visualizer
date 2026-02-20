#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { DEFAULT_CONFIG, loadConfig } from './config';
import { ensureGitAvailable, ensureGitRepo, GitError } from './git/runner';
import { createApp } from './server';

interface CliOptions {
  repo: string;
  port?: number;
  since?: string;
  maxCommits?: number;
  branch?: string;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { repo: '.' };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const next = argv[i + 1];

    if (token === '--repo' && next) {
      options.repo = next;
      i += 1;
    } else if (token === '--port' && next) {
      options.port = Number(next);
      i += 1;
    } else if (token === '--since' && next) {
      options.since = next;
      i += 1;
    } else if (token === '--max-commits' && next) {
      options.maxCommits = Number(next);
      i += 1;
    } else if (token === '--branch' && next) {
      options.branch = next;
      i += 1;
    }
  }

  return options;
}

function openBrowser(url: string): void {
  const platform = process.platform;
  if (platform === 'darwin') {
    spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    return;
  }

  if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
    return;
  }

  spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const repoPath = path.resolve(args.repo);
  const fileConfig = loadConfig(repoPath);
  const config = {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    ...(args.port ? { serverPort: args.port } : {})
  };

  try {
    await ensureGitAvailable(repoPath);
    await ensureGitRepo(repoPath);
  } catch (error) {
    const err = error as GitError;
    console.error(err.message);
    process.exit(err.code);
  }

  const app = createApp({
    repoPath,
    config,
    defaultBranch: args.branch,
    since: args.since,
    maxCommits: args.maxCommits
  });

  const server = app.listen(config.serverPort, () => {
    const url = `http://localhost:${config.serverPort}`;
    console.log(`gitviz running at ${url}`);
    openBrowser(url);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    console.error(err.message);
    process.exit(1);
  });
}

main();

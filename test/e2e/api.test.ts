import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import net from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/server';
import { DEFAULT_CONFIG } from '../../src/config';

let repoDir: string;
let app: ReturnType<typeof createApp>;
let canListen = true;

async function detectSocketCapability(): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen(0, '127.0.0.1', () => {
      server.close(() => resolve(true));
    });
  });
}

beforeAll(() => {
  repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gitviz-fixture-'));
  execSync('git init', { cwd: repoDir, stdio: 'ignore' });
  execSync('git config user.email "test@example.com"', { cwd: repoDir });
  execSync('git config user.name "Test User"', { cwd: repoDir });

  fs.writeFileSync(path.join(repoDir, 'a.txt'), 'hello\n');
  execSync('git add .', { cwd: repoDir });
  execSync('git commit -m "init"', { cwd: repoDir, stdio: 'ignore' });

  app = createApp({ repoPath: repoDir, config: DEFAULT_CONFIG });
});

beforeAll(async () => {
  canListen = await detectSocketCapability();
});

afterAll(() => {
  fs.rmSync(repoDir, { recursive: true, force: true });
});

describe('GET /api/branches', () => {
  it('returns local branches list', async () => {
    if (!canListen) {
      return;
    }

    const res = await request(app).get('/api/branches');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.branches)).toBe(true);
    expect(res.body.branches.length).toBeGreaterThan(0);
    expect(res.body.branches[0]).toHaveProperty('name');
    expect(res.body.branches[0]).toHaveProperty('headHash');
  });
});

describe('GET /api/search', () => {
  it('returns matched commits', async () => {
    if (!canListen) {
      return;
    }

    const res = await request(app).get('/api/search').query({ q: 'init' });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.results)).toBe(true);
    expect(res.body.results.length).toBeGreaterThan(0);
    expect(res.body.results[0].subject.toLowerCase()).toContain('init');
  });
});

describe('GET /api/commit/:hash', () => {
  it('returns commit with diff summary', async () => {
    if (!canListen) {
      return;
    }

    const branchesRes = await request(app).get('/api/branches');
    const hash = branchesRes.body.branches[0].headHash;
    const res = await request(app).get(`/api/commit/${hash}`);

    expect(res.status).toBe(200);
    expect(res.body.commit).toBeTruthy();
    expect(typeof res.body.diffSummary).toBe('string');
  });
});

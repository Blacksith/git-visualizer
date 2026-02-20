import { spawn } from 'node:child_process';

export class GitError extends Error {
  code: number;

  constructor(message: string, code = 1) {
    super(message);
    this.code = code;
  }
}

export async function runGit(
  repoPath: string,
  args: string[],
  timeoutMs = 15000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('git', ['-C', repoPath, ...args], {
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new GitError(`git timeout: ${args.join(' ')}`));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', () => {
      clearTimeout(timer);
      reject(new GitError('git executable is missing or not accessible', 2));
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new GitError(stderr.trim() || `git exited with code ${code}`));
        return;
      }
      resolve(stdout);
    });
  });
}

export async function ensureGitAvailable(repoPath: string): Promise<void> {
  try {
    await runGit(repoPath, ['--version']);
  } catch {
    throw new GitError('git is missing or incompatible', 2);
  }
}

export async function ensureGitRepo(repoPath: string): Promise<void> {
  const out = await runGit(repoPath, ['rev-parse', '--is-inside-work-tree']).catch(
    () => null
  );
  if (out?.trim() !== 'true') {
    throw new GitError('provided path is not a git repository', 1);
  }
}

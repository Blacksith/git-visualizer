"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GitError = void 0;
exports.runGit = runGit;
exports.ensureGitAvailable = ensureGitAvailable;
exports.ensureGitRepo = ensureGitRepo;
const node_child_process_1 = require("node:child_process");
class GitError extends Error {
    constructor(message, code = 1) {
        super(message);
        this.code = code;
    }
}
exports.GitError = GitError;
async function runGit(repoPath, args, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        const child = (0, node_child_process_1.spawn)('git', ['-C', repoPath, ...args], {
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
async function ensureGitAvailable(repoPath) {
    try {
        await runGit(repoPath, ['--version']);
    }
    catch {
        throw new GitError('git is missing or incompatible', 2);
    }
}
async function ensureGitRepo(repoPath) {
    const out = await runGit(repoPath, ['rev-parse', '--is-inside-work-tree']).catch(() => null);
    if (out?.trim() !== 'true') {
        throw new GitError('provided path is not a git repository', 1);
    }
}

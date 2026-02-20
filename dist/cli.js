#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_child_process_1 = require("node:child_process");
const node_path_1 = __importDefault(require("node:path"));
const config_1 = require("./config");
const runner_1 = require("./git/runner");
const server_1 = require("./server");
function parseArgs(argv) {
    const options = { repo: '.' };
    for (let i = 0; i < argv.length; i += 1) {
        const token = argv[i];
        const next = argv[i + 1];
        if (token === '--repo' && next) {
            options.repo = next;
            i += 1;
        }
        else if (token === '--port' && next) {
            options.port = Number(next);
            i += 1;
        }
        else if (token === '--since' && next) {
            options.since = next;
            i += 1;
        }
        else if (token === '--max-commits' && next) {
            options.maxCommits = Number(next);
            i += 1;
        }
        else if (token === '--branch' && next) {
            options.branch = next;
            i += 1;
        }
    }
    return options;
}
function openBrowser(url) {
    const platform = process.platform;
    if (platform === 'darwin') {
        (0, node_child_process_1.spawn)('open', [url], { stdio: 'ignore', detached: true }).unref();
        return;
    }
    if (platform === 'win32') {
        (0, node_child_process_1.spawn)('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
        return;
    }
    (0, node_child_process_1.spawn)('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
}
async function main() {
    const args = parseArgs(process.argv.slice(2));
    const repoPath = node_path_1.default.resolve(args.repo);
    const fileConfig = (0, config_1.loadConfig)(repoPath);
    const config = {
        ...config_1.DEFAULT_CONFIG,
        ...fileConfig,
        ...(args.port ? { serverPort: args.port } : {})
    };
    try {
        await (0, runner_1.ensureGitAvailable)(repoPath);
        await (0, runner_1.ensureGitRepo)(repoPath);
    }
    catch (error) {
        const err = error;
        console.error(err.message);
        process.exit(err.code);
    }
    const app = (0, server_1.createApp)({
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
    server.on('error', (err) => {
        console.error(err.message);
        process.exit(1);
    });
}
main();

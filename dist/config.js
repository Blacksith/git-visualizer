"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CONFIG = void 0;
exports.loadConfig = loadConfig;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.DEFAULT_CONFIG = {
    ignoreRefs: ['origin/*'],
    maxCommitsDefault: 10000,
    diffMaxBytes: 200000,
    serverPort: 3030
};
function loadConfig(repoPath) {
    const cfgPath = node_path_1.default.join(repoPath, 'gitviz.config.json');
    if (!node_fs_1.default.existsSync(cfgPath)) {
        return exports.DEFAULT_CONFIG;
    }
    try {
        const raw = node_fs_1.default.readFileSync(cfgPath, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
            ignoreRefs: parsed.ignoreRefs ?? exports.DEFAULT_CONFIG.ignoreRefs,
            maxCommitsDefault: parsed.maxCommitsDefault ?? exports.DEFAULT_CONFIG.maxCommitsDefault,
            diffMaxBytes: parsed.diffMaxBytes ?? exports.DEFAULT_CONFIG.diffMaxBytes,
            serverPort: parsed.serverPort ?? exports.DEFAULT_CONFIG.serverPort
        };
    }
    catch {
        return exports.DEFAULT_CONFIG;
    }
}

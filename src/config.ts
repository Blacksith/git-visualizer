import fs from 'node:fs';
import path from 'node:path';

export interface GitVizConfig {
  ignoreRefs: string[];
  maxCommitsDefault: number;
  diffMaxBytes: number;
  serverPort: number;
}

export const DEFAULT_CONFIG: GitVizConfig = {
  ignoreRefs: ['origin/*'],
  maxCommitsDefault: 10000,
  diffMaxBytes: 200000,
  serverPort: 3030
};

export function loadConfig(repoPath: string): GitVizConfig {
  const cfgPath = path.join(repoPath, 'gitviz.config.json');
  if (!fs.existsSync(cfgPath)) {
    return DEFAULT_CONFIG;
  }

  try {
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<GitVizConfig>;
    return {
      ignoreRefs: parsed.ignoreRefs ?? DEFAULT_CONFIG.ignoreRefs,
      maxCommitsDefault: parsed.maxCommitsDefault ?? DEFAULT_CONFIG.maxCommitsDefault,
      diffMaxBytes: parsed.diffMaxBytes ?? DEFAULT_CONFIG.diffMaxBytes,
      serverPort: parsed.serverPort ?? DEFAULT_CONFIG.serverPort
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

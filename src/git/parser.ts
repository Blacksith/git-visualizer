import { CommitNode, CommitFile } from './types';

const RECORD_SEP = '\x1e';
const FIELD_SEP = '\x1f';

export function parseGitLog(raw: string): CommitNode[] {
  return raw
    .split(RECORD_SEP)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map<CommitNode | null>((entry) => {
      const lines = entry.split('\n');
      const [header, ...fileLines] = lines;
      const fields = header.split(FIELD_SEP);
      if (fields.length < 8 || !fields[0]) {
        return null;
      }

      const [hash, shortHash, parentsRaw, authorName, authorEmail, dateIso, subject, body] =
        fields;

      const files: CommitFile[] = fileLines
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [status, ...pathParts] = line.split('\t');
          return {
            status,
            path: pathParts.join(' -> ')
          };
        });

      return {
        hash,
        shortHash,
        parents: parentsRaw ? parentsRaw.split(' ').filter(Boolean) : [],
        authorName,
        authorEmail,
        dateIso,
        subject,
        body,
        refs: [] as string[],
        files
      };
    })
    .filter((entry): entry is CommitNode => entry !== null);
}

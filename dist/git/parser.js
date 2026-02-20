"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseGitLog = parseGitLog;
const RECORD_SEP = '\x1e';
const FIELD_SEP = '\x1f';
function parseGitLog(raw) {
    return raw
        .split(RECORD_SEP)
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => {
        const lines = entry.split('\n');
        const [header, ...fileLines] = lines;
        const fields = header.split(FIELD_SEP);
        if (fields.length < 8 || !fields[0]) {
            return null;
        }
        const [hash, shortHash, parentsRaw, authorName, authorEmail, dateIso, subject, body] = fields;
        const files = fileLines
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
            refs: [],
            files
        };
    })
        .filter((entry) => entry !== null);
}

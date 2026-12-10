import { mkdirSync, writeFileSync } from 'node:fs';
import { AGRONOMY_KNOWLEDGE } from '../src/data/agronomyKnowledge';
const directory = new URL('../ml/advisory/', import.meta.url);
mkdirSync(directory, { recursive: true });
const records = AGRONOMY_KNOWLEDGE.map(record => ({ ...record, updatedAt: '2026-10-04', origin: 'source_adapted_summary', expertFieldValidated: false }));
writeFileSync(new URL('corpus.jsonl', directory), records.map(record => JSON.stringify(record)).join('\n') + '\n', 'utf8');
console.log(`Exported ${records.length} source-grounded knowledge records; no fabricated field outcomes.`);

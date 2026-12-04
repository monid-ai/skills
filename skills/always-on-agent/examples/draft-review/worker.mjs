import { DatabaseSync } from 'node:sqlite';
import { createPusharyServer } from '@pushary/server';
import { initialize, reconcile, requestReview } from './review.mjs';

const [command, dbPath, owner, draftId] = process.argv.slice(2);
if (!['request', 'reconcile'].includes(command) || !dbPath || !owner || !draftId || !process.env.PUSHARY_API_KEY) {
  throw new Error('Set PUSHARY_API_KEY, then run worker.mjs request|reconcile DATABASE OWNER DRAFT_ID');
}
const db = new DatabaseSync(dbPath);
try {
  initialize(db);
  const client = createPusharyServer({ apiKey: process.env.PUSHARY_API_KEY, baseUrl: process.env.PUSHARY_BASE_URL });
  const run = command === 'request' ? requestReview : reconcile;
  console.log(await run(db, client.decisions, owner, draftId));
} finally {
  db.close();
}

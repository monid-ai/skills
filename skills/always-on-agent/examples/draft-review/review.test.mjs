import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { initialize } from './review.mjs';

const exec = promisify(execFile);
const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));

test('a later worker queues exactly the draft its owner approved', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'monid-draft-review-'));
  const dbPath = join(dir, 'reviews.sqlite');
  const db = new DatabaseSync(dbPath);
  initialize(db);
  const byKey = new Map();
  const byId = new Map();
  let interruptFirstCreate = true;
  let editDuringLookup = false;
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.method === 'POST' && req.url === '/decisions') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const input = JSON.parse(body);
      if (!byKey.has(input.idempotencyKey)) {
        const decision = { ...input, decisionId: `d${byKey.size}`, status: 'pending', value: null };
        byKey.set(input.idempotencyKey, decision);
        byId.set(decision.decisionId, decision);
      }
      if (interruptFirstCreate) {
        interruptFirstCreate = false;
        return res.writeHead(503).end(JSON.stringify({ error: 'Lost create reply' }));
      }
      return res.end(JSON.stringify(byKey.get(input.idempotencyKey)));
    }
    const decision = byId.get(req.url.split('/').at(-1));
    if (req.method === 'GET' && decision) {
      if (editDuringLookup) {
        db.prepare("UPDATE drafts SET body = 'New text', revision = 2 WHERE id = 'mid-edit'").run();
        editDuringLookup = false;
      }
      return res.end(JSON.stringify(decision));
    }
    res.writeHead(404).end('{}');
  });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
    await rm(dir, { recursive: true, force: true });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const env = { PUSHARY_API_KEY: 'pk_test.example', PUSHARY_BASE_URL: `http://127.0.0.1:${server.address().port}` };
  const run = async (command, id, owner = 'person-a') => {
    const result = await exec(process.execPath, [worker, command, dbPath, owner, id], { env, timeout: 10000 });
    return result.stdout.trim();
  };
  for (const scenario of ['yes', 'no', 'expired', 'changed', 'mid-edit', 'wrong-owner']) {
    db.prepare('INSERT INTO drafts VALUES (?, ?, ?, ?, ?, ?)').run('person-a', scenario, 'editor@example.test', 'Proof', 'Ready to review.', 1);
    if (scenario === 'yes') await assert.rejects(run('request', scenario), /Lost create reply/);
    const [first, retry] = await Promise.all([run('request', scenario), run('request', scenario)]);
    assert.equal(first, retry);
    const decision = byId.get(first);
    assert.equal(decision.externalId, 'person-a');
    assert.match(decision.question, /editor@example\.test[\s\S]+Ready to review\./);
    assert.equal(await run('reconcile', scenario), 'pending');
    decision.value = scenario === 'no' ? 'no' : 'yes';
    decision.status = scenario === 'expired' ? 'expired' : 'answered';
    if (scenario === 'changed') {
      db.prepare('UPDATE drafts SET body = ?, revision = 2 WHERE id = ?').run('A different draft.', scenario);
      assert.equal(await run('reconcile', scenario), 'needs-review');
    } else if (scenario === 'mid-edit') {
      editDuringLookup = true;
      assert.equal(await run('reconcile', scenario), 'draft-changed');
    } else if (scenario === 'wrong-owner') {
      await assert.rejects(run('reconcile', scenario, 'person-b'), /Draft not found/);
      decision.externalId = 'person-b';
      await assert.rejects(run('reconcile', scenario), /Decision does not match/);
    } else {
      const outcomes = await Promise.all([run('reconcile', scenario), run('reconcile', scenario)]);
      assert.deepEqual(outcomes.sort(), scenario === 'yes' ? ['already-queued', 'queued'] : Array(2).fill(scenario === 'no' ? 'declined' : 'expired'));
    }
  }
  assert.equal(byKey.size, 6);
  assert.deepEqual(db.prepare('SELECT id, body FROM outbox').all().map(row => ({ ...row })), [{ id: 'yes', body: 'Ready to review.' }]);
});

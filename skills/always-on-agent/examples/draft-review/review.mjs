import { decisionFingerprint } from '@pushary/server/adapters';

export function initialize(db) {
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS drafts (
      owner TEXT NOT NULL, id TEXT NOT NULL, recipient TEXT NOT NULL, subject TEXT NOT NULL,
      body TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(owner, id)
    );
    CREATE TABLE IF NOT EXISTS reviews (
      binding TEXT PRIMARY KEY, decision_id TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS outbox (
      owner TEXT NOT NULL, id TEXT NOT NULL, binding TEXT NOT NULL, recipient TEXT NOT NULL,
      subject TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner, id)
    );`);
}

function loadReview(db, owner, id) {
  const draft = db.prepare('SELECT * FROM drafts WHERE owner = ? AND id = ?').get(owner, id);
  if (!draft) throw new Error('Draft not found for this user');
  const question = `Queue this email?\nTo: ${draft.recipient}\nSubject: ${draft.subject}\n\n${draft.body}`;
  if (question.length > 500) throw new Error('This example requires a short draft that fits in the approval');
  const binding = decisionFingerprint({ ...draft, action: 'queue-email-v1' });
  const review = db.prepare('SELECT decision_id FROM reviews WHERE binding = ?').get(binding);
  return { draft, question, binding, decisionId: review?.decision_id };
}

export async function requestReview(db, decisions, owner, id) {
  const { question, binding, decisionId } = loadReview(db, owner, id);
  if (decisionId) return decisionId;
  const created = await decisions.create({
    externalId: owner, question, context: binding, type: 'confirm', idempotencyKey: binding,
    expiresInSeconds: 3600, requireReachable: true, wait: false,
  });
  if (created.status === 'stopped' || typeof created.decisionId !== 'string' || !created.decisionId) {
    throw new Error('No review opened');
  }
  db.prepare('INSERT INTO reviews VALUES (?, ?) ON CONFLICT(binding) DO NOTHING').run(binding, created.decisionId);
  const saved = db.prepare('SELECT decision_id FROM reviews WHERE binding = ?').get(binding);
  if (saved.decision_id !== created.decisionId) throw new Error('Decision changed during retry');
  return saved.decision_id;
}

export async function reconcile(db, decisions, owner, id) {
  const { draft, question, binding, decisionId } = loadReview(db, owner, id);
  if (!decisionId) return 'needs-review';
  const decision = await decisions.get(decisionId);
  if (decision.decisionId !== decisionId || decision.type !== 'confirm' ||
      decision.context !== binding || decision.question !== question ||
      (decision.externalId !== null && decision.externalId !== owner)) {
    throw new Error('Decision does not match the saved draft');
  }
  if (['pending', 'expired', 'cancelled'].includes(decision.status)) return decision.status;
  if (decision.status !== 'answered' || !['yes', 'no'].includes(decision.value)) throw new Error('Unrecognized decision');
  if (decision.value === 'no') return 'declined';
  const queued = db.prepare(`INSERT INTO outbox (owner, id, binding, recipient, subject, body)
    SELECT owner, id, ?, recipient, subject, body FROM drafts
    WHERE owner = ? AND id = ? AND revision = ? AND recipient = ? AND subject = ? AND body = ?
    ON CONFLICT(owner, id) DO NOTHING`).run(binding, owner, id, draft.revision, draft.recipient, draft.subject, draft.body);
  if (queued.changes === 1) return 'queued';
  const previous = db.prepare('SELECT binding FROM outbox WHERE owner = ? AND id = ?').get(owner, id);
  return previous?.binding === binding ? 'already-queued' : 'draft-changed';
}

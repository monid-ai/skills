# Review a short email draft after the worker exits

Use this option when the person reviewing a Phase 6 routine may be away from chat. The overnight worker saves a draft and requests a decision. A later worker checks the answer and puts the exact approved email into a local outbox. The decision can survive both processes exiting.

## Run the offline example

With Node 22.13 or later, from this directory run `npm install` and `npm test`. The test uses the released Pushary SDK, fresh Node processes and a SQLite database. A local HTTP server simulates the reviewer. No API key, model, email provider, Monid credit or phone is needed. The test exercises approval, denial, expiry, an edited draft (including an edit while the decision is being fetched), the wrong user, loss of a create response and two workers retrying simultaneously. Only the approved draft reaches the outbox.

## Connect it to the scaffold

1. Keep the web approval card for interactive tasks. In the background routine, store the final result of `draftEmail` using the `drafts` table in `review.mjs`. Get `owner` from the authenticated user or schedule record. Assign an application draft ID and increment `revision` whenever the recipient, subject or body changes. A changed draft needs a fresh review.
2. For phone delivery, enroll that user with `client.enroll(owner)` and let them open their one-time link. Keep the Partner API key on the server. `requestReview` sends the exact recipient, subject and body for the approver to inspect. This example caps the whole question at 500 characters. Longer or sensitive drafts need a signed-in review screen. [Pushary enrollment and delivery](https://pushary.com/docs/agents/embed)
3. Run `node worker.mjs request /path/to/reviews.sqlite OWNER DRAFT_ID` from the background job with `PUSHARY_API_KEY` set. Leave `PUSHARY_BASE_URL` unset to use the hosted API. If the worker exits after creating a remote question, retry with the same draft. The content-bound key recovers the same decision.
4. From your scheduler, run `node worker.mjs reconcile /path/to/reviews.sqlite OWNER DRAFT_ID`. Retry pending decisions later. A confirmed yes adds one outbox row. A denial or expiry leaves the email unqueued. The worker checks the current draft again in the same SQL write that queues it. Never queue another revision of an already sent draft using the same operation ID.
5. Your email delivery worker can consume that row using its `binding` as the provider’s idempotency key. For providers without delivery deduplication, reconcile an uncertain delivery before retrying. This example ends at the outbox and sends no mail. All workers must share a transactional database. Use your existing database on distributed or serverless deployments, where local SQLite files are ephemeral.

The phone service is optional. Its hosted production delivery for an app’s end users needs a Partner plan and an enrolled recipient. [Plans](https://pushary.com/pricing) · [Test decisions without delivering to a device](https://pushary.com/docs/agents/embed-testing)

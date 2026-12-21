---
name: investor-shortlist
version: 0.1.1
description: >
  Turns one sentence about a startup into a shortlist of up to ten actively
  deploying VC funds that fit it, each with a match score, why it fits and,
  where Fund Momentum gives one, a watch-out, made with Fund Momentum on Monid.
  Use when a founder is raising, asks which VCs or funds to pitch, wants
  lead investors for a round, or asks for "seed funds in Germany for
  climate", "best-fit investors for my AI startup", "who should I pitch".
  A startup description plus optional stage and country in, shortlist.md
  with the funds, their signals and the bill out.
---

# Investor shortlist

In: what the startup does, in one or two sentences, and optionally the stage and the country. Out: `shortlist.md` (up to ten funds that are deploying now, each with its match score, size, why it fits and a watch-out where there is one, plus the thesis and signals of the funds the user picks; only those funds get a thesis) and the bill. The list is shorter than ten when a stage or country the user requires removes matches. For a market list ("seed funds in Germany for climate") the skill returns a filtered list of funds instead, without scores; see step 1.

This is for founders looking for investors. To source founders as an investor, use `investor-sourcing` instead.

## Prerequisites

<!-- TEMPLATE:prerequisites.md START -->
### What is monid, and why is it needed?

This skill gets its data through [monid](https://github.com/monid-ai/cli),
a CLI marketplace that routes to data providers (Twitter, LinkedIn,
Google Maps, etc.). It's **pay-as-you-go** — you fund a small balance and
each call costs a fraction of a cent to a few cents. There's no free tier;
without a funded monid key, this skill cannot fetch data.

On first run — or whenever the CLI/key is missing — surface this briefly to
the user, then proceed to setup. Each skill's SKILL.md gives an *estimated*
cost up front; actual cost is reported after each run.

### Install the monid skill

In addition to the CLI, install the upstream **monid skill** — it documents
the full discover → inspect → run workflow and keeps the agent's CLI
knowledge fresh:

```bash
npx skills add https://monid.ai/SKILL.md
```

(Or fetch <https://monid.ai/SKILL.md> directly and save it to your agent's
skills directory. The skill file's frontmatter `version` tracks updates;
re-install when it bumps.)

### Preflight (run at the start of every invocation)

```bash
monid --version || npm install -g @monid-ai/cli
```

If the CLI isn't installed, install it.

Make sure an API key is properly configured and activated (check with
`monid keys list`). If no active key shows up, walk the user through key
setup:

1. Create account → https://app.monid.ai
2. Add funds (pay-as-you-go balance) in the dashboard
3. Generate an API key → https://app.monid.ai/access/api-keys
4. Save it: `monid keys add -k <their-key> -l main`
5. Confirm: `monid keys list`

Verify balance with `monid balance` if you suspect it's empty.

### Agent rules

- Use the **CLI**, never an MCP `monid_run` tool — CLI is the reliable source
  of truth.
- Set `NO_COLOR=1` for clean scripted output.
- The CLI workflow is
  `monid run -p <provider> -e <endpoint> --query '<json>' -i '<json>' --wait <sec> -j -o <file>`.
- If an endpoint's params are ever unclear, run
  `monid inspect -p <provider> -e <endpoint>` first.
- **`-o <file>` strips the API envelope.** Both `monid run -o` and
  `monid runs get -o` write ONLY the `.output` value, not the full response.
  If the API docs show a response shape `{ output: { foo, bar } }`, the saved
  file's top-level keys are `foo` and `bar` — jq paths drop the `.output.`
  prefix. Without `-o` (i.e. stdout + `-j`), the full envelope is preserved.
- **An endpoint marked BYOK runs on the workspace's own vendor account.**
  `monid discover` shows `BYOK: vendor bills` in its Price column and
  `monid inspect` says so under Pricing; with `-j` it carries `byok`. Monid
  does not charge a call on those credentials: the vendor bills the
  workspace. In a cost estimate or report, say so instead of quoting the
  price card, and never call such a call free. With `fallback on`, a call the
  vendor refuses can be repeated on Monid's key: estimated from the price
  card, made only within `maxCost` and what the wallet, budget and run cap
  allow, and charged as any run on Monid's key, which can be more than the
  estimate. In the API, `maxCost: 0` rules out a paid fallback, but
  `monid run` has no option to send a `maxCost`, so with the CLI one is
  possible. Only the user can rule it out, by turning off "Fall back to
  Monid's key" for that provider in the Monid dashboard.

<!-- TEMPLATE:prerequisites.md END -->

## Ask first

Ask once, and accept "go" for the defaults.

1. What the startup does, in up to 500 characters ("a developer platform that lets AI agents discover, call and pay for tools"). No default; this is the one thing the user must give. The text is sent to Fund Momentum and read by a third-party LLM, so tell the user to leave out anything confidential.
2. The stage: pre_seed, seed, series_a, series_b, series_c, late_stage or growth. Default: none (every stage).
3. The country, spelled out in full ("Germany", not "DE"). Default: none. In `/match` the country only boosts the ranking; it never excludes a fund. Ask whether the country is a must: if so, step 2 drops matches from other countries, so the shortlist can come back shorter than ten.
4. How many funds to go deeper on with signals. Default 3. The spend cap, default $1.00.

## Budget

All prices are as of 2026-12-07 and can change. Run `monid inspect` on each endpoint before its first run in a session and use the price it shows.

- Shortlist: `fundmomentum /match`, $0.25 a call, up to ten funds.
- A list filtered by stage, country and industry: `fundmomentum /funds`, $0.01 per fund returned.
- A fund's thesis, signals and founder dos and don'ts: `fundmomentum /funds/signals`, $0.10 a call. Funds without signals return not_found and are not charged.
- A fund's General Partners: `fundmomentum /funds/gps`, $0.10 a call.
- Default run (one shortlist, signals for the top 3): $0.55.
- Before the first paid call, add up the whole planned path and compare it with the cap. If it is over, ask before the first paid call.
- Before every paid call, re-runs included, add the running total (billed cost of each run so far) to the next call's price. If that sum is over the cap, stop and ask the user to raise the cap or drop the call; do not make it on a price notice alone.

## Steps

1. Pick the path before any paid call.
   - **Shortlist path (default)**: the user describes their startup and wants funds that fit it. Use `/match` (step 2).
   - **Market path**: the user asks for a list of funds in a market ("seed funds in Germany for climate") rather than a fit for their startup. Use `/funds` (step 3) and skip `/match`.

   If it is unclear, ask which one they want. Then run the cap check for that path only.

2. Shortlist path. `fundmomentum /match`, $0.25, body `{"description": "<what the startup does>", "stage": "<stage>", "country": "<country>"}`, leaving out the fields the user did not give. It takes about 15 seconds; run with `--wait 60`. The output has `matches` (up to ten funds, each with `name`, `slug`, `match_score` 0-100, `fit_band`, `match_reason`, `watch_out` (can be null), `fund_size`, `stages`, `hq_country`, `last_close`, `has_signals`, `gp_count`), `candidates_considered`, `candidates_after_filter`, `filters_applied` (explicit and inferred) and `how_to_broaden`. Keep the slugs; every other step takes a slug, never a name.
   - When the user says a stage must hold, drop every match whose `stages` lacks it. When the user says the country must hold, drop every match whose `hq_country` is not that country. Apply each filter on its own, whenever the user gave it as a requirement.
   - Say how many matches were dropped and keep the rest in the order returned. Do not top up the list with `/funds` rows: those have no score. If the user wants more funds in that country, offer the market path as a separate list.

3. Market path. `fundmomentum /funds`, $0.01 per fund returned, query `{"stage": "seed", "country": "Germany", "industry": "climate_sustainability", "limit": 10}` with the filters the user gave. `industry` takes one of the enum values `monid inspect` lists (for example `ai_ml`, `developer_tools`, `fintech`, `climate_sustainability`). Each row has `name`, `slug`, `country`, `fundingStage` and `fundingStages`, `fundSize` (a display string), `website`, `lastCloseDate`, `lastCloseType`, `industries` and `url`; rows are sparse, so a missing field is omitted, not null. The response also carries `matched`, `returned`, `truncated` and `next_offset`. `/funds` returns no match score, no reason, no watch-out and no `has_signals`: present the list as a filter, not a match. Set `limit` to what the user needs: billing is per fund returned, and upstream caps one key at 150 funds a UTC day.

4. Go deeper. Run `fundmomentum /funds/signals`, $0.10, query `{"slug": "<slug>"}`, for the funds the user picked. If the user picked none:
   - On the shortlist path, take the first three kept matches with `has_signals: true`.
   - On the market path, take the first three rows in the order returned (the rows do not say which have signals).

   Report the GP thesis, the bullish and contrarian signals and the founder dos and don'ts, in a few lines per fund.

5. Optional, when the user asks who to write to: `fundmomentum /funds/gps`, $0.10, query `{"slug": "<slug>"}`. Report each partner's name, role and what they are known for, with their public links. Do not guess email addresses.

6. Write the deliverable and report the bill.

## If a step fails

- A run can show status `COMPLETED` while the provider call failed. Check `providerResponse.httpStatus` before using the output.
- `/funds/signals` returns not_found for funds without signals (about 4%); it is not charged. If the user picked that fund, report that it has no signals and do not substitute another fund. Only when step 4 chose the funds itself, move on to the next fund in the same order (on the shortlist path, the next one with `has_signals: true`).
- A slug the user typed or built from a name will not resolve. Take slugs only from `/match` or `/funds` output.
- On `RATE_LIMITED`, wait the stated seconds and retry. Check `monid runs list` before re-running a paid call; never submit a paid call twice because `--wait` expired, resume polling the run id instead.

## Pitfalls

- `/match` is LLM-scored. The same description can return a different order or different funds on a second call. Call the result a shortlist of funds that match, never a ranking of the "best" investors, and do not re-run it just to compare.
- `/match` infers industries from the description and shows them in `filters_applied.inferred`. If they are wrong, rewrite the description and ask before re-running: a re-run costs $0.25 and goes through the cap check like any other call.
- `fund_size` is a display string in the fund's own currency ("$400M", "EUR 17.6M"). Report it as returned; do not convert or add sizes.
- Report `match_reason` and `watch_out` as Fund Momentum's words, not as facts you checked. `watch_out` can be null.
- A match is not an introduction. Tell the user to read each fund's thesis and check the partner's recent investments before reaching out.
- `monid run -o <file>` saves only the output. The run id and billed cost are in the `-j` output, so save that too. Billed cost is `cost.value` (USD) when present, otherwise `billing.reportedCost.value` divided by 1,000,000.

## Deliverable

- `shortlist.md`, sections: the description, stage and country used; how many funds were weighed (`candidates_considered`, `candidates_after_filter`); a table of the funds kept (name, match score, fund size, stages, HQ country, why it fits, watch-out or "none given", Fund Momentum link); the thesis and signals for the funds the user picked; partners, if asked; and the bill.
- On the market path, `shortlist.md` instead has the filters used, `matched` and `returned`, and a table from `/funds` (name, fund size, country, stages, industries, last close, website, Fund Momentum link), with no score, reason or watch-out columns.
- Chat reply, shortlist path: the funds kept in one line each (name, score, size, why it fits), how many were dropped by the user's filters, the signals in short, the file path and the total cost. Say the scores are Fund Momentum's and can change between runs.
- Chat reply, market path: the filters, `matched` and `returned`, the funds in one line each (name, size, country, stages, last close), the signals in short, the file path and the total cost. Say the list is filtered, not scored.

## Report the bill

End with a table of every call, including free and failed ones, using the billed cost from each run result, not the listed price. The layout below uses the real `/match` run of 2026-12-05 (run 01M91WD9223V461VF958B37WAF); the signals rows show the shape at the listed price.

| # | Endpoint | What it returned | Billed |
|---|---|---|---|
| 1 | fundmomentum /match | 10 funds, 1,036 weighed, 605 after filters | $0.25 |
| 2 | fundmomentum /funds/signals | thesis and signals for Amplify Partners Fund 6 | $0.10 |
| 3 | fundmomentum /funds/signals | thesis and signals for Fifth Quarter Ventures Fund I | $0.10 |
| 4 | fundmomentum /funds/signals | thesis and signals for Uncork Capital VIII & Uncork Plus IV | $0.10 |
| | Total | | $0.55 |

---
name: growth-playbook
version: 0.1.1
description: Turns a one-line product description into an early-stage growth playbook on one page - the two or three places your users already gather (scored on intent, conversation and repeatability), what they complain about in their own words, three pieces of content to make, and a positioning line that says who it is not for. Use when the user wants a growth plan for a new product or startup. Also for "where should I launch", "find my first users", "which channels should I focus on", "growth playbook", "go to market plan for my startup", "0 to 1 growth".
---

# Growth playbook

A product in one line and who it is for go in. A one-page playbook (`playbook.md`) with the ponds worth fishing in, the pain in the users' own words, three content ideas, a positioning line and what to leave for later, plus `ponds.csv` and the bill, come out.

The method is the early-stage half of a six-part growth map: distribution, content and brand first; SEO, paid ads and direct sales later because they need money or time. The framework is adapted from a thread by Jessi Cao (@JessiCao316191). This skill fills it in with data for one product.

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

1. **Product.** Required. One line: what it does.
2. **Who it is for.** Required. One kind of person, for example "developers building AI agents". If the user names three audiences, ask which one buys first.
3. **Phrases.** Ask for two phrases the audience would type when they talk about the problem (not the product's own name or category). If the user has none, propose four and let them pick two.
4. **Pain words.** Two plain words or short phrases the audience uses when the problem bites, for example "rate limit" or "too expensive for".

## Budget

Prices and numbers here are as of 2026-12-09. A default run is 9 calls and cost $0.0033 in the verify run. Default cap: $0.10. Before the first paid call, tell the user the estimate (about half a cent). Stop and ask before going past the cap.

## Steps

1. **Find where they talk.** `anyapi /reddit.search`, one call per phrase from Ask first, body `{"query":"<phrase>","sort":"relevance","timeframe":"month"}` ($0.00035 each). Returns 25 posts a page, no page-size input. Count posts per `subreddit`. Keep the three subreddits with the most posts whose name or posts are about the audience, not the general public. In the verify run two phrases returned 50 posts across 30 subreddits, and one subreddit held 13 of them.
2. **Read the pain in each pond.** For each of the three subreddits and each pain word: `anyapi /reddit.subreddit_search`, body `{"subreddit":"<name>","query":"<pain word>","sort":"top","timeframe":"month"}` ($0.00035 each, 6 calls). One plain phrase per call. Never join phrases with OR (see Pitfalls). Keep `title`, `selftext`, `score`, `numComments`, `createdUtc`, `permalink`.
3. **Drop what is off topic.** Read each title and the start of the body. Keep a post only if it is about the problem the product solves. Report how many were returned and how many were kept, per subreddit.
4. **Check one more pond.** `search1api /promo/news`, body `{"query":"<phrase>","search_service":"hackernews","time_range":"month","max_results":30}` ($0.0005). Keep stories about the problem. If fewer than 3 are on topic, say Hacker News is not a pond for this audience.
5. **Score each pond on three tests.** Use only the kept posts.
   - **High intent**: share of kept posts whose title asks a question or states a problem. Under 20% is low.
   - **Conversational**: median `numComments` on kept posts. Under 5 is low.
   - **Repeatable**: kept posts from the last 7 days. Under 2 is low.
   A pond passes when it clears at least two of the three. Rank the ponds that pass. Recommend at most three, and say plainly when only one or none pass.
6. **Group the pain.** Across the kept posts, group by what the poster is losing (time, money, an answer, confidence, or a group that fits better). Two to four groups. For each, pick two posts and quote the title exactly, with upvotes and comment count.
7. **Three pieces of content.** One of each type, each tied to a quoted post:
   - **How-to**: teaches the method so it works without the product. The tool comes last.
   - **Breakdown**: explains something that just changed for this audience.
   - **Real story**: one result with enough detail to copy. If the user has no real result yet, say so and leave this one as a brief to fill in. Do not invent a result.
8. **Positioning line.** Write one sentence in the form "Built for <who>. Not for <who>." The "not for" must name a real group that showed up in the off-topic posts or in the user's own description.
9. **Write** `ponds.csv` and `playbook.md` (see Deliverable), then report the bill.

## If a step fails

- A 503 or a timeout: check the billed cost, wait a minute and retry once.
- Step 1 returns posts from more than 20 subreddits with no subreddit above 3 posts: the phrases are too generic. Ask the user for the phrase their users would type at the moment the problem happens, and rerun step 1 once.
- The audience is not on Reddit (fewer than 5 kept posts in total): say so. Run `monid discover -q "<where they are> search posts"` for the place the user names, `monid inspect` the result, and do steps 2 to 6 there. Never guess parameters. Never switch to an X or Twitter endpoint.
- If a pond cannot be read, leave it out and say so in the playbook. Do not fill the gap from memory.
- A run can show status `COMPLETED` while the provider call failed. Check `providerResponse.httpStatus` in the run result before using the output.

## Pitfalls

All observed on 2026-11-22 and 2026-12-09.

- Joining phrases with OR and quotes in `anyapi /reddit.subreddit_search` dropped the subreddit filter: three calls for three subreddits returned the same 25 site-wide posts, at full price, with no warning. One plain phrase per call.
- A pain word that is too general pulls the subreddit's biggest posts instead of the problem. In the verify run "expensive" in r/SideProject returned a wallpaper app with 11,282 upvotes on top. Step 3 is not optional.
- A described topic ("applications with no response") is not a search term. In a test on three job subreddits it returned 75 posts and about 25 were on topic; plain phrases ("ghosted", "no response") returned 150 with about half on topic.
- Site-wide `anyapi /reddit.search` sorted by `top` returned almost only unrelated viral posts (7 of 68 from a relevant subreddit). Step 1 uses `relevance`.
- `search1api /promo/news` with `search_service: hackernews` returned 30 stories for the month and most only shared one word with the query.
- "Top of the month" is top among search matches, not the month's top posts filtered by topic. Say so in the playbook.
- The groups in step 6 are a judgment. Two runs name them differently. The quoted posts and their counts are the evidence.
- Check the billed cost on each run. A 200 with empty results can still be billed. Read it from `monid runs get -r <run id> -j` (`cost.value`) or the Cost column of `monid runs list`.

## Deliverable

- `ponds.csv`, one row per pond checked, columns: `pond, posts_returned, posts_kept, question_share, median_comments, posts_last_7_days, tests_passed, verdict`.
- `playbook.md`, one page, sections in this order:
  1. Product and audience, as given.
  2. **Do now**
     - Distribution: the ponds table, the recommended ponds, and one thing to do in each this week.
     - Content: the pain groups with quoted posts, then the three pieces.
     - Brand: the positioning line.
  3. **Later**: SEO, paid ads and direct sales, one line each on why they wait.
  4. What this run could not tell you.
  5. The bill.
- Chat reply: the recommended ponds in one line each, the strongest quoted post, the positioning line, the total billed, and the two file paths.
- Post authors are private people. Quote the title and link the post, do not print handles.

## The rest of the growth team

`growth-playbook` writes the page. Seven other skills in this repo each do one part of it in depth. After the playbook is written, offer the one that fits what the user wants next. Do not run them unasked: each has its own cost.

| When the user wants | Skill | Install |
|---|---|---|
| A fuller read of what a pond is saying this week | `topic-pulse` | `npx skills add monid-ai/skills -s topic-pulse` |
| Creators the audience already watches | `outlier-creators` | `npx skills add monid-ai/skills -s outlier-creators` |
| How a company in the space gets its users | `growth-teardown` | `npx skills add monid-ai/skills -s growth-teardown` |
| What competitors changed this week | `competitor-watch` | `npx skills add monid-ai/skills -s competitor-watch` |
| Whether AI answers mention the product | `ai-visibility` | `npx skills add monid-ai/skills -s ai-visibility` |
| Who is asking for this today | `buyer-signals` | `npx skills add monid-ai/skills -s buyer-signals` |
| A short list of people to contact | `lead-list` | `npx skills add monid-ai/skills -s lead-list` |

The map itself is in `growth-map.md` (and `growth-map.canvas` for Obsidian), next to this file.

## Report the bill

End `playbook.md` and the chat reply with a table of every call, including failed ones, and the total:

| Endpoint | What it returned | Billed |
|---|---|---|
| anyapi /reddit.search ("AI agent" tools) | 25 posts | $0.00035 |
| ... one row per call ... | | |
| **Total** | 9 calls | **$0.0033** |

Use the billed cost from each run result, not the list price.

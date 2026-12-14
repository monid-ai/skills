---
name: find-customers
version: 0.2.0
description: Turns one sentence describing a customer into a ranked CRM table of real people. Free LinkedIn search finds them, a LinkedIn jobs search flags companies with recent growth or marketing hiring posts (the top qualifier), a TypeSafe Jev score ranks them, and free work emails are added for the top rows. Ends in crm.csv, a simple table a bot can update every day without losing anyone's edits. Use when a founder says "find my first 10 customers", "find heads of growth at SF startups who'd buy X", "who should I pitch", "build me a lead list" or "keep my lead list fresh daily". Free Monid endpoints first (sft), Ploid paid only as a fallback.
---

# Find customers

In: one sentence, for example "Heads of growth at startups in San Francisco, for my product analytics tool." Optional: an existing `crm.csv` to update.
Out: `crm.csv` (the CRM table, ranked: companies hiring for growth or marketing first, then by Jev score), `openers.md`, `dropped.csv`, `bill.md`.

Typical run: about 4–7 minutes (the per-company jobs searches take 5–40 s each), about $0.001 (Jev plus one jobs search per keeper company; people search and email are free). When the free email tool is locked, which is common on a key shared by several agents, the paid email fallback makes it about $0.02 per email found, $0.04–0.06 a run. Nothing is sent to anyone.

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

<!-- TEMPLATE:prerequisites.md END -->

### Free tier for this skill

The note above says there is no free tier. This skill is the exception: it runs on
Monid's free `sft /free/*` endpoints first, which bill $0 but still need an active
key and count toward daily limits. A funded balance is only needed for the paid
calls listed under Budget.

### Call pattern for this skill

This skill saves the whole run with `--save` instead of `-o`, so the envelope is
kept and paths keep the `.output.` prefix.

Every call in this skill uses the same pattern. `--save` writes the whole run; read the result from it:

```bash
monid run -p <provider> -e <endpoint> -i '<json>' --wait 120 --save <name>.run.json > /dev/null
```

- `.providerResponse.httpStatus` must be 200 before you use `.output`. A run can say `COMPLETED` with a 404 or 429 inside.
- `.billing.reportedCost.value` is the cost in **micro-dollars** (divide by 1,000,000).
- **Rate limited.** A free call can be refused before it runs: the CLI exits 1, prints `Rate limited on sft /free/… Retry after N s`, and the `--save` file holds only `{"error":{"code":"RATE_LIMITED",…}}` (no `providerResponse`, nothing billed). Check `.error` in the saved file before `.providerResponse`. The free LinkedIn and social tools share one 50/hour and 200/day bucket per workspace, and every agent on the same key draws from it; free email has its own limits and can lock for close to an hour. Run calls one at a time, never in parallel. Wait the stated seconds and retry: the first call plus at most 2 retries. On a busy key the wait grows (1–4 s, then about 60–70 s), so leave about 70 s between free calls once you have been refused. After the 3rd refusal, or a stated wait over 5 minutes, stop using that tool for the rest of the run, for every remaining person, not just this call: use the paid fallback within the user's paid budget (see Ask first), otherwise deliver what you have and offer to finish later.

## State & files

The CRM survives between runs, so it lives in `${XDG_DATA_HOME:-$HOME/.local/share}/monid/find-customers/<list>/` (written below as `$DEST`), where `<list>` is a short slug of the customer sentence (for example `growth-leads-sf`). Create it on the first run and `cd "$DEST"` before step 2, so every relative path in the steps and scripts below lands there: `crm.csv`, `crm-config.json`, `dropped.csv`, the `crm.<date>.bak.csv` backups and the `*.run.json` call logs. If the user names another folder, or hands you a `crm.csv` somewhere else, use that folder instead. One folder per customer sentence: a different customer is a different list.

## Ask first (once; accept "go" for defaults)

1. Who the customer is: title, place, and the kind of company. This is required.
2. What the founder sells, in a few words. Jev needs it to judge fit. If the user won't say, score on title, place and company type only.
3. How many emails to look up. Default 3, the top rows of the ranking. Maximum 10.
4. Opener source. Default: role, company and hiring post (free). Option: recent LinkedIn posts (paid, $0.003 per keeper).
5. Paid budget for fallbacks when a free tool is rate limited. Default $0.10, spent only on the fallbacks in the table above; "0" means free only. Jev and the jobs searches (about $0.001–0.0015 together) are always run. "Go" accepts the default.

If the user hands you a `crm.csv`, or one exists in `$DEST` for this customer (see State & files), this is a daily update: skip the questions and follow "Daily update" below, reading the settings from the `crm-config.json` saved next to it.

## Budget

All prices are as of 2026-12-14 and can change. Run `monid inspect` on each paid endpoint before its first run in a session and use the price it shows.

### Free first, paid as fallback

| Step | Free (default) | Paid |
|---|---|---|
| People search | `sft /free/linkedin/search` | fallback: `ploid /linkedin/search`, $0.005 per started block of 10 results |
| Hiring posts | — | `crawl4ai /linkedin/jobs`, $0.00013 per keeper company (always used; there is no free jobs tool) |
| Score | — | `typesafe /systemone` (Jev), $0.042 per 1M input tokens, about $0.0001 for 10 rows |
| Email | `sft /free/people/enrich` | fallback: `ploid /enrich` with `"enrichments":["email"]`, $0.02 per email found |
| Openers from recent posts (optional) | — | `ploid /linkedin/posts`, $0.003 per profile |

Use the paid fallbacks only when the free tool hit its limit, the user wants more than 10 people, or the user asks for a matched email. Say which path each row came from.

### Limits (say these to the user)

- **10 people per search, no second page.** The free search returns at most 10, and the same search returns the same 10 every time. More people means a different title wording (the daily run rotates them, see "Daily update") or Ploid (paid).
- **Daily caps, per workspace:** free LinkedIn search 30/day; free email 30/day and 3/minute; all free social and LinkedIn tools together 50/hour and 200/day; every free `sft` call together 300/day. A miss still counts.
- **Free emails are unverified.** `sft /free/people/enrich` returns `verified: false` on most addresses. Call it a "work email (unverified)", never "verified email". A 404 means no email found.
- **Hiring posts are LinkedIn job listings from the last 30 days**, matched to the lead's company by name. No match means "no growth or marketing listing found on LinkedIn", not "not hiring": the company may post elsewhere.
- **People search filters are literal.** It cannot filter by funding stage, headcount or "startup". Those go into the Jev question, not the search.
- Search rows have no email and no phone. This skill never looks up personal emails or phones.

## Steps

1. **Split the sentence.** `title` (the role, for example "Head of Growth"), `location` (city or region, for example "San Francisco"), optional `company` (only if the user named one), and `fit` (everything else: "startup", "B2B", "Series A", "fintech", the product). Do not put `fit` words in the search. `keywords` must appear word-for-word in the profile, so "startup" in keywords drops most people. An industry in `fit` ("fintech", "healthtech") becomes `INDUSTRY` in step 3. Also write 3–5 other wordings of the title for later searches (`title_variants`: "Head of Growth", "VP Growth", "Growth Lead", "Director of Growth", "Head of Marketing"); the user's own wording is first.

2. **Search people (free).**

   ```bash
   monid run -p sft -e /free/linkedin/search -i '{"title":"Head of Growth","location":"San Francisco","limit":10}' --wait 90 --save search.run.json > /dev/null
   ```

   Rows are in `.output.people[]` with `name`, `headline`, `title`, `company`, `location`, `linkedinUrl`. Takes about 5–9 s. If it is a 404 (no match): drop `keywords` first, then shorten the title (for example "Growth"), then widen the place to the metro or state. Ask before changing the place.

   Give each row an id `p0`…`p9`, drop rows with no `company` or no `linkedinUrl` (say how many), and save the rest as `rows.json`:

   ```bash
   python3 -c "import json; p=json.load(open('search.run.json'))['output']['people']; json.dump([dict(r, id=f'p{i}') for i,r in enumerate(p) if r.get('company') and r.get('linkedinUrl')], open('rows.json','w'), indent=1)"
   ```

3. **Score fit with Jev (paid, about $0.0001).** One call scores every row. Build the body with this script; edit `PRODUCT`, `CUSTOMER` and `INDUSTRY` from step 1. Keep `PRODUCT` to what is sold ("a product analytics tool"); fit words such as "startup" go in `CUSTOMER`. Names and URLs are left out of the state; Jev does not need them.

```bash
python3 - <<'EOF'
import json
PRODUCT  = "a product analytics tool"                                    # what the founder sells, no fit words
CUSTOMER = "a growth leader at a startup in the San Francisco Bay Area"   # who should buy it
INDUSTRY = ""                                                            # e.g. "fintech"; "" if the user named none
rows = json.load(open("rows.json"))
wrong_industry = f" The company is not a {INDUSTRY} company (judge from its name and what you know of it)." if INDUSTRY else ""
crit = {"true": f"The person is {CUSTOMER}: the title is that function at lead level or above, the location is in that market, and the company is that kind of company and could plausibly buy {PRODUCT}.",
        "false": "Wrong function, too junior, outside the market, a missing company, or the wrong kind of company: when a startup was asked for, a large company (public or private, roughly 1,000+ employees, for example Google, Salesforce, Stripe, OpenAI), a venture firm, an agency or a non-software business." + wrong_industry}
body = {"model": "jev-latest",
        "state": {"product": PRODUCT, "ideal_customer": CUSTOMER,
                  "rows": {r["id"]: {k: r.get(k) for k in ("title", "company", "location")} for r in rows}},
        "questions": {r["id"]: {"type": "noul", "instructions": f"Judge only row {r['id']}. Is this person the ideal customer?", "criteria": crit} for r in rows}}
json.dump(body, open("jev.json", "w"))
EOF
monid run -p typesafe -e /systemone -f jev.json --wait 60 --save jev.run.json > /dev/null
```

   Scores are `.output.answers.<id>.noul`, from 0 to 1. Keep a row at **0.5 or above**. Jev returns a score only, no reason: for each dropped row write a short reason yourself from what the row shows ("large company", "not a software business", "outside the market", "borderline, 0.49"). Save the keeper ids as `keep.json` (for example `["p1","p2","p5"]`). Rows between 0.45 and 0.55 are borderline: keep the cut at 0.5 but mark them `borderline` in the reason or notes, so the user can overrule. Jev judges only what the row says: read the keepers once yourself, and if a keeper is plainly the wrong kind of company (a well-known large company when a startup was asked for, or a company outside the requested industry, for example a chip maker when fintech was asked for), drop it and say you overrode Jev and why.

   **Fewer keepers than the user hoped** (common when the industry is narrow: the search cannot filter by industry, so in testing only 2 of 10 rows were fintech): say so, then offer one more search with the next wording of the title (`title_variants`, see `crm-config.json` below; a new set of 10, one more free search). Do not run it without asking, unless the user said "as many as you can".

4. **Hiring posts for the keepers (paid, $0.00013 per company).** The top qualifier: has the keeper's company posted a growth or marketing job on LinkedIn in the last 30 days? One search per keeper company (dedupe companies), at most 10, one at a time, 5–40 s each:

```bash
monid run -p crawl4ai -e /linkedin/jobs -i '{"query":"<Company> marketing","location":"United States","posted":"month","limit":25}' --wait 120 --save jobs-p0.run.json > /dev/null
```

   Use the clean company name in the query: drop anything in brackets ("Salus (YC W26)" → "Salus"). Use the country the user's market is in for `location`. Listings are in `.output.rows[]` with `title`, `company`, `location`, `posted` ("1 week ago"), `posted_on` (YYYY-MM-DD), `url`. The query is matched loosely, so most listings are other employers; the build step below keeps only the row's own company. A failed call is free: retry once; if it fails again, that row's `hiring` is `unknown`. (A broad market-wide jobs search was tested and dropped: its 60 listings matched 0 of 10 lead companies.)

   **Matching rule:** both names have bracketed text removed, are lowercased, have every non-letter, non-digit removed, and lose a trailing "inc", "llc", "ltd", "corp", "hq" or "ai"; then they must be equal ("ResolveAI" = "Resolve AI" = "resolve.ai"; "Unit" ≠ "Unity"; "Clay" ≠ "Clayton Homes"). **A growth or marketing role** is a listing title with growth, marketing, demand gen, lifecycle, acquisition, SEO or PLG, and none of sales, account executive, SDR, BDR, partnerships, customer success. The same opening is often listed once per city: dedupe by title. Per row record `hiring` (`yes`, `no` or `unknown`), `hiring_count`, and for the newest matching listing `hiring_post` (its title), `hiring_url`, `hiring_date` (`posted_on`).

   This build step writes `hiring.json` from `rows.json`, `keep.json` (the list of keeper ids from step 3) and the saved runs (`jobs-<id>.run.json`, one per keeper; a keeper that shares a company with an earlier keeper uses that keeper's file):

```bash
python3 - <<'EOF'
import json, re, os
ROLE = re.compile(r"growth|marketing|demand gen|lifecycle|acquisition|\bseo\b|\bplg\b", re.I)
NOT_ROLE = re.compile(r"sales|account executive|\bsdr\b|\bbdr\b|partnership|customer success", re.I)
def norm(s):
    s = re.sub(r"[^a-z0-9]", "", re.sub(r"\(.*?\)|\[.*?\]", "", (s or "").lower()))
    for suf in ("inc", "llc", "ltd", "corp", "hq", "ai"):
        if s.endswith(suf) and len(s) > len(suf) + 2: s = s[: -len(suf)]
    return s
rows = {r["id"]: r for r in json.load(open("rows.json"))}
keep = json.load(open("keep.json"))
file_for = {}
for i in keep:
    file_for.setdefault(norm(rows[i]["company"]), f"jobs-{i}.run.json")
out = {}
for i in keep:
    f = file_for[norm(rows[i]["company"])]
    d = json.load(open(f)) if os.path.exists(f) else {}
    if (d.get("providerResponse") or {}).get("httpStatus") != 200:
        out[i] = {"hiring": "unknown", "hiring_count": 0, "hiring_post": "", "hiring_url": "", "hiring_date": ""}; continue
    seen, hits = set(), []
    for j in d["output"].get("rows", []):
        t = j.get("title") or ""
        if norm(j.get("company")) == norm(rows[i]["company"]) and ROLE.search(t) and not NOT_ROLE.search(t) and t.lower() not in seen:
            seen.add(t.lower()); hits.append(j)
    hits.sort(key=lambda j: j.get("posted_on") or "", reverse=True)
    top = hits[0] if hits else {}
    out[i] = {"hiring": "yes" if hits else "no", "hiring_count": len(hits), "hiring_post": top.get("title", ""),
              "hiring_url": top.get("url", ""), "hiring_date": top.get("posted_on", "")}
json.dump(out, open("hiring.json", "w"), indent=1)
print(sum(v["hiring"] == "yes" for v in out.values()), "of", len(out), "keepers hiring")
EOF
```

5. **Rank.** Sort keepers by `hiring` (`yes` first, then `no` and `unknown`), then by Jev score, high to low; ties by the newer `hiring_date`, then search order. Number them `rank` 1, 2, 3… This is the order of the CRM table.

6. **Work email for the top rows (free, unverified).** By rank, the number the user asked for (default 3). One call per person, using the LinkedIn URL (a name can match someone else). Wait 21 seconds between calls (3/minute limit). Each takes 10–75 s.

   ```bash
   monid run -p sft -e /free/people/enrich -i '{"url":"https://www.linkedin.com/in/<slug>"}' --wait 120 --save email-p0.run.json > /dev/null
   ```

   200: `.output.email`, `.output.verified`, `.output.employer.domain` (`employer.name` is usually null). Check the domain against the company: it should look like the company name (Clay → clay.com, ResolveAI → resolve.ai). If it clearly belongs to another organisation, keep the address but set `email_status` to `unverified, other domain: <domain>` and do not use it in the opener list. `verified: true` means the source says it checked the address; write `verified by source` instead of `unverified`, but still never call it guaranteed. 404: no email found; leave it blank, do not guess a pattern. 503: send it once more a minute later.

   Paid fallback (free email rate limited, or the user asked for matched emails), within the paid budget: `monid run -p ploid -e /enrich -i '{"linkedin_url":"<url>","enrichments":["email"]}' --wait 150 --save …` (the key is `linkedin_url`, not `url`). It bills $0.02 only when an email is found. The result is `.output.data.email` with `value`, `confidence` (`guess`, `strong`, `verified`) and `verification_status`; there is no employer field, so check the address's own domain. A 504 is not billed; retry it once.

   **Personal addresses** (either path): if the address is at a webmail domain (gmail.com, outlook.com, hotmail.com, yahoo.com, icloud.com, proton.me, and similar), do not store or show it. Set `email_status` to `not found (personal address discarded)`; a paid lookup is still billed, so count it in the bill. This skill only keeps work addresses.

7. **Openers.** One line per keeper, about them, not the product. When the company is hiring, lead with that: "Saw <company> is hiring a <hiring_post>; curious how you're thinking about <the problem the product solves> while the team grows." Otherwise from title and company. Optional (paid, $0.003 each): `monid run -p ploid -e /linkedin/posts --query '{"identifier":"<linkedinUrl>","limit":5}' --wait 60 --save posts-p0.run.json`. Posts are `.output.data.items[]` with `text`, `postUrl`, `publishedAt`, `reactionCount`. Use only the person's own posts from the last 60 days: their `postUrl` contains `/posts/<their-profile-slug>_`. Do not rely on `kind`; it often says `unknown`.

8. **Write the CRM table, the config and the bill** (see Deliverable).

## The CRM table: `crm.csv`

One row per person. Write it with a CSV library (titles and locations contain commas), UTF-8, header row first, sorted by `rank`. The key is `linkedin_url`: never change it and never add a second row for the same URL.

| Column | Filled by | Meaning |
|---|---|---|
| `rank` | skill | 1 = best. Hiring `yes` first, then Jev score (step 5). Recomputed every run |
| `name`, `title`, `company`, `location` | skill | From the search (updated if the profile changes) |
| `linkedin_url` | skill | The key |
| `hiring` | skill | `yes`, `no` or `unknown`: a growth or marketing LinkedIn job post at the company in the last 30 days |
| `hiring_post`, `hiring_date`, `hiring_url`, `hiring_count` | skill | The newest matching listing, and how many matched |
| `jev_score` | skill | 0–1, two decimals |
| `work_email`, `email_status` | skill | `email_status` is `unverified`, `verified by source`, `unverified, other domain: <domain>`, `matched (paid, <confidence>)` with Ploid's `confidence` (`guess`, `strong` or `verified`), `not found`, `not found (personal address discarded)` or `not looked up` |
| `opener` | skill, once | Written when the row is created; never rewritten after |
| `stage` | user or bot | `new` when created. The user or their bot moves it: `contacted`, `replied`, `meeting`, `won`, `lost`, `skip` |
| `notes` | user | Free text. The skill only appends dated lines that start with `[auto]` |
| `first_seen`, `last_checked`, `last_changed` | skill | Dates, YYYY-MM-DD. On the first run all three are today |
| `source` | skill | Endpoints used for the row, including the email path, for example `sft search; crawl4ai jobs; ploid email` |

Column order, exactly: `rank, name, title, company, location, linkedin_url, hiring, hiring_post, hiring_date, hiring_url, hiring_count, jev_score, work_email, email_status, opener, stage, notes, first_seen, last_checked, last_changed, source`. A bot can rely on these names; add new columns only at the end.

`crm-config.json`, saved next to it, holds what the daily run needs:

```json
{"product": "a product analytics tool", "customer": "a growth leader at a startup in the San Francisco Bay Area", "industry": "",
 "title_variants": ["Head of Growth", "VP Growth", "Growth Lead", "Director of Growth", "Head of Marketing"], "next_title": 1,
 "location": "San Francisco", "jobs_location": "United States", "emails_per_day": 3, "opener_source": "role", "paid_budget": 0.10}
```

`next_title` is the index in `title_variants` the next run searches; each run uses it and then adds 1, wrapping to 0 at the end. A config without `next_title` (older version) starts at 1; a missing key in general takes the default above, and you write the full config back.

`dropped.csv` columns: `name, title, company, location, linkedin_url, jev_score, reason, date`. A daily run appends to it and never re-adds a dropped URL to the table unless its title or company changed.

## Daily update (for a bot or a scheduled agent)

Run once a day against the existing `crm.csv`. Cost is about $0.001–0.0015 per run (plus $0.02 per paid email when free email is locked), and it uses about 1 free people search and up to 3 free emails a day.

1. Read `crm.csv` and `crm-config.json`. Back up the table as `crm.<date>.bak.csv`.
2. Search people (step 2) with `title_variants[next_title]`, then add 1 to `next_title` (wrap to 0) and save the config. Skip people already in the table or in `dropped.csv`.
3. Jev (step 3) for the new people only. Existing rows keep their score unless their title or company changed; then score them again in the same call.
4. Hiring check (step 4) for new keepers **and existing rows whose stage is `new`, `contacted` or `replied`**, at most 10 companies a day, oldest `last_checked` first. Rows not checked today keep their hiring fields.
5. Upsert by `linkedin_url`:
   - **New person, Jev ≥ 0.5:** add with `stage` = `new`, `first_seen` = today, an opener, and an email if under `emails_per_day`. Below 0.5 goes to `dropped.csv`, not the table.
   - **Existing person:** update `title`, `company`, `location`, the hiring columns, `jev_score` and `last_checked`. Never touch `stage`, `opener` or the user's text in `notes`.
   - **Something changed** (hiring went from `no` to `yes`, a newer hiring post, a new title or company): set `last_changed` = today and append `[auto] <date>: <what changed>` to `notes`. A person who changed company keeps their row; say so in the summary.
   - **Never delete a row.** People not found today stay as they are.
6. Recompute `rank` over all rows except `stage` = `won`, `lost` or `skip` (those keep their rank blank and sort last).
7. Report a short diff: new rows, rows that started hiring, rows that changed, and the bill. "Nothing new today" is a valid report.

## If a step fails

- People search 404 after widening: tell the user the free index found no one. Offer `ploid /linkedin/search` with `{"filters":{"title":"…","location":"…"},"limit":10}` ($0.005 for up to 10).
- Free search limit reached: same Ploid call. Its rows are in `.output.data.items[]` (`fullName`, `headline`, `location`, `profileUrl`); the headline usually holds "Title — Company", so split it into `title` and `company` before the hiring step.
- Jobs search fails twice for a company: its rows get `hiring` = `unknown` (the build step does this when the run file has no 200), ranked after `yes` together with `no`; say so.
- Jev error: retry once. If it still fails, deliver the table ranked by hiring only, with `jev_score` blank, and say so.
- Email 404 for every row: report "no emails found" rather than switching to paid on your own.

## Pitfalls

- Company names are matched loosely by the people search. "Notion" also returns "Notion Press Media". Jev catches most of these when the criteria say "the wrong kind of company"; read the dropped rows anyway.
- The jobs search ignores the company in its query: "Clay marketing" returned 25 listings, one of them from Clay. Always filter by exact company name.
- Large companies hire growth marketers constantly (Rippling, Google, OpenAI showed up in testing). A hiring post does not make a large company fit when the user asked for startups; Jev's criteria say so.
- `sft /free/people/search-by-description` (plain-English search) looks tempting but takes about a minute, returned a different list every run, and 404s on long sentences. Do not use it.

## Deliverable

- `crm.csv`: the CRM table above, ranked.
- `crm-config.json`: the settings for the daily update.
- `dropped.csv`: rows Jev scored below 0.5 (or you overrode), with score and reason.
- `openers.md`: one line per keeper, with the reason (the hiring post, the role, or the post it refers to and its date).
- `bill.md`: the bill table below.
- Chat reply: the top of the table (rank, name, title, company, hiring post and date, score, email status), how many were dropped and why, how many companies are hiring, the bill, and one line on running the daily update. Remind the user that they send the messages, not the agent.

## Report the bill

| # | Endpoint | Returned | Billed |
|---|---|---|---|
| 1 | sft /free/linkedin/search | 10 people | $0 |
| 2 | typesafe /systemone | 10 scores, 7 kept | $0.00012 |
| 3 | crawl4ai /linkedin/jobs × 7 (one per keeper company) | 1 company hiring | $0.00091 |
| 4 | sft /free/people/enrich × 3 | 2 emails (unverified) | $0 |

Total from `.billing.reportedCost.value` of each run. Count failed and 404 calls too; they are $0 but they use the daily limit.

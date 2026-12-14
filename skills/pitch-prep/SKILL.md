---
name: pitch-prep
version: 0.2.0
description: Reads the user's calendar and, for every booked call with an outside company, maps that company's growth team (growth, marketing and the CEO) from free LinkedIn searches and flags the key decision makers. Takes a pasted list of meetings, a calendar export (ICS or CSV), or a connected calendar tool if the agent has one. Outputs one growth-team map per company, in meeting order. Use for "prep me for this week's calls", "read my calendar and map the growth team for every booked call", "who decides at the companies I'm meeting", "pitch prep for tomorrow". Free Monid endpoints first (sft), Ploid paid only as a fallback.
---

# Pitch prep

In: the user's booked calls, in any of these forms:
- **A pasted list**, for example "Tue 10:00 Intro, Karri Saarinen <name@linear.app>".
- **A calendar export**: an `.ics` file (Google Calendar: Settings, Import & export, Export; Outlook: Save calendar) or a CSV with a start time, a title and attendee emails.
- **A connected calendar tool** (optional): if the agent already has a calendar tool, such as a Google Calendar MCP with `list_events`, read the events from it. Read only; never create, change or answer events.

Out: `pitch-prep.md`, one growth-team map per company in meeting order, with the key decision makers flagged and whether they are in the meeting. Also `growth-maps.csv`, one row per person, and `bill.md`.

Typical run, 2–3 companies: 4–8 minutes. Cost per company: $0.003 to resolve it, up to $0.018 to verify the employer of the senior people (6 profile reads at $0.003), $0.00013 for a hiring check; the people searches are free. About $0.02 per company, or about $0.045 when the free search is rate limited and the four searches fall back to Ploid (tested). Nothing is sent to anyone.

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

Call pattern (body with `-i`; `ploid /linkedin/company` takes `--query` instead):

```bash
monid run -p <provider> -e <endpoint> -i '<json>' --wait 120 --save <name>.run.json > /dev/null
monid run -p ploid -e /linkedin/company --query '<json>' --wait 60 --save <name>.run.json > /dev/null
```

Check `.providerResponse.httpStatus` (200: data in `.output`). Cost is `.billing.reportedCost.value` in micro-dollars.

**Rate limited.** A free call can be refused before it runs: the CLI exits 1, prints `Rate limited on sft /free/… Retry after N s`, and the `--save` file holds only `{"error":{"code":"RATE_LIMITED",…}}` (no `providerResponse`, nothing billed). Check `.error` in the saved file before `.providerResponse`. The free LinkedIn and social tools share one 50/hour and 200/day bucket per workspace, and every agent on the same key draws from it; free email has its own limits and can lock for close to an hour. Run calls one at a time, never in parallel. Wait the stated seconds and retry: the first call plus at most 2 retries. On a busy key the wait grows (1–4 s, then about 60–70 s), so leave about 70 s between free calls once you have been refused. After the 3rd refusal, or a stated wait over 5 minutes, stop using that tool for the rest of the run, for every remaining person, not just this call: use the paid fallback within the user's paid budget (see Ask first), otherwise deliver what you have and offer to finish later.

## Ask first (only if missing; accept "go")

1. The calendar: a pasted list, a file, or "use my calendar" (only if the agent has a calendar tool). With a tool, the window: default the next 7 days.
2. The user's own email domain and company name, so their colleagues are not mapped. If not given, take the domain from the organizer of most events or the user's own address in the export; in a pasted list, the non-webmail domain that appears in the most meetings. Say which domain you assumed.
3. What the user pitches, in one line. Used for the talking points only.
4. Paid budget. Default $0.15 (enough for about 3 companies even when the free search is busy): company resolution, employer checks and hiring checks, plus search fallbacks. "0" means free only: skip resolution, verification and the hiring check, label every row "not verified", and say the size is unknown. "Go" accepts the default.

## Budget

All prices are as of 2026-12-14 and can change. Run `monid inspect` on each paid endpoint before its first run in a session and use the price it shows.

### Free first, paid as fallback

| Step | Free (default) | Paid |
|---|---|---|
| Resolve the company, headcount, website | — | `ploid /linkedin/company`, $0.003 per company found (a miss is free) |
| Find the attendee | `sft /free/linkedin/search` | fallback: `ploid /linkedin/search`, $0.005 per started block of 10 |
| Growth team (3 searches per company) | `sft /free/linkedin/search` | fallback: `ploid /linkedin/search`, $0.005 per search |
| Verify the employer of senior people | — | `ploid /linkedin/profile`, $0.003 per person (up to 6 per company) |
| Hiring for growth or marketing (talking point) | — | `crawl4ai /linkedin/jobs`, $0.00013 per call |

### Limits (say these to the user)

- **Free search: 10 people per search.** Each company uses 4 searches (attendee plus three team searches). The free search allows 30 a day per workspace, and all free LinkedIn and social tools together allow 50/hour and 200/day per workspace, shared by every agent on the same key; whichever runs out first stops the free path. That is about 7 companies a day at best. Past that, each search is $0.005 on Ploid, about $0.02 more per company, within the paid budget.
- **Company names collide.** LinkedIn search matches the employer by name, so people at other companies called "Linear" or "Clay" come back (tested: three CEOs of unrelated "Linear" companies). The skill verifies the employer of every senior person by LinkedIn company ID (step 6) and labels the rest "not verified".
- **The map shows people whose LinkedIn title says growth, marketing or CEO at that company.** It misses people with vague titles ("Operator", "Builder"), people without a public profile, and anyone beyond the first 10 results of each search. Big companies (1,000+ people) have more growth and marketing staff than 10 results can show: the map lists the most senior ones found, not the whole team.
- **Decision-maker flags are rules on titles and company size, not inside knowledge.** Say so in the output.
- No emails or phones in this skill. Use `find-customers` step 6 if the user wants them.

## Steps

### 1. Read the calendar into `meetings.json`

A list of `{"id": "m0", "start": "2026-12-15T10:00", "title": "...", "attendees": [{"name": "...", "email": "..."}]}`, sorted by `start`.

- **Pasted list:** one meeting per line or block. Take the date and time, the title, and every `Name <email>` or bare email.
- **ICS export:** parse it with this script (no extra packages). It handles folded lines, `ATTENDEE;CN=Name:mailto:x@y` and `ORGANIZER`, and skips cancelled events:

```bash
python3 - <<'EOF'
import json, re
raw = open("calendar.ics", encoding="utf-8").read().replace("\r\n", "\n").replace("\n ", "").replace("\n\t", "")
meetings = []
for ev in raw.split("BEGIN:VEVENT")[1:]:
    ev = ev.split("END:VEVENT")[0]
    if re.search(r"^STATUS:CANCELLED", ev, re.M): continue
    start = re.search(r"^DTSTART[^:]*:(\d{8}(T\d{4})?\d*(Z?))", ev, re.M)
    title = re.search(r"^SUMMARY[^:]*:(.*)$", ev, re.M)
    people = {}
    for m in re.finditer(r"^(?:ATTENDEE|ORGANIZER)([^:]*):mailto:(\S+)$", ev, re.M | re.I):
        cn = re.search(r'CN="?([^";]+)', m.group(1))
        email = m.group(2).lower()
        p = people.setdefault(email, {"name": "", "email": email, "declined": False})
        p["name"] = p["name"] or (cn.group(1) if cn else "")
        p["declined"] = p["declined"] or "PARTSTAT=DECLINED" in m.group(1).upper()
    people = list(people.values())
    s = start.group(1) if start else ""
    meetings.append({"start": f"{s[:4]}-{s[4:6]}-{s[6:8]}" + (f"T{s[9:11]}:{s[11:13]}" if "T" in s else "") + ("Z" if s.endswith("Z") else ""),
                     "title": title.group(1).strip() if title else "", "attendees": people})
meetings.sort(key=lambda m: m["start"])
for i, m in enumerate(meetings): m["id"] = f"m{i}"
json.dump(meetings, open("meetings.json", "w"), indent=1)
print(len(meetings), "events")
EOF
```

  Keep only the date window the user asked for (default: today through 7 days ahead). A start ending in `Z` is UTC (Google exports use UTC): convert it to the user's time zone, and label the zone in the output. A start without `Z` is already local to the calendar.
- **CSV export:** read it with the `csv` module. Find the start, title and attendee columns by their headers (Outlook uses `Subject`, `Start Date`, `Start Time`, `Required Attendees`, `Optional Attendees`). Attendee cells hold several people separated by `;`; take every email address in them.
- **Calendar tool:** list events in the window and map each event's start, summary and attendees (email, display name, response status) to the same shape. Skip events the user declined.

### 2. Keep the booked calls and group them by company

- Drop attendees who declined, rooms and resources (emails containing `resource.calendar` or `calendar.google.com`), and the user's own domain.
- **Webmail** (gmail.com, googlemail.com, outlook.com, hotmail.com, live.com, yahoo.com, icloud.com, me.com, proton.me, protonmail.com, aol.com): the company is unknown. If the meeting title names a company ("Acme <> Monid", "Intro: Acme"), use that and mark it `from title`. Otherwise put the attendee under "Couldn't place" in the output and ask the user.
- A meeting with no outside attendees left is internal: skip it and count it.
- Group the rest by email domain. One company can have several meetings; list them all under that company.

### 3. Resolve each company (paid, $0.003)

Guess the company name from the domain: drop the TLD and a leading `get`, `try`, `use`, `join`, `go`, `hey`, `with`, or `make` and a trailing `hq`, `app` or `labs` (getclay.com → Clay, makenotion.com → Notion, linear.app → Linear). If the meeting title names the company, prefer that.

```bash
monid run -p ploid -e /linkedin/company --query '{"search":"Linear"}' --wait 60 --save co-linear_app.run.json > /dev/null
```

Read `.output.data.element`: `name`, `universalName` (the LinkedIn slug), `website`, `employeeCount`, `employeeCountRange`. **Searching by the domain itself returns 404** (tested on linear.app and makenotion.com); always search by name. A 404 is free.

When the meeting title names companies ("Intro: Linear x <user's company>"), ignore the user's own company and use the other one.

**Check it is the right company.** Reduce both to a bare domain first: drop `https://`, `www.`, any path and any `?query` (`https://www.clay.com/?utm=linkedin` → `clay.com`). Accept when the two are equal. When it differs (tested: "Notion" resolves to notion.com while staff email from makenotion.com), accept only after step 4 finds the attendee at that company, and say "company matched by attendee profile". When neither holds, the name is probably someone else's (common words like Linear, Clay or Unit have namesakes): search once more with a fuller name from the meeting title, the attendee's signature or the domain (`"Linear App"`, `"Clay Labs"`; the endpoint returns one company per call, not a list), then mark the company "not resolved" and continue the map with the guessed name, flagged as such. Use `name` and keep `universalName` (step 6 needs it) from here on.

The count and the range can disagree (tested: Vercel 1,095 people listed, range 501–1,000; Linear 215 listed, range 51–200). Report the count as "people on LinkedIn" and the range as "company-stated size". **Size** for the flag rules is the company-stated range: small when its upper end is 200 or less. Use the count only when there is no range.

### 4. Find each attendee (free)

```bash
monid run -p sft -e /free/linkedin/search -i '{"keywords":"Karri Saarinen","company":"Linear","limit":5}' --wait 90 --save att-m0-0.run.json > /dev/null
```

Rows are `.output.people[]` with `name`, `headline`, `title`, `company`, `location`, `linkedinUrl`. Keep the rows whose name matches and whose company passes the name match in step 5. Several matching rows (copycat profiles exist for well-known people; tested: three for one CEO): step 6 reads each one, up to 3, and keeps the one whose current position is at the resolved company ID, then the one with the most followers. Name the others "other profiles with this name" without URLs. Ploid fallback: `{"filters":{"keywords":"Karri Saarinen","currentCompany":"Linear"},"limit":5}`. No name in the calendar (bare email only): skip the search, show the email in the map, and do not guess a name from the address. 404: "attendee not found on LinkedIn"; the meeting still gets a map.

### 5. Map the growth team (free, 3 searches per company)

One at a time, all with the resolved company name:

```bash
monid run -p sft -e /free/linkedin/search -i '{"title":"Growth","company":"Linear","limit":10}' --wait 90 --save team-linear-growth.run.json > /dev/null
monid run -p sft -e /free/linkedin/search -i '{"title":"Marketing","company":"Linear","limit":10}' --wait 90 --save team-linear-marketing.run.json > /dev/null
monid run -p sft -e /free/linkedin/search -i '{"title":"CEO","company":"Linear","limit":5}' --wait 90 --save team-linear-ceo.run.json > /dev/null
```

A 404 on one search means none found for that title; it is not an error.

**Name match (a first pass only).** Keep a row if its company (for Ploid rows, the part of the headline after "—" or " at ") equals the resolved name or the email domain, compared lowercased with punctuation removed, so "Linear", "Linear.app" and "linear.app" all match. Drop rows at other names ("PBC Linear", "Linear Technology") and list those companies in one line. **This does not remove namesakes**: unrelated companies called exactly "Linear" or "Clay" pass (tested). Step 6 removes them. Merge the three searches and the attendees, and dedupe by `linkedinUrl`.

**Keep only growth roles.** Keep a title if it contains growth, marketing, demand gen, lifecycle, acquisition, performance marketing, brand, content, community, SEO, PLG, GTM or CMO, **and** none of: sales, account executive, AE, SDR, BDR, revops, partnerships, customer success, recruiter, talent, chief of staff, assistant, advisor, investor, engineer (keep "Growth Engineer" only), intern. Keep CEO and founders only when the title *is* that role ("CEO", "Co-founder & CEO", "Founder"), not when it mentions one ("Executive Assistant to the CEO"). The attendees always stay, whatever their title.

### 6. Verify the employer of senior people (paid, $0.003 each)

Give each kept person a provisional flag (step 7). Then, one at a time, read the profile of every provisional **decision maker** and **influencer**, and of the CEO or founder rows, up to 6 per company, most senior first:

```bash
monid run -p ploid -e /linkedin/profile --query '{"url":"<linkedinUrl>"}' --wait 60 --save prof-<slug>.run.json > /dev/null
```

`.output.data.positions[]` has `title`, `companyName`, `companyUniversalName`, `companyId`, `current`. The person is **verified** when a `current` position has `companyUniversalName` equal to the `universalName` from step 3 (or `companyId` equal to its `id`). Not verified: drop them from the map and add one line, "dropped N namesakes at other companies called <name>". Use the verified position's `title` (the search title can be stale). People not read (team level, or past the cap of 6) stay, with `verified` = `no` in the CSV and "(not verified)" after their title in the map. With a paid budget of 0, skip this step and mark everyone "not verified".

The free profile (`sft /free/linkedin/enrich`) gives the company as plain text only, so it cannot tell two companies with the same name apart; do not use it for this step.

### 7. Flag the key decision makers

Give each person one flag, by title and size (step 3: the company-stated range; unknown counts as over 200):

| Flag | Rule |
|---|---|
| **Decision maker** | CMO, CGO, chief growth or marketing officer; VP, SVP or Head of Growth, Marketing or Demand Gen with no qualifier after it (not "Head of Field Marketing" or "Head of Marketing, EMEA", which are parts of the function); the CEO or a founder when the company is small (200 or fewer), or when no growth or marketing decision maker was found |
| **Influencer** | Director or Senior Manager in a growth role; Head, Lead or Leader of a part of the function (Head of Content, Lifecycle Lead, Head of Field Marketing, Head of Marketing EMEA); the CEO or founders at companies over 200 people, when a growth or marketing decision maker exists |
| **Team** | Everyone else kept in step 5 |

Run the flags before step 6 (to choose whom to verify) and again after it (verified titles can change a flag).

Mark `in meeting` for attendees. Then write one line of **meeting read** per company:
- a decision maker is in the meeting: "<name> (<title>) decides; they're in the call";
- none is: "Nobody who signs is in the call; <name> (<title>) likely decides. Ask who else should see it". Two or more decision makers: name up to two, "<A> (<title>) or <B> (<title>) likely decides";
- none was found: "No growth or marketing lead found on LinkedIn; ask the attendee who owns growth".

### 8. Hiring check (paid, $0.00013 per company; skip if the budget is 0)

```bash
monid run -p crawl4ai -e /linkedin/jobs -i '{"query":"Linear marketing","location":"United States","posted":"month","limit":25}' --wait 120 --save jobs-linear.run.json > /dev/null
```

Listings are `.output.rows[]` with `title`, `company`, `posted_on`, `url`. The query is matched loosely, so keep only listings whose `company` equals the resolved name exactly, and whose title is a growth role (step 5 list). Dedupe by title (one listing per city). Report up to 3 as a talking point: "Hiring: Growth Marketing Lead (posted 2026-12-03)". None: "No growth or marketing listing found on LinkedIn in the last 30 days (one search; weak evidence)". A same-name company can post too: if a listing's location is far from every office in the step 3 `locations`, leave it out.

### 9. Write the maps (see Deliverable)

Order people within a company: decision makers, then influencers, then team; inside each, C-level, SVP, VP, Head, Director, Senior Manager, Manager, then others; ties by verified first, then name. Write table cells with any `|` replaced by `/`.

## If a step fails

- Free search rate limited past the retries, or the free daily tier used up: use Ploid within the paid budget and say which searches were paid:
  `monid run -p ploid -e /linkedin/search -i '{"filters":{"title":"Growth","currentCompany":"Linear"},"limit":10}' --wait 60 --save …` ($0.005 per started block of 10; zero results free). Rows are `.output.data.items[]` with `fullName`, `headline` ("Title — Company" or "Title at Company"), `location`, `profileUrl`; split the headline into title and company before steps 5 and 6. For an attendee, put the name in `"keywords"` inside `filters`.
- Paid budget used up too: finish the companies you can, list the rest as "not mapped yet" with the reason, and offer to finish later.
- Company not resolved: map with the guessed name, flag the map "company not confirmed", and treat the size as unknown.
- Calendar tool not available or not authorized: ask for an export or a pasted list. Do not try to set up a calendar connection yourself.
- More than 7 companies with the default budget: map in meeting order and stop at the budget; never skip the earliest meetings.

## Pitfalls

- Search by the company name, never by domain, and never search people by name alone (namesakes).
- Common-word company names (Linear, Clay, Unit, Notion) collide with other companies in both the company and the people search. The name match in step 5 cannot fix this; only the company-ID check in step 6 can. In testing, without it, three CEOs of unrelated "Linear" companies and two of unrelated "Clay" companies landed in the maps.
- One person can show under two companies (a founder who also advises elsewhere). Use the row whose company matches.
- Never message anyone and never change the calendar. Everything is prep for the user.

## Deliverable

- `pitch-prep.md`, meetings in time order. Per company:

  ```markdown
  ## Linear — Tue Dec 15, 10:00 ("Intro call")
  linear.app · 215 people on LinkedIn (company-stated 51–200) · Hiring: Growth Marketing Lead (posted 2026-12-03)
  Meeting read: Karri Saarinen (CEO) decides; they're in the call.

  | Flag | Name | Title | Location | LinkedIn | In meeting |
  |---|---|---|---|---|---|
  | Decision maker | Karri Saarinen | CEO & Co-founder | San Francisco | linkedin.com/in/… | yes |
  | Influencer | … | Head of Brand | … | … | |

  Talking points: two lines tying the user's pitch to what the map and hiring show.
  ```

  Then a short "Couldn't place" list (webmail attendees, unresolved companies) and "Skipped: N internal meetings".
- `growth-maps.csv`, written with a CSV library: `meeting_start, company, company_website, employee_count, size_range, flag, name, title, location, linkedin_url, in_meeting, verified, source`. `verified` is `yes` (company ID matched in step 6) or `no`; `source` is the endpoints the row came from, for example `sft search; ploid profile`.
- `bill.md`: the bill (see Report the bill).
- Chat reply: one line per company (meeting time, decision maker, whether they're in the call, hiring), the "Couldn't place" list, and the bill. Say the flags come from titles and size, not inside knowledge.

## Report the bill

List every call, including free, failed and 404 calls, with endpoint, company, result (200, 404 or rate limited) and billed cost from `.billing.reportedCost.value` (micro-dollars; divide by 1,000,000). Free calls are $0 but count toward the daily limits. Then give the total and the cost per company mapped, and say which searches fell back to Ploid.

| # | Endpoint | Company | Returned | Billed |
|---|---|---|---|---|
| 1 | ploid /linkedin/company | Linear | resolved, 215 people | $0.003 |
| 2 | sft /free/linkedin/search | Linear | attendee found | $0 |
| 3 | sft /free/linkedin/search × 3 | Linear | 14 people, 6 kept | $0 |
| 4 | ploid /linkedin/profile × 4 | Linear | 4 verified | $0.012 |
| 5 | crawl4ai /linkedin/jobs | Linear | 1 growth listing | $0.00013 |

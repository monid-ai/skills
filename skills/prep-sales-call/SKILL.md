---
name: prep-sales-call
version: 0.3.1
description: Reads the user's calendar and, for every booked call with an outside company, maps that company's growth team (growth, marketing and the CEO) from free LinkedIn searches and flags the key decision makers, with optional TypeSafe Jev scores (on by default, a fraction of a cent) for each person's likelihood of deciding and each company's fit. Takes a pasted list of meetings, a calendar export (ICS or CSV), or a connected calendar tool if the agent has one. Outputs one growth-team map per company, in meeting order. Use for "prep me for this week's calls", "read my calendar and map the growth team for every booked call", "who decides at the companies I'm meeting", "prep me for tomorrow's sales call". Free Monid endpoints first (sft), Ploid paid only as a fallback.
---

# Prep sales call

In: the user's booked calls, in any of these forms:
- **A pasted list**, for example "Tue 10:00 Intro, Karri Saarinen <name@linear.app>".
- **A calendar export**: an `.ics` file (Google Calendar: Settings, Import & export, Export; Outlook: Save calendar) or a CSV with a start time, a title and attendee emails.
- **A connected calendar tool** (optional): if the agent already has a calendar tool, such as a Google Calendar MCP with `list_events`, read the events from it. Read only; never create, change or answer events.

Out: `prep-sales-call.md`, one growth-team map per company in meeting order, with the key decision makers flagged and whether they are in the meeting. Also `growth-maps.csv`, one row per person, and `bill.md`.

Typical run, 2–3 companies: 5–8 minutes, up to 15 when the free search is rate limited. Cost per company: $0.003 to resolve it, $0.01 for the two leadership searches, up to $0.018 to verify the employer of the senior people (6 profile reads at $0.003; 8 at companies over 1,000), $0.003 per attendee profile, $0.00013 for a hiring check; the other people searches are free. The optional Jev scores add about $0.0001–0.0004 per run. About $0.035 per company, or about $0.05 when the free search is rate limited and falls back to Ploid (tested: $0.074, $0.082 and $0.089 for two companies). Nothing is sent to anyone.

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

**Rate limited.** A free call can be refused before it runs: the CLI exits 1, prints `Rate limited on sft /free/… Retry after N s`, and the `--save` file holds only `{"error":{"code":"RATE_LIMITED",…}}` (no `providerResponse`, nothing billed). Check `.error` in the saved file before `.providerResponse`. The free LinkedIn and social tools share one 50/hour and 200/day bucket per workspace, and every agent on the same key draws from it; free email has its own limits and can lock for close to an hour. Run calls one at a time, never in parallel. If the stated wait is over 5 minutes, stop using that tool at once, without retrying. Otherwise wait the stated seconds and retry: the first call plus at most 2 retries. On a busy key the wait grows (1–4 s, then about 60–70 s), so leave about 70 s between free calls once you have been refused. After the 3rd refusal, or a stated wait over 5 minutes, stop using that tool for the rest of the run, for every remaining person, not just this call: use the paid fallback within the user's paid budget (see Ask first), otherwise deliver what you have and offer to finish later.

## Ask first (only if missing; accept "go")

1. The calendar: a pasted list, a file, or "use my calendar" (only if the agent has a calendar tool). With a tool, the window: default the next 7 days.
2. The user's own email domain and company name, so their colleagues are not mapped. If not given, take the domain from the organizer of most events or the user's own address in the export; in a pasted list, the non-webmail domain that appears in the most meetings. Say which domain you assumed.
3. What the user pitches, in one line. Used for the talking points only.
4. Paid budget. Default $0.15 (enough for about 3 companies even when the free search is busy): company resolution, employer checks and hiring checks, plus search fallbacks. "0" means free only: skip resolution, verification and the hiring check, label every row "not verified", and say the size is unknown. "Go" accepts the default.
5. Jev scoring: on by default (about $0.0001–0.0004 a run, a fraction of a cent). "Off" skips step 9. "Fully $0" turns Jev off and sets the paid budget to 0.

## Budget

All prices are as of 2026-12-14 and can change. Run `monid inspect` on each paid endpoint before its first run in a session and use the price it shows.

### Free first, paid as fallback

| Step | Free (default) | Paid |
|---|---|---|
| Resolve the company, headcount, website | — | `ploid /linkedin/company`, $0.003 per company found (a miss is free) |
| Find the attendee | `sft /free/linkedin/search` | fallback: `ploid /linkedin/search`, $0.005 per started block of 10 |
| Growth leaders (2 searches per company) | — (free path: two narrower free searches) | `ploid /linkedin/search` with lists of executive and head titles, $0.005 each |
| Growth team (2 searches, plus CEO at small companies) | `sft /free/linkedin/search` | fallback: `ploid /linkedin/search`, $0.005 per search |
| Verify the employer of senior people | — | `ploid /linkedin/profile`, $0.003 per person (up to 6 per company) |
| Hiring for growth or marketing (talking point) | — | `crawl4ai /linkedin/jobs`, $0.00013 per call |
| Score decision-maker likelihood and company fit (optional, on by default) | — | `typesafe /systemone` (Jev), about $0.0001–0.0004 per run |

### Limits (say these to the user)

- **Free search: 10 people per search.** Each company uses 3–4 free searches (attendee, growth, marketing, and CEO at small companies) plus two paid leadership searches. The free search allows 30 a day per workspace, and all free LinkedIn and social tools together allow 50/hour and 200/day per workspace, shared by every agent on the same key; whichever runs out first stops the free path. That is about 7 companies a day at best. Past that, each search is $0.005 on Ploid, about $0.02 more per company, within the paid budget.
- **Company names collide.** LinkedIn search matches the employer by name, so people at other companies called "Linear" or "Clay" come back (tested: three CEOs of unrelated "Linear" companies). The skill verifies the employer of every senior person by LinkedIn company ID (step 6) and labels the rest "not verified".
- **The map shows people whose LinkedIn title says growth, marketing or CEO at that company.** It misses people with vague titles ("Operator", "Builder"), people without a public profile, and anyone beyond the first 10 results of each search. Big companies (1,000+ people) have more growth and marketing staff than 10 results can show: the map lists the most senior ones found, not the whole team.
- **Decision-maker flags are rules on titles and company size, and Jev scores are a judgment on the same public facts; neither is inside knowledge.** Say so in the output.
- No emails or phones in this skill. Use `find-me-customers` step 6 if the user wants them.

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

When the meeting title names companies ("Intro: Linear x Acme", when the user works at Acme), ignore the user's own company and use the other one.

**Check it is the right company.** Reduce both to a bare domain first: drop `https://`, `www.`, any path and any `?query` (`https://www.clay.com/?utm=linkedin` → `clay.com`). Accept when the two are equal. When it differs (tested: "Notion" resolves to notion.com while staff email from makenotion.com), accept only when the attendee's profile (step 6 reads it) has a current position at this company's `universalName`, or, if that profile shows no positions, when the name guess and the meeting title both point to this company; say which ("company matched by attendee profile" or "company matched by name and meeting title"). When neither holds, the name is probably someone else's (common words like Linear, Clay or Unit have namesakes): search once more with a fuller name from the meeting title, the attendee's signature or the domain (`"Linear App"`, `"Clay Labs"`; the endpoint returns one company per call, not a list), then mark the company "not resolved" and continue the map with the guessed name, flagged as such. Use `name` and keep `universalName` (step 6 needs it) from here on.

The count and the range can disagree (tested: Vercel 1,095 people listed, range 501–1,000; Linear 215 listed, range 51–200). Report the count as "people on LinkedIn" and the range as "company-stated size". `employeeCountRange` is an object, `{"start": 51, "end": 200}`. **Size** for the flag rules is the company-stated range (small when `end` is 200 or less), except when the count is more than twice `end`: then the range is stale and the count decides (tested: Notion lists 6,796 people against a stated 501–1,000). Use the count when there is no range.

### 4. Find each attendee (free)

```bash
monid run -p sft -e /free/linkedin/search -i '{"keywords":"Karri Saarinen","company":"Linear","limit":5}' --wait 90 --save att-m0-0.run.json > /dev/null
```

Rows are `.output.people[]` with `name`, `headline`, `title`, `company`, `location`, `linkedinUrl`. Keep the rows whose name matches and whose company passes the name match in step 5. Several matching rows (copycat profiles exist for well-known people; tested: three for one CEO): step 6 reads each one, up to 3, and keeps the one whose current position is at the resolved company ID, then the one with the most followers. Name the others "other profiles with this name" without URLs. Ploid fallback: `{"filters":{"keywords":"Karri Saarinen","currentCompany":"Linear"},"limit":5}`. No name in the calendar (bare email only): skip the search, show the email in the map, and do not guess a name from the address. 404: "attendee not found on LinkedIn"; the meeting still gets a map.

Read each found attendee's profile now with the step 6 call (it does not count toward step 6's cap): step 3 may need it to accept the company, and step 6 uses it to verify the attendee.

### 5. Map the growth team (2 paid leadership searches, 2–3 free searches per company)

One at a time, all with the resolved company name.

**a. Leaders (paid, 2 searches at $0.005).** The plain "Growth" and "Marketing" searches return mostly individual contributors; at a company of hundreds they never reach the CMO (tested: Vercel's CMO appeared only here). The free search takes one title; Ploid takes a list. Run the executive titles and the head titles separately, because ten "Head of …" rows can fill one search before any CMO appears (tested at Notion):

```bash
monid run -p ploid -e /linkedin/search -i '{"filters":{"title":["Chief Marketing Officer","CMO","Chief Growth Officer","VP Marketing","VP of Marketing","Vice President of Marketing","VP Growth","VP of Growth","SVP Marketing"],"currentCompany":"Vercel"},"limit":10}' --wait 60 --save team-vercel-execs.run.json > /dev/null
monid run -p ploid -e /linkedin/search -i '{"filters":{"title":["Head of Marketing","Head of Growth","Head of Growth Marketing","Head of Demand Generation"],"currentCompany":"Vercel"},"limit":10}' --wait 60 --save team-vercel-heads.run.json > /dev/null
```

The executive search often returns only namesakes (tested: Notion lists no CMO or VP; the two rows were at "Notion Systems" and "NOTION GROUP LLC"); the name match and step 6 remove them, and the map then says "no CMO or VP of marketing listed on LinkedIn".

Rows are `.output.data.items[]` with `fullName`, `headline` ("Title — Company"), `location`, `profileUrl`. With a paid budget of 0, run two free searches instead, `{"title":"Head of Marketing",…}` and `{"title":"VP Marketing",…}`, and say the leadership search was free and narrower.

**b. Team (free).**

```bash
monid run -p sft -e /free/linkedin/search -i '{"title":"Growth","company":"Vercel","limit":10}' --wait 90 --save team-vercel-growth.run.json > /dev/null
monid run -p sft -e /free/linkedin/search -i '{"title":"Marketing","company":"Vercel","limit":10}' --wait 90 --save team-vercel-marketing.run.json > /dev/null
```

**c. CEO (free), only when the company is small (step 3) or its size is unknown:** `{"title":"CEO","company":"Linear","limit":5}`. At larger companies the CEO search returned mostly self-declared or namesake "CEOs" (tested: 4 of 6 profile reads at Notion went to them); the CEO enters the map only as an attendee or from (a).

A 404 on one search means none found for that title; it is not an error.

**Name match (a first pass only).** Keep a row if its company (for Ploid rows, the part of the headline after "—" or " at "; for free rows whose `company` itself reads "Team — Company", such as "Growth — Notion", the part after "—") equals the resolved name or the email domain, compared lowercased with punctuation removed, so "Linear", "Linear.app" and "linear.app" all match. Drop rows at other names ("PBC Linear", "Linear Technology") and list those companies in one line. **This does not remove namesakes**: unrelated companies called exactly "Linear" or "Clay" pass (tested). Step 6 removes them. Merge all the searches and the attendees, and dedupe by `linkedinUrl`.

**Keep only growth roles.** Keep a title if it contains growth, marketing, marketer, demand gen, lifecycle, acquisition, brand, content, community, SEO, PLG or CMO, **and** none of these whole words or phrases: sales, account executive, AE, SDR, BDR, revops, partnerships, channel partner, customer success, recruiter, talent, chief of staff, assistant, advisor, investor, finance, analyst, data scientist, consultant, intern. A title containing "Partner Marketing" is marketing and stays, even if it also says partnerships. Drop test and placeholder profiles: a name or title containing "test", or a name that is not a person's name. Exceptions: an engineer title that also says growth ("Growth Engineer", "Software Engineer, Growth") stays as team; a Head, Director, VP or Chief title whose function includes growth or marketing ("Director of Growth and Sales", "VP Marketing & Sales") stays despite the exclusion word. A title that is a sentence rather than a role ("Launching Clay for Marketing !!!") goes. Count the rows the role filter removed and list their titles in one line under the map. Keep CEO and founders only when the title *is* that role ("CEO", "Co-founder & CEO", "Founder"), not when it mentions one ("Executive Assistant to the CEO"). The attendees always stay, whatever their title.

### 6. Verify the employer of senior people (paid, $0.003 each)

Give each kept person a provisional flag (step 7). Then, one at a time, read the profile of every provisional **decision maker** and **influencer**, and of the CEO or founder rows, up to 6 per company (8 when the company is over 1,000 people), most senior first (C-level, SVP, VP, Head, Director, Senior Manager, Lead; at the same level, provisional decision makers before influencers, then rows from the leadership search, then search order). Read only one of several rows with the same name and title. At companies over 200 people, read a row that pairs "Co-founder" with another title ("Co-Founder, Head of Growth") after the others at its level; such rows were namesakes in testing. Attendee and copycat reads from step 4 do not count toward the cap, and neither do reads that turn out to be namesakes, up to 10 reads per company in total (tested: 4 of 6 capped reads at Clay went to namesakes). "Over 1,000 people" here and "over 50" below use the size from step 3.

```bash
monid run -p ploid -e /linkedin/profile --query '{"url":"<linkedinUrl>"}' --wait 60 --save prof-<slug>.run.json > /dev/null
```

`.output.data.positions[]` has `title`, `companyName`, `companyUniversalName`, `companyId`, `current`. The person is **verified** when a `current` position has `companyUniversalName` equal to the `universalName` from step 3 (or `companyId` equal to its `id`). Use the verified position's `title` (the search title can be stale).

- **The ID check proves the claim, not the person.** Anyone can list a famous company on their profile (tested: a "CEO of Notion" in a small town with almost no followers passed it). For CEO, founder and C-level titles, also require `followerCount` of 500 or more at companies over 50 people, and when several people verify with the same C-level title, keep the one with the most followers and call the others "other profiles claiming this title". Below the threshold: drop with "unconfirmed self-listed title".
- **Not verified, with the reason:** current position at another `universalName` → "namesake at another company called <name>"; position with null `companyUniversalName` and `companyId` → "company not identifiable"; the role at this company has ended (`current` false) → "left <name>"; no positions at all → "profile shows no positions". Drop all of these from the map and list the counts by reason in one line.
- **Attendees always stay**, verified or not. An attendee who fails the check stays with the reason shown. **Founders with hidden positions:** a profile with no positions but 10,000 or more followers and a headline that names the company ("Co-founder & CEO at Notion") counts as verified, marked "verified by headline". Without that, "profile shows no positions". People not read (team level, or past the cap of 6) stay, with `verified` = `no` in the CSV and "(not verified)" after their title in the map. With a paid budget of 0, skip this step and mark everyone "not verified".

The free profile (`sft /free/linkedin/enrich`) gives the company as plain text only, so it cannot tell two companies with the same name apart; do not use it for this step.

### 7. Flag the key decision makers

Give each person one flag, by title and size (step 3: the company-stated range; unknown counts as over 200):

| Flag | Rule |
|---|---|
| **Decision maker** | CMO, CGO, chief growth or marketing officer; VP, SVP or Head of Marketing, Growth, Growth Marketing, Growth & Demand or Demand Gen (Demand Generation), with no region, segment or channel in the title; a title that joins marketing or growth with another function also counts ("Head of Growth & Data", "Head of Developer Relations and Marketing") ("Head of Growth Marketing" counts; "Head of Field Marketing", "Head of Product Marketing", "Head of Marketing, EMEA", "Head of Growth Product" do not); the CEO or a founder when the company is small (200 or fewer). At a larger company the CEO is a decision maker only when step 5a found no marketing or growth leader at all |
| **Influencer** | Director, Senior Director, or a title that starts with "Senior Manager", in a growth role; any other Head, Lead or Leader title in marketing or growth (a region, segment, channel or sub-function: Head of Content, Lifecycle Lead, Head of Field Marketing, Head of Marketing APJ, Head of Product Growth, Head of Brand & Integrated Marketing, Head of Marketing Strategy & Operations); the CEO or founders at companies over 200 people |
| **Team** | Everyone else kept in step 5 (managers, including "Senior Field Marketing Manager", specialists, marketers) |

A founder title combined with a function ("Co-Founder, Head of Growth") is flagged by the function at companies over 200 people. An attendee known only by email is team, marked in the meeting. With Jev skipped, drop the "Jev decides" column and write "Jev: skipped" in place of the fit in the header line.

Run the flags before step 6 (to choose whom to verify) and again after it (verified titles can change a flag).

Mark `in meeting` for attendees. Then write one line of **meeting read** per company:
- a decision maker is in the meeting: "<name> (<title>) decides; they're in the call";
- the CEO or a founder of a larger company is in the meeting, but the decision maker is not: "<CEO name> (CEO) is in the call and can sponsor it; <name> (<title>) likely owns the budget. Ask <CEO first name> to bring them in". With two decision makers: "<A> (<title>) or <B> (<title>) likely owns the budget";
- none is: "Nobody who signs is in the call; <name> (<title>) likely decides. Ask who else should see it". Two or more decision makers: name up to two, "<A> (<title>) or <B> (<title>) likely decides";
- none was found: "No growth or marketing lead found on LinkedIn; ask the attendee who owns growth".

### 8. Hiring check (paid, $0.00013 per company; skip if the budget is 0)

```bash
monid run -p crawl4ai -e /linkedin/jobs -i '{"query":"Linear marketing","location":"United States","posted":"month","limit":25}' --wait 120 --save jobs-linear.run.json > /dev/null
```

Listings are `.output.rows[]` with `title`, `company`, `posted_on`, `url`. The query is matched loosely, so keep only listings whose `company` equals the resolved name exactly, and whose title is a growth role (step 5 list). Dedupe by title (one listing per city). Report up to 3 as a talking point: "Hiring: Growth Marketing Lead (posted 2026-12-03)". None: "No growth or marketing listing found on LinkedIn in the last 30 days (one search; weak evidence)". A same-name company can post too; when a listing looks unrelated to the company (a different industry in the title), leave it out and say so. Do not filter by office location: remote and field roles are listed far from any office (tested: a real Clay listing in San Francisco, while LinkedIn lists Clay's office as New York). Pick the 3 newest.

### 9. Jev scores (optional, on by default; about $0.0001–0.0004 a run)

One call scores every mapped person (how likely they are to decide on buying the user's pitch) and every company (how good a fit it is right now). Skip this step when the user chose a fully $0 run; the map then shows the rule flags only and "Jev: skipped". Run it after steps 6 and 8, so namesakes are gone and the hiring signal is known.

Save `people.json`, a list of `{"company", "title", "in_meeting": true|false}` for every person left in the maps (no names or URLs), in any fixed order (keep a parallel list of names in the same order, so `p<i>` maps back to a person), and `companies.json`, a list of `{"company", "size_range" (for example "201-500", or "unknown"), "description" (first 300 characters of the step 3 `description`), "hiring"}`. For `hiring`, pass the listings when step 8 found some; when it found none, pass "unknown (one job search, no matching listing; this says nothing about need)", so a missed search does not read as a lack of need. Edit `PITCH`:

```bash
python3 - <<'EOF'
import json
PITCH = "launch videos for developer-tool startups"   # what the user pitches
people, companies = json.load(open("people.json")), json.load(open("companies.json"))
cid = {c["company"]: f"c{i}" for i, c in enumerate(companies)}
dm = {"true": f"This person would make the final call on buying {PITCH} at their company: given the company's size, their title owns this budget (for example the CEO or a founder at a company of about 200 or fewer, or the top marketing or growth leader at a larger one).",
      "false": "Someone else would make the call: the person is junior, in an adjacent function, leads only part of marketing or growth, or the company is large enough that a more senior leader decides."}
fit = {"true": f"The company is a good fit for {PITCH}: it is that kind of company, at a size where it would buy this from outside rather than do it in-house, and nothing in its signals argues against a need now. Judge mainly from what kind of company it is and its size; treat hiring or launches as a bonus, never their absence as a reason against.",
       "false": "The company is the wrong kind, too large (does this in-house) or too small to pay, or shows no current need."}
state = {"pitch": PITCH,
         "companies": {cid[c["company"]]: c for c in companies},
         "people": {f"p{i}": {"company": cid[p["company"]], "title": p["title"], "in_meeting": p["in_meeting"]} for i, p in enumerate(people)}}
q = {f"p{i}": {"type": "noul", "instructions": f"Judge only person p{i}. How likely is this person to be the one who decides whether their company buys this pitch?", "criteria": dm} for i in range(len(people))}
q.update({c: {"type": "noul", "instructions": f"Judge only company {c}. How good a fit is this company for the pitch right now?", "criteria": fit} for c in cid.values()})
json.dump({"model": "jev-latest", "state": state, "questions": q}, open("jev-map.json", "w"))
print(len(q), "questions")
EOF
monid run -p typesafe -e /systemone -f jev-map.json --wait 90 --save jev-map.run.json > /dev/null
```

Scores are `.output.answers.p<i>.noul` (person i in `people.json`) and `.output.answers.c<i>.noul` (company i), 0 to 1. Tested: 42 people and 2 companies in one call, 6.5 s, $0.00035. At a 51–200 person company Jev put the CEO top (0.86) and the head of marketing second (0.62); juniors and sales titles scored 0.06–0.18. Jev judges the title it is given, so it scores a namesake CEO as high as the real one: never run it before step 6.

Tested on Linear and Supabase with no hiring listings found: fit 0.31 and 0.32 when "no listing" was passed as a signal, 0.70 and 0.67 with the wording above.

When the user's pitch names a kind of company ("developer-tool startups") and the company is far larger, a fit below 0.4 is the expected, honest answer (tested: Notion 0.24, Vercel 0.39 for that pitch); say so in the talking points rather than hiding the call. Jev can also rate a rule decision maker low (tested: 0.20 for a Head of Growth & Demand); the flag stays, the score is shown as is.

**How Jev changes the map.** Add `jev_dm` to each person and `jev_fit` to each company. Inside each flag, order people by `jev_dm` (this replaces the seniority order of step 10 when Jev ran). The flags stay rule-based; when the person Jev scores highest at a company (0.6 or more) is not a rule decision maker, add to the meeting read: "Jev rates <name> (<title>) most likely to decide (<score>)". Put the company score in the header line as "Fit for <pitch>: <score> (Jev)", and in the talking points say plainly when it is below 0.4 ("weak fit right now: <the reason the facts suggest>"). Jev error: retry once, then deliver the map without scores and say so.

### 10. Write the maps (see Deliverable)

Order people within a company: decision makers, then influencers, then team; inside each, by `jev_dm` when Jev ran, otherwise C-level, SVP, VP, Head, Director, Senior Manager, Lead, Manager, then others; ties by verified first, then name. Write table cells with any `|` replaced by `/`.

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

- `prep-sales-call.md`, meetings in time order. Per company:

  ```markdown
  ## Linear — Tue Dec 15, 10:00 ("Intro call")
  linear.app (email domain; add "LinkedIn site: <website>" when it differs) · 215 people on LinkedIn (company-stated 51–200) · Hiring: Growth Marketing Lead (posted 2026-12-03) · Fit for launch videos: 0.70 (Jev)
  Meeting read: Karri Saarinen (CEO) decides; they're in the call.

  | Flag | Name | Title | Location | LinkedIn | In meeting | Jev decides |
  |---|---|---|---|---|---|---|
  | Decision maker | Karri Saarinen | CEO & Co-founder | San Francisco | linkedin.com/in/… | yes | 0.86 |
  | Decision maker | … | Head of Marketing | … | … | | 0.62 |

  Talking points: two lines tying the user's pitch to what the map and hiring show.
  ```

  Then a short "Couldn't place" list (webmail attendees, unresolved companies) and one "Skipped" line with counts: internal meetings, cancelled events, events outside the window, declined attendees, rooms. The ICS script drops cancelled events; count them with `grep -c '^STATUS:CANCELLED' calendar.ics` before parsing.
- `growth-maps.csv`, written with a CSV library: `meeting_start, company, company_website, employee_count, size_range, flag, name, title, location, linkedin_url, in_meeting, verified, jev_dm, jev_fit, source`. `jev_dm` and `jev_fit` are blank when Jev was skipped. `verified` is `yes` (company ID matched in step 6), `yes (headline)` (the hidden-positions founder rule) or `no`; `source` is the endpoints the row came from, for example `sft search; ploid profile`.
- `bill.md`: the bill (see Report the bill).
- Chat reply: one line per company (meeting time, decision makers (up to two) and their Jev scores, whether they're in the call, hiring, Jev fit), the "Couldn't place" list, and the bill. Say the flags and scores come from public titles, size and hiring, not inside knowledge.

## Report the bill

List every call, including free, failed and 404 calls, with endpoint, company, result (200, 404 or rate limited) and billed cost from `.billing.reportedCost.value` (micro-dollars; divide by 1,000,000). Free calls are $0 but count toward the daily limits. Then give the total and the cost per company mapped, and say which searches fell back to Ploid and whether Jev ran.

| # | Endpoint | Company | Returned | Billed |
|---|---|---|---|---|
| 1 | ploid /linkedin/company | Linear | resolved, 215 people | $0.003 |
| 2 | sft /free/linkedin/search | Linear | attendee found | $0 |
| 3 | ploid /linkedin/search × 2 | Linear | leadership rows | $0.01 |
| 4 | sft /free/linkedin/search × 3 | Linear | growth, marketing, CEO | $0 |
| 5 | ploid /linkedin/profile × 5 | Linear | 4 verified, 1 namesake | $0.015 |
| 6 | crawl4ai /linkedin/jobs | Linear | 1 growth listing | $0.00013 |
| 7 | typesafe /systemone | all companies | people and fit scores | $0.0002 |

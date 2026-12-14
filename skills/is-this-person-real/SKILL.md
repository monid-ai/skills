---
name: is-this-person-real
version: 0.1.0
description: Checks whether someone who contacted you is who they say they are. Takes a screenshot of a DM or email, or a name plus claimed company, title, LinkedIn URL or X handle, cross-checks free LinkedIn search, the free LinkedIn profile and the free X profile, and returns REAL, CHECK, COPYCAT or NOT FOUND with reasons. Handles namesakes and copycat profiles, including when the profile you were sent is the copycat. Use for "is this person real?", "is this recruiter legit?", "check this sender", "does this person actually work at X?". Free Monid endpoints first (sft), Ploid paid only as a fallback.
---

# Is this person real?

In: a screenshot of a message, or text such as "Guillermo Rauch, CEO of Vercel, @rauchg". Out: a verdict card (REAL, CHECK, COPYCAT or NOT FOUND), the evidence for and against, the profile the verdict is about, and the bill.

Typical run: 30–90 seconds, $0, when the free tools are not busy. On a key shared by several agents the free search is often rate limited: expect 3–5 minutes and $0.005 (one paid search) per check (see "Rate limited" below). This skill never contacts the person and never says "fake" about a real, named individual in public. The verdict is about whether the claim checks out.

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

Call pattern for every step:

```bash
monid run -p <provider> -e <endpoint> -i '<json>' --wait 120 --save <name>.run.json > /dev/null
```

Check `.providerResponse.httpStatus` (200 means data in `.output`; 404 means nothing public matched). Cost is `.billing.reportedCost.value` in micro-dollars.

**Rate limited.** A free call can be refused before it runs: the CLI exits 1, prints `Rate limited on sft /free/… Retry after N s`, and the `--save` file holds only `{"error":{"code":"RATE_LIMITED",…}}` (no `providerResponse`, nothing billed). Check `.error` in the saved file before `.providerResponse`. The free LinkedIn and social tools share one 50/hour and 200/day bucket per workspace, and every agent on the same key draws from it; free email has its own limits and can lock for close to an hour. Run calls one at a time, never in parallel. Wait the stated seconds and retry: the first call plus at most 2 retries. On a busy key the wait grows (1–4 s, then about 60–70 s), so leave about 70 s between free calls once you have been refused. After the 3rd refusal, or a stated wait over 5 minutes, stop using that tool for the rest of the run, for every remaining person, not just this call: use the paid fallback within the user's paid budget (see Ask first), otherwise deliver what you have and offer to finish later.

## Ask first (only if missing; accept "go")

1. The claim: name plus company, LinkedIn URL or handle. Required.
2. Paid budget for fallbacks when a free tool is rate limited, per check (one claimed person). Default $0.015: one paid search ($0.005) and up to three paid profile reads ($0.003 each). Several checks in one session get that much each. The paid X read costs $0.10, so ask before using it. "Go" accepts the default.

## Budget

All prices are as of 2026-12-14 and can change. Run `monid inspect` on each paid endpoint before its first run in a session and use the price it shows.

### Free first, paid as fallback

| Step | Free (default) | Paid fallback (only with the user's OK) |
|---|---|---|
| Find the profile | `sft /free/linkedin/search` | `ploid /linkedin/search`, $0.005 per started block of 10 results |
| Read the profile | `sft /free/linkedin/enrich` | `ploid /linkedin/profile`, $0.003 per profile |
| Read the X account | `sft /free/x/profile` | `ploid /socials` with `"platform":"x"`, $0.10 per profile found |

Use paid only when a free tool hit its daily limit. Say which path each fact came from.

### Limits (say these to the user)

- **Public profiles only.** A private, deleted or hidden profile is a 404. NOT FOUND means "no public profile matches the claim", not "this person is a scammer".
- **10 results per search.** A very common name at a large company can have more than 10 matches; the right one may not be in them.
- **Daily caps, per workspace:** free LinkedIn search 30/day, free LinkedIn profile 30/day, all free social and LinkedIn tools together 50/hour and 200/day, every free call together 300/day.
- **Copycats exist.** A second profile with the same name, title and company is common for well-known people. The verdict always names which profile it is about.
- No emails, no phone numbers. This skill does not look them up.

## Steps

1. **Extract the claim.** From the screenshot or text, write down: full name, claimed company, claimed title, claimed location if any, LinkedIn URL if any, X handle if any, email domain if any (the part after @). If the claim has no company and no LinkedIn URL, ask the user for one; a name alone matches strangers.

2. **Find candidate profiles.**
   - LinkedIn URL given: read it first (step 3), then always run the search below with the name and the claimed company, so you can see if a copycat exists. If one of the two is rate limited, do the other while you wait. Never give REAL to a supplied URL without this search: in testing, the supplied profile was a copycat that would otherwise have passed.
   - Otherwise search by name and claimed company:

   ```bash
   monid run -p sft -e /free/linkedin/search -i '{"keywords":"Guillermo Rauch","company":"Vercel","limit":10}' --wait 90 --save search.run.json > /dev/null
   ```

   Rows are `.output.people[]` with `name`, `headline`, `title`, `company`, `location`, `linkedinUrl`. Keep only rows whose name matches the claimed full name (ignore accents and middle names). If none match, try once more with the company's other common name (for example "Meta" and "Facebook", "Notion" and "Notion Labs"). Still none: go to step 5 with "no public profile at the claimed company".

   Do not search by name alone, without a company. In testing, name-only searches for public figures returned private namesakes.

3. **Read every candidate (max 3).** For each matching row:

   ```bash
   monid run -p sft -e /free/linkedin/enrich -i '{"url":"<linkedinUrl>"}' --wait 60 --save profile-1.run.json > /dev/null
   ```

   Note: `followers`, `experience[]` (each with `title`, `company`, `startDate`, `endDate`; `endDate: null` means current), `education`, `bio`, `location`. Work out:
   - Is the claimed role current (an `experience` row at the claimed company with `endDate: null`)? Since when?
   - How deep is the history (number of roles, years covered)?
   - Followers.

4. **Read the X account, only if the user gave a handle, or the message, the LinkedIn `bio` or the user's screenshot shows one.** The free LinkedIn profile has no X field, so usually there is none. Do not guess a handle from the name or the LinkedIn slug, even for a famous person; write "X: not given" and decide without it.

   ```bash
   monid run -p sft -e /free/x/profile -i '{"handle":"rauchg"}' --wait 60 --save x.run.json > /dev/null
   ```

   Takes 10–30 s. Note `displayName`, `bio`, `followers`, `verified`, `joinedAt`, `website`, `location`. The X account supports the claim when its display name matches and its bio or website names the claimed company. A handle that is not a legal X username (letters, digits and underscore, 15 characters max) is rejected by the CLI before a call; record "not an X handle".

5. **Decide.** Apply these rules in order and write each reason down.
   - **Two or more candidates claim the same name and company:** weigh the signals in this order, strongest first: (1) followers, by a wide margin (10× or more); (2) the X account's location and bio agree with this profile and not the other; (3) the paid profile's `isVerified`, `connectionCount` (0 is a red flag) and `memberSince` (newer is weaker), if you used the fallback; (4) a coherent dated history. Do **not** let history length alone decide: in testing, the copycat had the *longer* listed history ("CEO since 2015" at a company the real CEO has led since 2020). Mark the others "copycat or namesake profile". If the signals split, the verdict is CHECK.
   - **COPYCAT — the real <name> is elsewhere:** the profile the user was sent (or that sent the message) loses the comparison above to another profile with the same name and company. The card is about the supplied profile, described by location and followers; the "Other profiles" line gives the real one's URL, because the user needs it to compare. Treat it like "likely impersonation": tell the user not to act on the message.
   - **REAL:** a profile at the claimed company with the claimed role (or a close title) current, and at least one of: X account consistent with it; a history longer than a year; email domain equal to the company's domain.
   - **CHECK:** a profile exists, but something disagrees: the role ended (`endDate` set), the title is different in kind (claims "Head of Partnerships", profile says "Sales Intern"), the profile has one role and very few followers, the X account names a different company, the X account joined in the last 90 days, or the message came from a free webmail address while claiming a corporate role. When the message also pushes for money, a signature, a login or urgency, add to the card: "Verify through a channel you already trust before you act."
   - **NOT FOUND:** no public profile at the claimed company matches the name. On its own this is not proof of fraud: the person may have a private profile or use another name. Upgrade it to **NOT FOUND — likely impersonation** when it comes with any of: the message is from a free webmail address (gmail.com, outlook.com, yahoo.com, proton.me) while claiming a corporate role; the name belongs to a well-known person who works elsewhere (see step 5a); or the message pushes for money, a signature, a login or urgency.
   - **5a. Famous-name check (only when NOT FOUND):** one free search by name only, `{"keywords":"<First Last>","limit":5}`. If a row has the same name at a different, well-known company, read it (step 3). If it has far more followers than any match at the claimed company, write: "The well-known <name> is <title> at <company>, not <claimed company>." Do not use this search to confirm anyone; name-only searches mostly return namesakes.
   - The email domain counts as evidence only against a known company domain: the company's `website` from its profile or your own knowledge (vercel.com for Vercel). A matching corporate domain is a point for; webmail with a corporate claim is a point against.
   - Never decide from the headline alone. Use the dated `experience` rows. Headlines go stale.

6. **Write the verdict card.**

## If a step fails

Paid fallbacks and where their fields are (they differ from the free tools):

- Search: `monid run -p ploid -e /linkedin/search -i '{"filters":{"keywords":"<First Last>","currentCompany":"<company>"},"limit":10}' --wait 60 --save …` ($0.005 per 10; zero results is free). Rows are `.output.data.items[]` with `fullName`, `headline` ("Title — Company"), `location`, `profileUrl`. Zero results can mean the filters are too narrow: retry once with only `keywords` set to the name plus the company word (`"Patrick Collison Notion"`) before calling it NOT FOUND.
- Profile: `monid run -p ploid -e /linkedin/profile --query '{"url":"<url>"}' --wait 60 --save …` ($0.003; note `--query`, not `-i`). Fields are under `.output.data`: `followerCount`, `connectionCount`, `isVerified`, `memberSince`, and `positions[]` with `title`, `companyName`, `startsAt` ("Apr 2020" or "2015"), `endsAt` ("Present" means current) and `current`. `currentPosition` can be a role that ended.
- X: `monid run -p ploid -e /socials -i '{"platform":"x","identifier":"<handle>"}' --wait 60 --save …` ($0.10 if found, 404 free). Fields are under `.output.data.profile`: `displayName`, `bio`, `location`, `followers`, `isVerified`, `joinedDate` (often null; then skip the 90-day rule and say so).

Other failures:

- X 404: "no public X account under that handle". It counts as missing evidence, not as a red flag on its own.
- Screenshot unreadable: ask the user to paste the name, company and handle.

## Pitfalls

- Public figures have copycat profiles with the same name, title and company (tested: a second "Guillermo Rauch, CEO, Vercel" in a different city). Always read every matching candidate.
- `company` is matched loosely: "Notion" also matches "Notion Press Media". Compare the company name in the profile to the claim.
- The free profile can show only one role for a real executive (tested: the real Vercel CEO's free profile has one role and empty education). One role is a reason for CHECK only when followers are also very low and nothing else confirms.
- Do not paste private people's names or URLs into anything public. Keep the card for the user.

## Deliverable

A short card in chat (and `verdict.md` if the user wants a file):

```
Verdict: REAL | CHECK | COPYCAT — the real <name> is elsewhere | NOT FOUND | NOT FOUND — likely impersonation
Claim: <name>, <title> at <company>, <handle or email domain>
Profile it's about: <linkedinUrl>  (claimed role: current since <YYYY-MM> | ended <YYYY-MM>, now <title> at <company>; <n> roles, <followers> followers)
                    — or, for COPYCAT: "the supplied profile, <location>, <followers> followers"   — or "none found at <company>"
X: @<handle>, <followers> followers, joined <YYYY or unknown>, bio "<bio>"   — or "not given" / "no public account"
For: - …
Against: - …
Other profiles with this name: <location>, <followers> followers — copycat or namesake, because …
Cost: $<total from the bill>
```

Do not show a private copycat's or namesake's name or URL to anyone but the user.

## Report the bill

List every call with endpoint, result (200, 404 or rate limited) and billed cost from `.billing.reportedCost.value`. Free calls are $0 but count toward the daily limits.

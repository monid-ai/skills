---
name: ad-image
version: 0.1.1
description: >
  Turns one sentence into an ad image at 2K, 4K or 8K, and translates the
  words on an existing image one text panel at a time, leaving everything
  outside those panels untouched, made with Kling Image 4.0 on Monid. Use when the user wants a product or food
  shot for an ad, an 8K image they can crop for a banner or a billboard, or
  wants a menu, poster or sign translated in place. Also for "make a burger
  ad in 8K", "this menu board in French", "the same poster in Hindi". A
  description or an image plus the words to put on it in, the images and
  ad.md with the text lines and the bill out.
---

# Ad image, any language

In: either a description of the picture (the subject, the setting, the light) or an image whose words should change, plus the resolution, the shape and, for a translation, the target language. Out: the images, downloaded, and `ad.md` (the prompt, the settings, every line of text that should be on each image, and the bill).

Two paths, picked before any paid call:

- **New image**: text in, one to nine images out. Use it for product, food and catalog shots.
- **Change the words**: an existing image in, the same image out with its words in another language. Use it for menus, posters, signs and packaging.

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

1. New image: what to show, in one or two sentences ("a double cheeseburger and fries on a red tray at a California burger stand"). Change the words: the image (a file or a public https URL) and the language, plus any line the user wants worded their own way. No default; this is the one thing the user must give.
2. The resolution: 2k, 4k or 8k. Default 2k for drafts. Suggest 8k only when the user will crop the image or print it large: it costs 2.5 times 2k.
3. The shape: 16:9, 9:16, 1:1, 4:3, 3:4, 3:2, 2:3 or 21:9. Default 16:9 for a new image; for a translation, the shape of the original.
4. How many images. Default 1; up to 9 in one call. The spend cap, default $1.00.

## Budget

All prices are as of 2026-12-09 and can change. Run `monid inspect -p kling -e /v1/image/kling-image-4.0` before the first run in a session and use the prices it shows. Read its `alternatives` too: a free promotional endpoint may be listed (see step 1).

- `kling /v1/image/kling-image-4.0`: $0.063 an image at 2k, $0.094 at 4k, $0.157 at 8k, billed per image delivered, plus $0.003 for each reference image in `contents`. A failed or rejected run is free.
- A new image at 8k: $0.157. Two at 8k in one call: $0.314 (the verified run).
- One translated panel at 2k with one reference image: $0.066. A menu board took 4 to 7 panels per language, about $0.26 to $0.46.
- Before the first paid call, add up the whole planned path (every image, every panel, every reference) and compare it with the cap. If it is over, ask before the first paid call, not at the call that would cross it.
- Before every paid call, re-runs included, add the running total to the next call's price. The running total is the billed cost of each finished run plus the full price of every paid run that is still running or timed out: such a run can still complete and bill, so wait for it to settle or count it at its full price. If that sum is over the cap, stop and ask the user to raise the cap or drop the call.

## Steps

1. Pick the endpoint. If `monid inspect` lists a free alternative (in December 2026: `/promo/v1/image/kling-image-4.0`, "Free · limited time", 10 images at once, then 1 image a minute, 20 images a day per workspace), use it and tell the user it is a limited offer that can end at any time; never promise a date. It takes the same body. It counts the images a run asks for (`n`) toward its limits even when the run fails. When the free endpoint is not listed, or its limit is reached, use `/v1/image/kling-image-4.0` and run the cap check from Budget.

2. New image. Body `{"prompt": "<the picture>", "resolution": "<the resolution from Ask first>", "aspect_ratio": "<the shape from Ask first>", "n": <the count from Ask first>}`, with the values the user chose or accepted as defaults (2k, 16:9, 1), never fixed ones: the price and the cap check depend on them. The verified run used `"resolution": "8k", "aspect_ratio": "16:9", "n": 2`. Write the prompt as a photographer's brief: subject, setting, light, lens feel, and the details that should hold up when cropped ("individual salt crystals on the fries, tomato seeds, grill marks"). Run with `--wait 600`. Two 8k images took about two minutes; a five-image series at 2k took about nine.

3. Change the words. Kling rewrites the whole image, so small text gets garbled when a busy image goes in whole. Work one panel at a time:
   1. Crop each block of text (a menu board, a poster, a banner) with some margin, to exactly one of Kling's shapes (16:9, 9:16, 1:1, 4:3, 3:4, 3:2, 2:3, 21:9): widen the margin on one side rather than squeeze the text. Scale the crop up to about 2048 px on its long side. Save it as JPEG.
   2. Upload it and get a public URL: `sfs /put` (free) with `{"path": "ad-image/<name>.jpg", "sizeBytes": <bytes>}`, then `curl -T <file> '<uploadUrl>'`, then `sfs /cat` (free) with `{"path": "ad-image/<name>.jpg", "ttl": "1d", "extension": true}`.
   3. Run Kling with `"aspect_ratio"` set to the crop's shape (never `auto`, which lets Kling pick another shape), `contents: [{"type": "refer_image", "url": "<url>", "id": "p"}]` and a prompt that names it: "@p is a menu board. Recreate it exactly: same layout, colors, lettering style, prices and lighting. Change only the words, exactly as follows:" followed by every line, original then translation ("CHEESEBURGER → BURGER FROMAGE"). Give every line, numbers and prices included, and say that numbers stay as they are.
   4. Check the result's width and height: its shape must match the crop's. If it does not, do not paste it (it would be stretched or squashed); re-run the panel, through the cap check. Then scale it back to the crop's size and paste it over the original, aligned on the edges and with a feathered border, so the frame, the wall and everything outside the panel stay untouched. Inside the panel Kling regenerates everything, so check the whole panel, not only the words.

4. Check every image before handing it over (see Pitfalls). Re-run a panel that came back wrong; each re-run goes through the cap check.

5. Download every image right away, write the deliverable and report the bill.

## If a step fails

- A run can show status `COMPLETED` while the provider call failed. Check `providerResponse.httpStatus` before using the output.
- `providerResponse.httpStatus` 400 with Kling code 1201 "Image size is too large": the reference image is too big, even when it is under the documented 30 MB. Send a JPEG of about 2048 px on the long side instead. These runs are not billed.
- An occasional 500 from Kling is not billed. Retry once; if it fails again, tell the user.
- A reference URL must be public https and end in the file's extension; inline base64 is not accepted. Use `sfs /cat` with `extension: true`.
- On `RATE_LIMITED`, wait the stated seconds and retry. Check `monid runs list` before re-running a paid call. Never submit a paid call twice because `--wait` expired: the CLI exits with `POLL_TIMEOUT` and the run id in `error.runId`, and the run keeps going. Resume polling that id with `monid runs get <runId> -j`.

## Pitfalls

- Kling changes words and numbers it was not asked to change. In the verified run it rewrote menu prices ($3.05 became $2.05 in French, $2.70 became $2.75 in Hindi) and left a stray English word. Compare every number and line of the result with the original and with the user's text, re-run or patch what differs, and list in `ad.md` what was corrected.
- Spelling in scripts the agent cannot read well (Devanagari, Arabic, Thai) can come out wrong while looking fine. Put every intended line in `ad.md`, say which languages the agent could not check, and tell the user to have a native speaker read them before publishing. Never call a translation correct without that check.
- A whole busy image in one call garbles small text. Panel by panel, upscaled, worked in the verified run; large titles survive either way.
- 8k is 10,880 × 6,144 at 16:9. A crop holds up to about 4 to 5 times enlargement on screen; beyond that it softens. Do not promise detail beyond what the file shows: open the crop and look.
- Do not ask for a real brand's logo or a real person: the prompt steers but does not guarantee the content, and the user is responsible for the rights to any photo they send in.
- Output links (`outputs[].url`, PNG) expire after 30 days. Download in the same session.
- `monid run -o <file>` saves only the output. The run id and billed cost are in the `-j` output, so save that too. Billed cost is `cost.value` (USD) when present, otherwise `billing.reportedCost.value` divided by 1,000,000.

## Deliverable

- The images, downloaded, next to `ad.md`.
- `ad.md`, sections: the path taken, the prompt (or, for a translation, the original lines and the new lines side by side), the endpoint, resolution, shape and count, what was checked and what was corrected, the languages the agent could not check, the files, and the bill.
- Chat reply: the images, one line on what each shows, the corrections made, the languages that need a native speaker's read, the file paths and the total cost. Say when the free endpoint was used and that the offer can end without notice.

## Report the bill

End with a table of every call, including free and failed ones, using the billed cost from each run result, not the listed price. The layout below uses real runs from 2026-12-09.

| # | Endpoint | What it returned | Billed |
|---|---|---|---|
| 1 | kling /v1/image/kling-image-4.0 | two 8k burger images, 16:9 | $0.314 |
| 2 | sfs /put + /cat | public URL for one menu panel | $0.00 |
| 3 | kling /v1/image/kling-image-4.0 | the panel in French, 2k, one reference | $0.066 |
| | Total | | $0.380 |

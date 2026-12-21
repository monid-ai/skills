---
name: 3d-print
version: 0.1.2
description: >
  Turns a sentence into a real 3D print: a textured 3D model plus a
  multi-color .3mf with a slicer preset for the user's printer brand, made
  with Meshy on Monid. Use when the user wants to 3D print something they
  can describe, wants a printable model or figurine, or asks for an STL,
  GLB or 3MF from a description. Also for "make me a robot toy I can
  print", "3D print a carved owl in 4 colors", "a .3mf for my Bambu". A
  one-object description plus optional colors, color count and printer
  brand in, model.glb, model.3mf and print.md out (model.stl too when
  asked), with the bill.
---

# 3D print from a sentence

In: a description of one object, and optionally the colors, the number of filament colors and the printer brand. Out: `model.glb` (the textured model), `model.3mf` (a multi-color print file with the brand's default slicer preset), `thumbnail.png`, `model.stl` when the user asked for an STL, and `print.md` (the prompt, the filament colors the 3MF actually uses, the preset, the files and the bill).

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

1. What to print, as one object ("a retro tin robot toy with an antenna and a wind-up key"). No default; this is the one thing the user must give. One object per run: Meshy models one object, not a scene.
2. Colors, in words ("mint green body, yellow trim"). Default: none; Meshy picks the colors from the description.
3. How many filament colors. Default 4 (what an AMS-style printer holds); 1 to 16 are accepted.
4. The printer brand, for the slicer preset: bambu, prusa, creality, anycubic, elegoo, flashforge, snapmaker, qidi or ankermake. Default bambu. Meshy takes only the brand and writes that brand's default profile, so also ask which printer model, nozzle and filaments they will use; the 3MF will not carry them. The spend cap, default $2.00.

## Budget

All prices are as of 2026-11-28 and can change. Run `monid inspect` on each endpoint before its first run in a session and use the price it shows.

- Default run (mesh, textures, multi-color 3MF): $1.20. The verified run cost exactly that for each of three objects.
- Mesh only: $0.60. Mesh and textures, no print file: $0.90. A second color version of the same mesh: $0.60 more ($0.30 textures, $0.30 3MF).
- Before the first paid call, add up the whole planned path (every step the request needs, including a resize, an additional $0.03 conversion for a sized STL, or a second color version) and compare it with the cap. If the full path is over the cap, ask before step 1, not at the step that would cross it: with a $1.00 cap, the default $1.20 path must be raised or cut (for example to mesh and textures, $0.90) up front, or the run spends $0.90 and stops short of the 3MF.
- Tell the user the estimated cost. Keep a running total from the billed cost of each run, and stop and ask if the real total is heading over the cap.

## Steps

1. The mesh. `meshy /text-to-3d/preview`, $0.60, body `{"prompt": "<the object>"}`. Put the colors in the prompt too if the user gave them; they guide the shape's parts. Leave `ai_model` at its default (latest, meshy-7.1, $0.60); `geometry_resolution` 2k or 4k costs $0.75 and is not needed for a print. Keep the run id: the next steps take it, not a URL. Meshy takes about a minute; run with `--wait 300`. If the run is still `RUNNING`, poll `monid runs get <runId> -j` every 15 seconds. If `--wait` expires, the CLI exits with `POLL_TIMEOUT` and puts the run id in `error.runId` while the run keeps going: resume polling that id. Never submit the call again; that pays twice. This holds for every paid step below.

2. The textures and colors. `meshy /text-to-3d/refine`, $0.30, body `{"preview_run_id": "<run id from step 1>", "texture_prompt": "<colors and finish in words>"}`. Leave out `texture_prompt` if the user gave no colors. `texture_resolution` 2k (the default) and 4k cost $0.30, 8k $0.45; 2k is plenty for a print. Refine within three days of step 1: Meshy deletes the preview after that. Keep this run id.

3. The print file. `meshy /print/multi-color`, $0.30, body `{"input_run_id": "<run id from step 2>", "max_colors": 4, "style": "realistic", "printer_brand": "bambu"}` with the user's color count and printer. `realistic` samples the texture; `cartoon` flattens color per face and suits toys with flat colors. Read `model_urls.3mf` from the output.

4. Download. Save `model_urls.3mf` from step 3, `thumbnail_url` from step 2, and `model_urls.glb` from the run step 3 was given: step 2, or the `/model/resize` run when the user named a height (see Pitfalls). If the user asked for an STL, save `model_urls.stl` from step 2 when no height was requested, or from the `/model/convert` run for a sized STL (see Pitfalls). Save it as `model.stl` and tell the user it is a single-color mesh. Do this right away: the links are signed and Meshy deletes the files after three days.

5. Read what the 3MF really prints. A 3MF is a zip. Unzip `Metadata/project_settings.config` (JSON) and read `filament_colour` (one hex color per filament), `filament_type`, `printer_model` and `nozzle_diameter`. Report those, not the colors the user asked for: the colors are sampled from the texture, so they can come out darker or warmer than the words (a "red" robot printed `#7A283D` and `#B40D0D` in the verified run). Call the printer and nozzle what they are, the brand's default profile, and if they differ from the printer the user named, say so plainly.

6. Write the deliverable and report the bill.

## If a step fails

- A chain field (`preview_run_id`, `input_run_id`) must be the run id of one of the user's own successful Meshy runs. An unknown or foreign id completes with `providerResponse.httpStatus` 404, a run of the wrong endpoint with 400; both are unbilled. Check the id and retry once.
- Step 1 returns a shape with several objects or a base the user did not ask for: rewrite the prompt as one object ("a figurine of an owl", not "an owl on a shelf") and run step 1 again; tell the user it costs $0.60 more.
- Step 2 is more than three days after step 1: the preview is gone. Run step 1 again.
- The 3MF's colors are far from what the user asked for: run step 2 again with a sharper `texture_prompt` and then step 3 ($0.60 together), or try `style: "cartoon"`. Ask before spending.
- On `RATE_LIMITED`, wait the stated seconds and retry. Check `monid runs list` before re-running a paid call.
- A run can show status `COMPLETED` while the provider call failed. Check `providerResponse.httpStatus` in the run result before using the output.

## Pitfalls

- Every download link expires after three days. Download in the same session as the run.
- `target_formats` defaults to every format except 3mf. Do not ask step 1 or 2 for `3mf`; the multi-color 3MF from step 3 is the one with the color split and the slicer preset.
- The 3MF palette is sampled from the texture, not taken from the prompt. In the verified run the robot printed `#7A283D #B40D0D #9F9FA6 #102974`, the sneaker `#757A8B #103572 #DEE2E6 #CC6F2C`, the owl four browns. Always report the palette read from the file.
- The endpoint takes only a brand, and the 3MF carries that brand's default profile. The verified 3MFs for `printer_brand: "bambu"` set a Bambu Lab X1 Carbon with a 0.4 mm nozzle and PLA for every filament, so a Bambu A1 Mini user gets an X1 Carbon profile. Describe the preset as the brand default, and tell the user to confirm the printer, nozzle and filament mapping in the slicer before slicing.
- Meshy does not set a real-world size. If the user names a height, run `meshy /model/resize` ($0.03, `monid inspect` it first) on the step 2 run before step 3, run step 3 on the resize run, and download the GLB from the resize run. `resize_height` is in meters, so pass `0.08` for 80 mm.
- For a sized STL, the Resize call with `input_run_id` returns a GLB. Run `meshy /model/convert` ($0.03) with `{"input_run_id": "<resize run id>", "target_formats": ["stl"]}` and download its `model_urls.stl`. STL coordinates carry no unit, so verify the imported height in a slicer when available. If needed, scale uniformly to the target, re-export the STL and verify it again. If the height could not be verified or corrected, report that and give the target height in millimeters for scaling in the slicer.
- `monid run -o <file>` saves only the output. The run id and billed cost are in the `-j` output, so save that instead. Billed cost is `cost.value` (USD) when present, otherwise `billing.reportedCost.value` divided by 1,000,000; both shapes occur.

## Deliverable

- `model.glb`, `model.3mf` and `thumbnail.png` (plus `model.stl` if asked), downloaded, next to `print.md`.
- `print.md`, sections: the object and the prompt, the texture prompt (or "none"), the print file (filament colors as hex with their type, the printer model and nozzle read from the 3MF), the files, and the bill.
- Chat reply: the thumbnail, the palette in one line, the printer preset, the file paths, and the total cost. Say the 3MF uses the brand's default profile, and that the user should open `model.3mf` in their slicer, confirm the printer, nozzle and filament mapping, and check the layers and supports before printing.
- If the user requested a height, remind them to check the 3MF height in the slicer and scale the model uniformly to the requested height if needed.

## Report the bill

End with a table of every call, including free and failed ones, using the billed cost from each run result, not the listed price.

| # | Endpoint | What it returned | Billed |
|---|---|---|---|
| 1 | meshy /text-to-3d/preview | untextured mesh, run id for step 2 | $0.60 |
| 2 | meshy /text-to-3d/refine | textured GLB, PBR maps, thumbnail | $0.30 |
| 3 | meshy /print/multi-color | 4-color 3MF with a Bambu preset | $0.30 |
| | Total | | $1.20 |

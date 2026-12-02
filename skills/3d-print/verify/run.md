# Verify run: 3d-print

Date: 2026-11-28 and 2026-11-29 (UTC). Made for the Meshy x Monid launch film and landing page. Three objects went through the whole recipe (mesh, textures, multi-color 3MF); six more went through the first two steps only, for the film's model wall.

Requests used (step 1 prompts):

- robot: "a retro tin robot toy with round glowing eyes, antenna and wind-up key, game-ready"
- sneaker: "a chunky retro high-top sneaker, white leather with cobalt blue accents and a gum sole, game-ready"
- owl: "a carved wooden owl figurine with detailed feathers, sitting on a branch, ready to 3D print"

Step 2 used no `texture_prompt` (colors from the description). Step 3 used `max_colors` 4, `style` realistic, `printer_brand` bambu.

## Calls, full recipe

| # | Object | Endpoint | Run id | Billed |
|---|---|---|---|---|
| 1 | robot | meshy /text-to-3d/preview | 01M8HW835NM8NN77P1JTPXX8HR | $0.60 |
| 2 | robot | meshy /text-to-3d/refine | 01M8HWAN08T76TV6WSHGBMTA2X | $0.30 |
| 3 | robot | meshy /print/multi-color | 01M8JJQ40Q6JGD2H7AADX7G6PW | $0.30 |
| 4 | sneaker | meshy /text-to-3d/preview | 01M8HW8538KY74JX3KQCT2S2PN | $0.60 |
| 5 | sneaker | meshy /text-to-3d/refine | 01M8HWB2V2SJEQCK512QJH35N8 | $0.30 |
| 6 | sneaker | meshy /print/multi-color | 01M8JJQ5XJCCGWYQJR2QY7B9MT | $0.30 |
| 7 | owl | meshy /text-to-3d/preview | 01M8HW86HYF71G9G708BN559J2 | $0.60 |
| 8 | owl | meshy /text-to-3d/refine | 01M8HWB4ANRW78BQ6SWS19E6CY | $0.30 |
| 9 | owl | meshy /print/multi-color | 01M8JJQ7DMV064FD0HXAK262RN | $0.30 |

Each object: $1.20. Total for the three: $3.60.

## What the 3MFs print

Read from `Metadata/project_settings.config` inside each 3MF:

| Object | Filament colors | Filament | Printer | Nozzle |
|---|---|---|---|---|
| robot | #7A283D #B40D0D #9F9FA6 #102974 | PLA x4 | Bambu Lab X1 Carbon | 0.4 mm |
| sneaker | #757A8B #103572 #DEE2E6 #CC6F2C | PLA x4 | Bambu Lab X1 Carbon | 0.4 mm |
| owl | #642F16 #BB6E39 #491E0D #7D4122 | Bambu PLA Basic x4 | Bambu Lab X1 Carbon | 0.4 mm |

## Mesh and texture only (model wall)

One `/text-to-3d/preview` ($0.60) and one `/text-to-3d/refine` ($0.30) each, $5.40 together.

| Object | Preview run id | Refine run id |
|---|---|---|
| dino | 01M8JNT7PZ9ZJ139PB18FERG93 | 01M8JNXN4ZMZHMPF07FR6XZBA7 |
| vase | 01M8JNT9FVNPJP2J16Q31GQXGY | 01M8JNXR9WJJ0V9CK2K990KA0X |
| cat planter | 01M8JNTBPDME2G1J2W8CMD1GN4 | 01M8JNXSCT0MHC58SSWFWE6SK4 |
| knight | 01M8JNTDDJRMRZ65AJDYMRKC7T | 01M8JNXTDR2B6XQXEYXDFXCNFK |
| whale | 01M8JNTF8GKFT9FFM65Q80T5S2 | 01M8JNXVY8W6BR1QJDC2BF7ZE4 |
| rocket | 01M8JNTGYGSXHYN9YKT1480THQ | 01M8JNXXD7VGA7YKB2CKTWE4YY |

## What did not go to plan

- The 3MF palettes are sampled from the textures and came out darker than the words: the robot's red parts printed `#7A283D` and `#B40D0D`. The skill tells the agent to read and report the palette from the file.
- The step 3 runs came about six and a half hours after step 2, well inside Meshy's three-day limit. The skill still tells the agent to finish and download in one session.
- Nothing failed. Every run completed and was billed at the listed price.

## Raw

The run outputs are not kept here: they are mostly signed download links that Meshy deletes after three days. The palettes above were read from the downloaded 3MFs.

## Not yet done

No cold test by a fresh agent yet.

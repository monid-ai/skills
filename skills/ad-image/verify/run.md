# Verify run: ad-image

Date: 2026-12-09 (UTC). Made for the Kling Image 4.0 x Monid launch film and landing page. All runs went to `kling /v1/image/kling-image-4.0`, the regular paid endpoint; the free promotional endpoint was not used.

## New image

Prompt: "Photorealistic food photograph of a fresh double cheeseburger and a pile of golden french fries on white paper in a red tray at a California burger stand counter. Extreme fine detail: individual salt crystals on the fries, crispy fry edges, sesame-free soft toasted bun with flour dust, melted American cheese dripping, lettuce with tiny water droplets, tomato seeds, grill marks on the beef patty. Bright natural daylight, shallow depth of field, ultra sharp, macro-level texture, magazine quality."

| Run id | Settings | Took | Billed |
|---|---|---|---|
| 01M9CPNK023581ZRSRP7K384BJ | 8k, 16:9, n 2 | 2 min 5 s | $0.314 |

Each image came back at 10,880 × 6,144. The first was used in the film and on the landing page. The film zooms into it up to 4.5 times; past about 8 times on screen it looked soft.

## Change the words

A photo of a burger stand's menu wall, translated into Chinese, French, Spanish and Hindi. First as whole images, then panel by panel: seven panels (the main board, the drinks board, the poster and four banners) were cropped, scaled to about 2048 px, uploaded with `sfs /put` and `sfs /cat`, and sent one per call with the full line-by-line text.

- Each panel call: 2k, one reference image, $0.066 (for example 01M9D0Y89CK917Y8J6KVQBWJ01, 01M9D0WFMMWYGT90T2KZPN0F94).
- A two-image panel call: $0.129 (for example 01M9D17TYCDFXWPBEKFBC0XBN5).
- One panel call returned HTTP 500 and was not billed (01M9CPF1F0G9PSF0SE00TQ977T).
- Four calls with a full-size PNG as the reference returned HTTP 400, Kling code 1201 "Image size is too large", and were not billed (01M9CJYRABS48QDGRBFT4Q5PXE, 01M9CJYSKVWF3JQB9DF3M69GAP, 01M9CJYV68290KGY0WCGQX8KYG, 01M9CJYWFAAHVZFSSP69DMVSNC). The same request with a 2048 px JPEG went through.

## What did not go to plan

- Whole-image translation garbled small text, most of all in Spanish and Hindi. Panel by panel fixed the item names.
- Kling changed prices it was not asked to change: the French cheeseburger came back at $2.05 instead of $3.05, the Hindi hamburger at $2.75 / 380 cal instead of $2.70 / 390 cal, and a Chinese price as "S2.05". The original numbers were restored by hand. The skill tells the agent to compare every number with the original.
- Kling left one English word ("Fresh") on the French board, and one Hindi run spelled the gift-card line wrongly. The skill tells the agent to list every line and name the languages it could not check.
- An Arabic version mixed scripts and was dropped.

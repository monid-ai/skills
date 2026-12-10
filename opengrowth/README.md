# OpenGrowth

Claude skills that help you reach more users: find the people asking for your product, learn what works on YouTube and TikTok, and turn one recording into many videos.

## Install

```bash
npx skills add https://github.com/monid-ai/skills/tree/main/opengrowth
```

Or copy the folders in `opengrowth/skills/` into `~/.claude/skills/`. Then start a new Claude Code session and type a skill's name.

## Research skills

| Skill | What you get |
|---|---|
| `/reverse-reddit` | 5 threads where people are asking for what you sell, and a reply draft for each |
| `/reverse-blog` | An article built from real questions, written so answer engines can quote it |
| `/reverse-youtube` | 3 videos beating their channel's usual views, their hooks, what commenters want, and 5 ideas |
| `/reverse-ugc` | Who posts about a brand on TikTok, which hooks get views, and a creator list |

These read public data with the [Monid](https://monid.ai) CLI:

1. `npm install -g @monid-ai/cli@latest`
2. Create a key at https://app.monid.ai/access/api-keys
3. `monid keys add -k <your-key> -l main`

You also need [jq](https://jqlang.org).

**Limits.** The Free Social API covers Reddit, YouTube and TikTok: 50 calls an hour and 200 a day, shared by everyone in your workspace. All four skills together use about 39 calls, so you can run them all in one hour. Finished calls are saved, so a stopped run picks up where it left off. Ask for a "full run" when you want more depth.

The one paid step is optional: reading a subreddit's rules costs about $0.002 each, and the skill asks first.

## Video skills

| Skill | What you get |
|---|---|
| `/edit-video` | A first edit: pauses, filler and repeated takes cut, titles added |
| `/clip-shorts` | Vertical clips with captions and a text hook |
| `/trial-reels` | 10 versions of one clip to test on Instagram, a schedule and a results sheet |

These render on your computer with [HyperFrames](https://github.com/heygen-com/hyperframes). You need Node 22.19+, Python 3 and ffmpeg.

To rebuild a motion style you like with your own branding, add [Reanimate](https://github.com/NiazMorshed2007/reanimate) by NiazMorshed2007.

## What these skills won't do

They don't post, message or vote for you. You approve every cut, and you send every reply.

## License

MIT. HyperFrames and Reanimate have their own licenses.

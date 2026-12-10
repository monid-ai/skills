# Verify run, 2026-12-09

Input: product "an API marketplace that lets AI agents call paid data tools without subscriptions", audience "developers building AI agents", phrases `"AI agent" tools` and `"building an agent"`, pain words `expensive` and `rate limit`.

| Step | Call | Returned | Billed |
|---|---|---|---|
| 1 | anyapi /reddit.search `"AI agent" tools` | 25 posts | $0.00035 |
| 1 | anyapi /reddit.search `"building an agent"` | 25 posts | $0.00035 |
| 2 | anyapi /reddit.subreddit_search, 3 subreddits x 2 pain words | 6 calls, 32 unique posts | $0.0021 |
| 4 | search1api /promo/news (hackernews) | 30 stories | $0.0005 |
| | **Total** | 9 calls | **$0.0033** |

Step 1: 50 posts across 30 subreddits. r/AI_Agents 13, r/SideProject 3, r/learnAIAgents 3.

Step 2, before the on-topic filter:

| Pond | Posts | Question or problem titles | Median comments | Last 7 days |
|---|---|---|---|---|
| r/AI_Agents | 14 | 3 (21%) | 17.5 | 4 |
| r/SideProject | 13 | 5 (38%) | 39 | 3 |
| r/learnAIAgents | 5 | 2 (40%) | 7 | 0 |

What it showed: "expensive" in r/SideProject was led by unrelated launch posts (top one 11,282 upvotes), so the on-topic filter in step 3 decides the result. Hacker News returned 30 stories and most were unrelated Show HN posts.

Not done in this run: steps 6 to 8 were not written out as a full playbook, and the skill has not been cold-run by a fresh agent.

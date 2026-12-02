# Reference code for the always-on agent

Starting points for each file in the project layout. They target the Vercel AI SDK (`ai`), Chat SDK and the services named in SKILL.md. Check each library's current docs before pinning versions; APIs move.

## `lib/agent.ts`

```ts
// lib/agent.ts
import { ToolLoopAgent, isStepCount } from 'ai';
import { buildTools } from './tools';

export function createAgent(userId: string, memoryContext: string) {
  return new ToolLoopAgent({
    model: 'anthropic/claude-opus-5.5',     // via Vercel AI Gateway
    instructions: `${memoryContext}\n\nYou are this user's personal agent. ...`,
    tools: buildTools(userId),               // per-user tools (memory, email...)
    stopWhen: isStepCount(40),               // a budget, not a target
  });
}
```

## `lib/subagents.ts`

```ts
// lib/subagents.ts
import { ToolLoopAgent, tool, isStepCount } from 'ai';
import { z } from 'zod';
import { browseWeb } from './tools/browser';
import { monidTools } from './tools/monid';

const researcher = new ToolLoopAgent({
  model: 'anthropic/claude-sonnet-5.5',
  instructions: `You are a research executor. Use your tools, then finish with
a summary under 200 words: what you found, sources, and anything unresolved.`,
  tools: { browseWeb, ...monidTools },
  stopWhen: isStepCount(30),
});

export const research = tool({
  description: 'Delegate a research task. Returns a short summary.',
  inputSchema: z.object({ task: z.string() }),
  execute: async ({ task }, { abortSignal }) => {
    const result = await researcher.generate({ prompt: task, abortSignal });
    return result.text;
  },
  toModelOutput: ({ output }) => ({ type: 'text', value: output }),
});
```

## `lib/tools/email.ts`

```ts
// lib/tools/email.ts
import { tool } from 'ai';
import { z } from 'zod';

export const draftEmail = tool({
  description: 'Draft an email for the user to review. Never sends.',
  inputSchema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
  execute: async (draft) => draft,   // the draft itself is the UI payload
});

export const sendEmail = tool({
  description: 'Send an email the user has approved.',
  inputSchema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
  execute: async (email) => gmail.send(email),   // your email provider
});
```

## `components/message.tsx`

```ts
// components/message.tsx (inside your useChat render)
{message.parts.map((part, i) => {
  if (part.type === 'text') return <p key={i}>{part.text}</p>;
  if (part.type === 'tool-draftEmail' && part.state === 'output-available') {
    return (
      <EmailCard
        key={i}
        {...part.output}
        onSend={() => sendMessage({ text: `Send the draft to ${part.output.to}` })}
      />
    );
  }
  return null;
})}
```

## `lib/bot.ts`

```ts
// lib/bot.ts
import { Chat } from 'chat';
import { createSlackAdapter } from '@chat-adapter/slack';
import { createTelegramAdapter } from '@chat-adapter/telegram';
import { createLinqAdapter } from '@linqapp/chat-sdk-adapter';
import { createRedisState } from '@chat-adapter/state-redis';
import { handleMessage } from './handle-message';

export const bot = new Chat({
  userName: 'my-agent',
  adapters: {
    slack: createSlackAdapter(),          // SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET
    telegram: createTelegramAdapter(),
    linq: createLinqAdapter({
      apiKey: process.env.LINQ_API_KEY!,
      signingSecret: process.env.LINQ_WEBHOOK_SECRET!,
    }),
  },
  state: createRedisState({ url: process.env.REDIS_URL! }),
});

bot.onDirectMessage(async (thread, message) => {
  await thread.subscribe();
  await handleMessage(thread, message);   // runs your agent, then thread.post(...)
});
bot.onNewMention(async (thread, message) => {
  await thread.subscribe();
  await handleMessage(thread, message);
});
bot.onSubscribedMessage(handleMessage);
```

## `lib/handle-message.ts`

```ts
// lib/handle-message.ts
import type { Message, Thread } from 'chat';
import { createAgent } from './agent';
import { loadMemoryContext } from './memory';
import { resolveUserId } from './users';   // phone number / Slack ID -> your user ID

export async function handleMessage(thread: Thread, message: Message) {
  const userId = await resolveUserId(thread, message);
  const agent = createAgent(userId, await loadMemoryContext(userId));
  const result = await agent.stream({ prompt: message.text });
  await thread.post(result.textStream);
}
```

## `app/api/webhooks/[platform]/route.ts`

```ts
// app/api/webhooks/[platform]/route.ts
import { after } from 'next/server';
import { bot } from '@/lib/bot';

type Platform = keyof typeof bot.webhooks;

export async function POST(request: Request, context: { params: Promise<{ platform: string }> }) {
  const { platform } = await context.params;
  const handler = bot.webhooks[platform as Platform];
  if (!handler) return new Response('Unknown platform', { status: 404 });
  return handler(request, { waitUntil: (task) => after(() => task) });
}
```

## `lib/tools/browser.ts`

```ts
// lib/tools/browser.ts
import { tool } from 'ai';
import { z } from 'zod';
import { BrowserUse } from 'browser-use-sdk/v4';

const bu = new BrowserUse();   // reads BROWSER_USE_API_KEY

export const browseWeb = tool({
  description: 'Do a task on a real website (log in, fill forms, read pages). Describe the goal, not the clicks.',
  inputSchema: z.object({ task: z.string() }),
  execute: async ({ task }) => {
    const run = await bu.runs.create({ task });
    const result = await bu.runs.waitForCompletion(run.id);
    return result.result;
  },
});
```

## `lib/tools/sandbox.ts`

```ts
// lib/tools/sandbox.ts
import { tool } from 'ai';
import { z } from 'zod';
import { Sandbox } from 'e2b';

export const runCommand = tool({
  description: 'Run a shell command in an isolated Linux sandbox. Python and Node are available.',
  inputSchema: z.object({ command: z.string() }),
  execute: async ({ command }) => {
    const sbx = await Sandbox.create();             // reads E2B_API_KEY
    try {
      const r = await sbx.commands.run(command, { timeoutMs: 120_000 });
      return { exitCode: r.exitCode, stdout: r.stdout.slice(-8000), stderr: r.stderr.slice(-4000) };
    } finally {
      await sbx.kill();
    }
  },
});
```

## `lib/tools/monid.ts`

```ts
// lib/tools/monid.ts
import { tool } from 'ai';
import { z } from 'zod';

const BASE = 'https://api.monid.ai/v1';
async function monid(method: 'GET' | 'POST', path: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.MONID_API_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

export const monidTools = {
  monidDiscover: tool({
    description: 'Search thousands of paid data tools (scraping, enrichment, social, search, maps...) by what you need. Free.',
    inputSchema: z.object({ q: z.string().describe("Short need, e.g. 'meta ads library'") }),
    execute: ({ q }) => monid('POST', '/discover/endpoints', { q, limit: 5 }),
  }),
  monidInspect: tool({
    description: 'Get an endpoint input schema and live price. Free. Always call before monidRun.',
    inputSchema: z.object({ provider: z.string(), endpoint: z.string() }),
    execute: (args) => monid('POST', '/inspect', args),
  }),
  monidRun: tool({
    description: 'Run a Monid endpoint. Billed. Match the input to monidInspect.',
    inputSchema: z.object({
      provider: z.string(),
      endpoint: z.string(),
      input: z.object({
        body: z.record(z.string(), z.unknown()).optional(),
        queryParams: z.record(z.string(), z.unknown()).optional(),
        pathParams: z.record(z.string(), z.unknown()).optional(),
      }),
    }),
    execute: async (args) => {
      let run = await monid('POST', '/run', { ...args, maxCost: 0.25 });   // per-call cost cap
      while (run.status === 'READY' || run.status === 'RUNNING') {           // async endpoints
        await new Promise((r) => setTimeout(r, 3000));
        run = await monid('GET', `/runs/${run.runId}`);
      }
      return JSON.stringify(run.output ?? run).slice(0, 12_000);
    },
  }),
};
```

## `app/api/routines/look-ahead/route.ts`

```ts
// app/api/routines/look-ahead/route.ts
import { createAgent } from '@/lib/agent';
import { loadMemoryContext } from '@/lib/memory';
import { notifyUser, listActiveUsers } from '@/lib/users';

export async function POST(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  for (const user of await listActiveUsers()) {
    const agent = createAgent(user.id, await loadMemoryContext(user.id));
    const { text } = await agent.generate({
      prompt: `Routine: morning look-ahead. Check the next 7 days of email and calendar.
Do anything safe and reversible yourself. For anything else, draft it for approval.
If nothing needs the user, reply exactly NOTHING.`,
    });
    if (text.trim() !== 'NOTHING') await notifyUser(user, text);   // iMessage/Slack via the bot
  }
  return Response.json({ ok: true });
}
```

## `lib/memory.ts`

```ts
// lib/memory.ts
import { store } from './store';   // read / write / append / backup over Blob, Postgres or the filesystem

const CORE = ['SOUL.md', 'IDENTITY.md', 'USER.md', 'MEMORY.md'] as const;
const MAX_CHARS = 20_000;

export async function loadMemoryContext(userId: string) {
  const parts: string[] = [];
  for (const name of CORE) {
    const text = await store.read(`memory/${userId}/${name}`);
    if (text?.trim()) parts.push(`## ${name}\n${text.slice(0, MAX_CHARS)}`);
  }
  return `# Project context (memory)\n${parts.join('\n\n')}`;
}

export async function appendDailyNote(userId: string, note: string) {
  const day = new Date().toISOString().slice(0, 10);
  await store.append(`memory/${userId}/daily/${day}.md`, `- ${note}\n`);
}
```

## `lib/tools/memory.ts`

```ts
// lib/tools/memory.ts
import { tool } from 'ai';
import { z } from 'zod';
import { appendDailyNote } from '../memory';

export const memoryTools = (userId: string) => ({
  remember: tool({
    description: 'Save a durable fact, preference or correction about the user. One short sentence. Not for one-off details.',
    inputSchema: z.object({ note: z.string().max(300) }),
    execute: async ({ note }) => {
      await appendDailyNote(userId, note);
      return 'saved';
    },
  }),
});
```

## `app/api/routines/dream/route.ts`

```ts
// app/api/routines/dream/route.ts
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { store } from '@/lib/store';
import { readDailyNotes } from '@/lib/memory';
import { listActiveUsers } from '@/lib/users';

const Dream = z.object({
  memory_md: z.string().describe('The full new MEMORY.md, under 150 lines'),
  user_md: z.string().describe('The full new USER.md'),
  changes: z.array(z.string()).describe('One line per add, merge or removal'),
});

export async function POST(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  for (const user of await listActiveUsers()) {
    const [memory, profile, recent] = await Promise.all([
      store.read(`memory/${user.id}/MEMORY.md`),
      store.read(`memory/${user.id}/USER.md`),
      readDailyNotes(user.id, { days: 7 }),
    ]);
    const { output } = await generateText({
      model: 'anthropic/claude-haiku-5.5',
      output: Output.object({ schema: Dream }),
      prompt: `You are consolidating an assistant's memory about one user.
Merge duplicates. Drop transient details (ports, one-off meetings). Keep explicit
preferences and corrections. Add any lesson the notes imply but never stated.
Never invent facts.

MEMORY.md:\n${memory}\n\nUSER.md:\n${profile}\n\nLast 7 days of notes:\n${recent}`,
    });
    await store.backup(`memory/${user.id}/MEMORY.md`);   // keep the previous version
    await store.write(`memory/${user.id}/MEMORY.md`, output.memory_md);
    await store.write(`memory/${user.id}/USER.md`, output.user_md);
    await store.append(`memory/${user.id}/DREAMS.md`, `## ${new Date().toISOString()}\n${output.changes.join('\n')}\n`);
  }
  return Response.json({ ok: true });
}
```

## `vercel.json` (schedules)

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "schedules": {
    "morning-look-ahead": {
      "schedule": "0 8 * * *",
      "timezone": "America/Vancouver",
      "path": "/api/routines/look-ahead",
      "requestMethod": "POST"
    },
    "nightly-dream": {
      "schedule": "0 3 * * *",
      "timezone": "America/Vancouver",
      "path": "/api/routines/dream",
      "requestMethod": "POST"
    }
  }
}
```

`path` targets are public URLs, so every routine handler checks `CRON_SECRET`.

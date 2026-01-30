# OpenCode Introspection

Reverse-engineering [OpenCode](https://github.com/opencode-ai/opencode)'s multi-agent workflow by capturing and visualizing its internal conversation logs.

## What's Inside

- **`plugins/`** -- OpenCode plugin that intercepts all LLM events and writes structured JSONL logs
- **`visualizer/`** -- React app for browsing and inspecting the captured logs
- **`specs/`** -- Analysis documents (workflow breakdown, JSONL schema, visualizer design)
- **`vendors/opencode/`** -- OpenCode source for reference (read-only)
- **`logs/`** -- Generated JSONL files (gitignored)

## Quick Start

### 1. Capture Logs

Register the plugin in your OpenCode config, then use OpenCode normally. Conversations are written to `./logs/` as JSONL files.

```bash
bun run plugins/log-conversation.ts
```

### 2. View Logs

```bash
cd visualizer
npm install
npm run dev
```

Open `http://localhost:5173`. The sidebar lists all JSONL files from `./logs/`. Click a file to inspect its turns.

## Visualizer Layout

```
+-------------+-------------------------------------------+
| Files       | < Back  1/5  Fwd >    agent  provider     |
|-------------|-------------------------------------------+
| Turns       | System Prompts  |  Chat History            |
|  Turn 1     |                 |                          |
|  Turn 2  *  |                 |--------------------------|
|  Turn 3     |                 |  Tool Calls              |
|             |                 |                          |
|-------------|-------------------------------------------+
|             | tokens: in/out/cache  cost  finishReason   |
+-------------+-------------------------------------------+
```

- **Left sidebar**: file list + turn list (collapsible)
- **Main area**: 2-column grid -- system prompts (left), chat + tool history (right)
- **Status bar**: token counts, cache stats, cost, finish reason

## Key Findings

OpenCode uses a multi-agent architecture:

```
User
  -> Sisyphus (orchestrator, claude-opus-4-5)
       -> Explore (code search, claude-haiku-4-5)
       -> Librarian (external docs)
       -> Oracle (deep reasoning, expensive)
  -> Title (title generation, claude-haiku-4-5)
```

Tool calls use Anthropic's native `tool_use` API mechanism (not XML tags). XML tags like `<analysis>`, `<results>`, `<answer>` structure the text output only.

Full analysis: [`specs/opencode-workflow-analysis.md`](specs/opencode-workflow-analysis.md)

## Tech Stack

| Component | Stack |
|-----------|-------|
| Plugin | TypeScript, Bun, OpenCode Plugin API |
| Visualizer | React 19, Vite, TypeScript |
| Markdown | react-markdown, remark-gfm, react-syntax-highlighter |

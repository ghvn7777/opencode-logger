# Conversation Visualizer Design Doc

## Overview

A React SPA that loads OpenCode conversation log files (JSONL) and renders each turn's input/output in a structured, scrollable, markdown-rendered view.

## Data Schema

Each `.jsonl` file contains one JSON object per line. Three event types:

### `user_message`

The initial user request that starts a conversation.

```
{
  type: "user_message"
  ts: number                    // unix ms
  sessionID: string
  messageID: string
  agent: string                 // "explore" | "title" | ...
  model: { providerID, modelID }
  parts: [{ id, type: "text", text }]
}
```

### `turn`

A single LLM round-trip: system prompt + message history in, text + tool calls out.

```
{
  type: "turn"
  turn: number                  // 1-indexed
  ts: number
  sessionID: string
  messageID: string
  input: {
    system: string[]            // system prompts
    messages: [{
      info: { id, sessionID, role, time, agent, model, tools }
      parts: [{ id, type, text?, tool?, state? }]
    }]
  }
  params: { temperature, options }
  agent: { name, mode, permission[], prompt, model }
  output: {
    parts: [{
      type: "text" | "tool" | "step-start"
      text?: string             // for text parts
      tool?: string             // tool name for tool parts
      state?: {
        status: string
        input: unknown
        output: string
      }
    }]
    tokens: { input, output, reasoning, cache: { read, write } }
    cost: number
    finishReason: string
  }
}
```

### `conversation_end`

Summary event emitted when conversation completes.

```
{
  type: "conversation_end"
  ts: number
  sessionID: string
  totalTokens: { input, output, reasoning, cache }
  totalCost: number
  finishReason: string
}
```

## Tech Stack

- **Vite** + **React 19** + **TypeScript**
- **react-markdown** + **remark-gfm** for markdown rendering
- **react-syntax-highlighter** for code blocks inside markdown
- CSS files using design tokens from `styles/design-tokens.css`
- Global styles from `styles/global.css`

## Component Hierarchy

```
App
├── Header                      // title + file info
├── FileLoader                  // drop zone / file picker
└── ConversationView            // main content area
    ├── Sidebar                 // turn list navigation
    └── TurnCard[]              // one per turn
        ├── InputSection        // system + messages
        │   └── MessageBubble[] // per message in history
        ├── OutputSection       // assistant response
        │   ├── Markdown        // text parts
        │   └── ToolCall[]      // tool invocations
        └── TokenBar            // token usage summary
```

## Layout

```
┌─────────────────────────────────────────────┐
│  Header: "Conversation Visualizer"  [Open]  │
├────────┬────────────────────────────────────┤
│        │                                    │
│ Turn 1 │  Turn Card (scrollable)            │
│ Turn 2 │  ┌──────────────────────────────┐  │
│ Turn 3 │  │ Agent: explore  Model: haiku │  │
│ Turn 4 │  ├──────────────────────────────┤  │
│ ...    │  │ INPUT                        │  │
│        │  │ ┌ System Prompt (collapse) ┐ │  │
│        │  │ └─────────────────────────┘  │  │
│        │  │ ┌ User Message ──────────┐  │  │
│        │  │ │ markdown rendered text  │  │  │
│        │  │ └────────────────────────┘  │  │
│        │  ├──────────────────────────────┤  │
│        │  │ OUTPUT                       │  │
│        │  │ ┌ Text ──────────────────┐  │  │
│        │  │ │ markdown rendered text  │  │  │
│        │  │ └────────────────────────┘  │  │
│        │  │ ┌ Tool: glob (collapse) ─┐  │  │
│        │  │ │ input: { pattern: ... } │  │  │
│        │  │ │ output: "Found 5..."    │  │  │
│        │  │ └────────────────────────┘  │  │
│        │  ├──────────────────────────────┤  │
│        │  │ Tokens: in 2 out 607 cost 0 │  │
│        │  └──────────────────────────────┘  │
└────────┴────────────────────────────────────┘
```

- **Sidebar** (240px fixed) lists turns; clicking scrolls to that turn
- **Main area** vertically scrollable, renders all turns sequentially
- Each section inside a turn card has `max-height` with overflow scroll
- System prompts default to collapsed (they are long)
- Tool calls default to collapsed; expand to show input/output
- Text parts are rendered through react-markdown with GFM support

## Key Interactions

1. **File loading**: Drag-drop or click to open `.jsonl` file
2. **Turn navigation**: Click sidebar item to scroll to turn
3. **Collapse/expand**: System prompts and tool calls are collapsible
4. **Active turn tracking**: Sidebar highlights the turn currently in viewport

## File Structure

```
visualizer/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── styles/
│   ├── design-tokens.css       (existing)
│   └── global.css              (existing)
└── src/
    ├── main.tsx
    ├── app.tsx
    ├── app.css
    ├── types.ts
    ├── parse.ts
    └── components/
        ├── header.tsx
        ├── header.css
        ├── loader.tsx
        ├── loader.css
        ├── conversation.tsx
        ├── conversation.css
        ├── sidebar.tsx
        ├── sidebar.css
        ├── turn.tsx
        ├── turn.css
        ├── tool.tsx
        ├── tool.css
        └── markdown.tsx
```

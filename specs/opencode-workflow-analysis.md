# OpenCode 工作流程详解

基于 `./logs` 目录下的 JSONL 日志文件逆向分析得出。

## 总体架构

OpenCode 采用**多 Agent 协作**架构。用户的一个问题会触发一条 Agent 调用链：

```
用户提问
  → Sisyphus (主编排 Agent, claude-opus-4-5)
    → Explore (代码搜索 Agent, claude-haiku-4-5)
    → Librarian (外部文档搜索 Agent)
    → Oracle (高质量推理 Agent, 昂贵, 只读)
  → Title (标题生成 Agent, claude-haiku-4-5)
```

每个 Agent 有独立的 session 和 JSONL 日志文件。一次用户交互可能产生多个 JSONL 文件。

## 第一步：Sisyphus 接收用户消息

用户输入 `"目前 opencode 有哪些 skills ?"` 后，Sisyphus（主 Agent）收到请求。它的系统提示使用 XML 标签定义了严格的行为阶段：

**`<Role>`** — 定义身份："SF Bay Area engineer"，核心能力是解析隐含需求、委托子 Agent

**`<Behavior_Instructions>`** — Phase 0~3 的行为流程：

- **Phase 0 (Intent Gate)**：每条消息都必须先执行。分类请求类型（Trivial / Explicit / Exploratory / Open-ended / Ambiguous），检查是否需要委托

- **Phase 1 (Codebase Assessment)**：对开放性任务评估代码库成熟度（Disciplined / Transitional / Legacy / Greenfield）

- **Phase 2A (Exploration)**：决定用哪个 Agent 搜索。Explore = 内部代码搜索，Librarian = 外部文档搜索，Oracle = 高质量推理

- **Phase 2B (Implementation)**：创建 todo 列表，按步执行，`lsp_diagnostics` 验证

- **Phase 2C (Failure Recovery)**：3 次连续失败后 STOP → REVERT → CONSULT Oracle

- **Phase 3 (Completion)**：验证 todo 全部完成，诊断通过

## 第二步：Sisyphus 产生 reasoning 然后委托

Sisyphus 的输出中包含 `type: "reasoning"` 部分（Extended Thinking），这是模型的内部推理：

```
"The user is asking about what skills are available in the opencode project.
 Let me explore the codebase to find the skills configuration and implementation."
```

推理完成后，Sisyphus **不直接搜索**，而是调用 `delegate_task` 工具，将任务委托给 Explore Agent：

```json
{
  "type": "tool",
  "tool": "task",
  "state": {
    "input": {
      "description": "Find opencode skills",
      "prompt": "Search the codebase at ... for all skills definitions...",
      "subagent_type": "explore"
    }
  }
}
```

这一步的 `finishReason` 是 `"tool-calls"`，意味着框架需要执行工具后继续。

## 第三步：Explore Agent 多轮迭代搜索

Explore Agent 收到委托后，在自己的独立 session 中运行。它的系统提示要求：

**输出必须以 `<analysis>` 开头**——先分析意图，再搜索：

```xml
<analysis>
**Literal Request**: Find all skills definitions and configurations
**Actual Need**: Comprehensive inventory of all skills with metadata and file paths
**Success Looks Like**: Complete list with names, descriptions, and file locations
</analysis>
```

**然后发起 3+ 个并行工具调用**（系统提示强制要求 `3+ tools simultaneously`）。

Explore Agent 的迭代过程（11 条消息，25 次工具调用）：

| 轮次 | 动作 | 工具调用 | finishReason |
|------|------|----------|-------------|
| 1 | 广泛搜索文件 | `glob(**/skill*)`, `glob(**/*.json)`, `glob(**/*.yml)`, `grep(skill)` — 4个并行 | `tool-calls` |
| 2 | 读取核心文件 | `read(skill.ts)`, `read(tool/skill.ts)`, `read(debug/skill.ts)`, `read(skills.mdx)`, `read(test)` — 5个并行 | `tool-calls` |
| 3 | 搜索实际定义 | `bash(find -name SKILL.md)`, `read(config.ts)`, `grep(skills.*paths)` | `tool-calls` |
| 4 | 读取 skill 内容 | `read(SKILL.md)`, `bash(find skill dirs)`, `bash(ls .opencode)` | `tool-calls` |
| 5-9 | 逐步深入 config schema | `read(config.ts 各段)`, `bash(grep export)` | `tool-calls` |
| 10 | 最后一轮搜索 | `bash(find *.md mentioning skill)`, `bash(grep SKILL.md)` | `tool-calls` |
| 输出 | 汇总结果 | (无工具调用，只有 text) | `stop` |

**关键机制**：每一轮的 `finishReason: "tool-calls"` 告诉框架"我调用了工具，请执行它们并把结果传回来"。框架执行工具后，将结果作为下一轮的 `input.messages` 传入——消息历史累积增长。

每条 assistant 消息的结构是：

```
step-start → text（推理说明） → tool × N（工具调用） → step-finish
```

工具的 `state` 中记录了完整的执行结果：

```json
{
  "status": "completed",
  "input": { "pattern": "**/skill*", "path": "..." },
  "output": "Found 5 file(s)\n/path/to/file1\n...",
  "time": { "start": 1769774782953, "end": 1769774782980 }
}
```

## 第四步：Explore Agent 产生结构化结果

当搜索充分后（`finishReason: "stop"`），Explore Agent 输出使用 `<results>` 标签的结构化回答：

```xml
<results>
<files>
- /absolute/path/to/skill.ts — Core skill discovery and loading mechanism
- /absolute/path/to/tool/skill.ts — Skill tool that agents use
...
</files>

<answer>
## Skill System Overview
The OpenCode skill system provides reusable, on-demand instructions...
(详细的 markdown 格式说明)
</answer>

<next_steps>
1. To create a new skill: Create .opencode/skill/<name>/SKILL.md
2. To add custom paths: Update opencode.json...
</next_steps>
</results>

<task_metadata>
session_id: ses_3f133f598ffeQbfhkrkY359yge
</task_metadata>
```

末尾的 `<task_metadata>` 包含 `session_id`，供 Sisyphus 后续用 `session_id` 继续同一个 Agent 的上下文（避免重复搜索）。

## 第五步：Sisyphus 接收结果并回复用户

Explore Agent 的完整输出作为 `delegate_task` 工具的 `state.output` 返回给 Sisyphus。Sisyphus 再次做 reasoning，然后直接用中文给用户回复（匹配用户语言）：

```
根据代码库探索，目前 opencode 项目中只有 1 个 skill 被定义：
| Skill 名称 | 描述 | 位置 |
|---|---|---|
| bun-file-io | 处理文件操作... | .opencode/skill/bun-file-io/SKILL.md |
...
```

`finishReason: "stop"` — 对话结束。

## 第六步：Title Agent 异步生成标题

与主对话并行，Title Agent 在独立 session 中生成对话标题。它的系统提示用 `<task>`, `<rules>`, `<examples>` 标签定义：

```xml
<task>
Generate a brief title that would help the user find this conversation later.
</task>

<rules>
- Use same language as user message
- ≤50 characters
- Never include tool names
- Focus on main topic for retrieval
</rules>

<examples>
"debug 500 errors" → Debugging production 500 errors
</examples>
```

## 完整流转图

```
用户: "目前 opencode 有哪些 skills?"
  │
  ├─→ Title Agent (haiku) ──→ "OpenCode 可用 skills 列表"
  │
  └─→ Sisyphus (opus)
       │  <reasoning>: 分析意图 → 决定委托 explore
       │
       └─→ delegate_task(explore)
            │
            └─→ Explore Agent (haiku)
                 │ Turn 1: <analysis> → glob×4 + grep×1 (并行)
                 │ Turn 2: read×5 (并行读取关键文件)
                 │ Turn 3: bash(find) + read + grep
                 │ Turn 4-10: 逐步深入 config/schema
                 │ 最终输出: <results><files>...<answer>...<next_steps>...</results>
                 │
            ←────┘ (结果作为 tool output 返回)
       │
       │ <reasoning>: 整理 explore 结果
       │ 用中文输出给用户
       │
  ←────┘ finishReason: "stop"

  conversation_end: { totalTokens, totalCost, finishReason }
```

## XML 标签总结

| 标签 | 使用者 | 作用 |
|------|--------|------|
| `<analysis>` | Explore | 搜索前的意图分析（Literal Request / Actual Need / Success Looks Like） |
| `<results>` | Explore | 结构化搜索结果的容器 |
| `<files>` | Explore | 列出相关文件的绝对路径和说明 |
| `<answer>` | Explore | 对用户实际需求的直接回答 |
| `<next_steps>` | Explore | 用户下一步可以做什么 |
| `<task_metadata>` | Explore | 返回 session_id 供主 Agent 继续上下文 |
| `<Role>` | Sisyphus | 定义 Agent 身份和核心能力 |
| `<Behavior_Instructions>` | Sisyphus | Phase 0~3 的行为流程 |
| `<Oracle_Usage>` | Sisyphus | 何时咨询 Oracle |
| `<Task_Management>` | Sisyphus | Todo 管理规则 |
| `<Tone_and_Style>` | Sisyphus | 沟通风格（简洁、不奉承、不做状态更新） |
| `<Constraints>` | Sisyphus | 硬性限制（不许 `as any`、不许无请求 commit） |
| `<task>`, `<rules>`, `<examples>` | Title | 标题生成的约束和示例 |

## JSONL 数据 Schema

每个 `.jsonl` 文件包含 2~3 行，每行一个 JSON 对象。三种事件类型：

### `user_message`

用户发起对话的初始消息。

```
type: "user_message"
ts: number                    // unix 毫秒时间戳
sessionID: string
messageID: string
agent: string                 // "explore" | "sisyphus" | ...
model: { providerID, modelID }
parts: [{ id, type: "text", text }]
```

### `turn`

一次 LLM 往返：系统提示 + 消息历史输入，文本 + 工具调用输出。

```
type: "turn"
turn: number                  // 从 1 开始
ts: number
sessionID: string
messageID: string
input:
  system: string[]            // 系统提示（可多个）
  messages: [{                // 完整消息历史（累积增长）
    info: { id, role, agent, model, finish }
    parts: [{
      type: "text" | "tool" | "step-start" | "step-finish" | "reasoning"
      text?: string
      tool?: string
      state?: { status, input, output, time }
    }]
  }]
params: { temperature, options }
agent: { name, mode, permission[], prompt, model }
output:
  parts: [{                   // 本轮输出
    type: "text" | "tool" | "step-start" | "step-finish" | "reasoning"
  }]
  tokens: { input, output, reasoning, cache: { read, write } }
  cost: number
  finishReason: "stop" | "tool-calls"
```

### `conversation_end`

对话结束的汇总事件。

```
type: "conversation_end"
ts: number
sessionID: string
totalTokens: { input, output, reasoning, cache }
totalCost: number
finishReason: string
```

## finishReason 语义

| 值 | 含义 | 框架行为 |
|----|------|---------|
| `"tool-calls"` | Agent 调用了工具，等待执行结果 | 执行工具 → 将结果追加到消息历史 → 发起下一轮 |
| `"stop"` | Agent 完成回答，无需更多工具调用 | 对话结束或将结果返回给调用方 |

## Tool 调用机制

### 不是 XML 标签触发，而是 Anthropic 原生 API

OpenCode 中的工具调用**不是**通过 XML 标签触发的。系统提示中的 `<analysis>`、`<results>` 等 XML 标签仅用于结构化 LLM 的文本输出格式，与工具触发无关。

实际的工具调用使用的是 **Anthropic Messages API 的原生 tool_use 机制**。

### 证据

1. **callID 格式**：日志中所有工具调用的 `callID` 都以 `toolu_` 开头（如 `toolu_01A2B3C4D5...`），这是 Anthropic API 自动生成的 `tool_use` content block ID 格式

2. **finishReason 映射**：日志中的 `finishReason: "tool-calls"` 对应 Anthropic API 的 `stop_reason: "tool_use"`，表示模型输出中包含了 `tool_use` content block

3. **消息结构**：每条 assistant 消息可以同时包含 `text` 和 `tool` 类型的 parts，对应 Anthropic API response 中一个 message 可以包含多个 content blocks（`text` + `tool_use`）

### API 请求结构（推断）

虽然日志不直接记录原始 API 请求，但从 `turn` 事件的 `input` 和 `params` 字段可以推断出 API 请求结构：

```
POST /v1/messages
{
  "model": "claude-opus-4-5-20250514",
  "system": [...],              ← input.system
  "messages": [...],            ← input.messages（转换后）
  "tools": [                    ← 未记录在日志中，但必须存在
    {
      "name": "glob",
      "description": "...",
      "input_schema": { ... }
    },
    {
      "name": "grep",
      "description": "...",
      "input_schema": { ... }
    },
    ...
  ],
  "temperature": 0,             ← params.temperature
  "max_tokens": 16000           ← params.options.max_tokens
}
```

`tools` 参数定义了 Agent 可用的工具 schema。这些 schema 在每次 API 请求中发送，但**不记录在 JSONL 日志中**（因为体积大且重复）。

### 模型如何决定调用工具

模型（Claude）在训练中学习了何时以及如何使用工具。决策过程：

1. **模型接收**：系统提示 + 消息历史 + 工具定义（schema）
2. **模型推理**：Extended Thinking 中分析需求，决定是否需要工具
3. **模型输出**：如果需要工具，输出 `tool_use` content block（包含工具名和参数）；否则输出纯文本

系统提示中的指导（如 Explore Agent 的 `"Always launch 3+ tools simultaneously"`）是**提示级别的建议**，影响模型的决策倾向，但不是技术层面的触发机制。

### 工具数量与停止决策

#### 谁决定调用几个工具？

**完全由模型决定。** 框架不限制每轮工具数量。一个 response 中可以包含 0~N 个 `tool_use` content blocks，数量取决于模型对当前任务的判断。

日志中实际观测到的分布：

| 每轮工具数 | 出现次数 | 占比 | 典型场景 |
|-----------|---------|------|---------|
| 5 | 2 turns | 15% | Explore 首轮，广泛搜索 |
| 3 | 2 turns | 15% | 补充搜索 |
| 2 | 5 turns | 38% | 最常见，定向查找 |
| 1 | 2 turns | 15% | Sisyphus 委托单个子任务 |
| 0 | 2 turns | 15% | 最终输出，不再需要工具 |

#### finishReason 与工具数量的关系

从日志数据看，两者是 **100% 确定性映射**（13/13 turns 无例外）：

```
finishReason = "tool-calls"  ↔  工具数量 ≥ 1（必然）
finishReason = "stop"        ↔  工具数量 = 0（必然）
```

这不是巧合，而是 Anthropic API 的协议保证：`stop_reason: "tool_use"` 当且仅当 response 中包含 `tool_use` blocks。

#### 模型怎么决定"够了"？

模型基于**信息充分性**决定是否继续调用工具。从日志中 text 部分可以观察到推理过程：

**继续调用**（信息不够）：
> "Good start! I found X. Let me now read the key files..."
> "Let me explore the skill directory structure..."

**停止调用**（信息充分）：
> "Now I have all the information I need. Let me compile the results..."

典型的 Explore Agent 工具调用递减曲线：

```
Turn 1: glob×4 + grep×1 = 5 tools  → 发现文件（广撒网）
Turn 2: read×5           = 5 tools  → 读取内容（深入了解）
Turn 3: bash + read      = 2 tools  → 补充细节（查漏补缺）
Turn 4: (无工具)          = 0 tools  → 输出 <results>（信息充分，汇总回答）
```

### 框架迭代循环

框架本身是**无状态的循环执行器**，不做任何"是否继续"的判断。所有决策权在模型侧：

```
┌─────────────────────────────────────────────────┐
│                  OpenCode 框架                    │
│                                                   │
│  1. 构造 API 请求                                  │
│     system + messages + tools + params             │
│              │                                     │
│              ▼                                     │
│  2. 调用 Anthropic API                             │
│              │                                     │
│              ▼                                     │
│  3. 解析 response                                  │
│     ┌────────┴────────┐                            │
│     │                 │                            │
│     ▼                 ▼                            │
│  stop_reason:      stop_reason:                    │
│  "end_turn"        "tool_use"                      │
│     │                 │                            │
│     ▼                 ▼                            │
│  完成，返回         4. 提取 tool_use blocks          │
│  文本结果           （1~N 个，数量由模型决定）        │
│                       │                            │
│                       ▼                            │
│                    5. 并行执行所有工具                │
│                    （bash/glob/read/...）            │
│                       │                            │
│                       ▼                            │
│                    6. 将全部工具结果追加到 messages    │
│                       │                            │
│                       └──→ 回到步骤 1               │
│                                                    │
└────────────────────────────────────────────────────┘
```

简而言之：**框架是无脑循环，模型是大脑。** 框架只负责"执行工具、喂回结果、再问一次"，何时调用、调用几个、何时停止，全部由模型在每次 response 中自主决定。

### XML 标签 vs Tool 调用 对比

| 维度 | XML 标签 | Tool 调用 |
|------|----------|-----------|
| 触发方式 | 模型在文本输出中主动使用 | API 原生 `tool_use` content block |
| 执行者 | 无执行——仅为文本格式 | 框架拦截并执行对应操作 |
| 定义位置 | 系统提示中的格式要求 | API 请求的 `tools` 参数 |
| ID 格式 | 无 | `toolu_` 前缀（Anthropic 生成） |
| 影响 finishReason | 不影响（始终在 `"stop"` 中出现） | 导致 `"tool-calls"` |
| 示例 | `<analysis>`, `<results>`, `<answer>` | `glob`, `grep`, `read`, `bash`, `task` |

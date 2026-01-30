export type Model = {
  providerID: string
  modelID?: string
}

export type Part = {
  id: string
  sessionID: string
  messageID: string
  type: "text" | "tool" | "step-start"
  text?: string
  tool?: string
  callID?: string
  state?: {
    status: string
    input: unknown
    output: string
  }
  time?: {
    start: number
    end: number
  }
  snapshot?: string
}

export type MessageInfo = {
  id: string
  sessionID: string
  role: "user" | "assistant" | "system"
  time: {
    created: number
    completed?: number
  }
  agent: string
  model: Model
  tools?: Record<string, boolean>
}

export type Message = {
  info: MessageInfo
  parts: Part[]
}

export type TokenUsage = {
  input: number
  output: number
  reasoning: number
  cache: {
    read: number
    write: number
  }
}

export type AgentConfig = {
  name: string
  mode: string
  options: Record<string, unknown>
  native?: boolean
  hidden?: boolean
  temperature?: number
  permission?: unknown[]
  prompt?: string
  model?: Model
}

export type UserMessageEvent = {
  type: "user_message"
  ts: number
  sessionID: string
  messageID: string
  agent: string
  model: Model
  parts: Part[]
}

export type TurnOutput = {
  parts: Part[]
  tokens: TokenUsage
  cost: number
  finishReason: string
}

export type TurnEvent = {
  type: "turn"
  turn: number
  ts: number
  sessionID: string
  messageID: string
  input?: {
    system: string[]
    messages: Message[]
  }
  params?: {
    temperature: number
    options: Record<string, unknown>
  }
  agent?: AgentConfig
  output?: TurnOutput
}

export type ConversationEndEvent = {
  type: "conversation_end"
  ts: number
  sessionID: string
  messageID: string
  agent: string
  model: Model
  totalTokens: TokenUsage
  totalCost: number
  finishReason: string
}

export type Event = UserMessageEvent | TurnEvent | ConversationEndEvent

export type Conversation = {
  filename: string
  sessionID: string
  userMessage: UserMessageEvent | null
  turns: TurnEvent[]
  end: ConversationEndEvent | null
}

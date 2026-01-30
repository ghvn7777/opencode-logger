import type { Plugin } from "@opencode-ai/plugin"
import { appendFile, mkdir } from "fs/promises"
import { join } from "path"

interface TurnState {
  turnNumber: number
  system?: string[]
  messages?: Array<{ info: any; parts: any[] }>
  params?: { temperature: number; topP: number; topK: number; options?: Record<string, any> }
  agent?: string
  model?: { providerID: string; modelID: string }
  outputParts: any[]
}

interface SessionState {
  sessionID: string
  logFile: string
  messageID?: string
  currentTurn: TurnState | null
  turnCount: number
  totalTokens: { input: number; output: number; reasoning: number; cache: { read: number; write: number } }
  totalCost: number
}

const sessions = new Map<string, SessionState>()

function logsDir(): string {
  return join(import.meta.dir, "..", "logs")
}

async function ensureLogsDir() {
  await mkdir(logsDir(), { recursive: true })
}

async function writeLine(logFile: string, data: any) {
  const line = JSON.stringify(data) + "\n"
  await appendFile(logFile, line, "utf-8")
}

function getOrCreateSession(sessionID: string): SessionState {
  let session = sessions.get(sessionID)
  if (!session) {
    const ts = Date.now()
    const logFile = join(logsDir(), `${sessionID}-${ts}.jsonl`)
    session = {
      sessionID,
      logFile,
      currentTurn: null,
      turnCount: 0,
      totalTokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
      totalCost: 0,
    }
    sessions.set(sessionID, session)
  }
  return session
}

function newTurn(session: SessionState): TurnState {
  session.turnCount++
  return {
    turnNumber: session.turnCount,
    outputParts: [],
  }
}

const plugin: Plugin = async (_input) => {
  await ensureLogsDir()

  return {
    "chat.message": async (input, output) => {
      const { sessionID } = input
      const session = getOrCreateSession(sessionID)
      session.messageID = input.messageID

      const entry = {
        type: "user_message",
        ts: Date.now(),
        sessionID,
        messageID: input.messageID,
        agent: input.agent,
        model: input.model,
        parts: JSON.parse(JSON.stringify(output.parts)),
      }
      await writeLine(session.logFile, entry)
    },

    "experimental.chat.messages.transform": async (_input, output) => {
      const msgs = output.messages
      if (!msgs || msgs.length === 0) return

      // Extract sessionID from the first message's info
      const sessionID = msgs[0]?.info?.sessionID
      if (!sessionID) return

      const session = getOrCreateSession(sessionID)

      // Create a new turn and buffer the messages snapshot
      const turn = newTurn(session)
      session.currentTurn = turn
      turn.messages = JSON.parse(JSON.stringify(msgs))
    },

    "experimental.chat.system.transform": async (input, output) => {
      const sessionID = input.sessionID
      if (!sessionID) return

      const session = sessions.get(sessionID)
      if (!session || !session.currentTurn) return

      session.currentTurn.system = [...output.system]
      session.currentTurn.model = input.model
        ? { providerID: (input.model as any).providerID, modelID: (input.model as any).modelID }
        : undefined
    },

    "chat.params": async (input, output) => {
      const { sessionID } = input
      const session = sessions.get(sessionID)
      if (!session || !session.currentTurn) return

      session.currentTurn.params = {
        temperature: output.temperature,
        topP: output.topP,
        topK: output.topK,
        options: output.options ? { ...output.options } : undefined,
      }
      session.currentTurn.agent = input.agent
      session.currentTurn.model = {
        providerID: input.model.providerID,
        modelID: input.model.modelID,
      }
    },

    event: async ({ event }) => {
      if (event.type === "message.part.updated") {
        const part = (event as any).properties?.part
        if (!part || !part.sessionID) return

        const session = sessions.get(part.sessionID)
        if (!session) return

        if (part.type === "step-finish") {
          // Turn is complete — write the full turn entry
          const turn = session.currentTurn
          if (!turn) return

          const tokens = part.tokens ?? { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }
          const cost = part.cost ?? 0

          // Accumulate totals
          session.totalTokens.input += tokens.input
          session.totalTokens.output += tokens.output
          session.totalTokens.reasoning += tokens.reasoning
          session.totalTokens.cache.read += tokens.cache?.read ?? 0
          session.totalTokens.cache.write += tokens.cache?.write ?? 0
          session.totalCost += cost

          const entry = {
            type: "turn",
            turn: turn.turnNumber,
            ts: Date.now(),
            sessionID: part.sessionID,
            messageID: part.messageID,
            input: {
              system: turn.system,
              messages: turn.messages,
              params: turn.params,
              agent: turn.agent,
              model: turn.model,
            },
            output: {
              parts: JSON.parse(JSON.stringify(turn.outputParts)),
              tokens,
              cost,
              finishReason: part.reason,
            },
          }
          await writeLine(session.logFile, entry)

          // Reset for next turn (tool calls may trigger another LLM turn)
          session.currentTurn = null
        } else {
          // Accumulate output parts (text, tool, reasoning, etc.)
          if (!session.currentTurn) {
            // Part arrived before transform hooks — create a placeholder turn
            session.currentTurn = newTurn(session)
          }

          // Find existing part by id and update, or add new
          const existing = session.currentTurn.outputParts.findIndex((p: any) => p.id === part.id)
          const snapshot = JSON.parse(JSON.stringify(part))
          if (existing >= 0) {
            session.currentTurn.outputParts[existing] = snapshot
          } else {
            session.currentTurn.outputParts.push(snapshot)
          }
        }
      }

      if (event.type === "message.updated") {
        const info = (event as any).properties?.info
        if (!info || !info.sessionID) return
        if (info.role !== "assistant") return
        // Conversation is complete when time.completed is set
        if (!info.time?.completed) return

        const session = sessions.get(info.sessionID)
        if (!session) return

        const entry = {
          type: "conversation_end",
          ts: Date.now(),
          sessionID: info.sessionID,
          messageID: info.id,
          agent: info.agent,
          model: { providerID: info.providerID, modelID: info.modelID },
          totalTokens: { ...session.totalTokens, cache: { ...session.totalTokens.cache } },
          totalCost: session.totalCost,
          finishReason: info.finish,
        }
        await writeLine(session.logFile, entry)

        // Clean up session state
        sessions.delete(info.sessionID)
      }
    },
  }
}

export default plugin

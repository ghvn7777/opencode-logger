import type { Conversation, Event } from "./types"

export function parse(text: string, filename: string): Conversation {
  const lines = text.split("\n").filter((line) => line.trim().length > 0)
  const events = lines.map((line) => JSON.parse(line) as Event)

  const conversation: Conversation = {
    filename,
    sessionID: "",
    userMessage: null,
    turns: [],
    end: null,
  }

  for (const event of events) {
    if (!conversation.sessionID && event.sessionID) {
      conversation.sessionID = event.sessionID
    }

    if (event.type === "user_message") {
      conversation.userMessage = event
      continue
    }

    if (event.type === "turn") {
      conversation.turns.push(event)
      continue
    }

    if (event.type === "conversation_end") {
      conversation.end = event
    }
  }

  return conversation
}

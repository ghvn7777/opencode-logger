import type { TurnEvent, ConversationEndEvent } from "../types"
import "./status.css"

type Props = {
  turn: TurnEvent
  end: ConversationEndEvent | null
}

function estimateTokens(texts: string[]): string {
  const chars = texts.reduce((sum, t) => sum + t.length, 0)
  const tokens = Math.round(chars / 4)
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}k`
  return String(tokens)
}

export function Status({ turn, end }: Props) {
  const tokens = turn.output?.tokens
  const system = turn.input?.system ?? []
  const messages = turn.input?.messages ?? []

  const chatText = messages.flatMap((m) =>
    m.parts.filter((p) => p.type === "text" && p.text).map((p) => p.text!),
  )

  const systemEstimate = estimateTokens(system)
  const chatEstimate = estimateTokens(chatText)

  return (
    <div className="status">
      <div className="status-left">
        <span className="status-item">
          Sysprompt: ~{systemEstimate} tokens
        </span>
        <span className="status-sep">|</span>
        <span className="status-item">
          Chat history: ~{chatEstimate} tokens
        </span>
        {tokens && (
          <>
            <span className="status-sep">|</span>
            <span className="status-item">
              In: {tokens.input.toLocaleString()}
            </span>
            <span className="status-sep">|</span>
            <span className="status-item">
              Out: {tokens.output.toLocaleString()}
            </span>
            {tokens.cache && (
              <>
                <span className="status-sep">|</span>
                <span className="status-item">
                  Cache R/W: {tokens.cache.read.toLocaleString()}/{tokens.cache.write.toLocaleString()}
                </span>
              </>
            )}
          </>
        )}
      </div>
      <div className="status-right">
        {turn.output?.finishReason && (
          <span className="status-item status-finish">
            {turn.output.finishReason}
          </span>
        )}
        {end && (
          <span className="status-item">
            Total: ${end.totalCost.toFixed(4)}
          </span>
        )}
      </div>
    </div>
  )
}

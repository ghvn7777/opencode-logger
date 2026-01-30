import { useState } from "react"
import type { Part } from "../types"
import "./tool.css"

type Props = {
  part: Part
}

function formatInput(input: unknown): string {
  if (typeof input === "string") return input
  return JSON.stringify(input, null, 2)
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, max) + "..."
}

export function ToolCall({ part }: Props) {
  const [expanded, setExpanded] = useState(false)
  const state = part.state
  if (!state) return null

  const status = state.status
  const input = formatInput(state.input)
  const output = state.output ?? ""
  const preview = truncate(output, 120)

  return (
    <div className={`tool-call ${status}`}>
      <button
        className="tool-call-header"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="tool-call-arrow">{expanded ? "\u25BC" : "\u25B6"}</span>
        <span className="tool-call-name">{part.tool}</span>
        <span className={`badge badge-${status === "completed" ? "success" : "warning"}`}>
          {status}
        </span>
        {!expanded && preview && (
          <span className="tool-call-preview">{preview}</span>
        )}
      </button>

      {expanded && (
        <div className="tool-call-body">
          <div className="tool-call-section">
            <span className="tool-call-label">Input</span>
            <pre className="tool-call-code scrollable">{input}</pre>
          </div>
          {output && (
            <div className="tool-call-section">
              <span className="tool-call-label">Output</span>
              <pre className="tool-call-code scrollable">{output}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

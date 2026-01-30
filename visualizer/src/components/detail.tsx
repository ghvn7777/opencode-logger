import type { TurnEvent } from "../types"
import { ToolCall } from "./tool"
import { Md } from "./markdown"
import "./detail.css"

type Props = {
  turn: TurnEvent
}

export function Detail({ turn }: Props) {
  const system = turn.input?.system ?? []
  const messages = turn.input?.messages ?? []
  const parts = turn.output?.parts ?? []

  const chatParts = messages.flatMap((msg) =>
    msg.parts
      .filter((p) => p.type === "text" && p.text)
      .map((p) => ({ role: msg.info.role, agent: msg.info.agent, text: p.text! })),
  )

  const outputText = parts
    .filter((p) => p.type === "text" && p.text)
    .map((p) => p.text!)

  const toolParts = parts.filter((p) => p.type === "tool")

  const inputToolParts = messages.flatMap((msg) =>
    msg.parts.filter((p) => p.type === "tool"),
  )

  return (
    <div className="detail">
      {/* Left: System Prompts */}
      <div className="detail-panel detail-system">
        <div className="panel-header">
          <span className="panel-title">System Prompts</span>
          <span className="panel-count">{system.length}</span>
        </div>
        <div className="panel-body scrollable">
          {system.length === 0 && (
            <span className="panel-empty">No system prompts</span>
          )}
          {system.map((s, i) => (
            <pre key={i} className="system-text">{s}</pre>
          ))}
        </div>
      </div>

      {/* Right Top: Chat History (without tools) */}
      <div className="detail-panel detail-chat">
        <div className="panel-header">
          <span className="panel-title">Chat History</span>
          <span className="panel-badge">{turn.agent?.name ?? "unknown"}</span>
        </div>
        <div className="panel-body scrollable">
          {chatParts.map((item, i) => (
            <div key={i} className="chat-msg">
              <div className="chat-msg-header">
                <span className={`badge badge-${item.role}`}>{item.role}</span>
                <span className="chat-msg-agent">{item.agent}</span>
              </div>
              <div className="chat-msg-body markdown-content">
                <Md text={item.text} />
              </div>
            </div>
          ))}

          {outputText.length > 0 && (
            <div className="chat-msg">
              <div className="chat-msg-header">
                <span className="badge badge-assistant">assistant</span>
                <span className="chat-msg-agent">{turn.agent?.name ?? ""}</span>
              </div>
              <div className="chat-msg-body markdown-content">
                {outputText.map((text, i) => (
                  <Md key={i} text={text} />
                ))}
              </div>
            </div>
          )}

          {chatParts.length === 0 && outputText.length === 0 && (
            <span className="panel-empty">No chat messages</span>
          )}
        </div>
      </div>

      {/* Right Bottom: Tool History */}
      <div className="detail-panel detail-tools">
        <div className="panel-header">
          <span className="panel-title">Tool History</span>
          <span className="panel-count">{inputToolParts.length + toolParts.length}</span>
        </div>
        <div className="panel-body scrollable">
          {inputToolParts.map((part) => (
            <ToolCall key={part.id} part={part} />
          ))}
          {toolParts.map((part) => (
            <ToolCall key={part.id} part={part} />
          ))}
          {inputToolParts.length === 0 && toolParts.length === 0 && (
            <span className="panel-empty">No tool calls</span>
          )}
        </div>
      </div>
    </div>
  )
}

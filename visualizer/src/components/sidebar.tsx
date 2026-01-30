import type { Conversation } from "../types"
import type { LogFile } from "../api"
import "./sidebar.css"

type Props = {
  files: LogFile[]
  selected: string | null
  onSelect: (filename: string) => void
  conversation: Conversation | null
  current: number
  onTurn: (index: number) => void
  collapsed: boolean
  onToggle: () => void
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(0)} KB`
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

function shortName(filename: string): string {
  const base = filename.replace(/\.jsonl$/, "")
  const parts = base.split("-")
  const ts = parts.pop()
  const session = parts.join("-")
  const short = session.length > 16 ? session.slice(0, 8) + "..." + session.slice(-6) : session
  return `${short}-${ts}`
}

export function Sidebar({
  files,
  selected,
  onSelect,
  conversation,
  current,
  onTurn,
  collapsed,
  onToggle,
}: Props) {
  if (collapsed) {
    return (
      <aside className="sidebar sidebar-collapsed">
        <button className="sidebar-toggle" onClick={onToggle} title="Expand">
          &#9654;
        </button>
      </aside>
    )
  }

  return (
    <aside className="sidebar">
      {/* File list */}
      <div className="sidebar-section">
        <div className="sidebar-section-header">
          <span className="sidebar-section-title">Log Files</span>
          <button className="sidebar-toggle" onClick={onToggle} title="Collapse">
            &#9664;
          </button>
        </div>
        <div className="sidebar-files scrollable">
          {files.map((file) => (
            <button
              key={file.name}
              className={`sidebar-file-item ${file.name === selected ? "active" : ""}`}
              onClick={() => onSelect(file.name)}
              title={file.name}
            >
              <span className="sidebar-file-name truncate">{shortName(file.name)}</span>
              <span className="sidebar-file-size">{formatSize(file.size)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Turn list */}
      {conversation && conversation.turns.length > 0 && (
        <div className="sidebar-section sidebar-turns-section">
          <div className="sidebar-section-header">
            <span className="sidebar-section-title">Turns</span>
            <span className="sidebar-section-count">{conversation.turns.length}</span>
          </div>
          <nav className="sidebar-turns scrollable">
            {conversation.turns.map((turn, i) => {
              const tools = turn.output?.parts?.filter((p) => p.type === "tool").length ?? 0
              const agent = turn.agent?.name ?? "unknown"
              return (
                <button
                  key={`${turn.ts}-${i}`}
                  className={`sidebar-turn-item ${i === current ? "active" : ""}`}
                  onClick={() => onTurn(i)}
                >
                  <div className="sidebar-turn-top">
                    <span className="sidebar-turn-num">Turn {turn.turn ?? i + 1}</span>
                    <span className="sidebar-turn-time">{formatTime(turn.ts)}</span>
                  </div>
                  <div className="sidebar-turn-bottom">
                    <span className="sidebar-turn-agent">{agent}</span>
                    {tools > 0 && (
                      <span className="sidebar-turn-tools">
                        {tools} tool{tools > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </nav>
        </div>
      )}
    </aside>
  )
}

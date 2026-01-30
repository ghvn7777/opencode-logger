import { useState, useEffect } from "react"
import type { Conversation } from "./types"
import type { LogFile } from "./api"
import { fetchLogList, fetchLogContent } from "./api"
import { parse } from "./parse"
import { Sidebar } from "./components/sidebar"
import { Detail } from "./components/detail"
import { Nav } from "./components/nav"
import { Status } from "./components/status"
import "./app.css"

export function App() {
  const [files, setFiles] = useState<LogFile[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [conversation, setConversation] = useState<Conversation | null>(null)
  const [current, setCurrent] = useState(0)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    fetchLogList().then(setFiles)
  }, [])

  const handleSelect = (filename: string) => {
    if (filename === selected) return
    setSelected(filename)
    setCurrent(0)
    fetchLogContent(filename).then((text) => {
      setConversation(parse(text, filename))
    })
  }

  const total = conversation?.turns.length ?? 0
  const turn = conversation?.turns[current]

  return (
    <div className="app">
      <div className="app-shell">
        <Sidebar
          files={files}
          selected={selected}
          onSelect={handleSelect}
          conversation={conversation}
          current={current}
          onTurn={setCurrent}
          collapsed={collapsed}
          onToggle={() => setCollapsed(!collapsed)}
        />
        <div className="app-content">
          {conversation && turn ? (
            <>
              <Nav
                current={current}
                total={total}
                onBack={() => setCurrent(Math.max(0, current - 1))}
                onForward={() => setCurrent(Math.min(total - 1, current + 1))}
                turn={turn}
              />
              <Detail turn={turn} />
              <Status turn={turn} end={conversation.end} />
            </>
          ) : (
            <div className="app-empty">
              {files.length > 0
                ? "Select a log file from the sidebar"
                : "No log files found in ./logs/"}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

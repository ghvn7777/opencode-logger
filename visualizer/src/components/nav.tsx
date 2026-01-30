import type { TurnEvent } from "../types"
import "./nav.css"

type Props = {
  current: number
  total: number
  onBack: () => void
  onForward: () => void
  turn: TurnEvent
}

export function Nav({ current, total, onBack, onForward, turn }: Props) {
  const agent = turn.agent?.name ?? "unknown"
  const provider = turn.agent?.model?.providerID

  return (
    <div className="nav">
      <div className="nav-controls">
        <button
          className="btn btn-ghost nav-btn"
          onClick={onBack}
          disabled={current <= 0}
        >
          &#9664; Back
        </button>
        <span className="nav-position">
          {current + 1} / {total}
        </span>
        <button
          className="btn btn-ghost nav-btn"
          onClick={onForward}
          disabled={current >= total - 1}
        >
          Fwd &#9654;
        </button>
      </div>
      <div className="nav-info">
        <span className="badge badge-assistant">{agent}</span>
        {provider && <span className="nav-provider">{provider}</span>}
        {turn.output?.finishReason && (
          <span className="nav-finish">{turn.output.finishReason}</span>
        )}
      </div>
    </div>
  )
}

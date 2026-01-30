export type LogFile = {
  name: string
  size: number
  mtime: number
}

export async function fetchLogList(): Promise<LogFile[]> {
  const res = await fetch("/api/logs")
  return res.json() as Promise<LogFile[]>
}

export async function fetchLogContent(filename: string): Promise<string> {
  const res = await fetch(`/api/logs/${encodeURIComponent(filename)}`)
  return res.text()
}

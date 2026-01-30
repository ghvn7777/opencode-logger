import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import fs from "fs"
import path from "path"

const logsDir = path.resolve(__dirname, "../logs")

export default defineConfig({
  plugins: [
    react(),
    {
      name: "serve-logs",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === "/api/logs") {
            const files = fs.readdirSync(logsDir)
              .filter((f) => f.endsWith(".jsonl"))
              .map((f) => {
                const stat = fs.statSync(path.join(logsDir, f))
                return { name: f, size: stat.size, mtime: stat.mtimeMs }
              })
              .sort((a, b) => b.mtime - a.mtime)
            res.setHeader("Content-Type", "application/json")
            res.end(JSON.stringify(files))
            return
          }

          if (req.url?.startsWith("/api/logs/")) {
            const filename = decodeURIComponent(req.url.slice("/api/logs/".length))
            const filepath = path.join(logsDir, filename)
            if (!filename || !fs.existsSync(filepath)) {
              res.statusCode = 404
              res.end("Not found")
              return
            }
            res.setHeader("Content-Type", "text/plain; charset=utf-8")
            fs.createReadStream(filepath).pipe(res)
            return
          }

          next()
        })
      },
    },
  ],
})

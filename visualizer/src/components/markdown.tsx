import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter"

type Props = {
  text: string
}

export function Md({ text }: Props) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        code({ className, children, ...rest }) {
          const match = /language-(\w+)/.exec(className ?? "")
          const code = String(children).replace(/\n$/, "")

          if (!match) {
            return <code className={className} {...rest}>{children}</code>
          }

          return (
            <SyntaxHighlighter
              language={match[1]}
              useInlineStyles={false}
              PreTag="div"
            >
              {code}
            </SyntaxHighlighter>
          )
        },
      }}
    >
      {text}
    </ReactMarkdown>
  )
}

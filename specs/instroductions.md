查看 ./vendors/opencode 源码，帮我了解如何最方便的获得 opencode 每次向 LLM 发送的包含完整内容的输入输出，最好是用 hook / plugin 方式，避免直接修改源码，先不要撰写，告诉我方案

---

开始编写这个 plugin, 注意一次完整的对话（用户输入，agent 多轮工具调用，最后得到完整结果）的内容放在同一个 jsonl 里，新的内容 append 进去，不同的对话使用不同的 jsonl。请捕获每个 turn 的到 LLM 的完整输入和完整输出。脚本放在 ./plugins/log-conversation.ts 中。确保代码正确性，然后部署。输出内容放在 ./logs 下

---
读取当前 ./logs 下的文件，每行都是一个 json, 分析其 schema, 帮我构建一个前端可视化 app, 用户打开一个 jsonl 文件，你可以将其很好的分门别类在一个页面中展示不同 turn 下的输入输出，注意使用 scrollbar 来控制区域长度，文字使用 markdown render 来渲染. design token 使用 ./visualizer/styles/design-token.css， global css 使用 ./visualizer/styles/global.css 构建一个 react app, 放在 visualizer 下。根据这些需求，先撰写一个 design doc 放在 ./specs 下，然后完整实现
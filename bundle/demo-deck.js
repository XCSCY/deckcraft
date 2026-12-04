// A complete sample deck: used by the empty state, the standalone preview, and tests.
export const DEMO_DECK = {
  title: "从 Demo 到生产：AI Agent 的落地路线图",
  subtitle: "给产品与工程团队的 2026 年实践指南",
  theme: "aurora",
  slides: [
    {
      type: "cover",
      title: "从 Demo 到生产：AI Agent 的落地路线图",
      subtitle: "给产品与工程团队的 2026 年实践指南",
      notes: "开场先给结论：Agent 的难点从来不是模型，而是把真实流程拆到可观测、可兜底的程度。",
    },
    {
      type: "section",
      title: "为什么是现在",
      subtitle: "模型能力、工具生态与成本曲线同时到位",
      notes: "这一部分用三个信号说明拐点，不展开技术细节。",
    },
    {
      type: "bullets",
      title: "三个信号说明拐点已到",
      bullets: [
        "模型开始稳定地使用工具，而不只是聊天",
        "MCP、A2A 等协议让集成从定制走向标准",
        "推理成本一年下降一个数量级，试错变便宜",
      ],
      notes: "每个信号配一个自己团队的真实例子，比讲参数更有说服力。",
    },
    {
      type: "stat",
      title: "收益不在炫技，在吞吐",
      stat: { value: "10×", label: "头部团队重复任务的处理吞吐提升" },
      bullets: [
        "把重复决策交给 Agent，人专注处理例外",
        "先做窄而深的流程，再谈通用助手",
      ],
      notes: "强调 10× 来自流程重构，不是把旧流程换个界面。",
    },
    {
      type: "twoCol",
      title: "两类落地路径",
      left: {
        heading: "嵌入式 Copilot",
        bullets: ["在既有工作流里加一层建议", "风险低、采用快", "适合先建立信任"],
      },
      right: {
        heading: "端到端 Agent",
        bullets: ["接管完整任务与工具链", "收益高、需要护栏", "适合高频标准流程"],
      },
      notes: "两条路径不是二选一，多数团队会先在 Copilot 上积累数据，再过渡到 Agent。",
    },
    {
      type: "bullets",
      title: "动手前必须回答的四个问题",
      bullets: [
        "失败时谁来兜底，用户如何知道？",
        "哪些动作必须人工确认后才执行？",
        "用什么指标衡量任务成功率？",
        "数据与权限的边界画在哪里？",
      ],
      notes: "这四题答不上来就不要上生产，否则演示越惊艳，事故越难收场。",
    },
    {
      type: "quote",
      quote: "Agent 的竞争力不在模型，而在你愿意把多少真实流程交给它，并为此设计好护栏。",
      cite: "DeckCraft 产品笔记",
      notes: "留两秒停顿，让这句话落地，再进入结尾的行动建议。",
    },
    {
      type: "closing",
      title: "把下一件事交给 Agent",
      subtitle: "从一个高频、低风险、可度量的流程开始",
      notes: "结尾给出明确的下一步：本周选一个流程做两周试点。",
    },
  ],
};

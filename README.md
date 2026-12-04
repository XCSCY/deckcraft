# DeckCraft · AI 演示工坊

在 Anna 里说一句「帮我做一份关于 X 的 PPT」，DeckCraft 会生成一套结构完整、版式统一的幻灯片。你可以逐页改文字、调整页序，最后一键导出标准 `.pptx`。

- **一句话生成**：主题、受众、页数、语气、大纲足以驱动一次生成。
- **真·可编辑**：标题、副标题、要点、双栏、数据、引语、演讲者备注都能改；增删、复制、上下移动页序即时生效。
- **真·PPTX**：浏览器端用 PptxGenJS 生成 16:9 的 `.pptx`，包含备注页；通过 Anna 的 `files.*` 保存并由宿主触发下载。
- **额度友好**：每次生成只调用一次 `llm.complete`，不生成图片、不做多轮 Agent；改字、换配色、导出都不再消耗 AI 额度。

![DeckCraft 界面](docs/screenshot.png)

## 交付信息

- **GitHub 仓库**：https://github.com/XCSCY/deckcraft
- **Anna staging**：DeckCraft，`@xcsc/deckcraft`（app_id 331）
- **版本**：`0.1.0`，已提交审核；管理员通过后执行 `anna-app apps release 0.1.0` 上线
- **商店 logo**：`docs/logo.png`（256×256，可在 Developer Console 的 Listing 页上传）

## 在 Anna 里使用

安装 `@xcsc/deckcraft` 后，在对话里 `#DeckCraft` 并描述需求。Anna 会打开 App 窗口并带入 `topic / audience / slideCount / tone / outline / theme / language`。确认主题后点「生成演示」。

## 产品判断

- **不做聊天框套壳**：生成结果直接落到可编辑的画布上，用户的第一反应是「改」，而不是「再问一轮」。
- **一次调用出整份**：拆成多轮「逐页生成」会让额度翻几倍，也让叙事失去整体感。提示词要求模型一次输出严格 JSON。
- **导出走标准格式**：HTML 幻灯片好看但客户要的是 `.pptx`。PptxGenJS 在 iframe 内运行，文件不出浏览器；平台只负责存储与下载。
- **没有边栏功能堆砌**：只保留生成、编辑、导出三步。评审能看到完整闭环，用户不会迷路。

## 技术结构

```
app/
├── manifest.json          # schema 4，纯 UI App；无 required_executas
├── app.json               # 商店 listing 元数据
├── bundle/
│   ├── index.html         # iframe 入口
│   ├── app.js             # 状态、生成、编辑、导出
│   ├── lib.js             # 提示词构建 / JSON 解析 / 规范化（纯函数）
│   ├── render.js          # 幻灯片 DOM 渲染（textContent，防注入）
│   ├── pptx-export.js     # PptxGenJS 版式（封面/章节/要点/双栏/数据/引语/结尾）
│   ├── demo-deck.js       # 示例演示
│   ├── styles.css         # UI + 1280×720 幻灯片画布
│   └── vendor/            # 随包分发的 pptxgen.bundle.js（MIT）
├── scripts/               # vendor / 生成示例 pptx
└── tests/                 # node:test 单元测试
```

用到的 Anna Host API：

| API | 用途 |
|---|---|
| `llm.complete` | 一次生成整份幻灯片 JSON（`maxTokens: 4096`） |
| `storage.set/get` | 保存工程（运行时状态），重开窗口恢复 |
| `files.upload_init` → R2 PUT → `files.upload_finalize` | 把导出的 `.pptx` 写入 App 自有的 APS 对象存储 |
| `files.download` | 宿主代点顶层下载，绕开 iframe 沙箱限制 |
| `window.set_title` | 设置窗口标题 |
| `entry_payload` / `update_app_view` | 接收对话带入的主题与修改要求 |

不打包 Executa：避免「用户 Agent 不在线 → 整个 UI 被 Preparing tools 挡住」，也省掉 Python 运行时依赖。

## 额度策略

- 生成：1 次 `llm.complete`，输出上限 4096 tokens，约 8 页含备注。
- 解析失败：不自动重试（避免静默双扣），把错误交给用户决定是否重试。
- 编辑、换配色、导出：0 次 LLM 调用。
- 不使用图片生成、视频、Agent 会话。

## 本地开发

前置：Node 22+、[uv](https://docs.astral.sh/uv/)、`npm i -g @anna-ai/cli`。

```bash
npm install
npm run vendor          # 复制 pptxgenjs 浏览器包到 bundle/vendor/
anna-app validate --strict
anna-app dev --llm mock --mock-llm fixtures/replies.jsonl   # 或 --no-llm
```

不接平台时的纯前端预览：

```bash
cd bundle && python -m http.server 5173
# 打开 http://127.0.0.1:5173/index.html?demo=1
```

`?demo=1` 载入示例；`&slide=N` 直接定位第 N 页（0 起）；`?ui=light` 预览浅色 UI。

接真实模型：

```bash
anna-app login --host https://staging.anna.partners
anna-app dev --llm real
```

## 测试

```bash
npm test                 # 解析器 / 规范化 / 提示词 / 文件名的单测（9 条）
npm run smoke            # 无头 Edge：生成 → 改标题 → 导出，失败即报 JS 错误
npm run sample           # 生成 out/sample.pptx
```

生成的 PPTX 已校验：8 页、8 条备注、16:9、中文文本、页脚均在包内，全部 48 个 OOXML 部件可解析。界面用无头浏览器逐页截图核对过布局（含浅色 UI 与窄窗口）。

## 发布

```bash
anna-app account set-handle xcsc
anna-app apps push                 # 工作草稿（含 bundle）
anna-app apps cut 0.1.0            # 冻结不可变版本
anna-app apps submit-review        # 提交审核（人工）
anna-app apps release 0.1.0        # 审核通过后上线
```

## 边界与取舍

- 模型必须一次返回合法 JSON；失败时展示可读错误并提供重试，不做静默修补。
- 页数上限 16；单次输出超过模型/平台上限时提示减少页数。
- 不生成配图：图片会显著消耗额度，且当前设计以排版与叙事为主。
- `.pptx` 字体指定 Microsoft YaHei；缺少该字体的环境会回退，不影响文件结构。
- 演示文稿保存在用户自己的 Anna 运行时状态（≤256 KB）与 App 自有对象存储中；不上传第三方服务。

## License

代码 MIT。随包分发的 PptxGenJS 亦为 MIT。

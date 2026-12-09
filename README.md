# Activity Atlas / 行为图谱 — 开发交接 V0.2

2026-12-09 · 用户研究课程探索原型

## 快速开始
打开 `prototype/index.html`（Chrome / Edge，离线即可），无需 npm 或 API key。当前版本为原生 HTML/CSS/JS + SVG 轴测视图，**不是 Three.js、LLM 或正式 SWM 实现**。

先阅读 `HANDOFF-PROMPT.md`，再阅读 `docs/01-product-research.md`、`docs/02-current-implementation.md`、`docs/03-data-contract.md`、`docs/04-roadmap-tests.md`。参考图和截图在 `reference/`。默认实验 JSON 与指标在 `fixtures/`。

| 文件 | 用途 |
|---|---|
| prototype/index.html | 当前工作版本，必须保留为只读基线 |
| reference/windows95-moodboard.webp | 用户给出的原始视觉参考 |
| reference/preview.png | 仿真主界面截图 |
| reference/parameters.png | 捏人页面截图 |
| reference/gaps.png | Gap Explorer 截图 |
| fixtures/default-run.json | 从当前代码重新生成的合成事件日志 |
| fixtures/default-metrics.json | 三种策略的当前默认输出 |
| fixtures/check-baseline.cjs | Node.js 基线复现与基本数据不变量检查 |
| docs/ | 背景、代码盘点、数据规范、开发路线和验收 |
| HANDOFF-PROMPT.md | 交给执行 Agent 的任务书 |

## 不可误解的核心
目标不是做一个主动推送 App 或直接制造服务机器人，而是研究者使用的模拟、观察、分析与服务实验平台。可配置人群和环境 → 细粒度活动事件 → 可追溯 Gap 候选 → 服务方案反事实探索 → 真人验证。

目前所有数据均由手工规则生成，未以真人资料校准；不能作为真实需求频率、用户预测准确率或服务效果的证据。已有界面可操作，后续应先巩固行为数据及模型，再扩展真正的 3D 与 LLM。保留 Windows 95 风格，不要改成通用 SaaS 仪表盘。

# Activity Atlas / 行为显微镜

**A microscope for human activity.** 同济大学用户研究课程中的探索性项目：用可参数化的本地规则模拟生成细粒度活动事件，观察服务机会假设，并回到具体事件审核。

当前前端版本为 **V0.3 / P0+P1**。所有 Agent、事件、认知触发和 Gap 候选均由规则生成，未用真人资料校准；候选命中不等于真实需求或服务效果。

## 运行

无需安装依赖、启动构建工具、API 密钥或网络连接。用 Chrome / Edge 打开项目根目录的 `index.html`，也可以在 PowerShell 中运行：

```powershell
Start-Process .\index.html
```

保留的 V0.2 单页原型仍在 `prototype/index.html`。新版本的入口是根目录 `index.html`；两者互不覆盖。

## 主要功能

- **Human Studio**：人数、随机种子、同行关系与个体参数；预设值仍需显式运行后才进入快照。
- **World Builder**：环境、排队、拥挤、网络、停车权益和突发参数；固定区域地图由独立 SVG 渲染器显示。
- **Simulation / Behavior Microscope**：群体→个体→活动→任务→原子行为；空间、身体、数字、认知、社会与服务六轨按统一秒级时钟同步。长等待可折叠显示，不修改原始时长。
- **Gap Explorer**：对原始事件运行版本化规则检测。候选含规则、事件证据、反例、影响对象，并支持接受、拒绝、待补证与备注。
- **Service Lab**：按当前已运行参数快照比较基线和候选方案；结果是规则假设，不是因果验证。
- 导出当前不可变运行快照为 JSON 或 CSV。审核备注本机保存，并按 run / Gap ID 区分。

保留青绿色桌面、深蓝标题栏、灰色凸起按钮、像素 SVG 图标、经典菜单与任务栏。空间渲染器消费事件数据；渲染层不会生成或补造行为。

## 开发检查

需要 Node.js 18 或更新版本。运行新版本检查：

```powershell
node --test tests/*.test.cjs
```

检查只读 V0.2 的默认生成结果：

```powershell
node fixtures/check-baseline.cjs
```

重建从 V0.2 提取的冻结规则模块（不修改原型）：

```powershell
node scripts/extract-v02-engine.cjs
```

## 代码与交接资料

| 路径 | 内容 |
|---|---|
| `index.html` | V0.3 离线工作台 |
| `prototype/index.html` | V0.2 只读基线 |
| `src/schema.js` | JSDoc 事件类型和运行数据校验 |
| `src/legacy-engine.js` | 从 V0.2 生成器提取的冻结规则 |
| `src/engine.js` | 事件规范化、层级 ID、运行 manifest 和指标 |
| `src/selectors.js`, `src/state.js` | 多尺度选择、时间状态、草稿/快照与审核状态 |
| `src/gaps.js` | 独立可解释 Gap 检测规则 |
| `src/microscope.js`, `src/world-renderer.js` | 六轨时间轴、行为树、检查器与 SVG 空间视图 |
| `src/exports.js` | 快照一致的 JSON / CSV 导出 |
| `docs/V0.3-data-contract.md` | 已实现的 V0.3 数据契约 |
| `docs/V0.3-delivery.md` | 改动、验证与已知限制 |
| `docs/01`–`04` | 原始研究背景、V0.2 盘点、提案契约和路线图 |

Git 仓库的初始提交与标签 `v0.2.0` 保存原始交接包；增量开发位于 `feature/p0-p1-behavior-microscope`。

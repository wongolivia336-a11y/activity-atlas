# 03 数据规范（现状与 V0.3 提案分开）

## V0.2 现有事件字段
`id`（Agent 内从 1 开始）、`agent`（从 1 开始）、`phase`、`action`、`start`、`end`、`duration`（秒，相对于 18:00）、`track`（身体/数字/认知/协作/服务）、`object`、`goal`、`result`、`gap`（空串或六类之一）、`location`、`from`（区域键）、`reason`、`source`（synthetic_rule_v0.2）。Agent 记录 `id/events/traits/end/switched`。参考 fixtures 中的完整生成数据。

区域键：entry, parking, lift, hall, food, cafe, shop, exit。策略：baseline, smart, robot。

## V0.3 建议模型（待实现；非当前导出结构）
建议使用 TypeScript + Zod 或 JSON Schema，并支持 V0.2 迁移，不覆盖原始数据。

```ts
type Provenance = { kind: 'observed'|'self_report'|'literature'|'synthetic'|'hypothesis'; ref?: string; note?: string };
type Event = {
 schemaVersion: '0.3'; runId: string; agentId: string; eventId: string;
 parentId: string|null; activityId: string; taskId: string; goalId: string;
 actionType: string; actionLabel: string;
 track: 'physical'|'digital'|'cognitive'|'social'|'service';
 startSec: number; endSec: number;
 fromZone: string; toZone: string; objectIds: string[];
 preconditions: string[]; observations: string[];
 goal: string; trigger: string; outcome: 'success'|'failure'|'partial'|'cancelled'|'waiting';
 stateDelta: Record<string, unknown>; dependsOn: string[];
 privateStateRef?: string; provenance: Provenance[];
};
type GapCandidate = {
 gapId: string; runId: string; category: string; ruleId: string; ruleVersion: string;
 eventIds: string[]; affectedAgentIds: string[]; hypothesis: string;
 evidence: string[]; counterEvidence: string[]; burdenSec?: number;
 status: 'candidate'|'accepted'|'rejected'|'needs_evidence'; reviewerNote?: string;
 provenance: Provenance[];
};
```

设计要点：空间位置属于属性/空间轨，可独立记录移动；认知轨仅为模型状态或自述；服务侧只接收可观测事件和经授权资料，不读私有目标；并行活动使用统一时钟及依赖，不能累计重叠时长为真实耗时。唯一键需包含 run/agent/event。业务事实来自环境执行器，LLM 只能提交行动意图。

## 模型参数与实验记录
参数不仅是 slider：应有单位、范围、分布（fixed/uniform/empirical 等）、来源、缺省值、变动方向与敏感性；先支持固定值和明确的均匀分布；真实资料充足后才拟合联合分布。不依据人口属性硬编码行为。动态状态包括剩余时间/预算、当前目标、疲劳与信息集合。Run manifest 固化 schema/model/policy/seed/parameter snapshot/mapVersion/promptVersion/provider model/version/temperature/失败与重试信息。记录 LLM 输入输出（脱敏）与回放；同种子无法保证在线模型逐字复现。

## Gap 检测器建议
先定义独立检测器，例如同 goalId 连续跨 app 查询且信息未获得；失败→重复动作；回退→额外距离；等待超过用户阈值；服务已触发但目标已取消。所有检测结果必须引用源事件；允许人工驳回，区分事件次数、受影响用户数/率、合并 episode 数、耗时。无证据时标记待验证，不用 LLM 自动补齐真实动机。频率不代表优先级。

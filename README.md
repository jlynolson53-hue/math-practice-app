# 高三数学刷题 PWA（MVP 地基）

严格按照《数学刷题 App 需求总结》搭建的 React + Vite + TypeScript + KaTeX 移动端 PWA 基础工程。

## 快速启动

```bash
npm install
npm run dev
```

启动后在局域网 Android Chrome 中打开终端显示的 `Network` 地址，即可测试并「添加到主屏幕」。

## 已打好的地基

- **速刷模式（基础题）**：一屏一题、上滑切题、单题计时、选择题点选即判、填空题手写识别（支持「等待 AI 识别」与「先自评 + AI 后台识别」两种节奏切换）。
- **深练模式（中档题）**：独立「草稿演算板」+「最终答案板」、3 层提示逐层展开、最终答案识别 → KaTeX 渲染微调 → 判分 → 一键覆盖。
- **可插拔 AI 服务（`src/services/aiService.ts`）**：统一封装 `recognizeHandwriting` 与 `gradeMathAnswer`，支持通义千问 VL（OpenAI 兼容）、Gemini、Claude 与离线 Mock 模式；API Key 仅存本机 IndexedDB。
- **手写识别实测台（设置页）**：直接手写公式测识别准确率与延迟（ms），方便先用 20 份手写样本横评模型。
- **本地优先判分（`src/utils/mathCompare.ts`）**：先跑归一化规则与安全数值等价（分数/小数/根号/π），无法判定再调用 AI 语义等价判分，并保留「我这题其实对了」一键覆盖。
- **反馈与存储**：Web Audio 合成音效 + `navigator.vibrate` 震动 + 连对里程碑；IndexedDB 持久化作答记录、配置和自定义题库。
- **题库无缝接入**：内置 8 道已校验的三角/数列示例题，后续在「设置 → 本地题库管理」直接导入符合字段规范的 JSON 即可替换，无需改代码。

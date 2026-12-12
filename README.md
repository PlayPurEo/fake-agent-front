# fake-agent-front

`fake-agent` 系统的前端。使用 **React 19 + Vite 7 + 纯 JavaScript/JSX**（不使用 TypeScript），通过 SSE 接收后端流式输出，Markdown 渲染聊天与评审结论，并把补充用例的 JSON 实时解析成表格。

配套的后端仓库：[`fake-agent`](../fake-agent/README.md)，Spring Boot 2.7 / WebFlux 多模块服务，默认监听 `8080`。

---

## 功能

### 两个工作区

左侧导航切换 **聊天** 与 **用例评审**，右侧顶部按钮在聊天页是「新会话」、在评审页是「清空」：通过给视图组件换 `key` 重新挂载来重置全部状态。

#### 1. 聊天

侧栏按最近更新时间列出全部历史聊天，点击标题即可恢复并续聊。窄屏通过「最近对话」选择会话。浏览器标签页保存当前会话 ID，刷新后从后端读取正文。新会话在第一轮成功后出现在列表中。用例评审和补充用例独立运行，不进入聊天历史。

- 空状态显示标语 `Fake Agent, Real Mind` 与两个推荐问题（点击填入输入框）
- 气泡式消息流：用户消息右对齐，助手消息带时间、四角星小头像，复制按钮 hover 才出现
- `react-markdown` + `remark-gfm` 渲染 Markdown（表格、代码块、标题层级），代码块自动换行
- 底部是**玻璃浮窗**输入区：半透明底 + `backdrop-filter` 毛玻璃，无顶部分割线，浮在内容流之上；Enter 发送、Shift+Enter 换行，生成中按钮变为停止键
- **图片聊天**：输入框左下角的「＋」按钮选图、在输入框粘贴截图、或直接把图片拖进聊天区，三种方式都可附加一张图片；发送前显示缩略图预览（可移除），用户消息里保留图片缩略图。格式限 jpg/png/webp/gif、单张 ≤5MB，超限会提示。图片只在本次请求携带，不累积进后续聊天。

#### 2. 用例评审工作台（三栏）

| 左栏 | 中栏 | 右栏 |
| --- | --- | --- |
| 竖面板，上下两块：`需求描述`（可选）、`用例数据`（必填），均可粘贴长文本，运行期间只读 | 「开始评审」「停止评审」按钮 + 状态提示 | 竖面板，顶部两个小 tab：`评审结论` / `补充用例`，内容区独立滚动 |

**自动串联**是核心流程：点击「开始评审」后，先把 `{caseContent, requirementContent}` 发给评审接口并流式渲染结论；评审一结束，**不需要任何用户操作**，前端直接把整段评审文本作为 `reviewResult` 调用补充用例接口，同时把右侧 tab 自动切到「补充用例」。中途点「停止评审」会中断当前流，且不会再触发补充用例。

#### 3. 补充用例表格

补充用例不再展示原始 JSON，而是边生成边解析：

- **生成状态**：`生成中 / 已完成 / 已停止` 状态标签 + 渐变进度条 + `已输出/总数` 计数。总数从模型输出的「共补充测试用例 N 条」或 JSON 的 `total` 字段提取；每闭合一条用例，进度条前进一格；全部完成后显示「已完成」
- **表格列**：复选框、测试用例名称、用例性质（正例/反例标签）、优先级（高/中/低带色点）、测试阶段。按设计去掉了「所属模块」和「操作」两列
- **行详情**：点击用例名称展开该条的测试点、测试内容、测试流程、限制条件、前置条件与步骤明细表
- **选择**：顶部「全选」与「已选 N 条」，表头复选框按当前页全选
- **分页**：底部 `共 N 条`、上一页/下一页与页码、每页 10 / 20 / 50 条切换
- **生成中**：还没有完整用例时显示骨架行；评审通过、无补充用例时显示「评审通过，无需补充用例」

---

## 技术栈

| 项 | 版本 / 选型 |
| --- | --- |
| 框架 | React 19（`react-dom/client` + `StrictMode`） |
| 构建 | Vite 7 + `@vitejs/plugin-react` |
| 语言 | 纯 JavaScript / JSX，ES Modules（`package.json` `type: module`） |
| Markdown | `react-markdown` 10 + `remark-gfm` 4 |
| 样式 | 手写单文件 CSS（`src/index.css`），CSS 变量 + `oklch()` 白色、银灰和石墨色，无 UI 框架 |
| 网络 | 原生 `fetch` + `ReadableStream` 手动解析 SSE，无第三方 SSE 库 |
| 开发代理 | Vite `server.proxy` 把 `/api` 转发到 `http://127.0.0.1:8080` |

---

## 架构

### 目录结构

```
fake-agent-front/
├── index.html                    # 挂载点 #root，lang="zh-CN"，标题 Fake Agent
├── vite.config.js                # React 插件、端口 5173、/api 代理
├── package.json
└── src/
    ├── main.jsx                  # createRoot + StrictMode
    ├── App.jsx                   # 外壳（侧栏 / 顶栏 / 工作区切换）+ 两个视图组件
    │                             #   ChatView、ReviewView、ScenarioIcon、SparkMark
    ├── SupplementBoard.jsx       # 补充用例表格、进度条、详情行、分页
    ├── api/
    │   ├── chat.js               # streamChat：SSE 读取与 message 分片回调
    │   └── supplement.js         # parseSupplement：流式 JSON 容错解析
    └── index.css                 # 全部样式（变量、布局、组件、响应式）
```

### 组件与数据流

```mermaid
flowchart TD
    APP["App<br/>侧栏 / 顶栏 / view 切换 / resetToken"]
    CHAT["ChatView<br/>聊天消息流 + 玻璃输入浮窗"]
    REVIEW["ReviewView<br/>三栏工作台 / 两阶段编排"]
    BOARD["SupplementBoard<br/>状态 · 进度条 · 表格 · 分页"]
    SSE["streamChat()<br/>fetch + SSE 解析"]
    PARSE["parseSupplement()<br/>流式 JSON 解析"]

    APP --> CHAT
    APP --> REVIEW
    REVIEW --> BOARD
    CHAT --> SSE
    REVIEW --> SSE
    BOARD --> PARSE
    SSE -->|"/api/*"| BACKEND["fake-agent :8080"]
```

`ReviewView` 内部状态机：

```
idle ──开始评审──> reviewing ──评审流结束──> supplementing ──补充流结束──> done
                      │                            │
                      └── 停止/异常 ──> idle / error ┘
```

- `reviewText` / `supplementText` 分别累积两段流的文本，`tab` 决定右栏展示哪一段
- `phase` 驱动状态提示、输入只读、按钮禁用与「已完成」标签
- 补充阶段开始时 `setTab('supplement')`，实现自动切换
- `abortRef` 持有当前 `AbortController`，「停止评审」调用 `abort()`；评审阶段被中断时 `controller.signal.aborted` 为真，不会进入补充阶段

### 流式消费与解析的三个关键点

**1. SSE 分片（`src/api/chat.js`）**

Spring 5.3 的 `ServerSentEvent` 写入器在 `data:` 后不额外补空格，token 自身的前导空格是内容的一部分。解析器按行累积 `event:` / `data:`，空行触发一次分发，**只回调 `event: message`** 的片段，`reasoning`、`done` 都跳过，`data` 之后的字符原样保留（不能 `trim`），否则英文单词会粘连。

**2. 未闭合 JSON（`src/api/supplement.js`）**

`parseSupplement(text)` 不做 `JSON.parse(整段文本)`，因为生成过程中 JSON 是不完整的：

- 用正则从 `"total": N` 或「共补充测试用例 N 条」提取总数，让进度条在第一个用例出现前就有分母
- 定位 `"json": [`，用一个带字符串/转义状态的小状态机逐字符扫描，只把**已经闭合的 `{...}` 对象**交给 `JSON.parse`
- 单个对象解析失败直接跳过，不会产生半行脏数据
- 返回 `{ total, items, sealed }`，`items.length` 即「已输出条数」

前端对 `priority` / `testStage` 做了缺省兼容：模型未返回时这两列显示 `—`，不影响其余列。

**3. `reader.read()` 是整条背压链的源头（`src/api/chat.js:45`）**

这里的 `await reader.read()` 是**拉取式**消费：不调用它，浏览器就不会从网络缓冲区继续取数据，进而让 TCP 接收窗口缩小、服务端 Netty 写入器生成更小的 `request(n)`，最终使后端少从大模型取数据。前端代码里没有任何显式的 `request(n)` 数字，`n` 是**服务端 WebFlux 框架生成**的；前端的读取节奏只是整条链的最终驱动力。详见后端 README 的「流式输出原理 → 背压」一节。

---

## 快速开始

### 环境要求

- Node.js **20.19+** 或 **22.12+**（Vite 7 的要求）
- npm
- 后端 `fake-agent` 已启动并监听 `8080`

### 启动

```bash
cd fake-agent-front
npm install
npm run dev
```

打开 <http://localhost:5173>。国内安装依赖较慢可用镜像：

```bash
npm install --registry=https://registry.npmmirror.com
```

### 启动后端

```bash
cd ../fake-agent
mvn clean package
java -jar fake-agent-app/target/fake-agent-app-0.0.1-SNAPSHOT.jar
```

`vite.config.js` 中 `/api` 固定代理到 `http://127.0.0.1:8080`；如果后端换了端口，改这一处即可，前端代码里的接口路径都保持 `/api/...` 相对路径。

### 生产构建

```bash
npm run build     # 产物在 dist/
npm run preview   # 本地预览构建产物
```

---

## 接口约定

| 接口 | 请求体 | 用途 |
| --- | --- | --- |
| `POST /api/chat/stream` | `{"prompt":"...","image":{"data":"<base64>","mediaType":"image/png"}}` | 普通聊天（`image` 可选，附带 `sessionId` 时延续并保存会话） |
| `POST /api/case-review/stream` | `{"caseContent":"...","requirementContent":"..."}` | 用例评审（需求可选） |
| `POST /api/case-supplement/stream` | `{"reviewResult":"..."}` | 补充用例 |

三者都返回 `text/event-stream`，事件名为 `message`（正式回答）、`reasoning`（思考过程）、`done`（`[DONE]` 结束标记）。前端只消费 `message`。接口细节与 curl 示例见[后端 README](../fake-agent/README.md#api-文档)。

---

## 常见问题

**补充用例的「优先级 / 测试阶段」显示 `—`**
模型输出的 JSON 里没有这两个字段。后端 `skills/case-supplement/references/supplementary.md` 已增加 `priority` / `testStage` 的生成要求，但该 `.md` 是打包进 jar 的 classpath 资源，**需要重新 `mvn package` 并重启后端**才会生效；前端已能识别这两个字段，无需改动。

**页面一直停在「评审中」或没有输出**
先确认后端 `8080` 在跑、模型服务 `/v1/chat/completions` 可访问，以及 `application.yml` 里的 `base-url` / `model-name` 是否正确。单次评审 + 补充通常要几十秒到数分钟。

**为什么看不到思考过程**
`reasoning` 事件被 `streamChat` 主动丢弃，只渲染 `message`，界面保持干净。需要展示时改 `src/api/chat.js` 的分发条件即可。

**输入区为什么要浮在内容上**
首页输入框位于标题下方。发送首条消息后，底部输入坞是绝对定位的玻璃浮窗，没有 `border-top`，滚动内容会从毛玻璃后面穿过；`src/index.css` 里的 `.composer-dock` / `.composer` 控制这层效果。

---

## 相关约定

- 前后端两个仓库各自独立，均使用 `master` 分支
- 前端代码不使用 TypeScript；样式集中在单个 `index.css`，用 CSS 变量统一色板
- 后端开发约定见 [`../fake-agent/AGENTS.md`](../fake-agent/AGENTS.md)（对象类、JDK 11 语法、注入方式、Service 入参、模块结构）

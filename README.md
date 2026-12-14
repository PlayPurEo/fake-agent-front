# fake-agent-front

`fake-agent` 系统的前端，使用 **React 19 + Vite 7 + 纯 JavaScript/JSX**（不使用 TypeScript）。核心是**对话界面**：通过 SSE 逐 token 接收模型回答并渲染 Markdown，支持多轮会话与图片输入；另附一个用例评审工作台。

配套的后端仓库：[`fake-agent`](../fake-agent/README.md)，Spring Boot 2.7 / WebFlux 的对话流式服务，默认监听 `8080`。

---

## 功能

打开工作台先经 `AuthView` 整页登录 / 注册（未登录时工作台完全不渲染，注册成功后自动登录）；登录态只存内存 state，不进 localStorage。登录后左侧导航切换 **聊天** 与 **用例评审**；顶部按钮在聊天页是「新会话」、评审页是「清空」，都靠给视图组件换 `key` 重新挂载来重置全部状态。聊天是主体，用例评审见文末附录。

### 聊天

侧栏按最近更新时间列出当前账号的历史会话，点击标题即可恢复并续聊；每个会话项 hover 时出现删除按钮，点击弹出自定义确认弹窗（`ConfirmDialog`，参考成熟工具样式），确认后调用 `DELETE /api/chat/sessions/{id}`（删的是当前会话则清空视图），窄屏通过「最近对话」下拉选择。当前会话 ID 存在标签页的 `sessionStorage`，刷新后从后端读回正文；新会话在第一轮成功落盘后才出现在列表中。侧栏**底部账号区**（`margin-top: auto`）显示当前账号名，下放「修改密码」（弹窗，复用确认弹窗样式，不打断对话）与「退出登录」（调 `POST /api/auth/logout` 并清 `sessionStorage` 的 `fake-agent.chat`）。

- 空状态显示标语 `Fake Agent, Real Mind` 与两个推荐问题（点击填入输入框）
- 气泡式消息流：用户消息右对齐，助手消息带时间、四角星小头像，复制按钮 hover 才出现
- 等首 token 时显示轮换的状态短语与古诗点缀（`WaitingHint`，纯展示、不进消息内容），首个分片到达即切回正文光标
- 助手消息头显示品牌名「Fake Agent」与时间，下方是与正文对齐的生成状态/耗时（`已完成 12s`）；耗时由后端随会话持久化，切走再回来仍显示。完成后下方是复制、赞同/不赞同、朗读操作（赞踩为前端本地状态，朗读用浏览器 `speechSynthesis`）
- `react-markdown` + `remark-gfm` 渲染 Markdown（表格、代码块、标题层级），代码块自动换行
- 底部是**玻璃浮窗**输入区：半透明底 + `backdrop-filter` 毛玻璃，无顶部分割线，浮在内容流之上；Enter 发送、Shift+Enter 换行，生成中按钮变为停止键
- **图片聊天**：输入框左下角的「＋」按钮选图、在输入框粘贴截图、或直接把图片拖进聊天区，三种方式都可附加一张图片；发送前显示缩略图预览（可移除），用户消息里保留图片缩略图。格式限 jpg/png/webp/gif、单张 ≤5MB，超限会提示。图片只在本次请求携带，不累积进后续聊天

---

## 技术栈

| 项 | 版本 / 选型 |
| --- | --- |
| 框架 | React 19（`react-dom/client` + `StrictMode`） |
| 构建 | Vite 7 + `@vitejs/plugin-react` |
| 语言 | 纯 JavaScript / JSX，ES Modules（`package.json` `type: module`） |
| Markdown | `react-markdown` 10 + `remark-gfm` 4 |
| 样式 | 手写单文件 CSS（`src/index.css`），CSS 变量 + `oklch()` 白色、银灰和石墨色，无 UI 框架 |
| 网络 | 原生 `fetch` + `ReadableStream` 手动解析 SSE，无第三方 SSE 库；`src/api/auth.js` 统一封装认证请求并拦截 401 |
| 开发代理 | Vite `server.proxy` 把 `/api` 与 `/login` 转发到 `http://127.0.0.1:8080` |

---

## 架构

### 目录结构

```
fake-agent-front/
├── index.html                    # 挂载点 #root，lang="zh-CN"，标题 Fake Agent
├── vite.config.js                # React 插件、端口 5173、/api 与 /login 代理
├── package.json
└── src/
    ├── main.jsx                  # createRoot + StrictMode
    ├── App.jsx                   # 外壳（侧栏 / 会话目录 / 账号区 / 顶栏 / 视图切换）+ ChatView、ReviewView、PasswordDialog
    ├── AuthView.jsx              # 整页登录 / 注册，未登录时唯一渲染
    ├── SupplementBoard.jsx       # 用例评审场景：补充用例表格、进度条、详情行、分页
    ├── api/
    │   ├── auth.js               # me/login/register/changePassword/logout + 统一 401 拦截
    │   ├── chat.js               # streamChat：SSE 读取与 message 分片回调
    │   ├── image.js              # 图片格式 / 大小校验与 base64 读取
    │   └── supplement.js         # 用例评审场景：parseSupplement 流式 JSON 容错解析
    └── index.css                 # 全部样式（变量、布局、组件、响应式）
```

### 组件与数据流

```mermaid
flowchart TD
    APP["App<br/>侧栏 / 会话目录 / 顶栏 / view 切换"]
    CHAT["ChatView<br/>聊天消息流 + 玻璃输入浮窗"]
    SSE["streamChat()<br/>fetch + SSE 解析"]
    EXTRA["用例评审工作台（附）<br/>ReviewView / SupplementBoard"]
    BACKEND["fake-agent :8080"]

    APP --> CHAT
    APP --> EXTRA
    CHAT --> SSE
    EXTRA --> SSE
    APP -->|"会话列表 / 详情"| BACKEND
    SSE -->|"流式 POST /api/*"| BACKEND
```

### 会话状态与数据流

- **ID 生命周期**：`App` 用 `sessionStorage` 的 `fake-agent.chat` 记住当前会话（按浏览器标签页隔离），`ChatView` 首次发送时才用 `crypto.randomUUID()` 生成 ID。之后每轮请求体只带 `sessionId` + 本轮 `prompt` / `image`，**历史上下文由后端拼接**，前端不传 `messages`。
- **目录与恢复**：`App` 启动先 `GET /api/auth/me`，200 才渲染工作台并拉 `GET /api/chat/sessions` 列表，窗口 `focus` 时刷新；`/api/auth/me` 或其它请求返回 401 时由 `src/api/auth.js` 的 `setUnauthorizedHandler` / `notifyUnauthorized`（`chat.js` 的 SSE 分支同样调用）清空登录态回到登录页。点击会话调 `remember(id)` 并给 `ChatView` 换 `key` 重挂载，`ChatView` 再 `GET /api/chat/sessions/{id}` 把 `turns` 摊平成消息气泡，`turn.image` 还原成 data URL 缩略图。列表读取失败显示「重试读取历史」。
- **提交与一致性**：`streamChat()` 收到 `done` 才算正常结束，`ChatView` 随后 `onCommitted(id)` 记住 ID 并刷新目录，所以新会话在第一轮成功后才出现。若请求带 `sessionId` 却没收到 `done`，`api/chat.js` 抛「连接中断，本轮回答未确认保存」——与后端只在正常完成且拿到非空回答时落盘的约定一致。
- 「新会话」即 `openChat(null)`：清空当前 ID 并重挂载视图，不删除任何历史文件。

### 流式消费的两个关键点

**1. SSE 分片（`src/api/chat.js`）**

Spring 5.3 的 `ServerSentEvent` 写入器在 `data:` 后不额外补空格，token 自身的前导空格是内容的一部分。解析器按行累积 `event:` / `data:`，空行触发一次分发，**只回调 `event: message`** 的片段，`reasoning`、`done` 都跳过，`data` 之后的字符原样保留（不能 `trim`），否则英文单词会粘连。

**2. `reader.read()` 是整条背压链的源头（`src/api/chat.js`）**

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

打开 <http://localhost:5173>，首次进入显示整页登录页（内置 `admin/admin`，或点「注册」新建账号后自动登录）。国内安装依赖较慢可用镜像：

```bash
npm install --registry=https://registry.npmmirror.com
```

### 启动后端

```bash
cd ../fake-agent
mvn clean package
java -jar fake-agent-app/target/fake-agent-app-0.0.1-SNAPSHOT.jar
```

`vite.config.js` 中 `/api` 与 `/login` 固定代理到 `http://127.0.0.1:8080`；如果后端换了端口，改这两处即可，前端代码里的接口路径都保持相对路径。

### 生产构建

```bash
npm run build     # 产物在 dist/；已验证通过
npm run preview   # 本地预览构建产物
```

---

## 接口约定

| 接口 | 请求体 | 用途 |
| --- | --- | --- |
| `POST /api/auth/register` | `{"username":"...","password":"..."}` | 注册（成功后自动登录）；成功 201，重名 409 |
| `POST /login` | 表单 `username/password` | 登录；成功 200 + `SESSION` cookie，失败 401 |
| `GET /api/auth/me` | — | 已登录 200 用户信息，未登录 401 |
| `PUT /api/auth/password` | `{"oldPassword":"...","newPassword":"..."}` | 修改密码；未登录 401，旧密码错 400，成功 200 |
| `POST /api/auth/logout` | — | 退出登录；未登录 401，成功 200 |
| `POST /api/chat/stream` | `{"sessionId":"<UUID>","prompt":"...","image":{"data":"<base64>","mediaType":"image/png"}}` | 聊天；`sessionId` 由前端生成，带上是多轮、省略为单轮；未登录 401 |
| `GET /api/chat/sessions` | — | 会话列表（ID / 标题 / 更新时间），未登录 401 |
| `GET /api/chat/sessions/{id}` | — | 恢复某会话的 `turns`（含图片）；跨用户 / 不存在 404 |
| `DELETE /api/chat/sessions/{id}` | — | 删除会话（生成中返回 409） |

`POST /api/chat/stream` 返回 `text/event-stream`（`message` / `reasoning` / `done`），前端只消费 `message`；其余认证与会话接口返回 JSON，白名单之外的 `/api/**` 未登录一律 401 + JSON（不重定向），由 `src/api/auth.js` 的 401 拦截统一回到登录页。接口细节与 curl 示例见[后端 README](../fake-agent/README.md#api-文档)；另有两个用例评审接口，见文末附录。

---

## 常见问题

**页面一直停在「生成中」或没有输出**
先确认后端 `8080` 在跑、模型服务 `/v1/chat/completions` 可访问，以及 `application.yml` 里的 `base-url` / `model-name` 是否正确。

**为什么看不到思考过程**
`reasoning` 事件被 `streamChat` 主动丢弃，只渲染 `message`，界面保持干净。需要展示时改 `src/api/chat.js` 的分发条件即可。

---

## 附：用例评审场景

左侧导航的第二个工作区，对应后端的单轮示例场景，不参与对话主链路、也不进入聊天历史。

- **三栏工作台**：左栏粘贴「需求描述」（可选）与「用例数据」（必填），中栏是开始/停止按钮与状态，右栏用 tab 切换「评审结论」/「补充用例」。
- **自动串联**：`ReviewView` 的状态机 `idle → reviewing → supplementing → done`；评审流结束后无需操作，直接把整段结论作为 `reviewResult` 调用补充接口并切到补充 tab。`abortRef` 的 `AbortController` 负责「停止评审」，中断后不再触发补充。
- **补充用例表格**：`SupplementBoard` 边生成边渲染进度、行详情、选择与分页。解析由 `src/api/supplement.js` 的 `parseSupplement(text)` 完成——不对整段文本做 `JSON.parse`，而是用带字符串/转义状态的状态机扫描 `"json": [`，只把已闭合的 `{...}` 交给 `JSON.parse`，返回 `{ total, items, sealed }`；总数也能从「共补充测试用例 N 条」提前提取。模型未返回 `priority` / `testStage` 时这两列显示 `—`。

| 接口 | 请求体 | 用途 |
| --- | --- | --- |
| `POST /api/case-review/stream` | `{"caseContent":"...","requirementContent":"..."}` | 用例评审（需求可选） |
| `POST /api/case-supplement/stream` | `{"reviewResult":"..."}` | 补充用例 |

**补充用例的「优先级 / 测试阶段」显示 `—`**：模型输出里没有这两个字段。后端 `skills/case-supplement/references/supplementary.md` 已增加生成要求，但该 `.md` 打包进 jar，**需要重新 `mvn package` 并重启后端**才会生效；前端已能识别，无需改动。

---

## 相关约定

- 前后端两个仓库各自独立，均使用 `master` 分支
- 前端代码不使用 TypeScript；样式集中在单个 `index.css`，用 CSS 变量统一色板
- 后端开发约定见 [`../fake-agent/AGENTS.md`](../fake-agent/AGENTS.md)（对象类、JDK 11 语法、注入方式、Service 入参、模块结构）

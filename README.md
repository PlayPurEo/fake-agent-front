# fake-agent-front

`fake-agent` 系统的前端项目，使用 **React 19 + Vite 7**，纯 JSX，不依赖 TypeScript。通过 SSE 接收后端流式输出，只展示最终回答，并用 Markdown 渲染（支持表格与代码块）。

左侧可切换两个工作区：**对话**、**用例评审**。

用例评审是一个三栏工作台：左侧分别输入需求描述与用例数据，中间点击「开始评审」，右侧在两个 tab 中依次展示评审结论与补充用例。评审结论流式生成完成后，前端会**自动**把结论作为输入继续调用补充用例接口，无需再次点击；右侧 tab 也会自动切到「补充用例」。

「补充用例」不再直接展示模型返回的 JSON，而是边生成边解析成表格：

- 顶部显示用例生成状态（生成中 / 已完成 / 已停止）、进度条与「已输出/总数」计数；
- 表格列为：复选框、测试用例名称、用例性质、优先级、测试阶段，点击用例名称可展开测试点、前置条件与步骤明细；
- 底部提供已选条数、全选、分页与每页条数切换。

解析逻辑在 `src/api/supplement.js`，对未闭合的流式 JSON 做了容错：只渲染已经完整闭合的用例对象，未完成的不会产生半行脏数据。

## 环境要求

- Node.js 20.19+ 或 22.12+（Vite 7 的要求）
- npm
- 后端服务已启动并监听 `8080` 端口

## 本地启动

```bash
cd fake-agent-front
npm install
npm run dev
```

然后打开 <http://localhost:5173>。

国内环境如果安装依赖较慢，可以使用镜像：

```bash
npm install --registry=https://registry.npmmirror.com
```

## 后端依赖

前端开发服务器会在 `vite.config.js` 中把 `/api` 代理到 `http://127.0.0.1:8080`，所以启动前端前请先启动后端：

```bash
cd ../fake-agent
mvn clean package
java -jar fake-agent-app/target/fake-agent-app-0.0.1-SNAPSHOT.jar
```

后端是多模块 Maven 项目，可执行 jar 在 `fake-agent-app` 子模块下。

## 生产构建与预览

```bash
npm run build
npm run preview
```

构建产物在 `dist/` 目录。

## 接口说明

- 聊天接口：`POST /api/chat/stream`，请求体 `{"prompt":"你好"}`
- 用例评审：`POST /api/case-review/stream`，请求体 `{"caseContent":"...", "requirementContent":"..."}`（需求可选）
- 补充用例：`POST /api/case-supplement/stream`，请求体 `{"reviewResult":"..."}`
- 响应类型：`text/event-stream`
- SSE 事件：`reasoning`、`message`、`done`；前端只消费 `message`，思考过程不展示

如需修改代理目标，编辑 `vite.config.js` 中 `server.proxy` 的配置。

# fake-agent-front

`fake-agent` 系统的前端项目，使用 React 19 + Vite 7 + TypeScript。通过 SSE 接收后端的流式输出，并把“思考过程”和“正式回答”分开显示。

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

前端开发服务器会在 `vite.config.ts` 中把 `/api` 代理到 `http://127.0.0.1:8080`，所以启动前端前请先启动后端：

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
- SSE 事件：`reasoning`（思考过程）、`message`（正式回答）、`done`（结束）

如需修改代理目标，编辑 `vite.config.ts` 中 `server.proxy` 的配置。

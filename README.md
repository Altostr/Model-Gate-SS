# ModelGate Smart Screen

[中文](#中文) | [English](#english)

ModelGate Smart Screen / ModelGate智慧大屏版 is a customized edition of ModelGate with a new smart screen module for ModelGate Dashboard.

Source project: https://cnb.cool/Bring/Tools/ModelGate

---

## 中文

# ModelGate智慧大屏版

ModelGate智慧大屏版是基于 ModelGate 魔改的 LLM 网关与管理控制台版本，重点新增 ModelGate Dashboard 智慧大屏模块。

本项目魔改自源作者项目：https://cnb.cool/Bring/Tools/ModelGate

请尊重源作者与上游协议。

[English](#english) | [返回顶部](#modelgate-smart-screen)

## 更新特色

- 新增 ModelGate Dashboard 智慧大屏模块，访问路径为 `/dashboard/screen`。
- 实时展示请求量、Token 消耗、成功率、延迟、模型排行、渠道排行与最新请求。
- 支持多上游渠道、权重路由与故障切换。
- 兼容 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 与模型列表接口。
- 支持用户、用户组、API Key、配额、限流、模型权限与请求日志管理。
- 使用 SQLite 本地存储，支持 Docker 数据卷持久化。

## 本地运行

```bash
npm install
npm run dev
```

访问 `http://localhost:3000`。首个注册用户会自动成为管理员。

## Docker 部署

构建镜像：

```bash
docker build -t model-gate-ss .
```

使用数据卷持久化运行：

```bash
docker run -d \
  --name model-gate-ss \
  -p 3000:3000 \
  -v model-gate-ss-data:/app/data \
  -e JWT_ACCESS_SECRET=change-this-access-secret \
  -e JWT_REFRESH_SECRET=change-this-refresh-secret \
  model-gate-ss
```

Windows PowerShell：

```powershell
docker run -d `
  --name model-gate-ss `
  -p 3000:3000 `
  -v model-gate-ss-data:/app/data `
  -e JWT_ACCESS_SECRET=change-this-access-secret `
  -e JWT_REFRESH_SECRET=change-this-refresh-secret `
  model-gate-ss
```

启动后访问 `http://localhost:3000`。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `JWT_ACCESS_SECRET` | `dev-access-secret-change-me` | Access Token 签名密钥，生产环境请修改。 |
| `JWT_REFRESH_SECRET` | `dev-refresh-secret-change-me` | Refresh Token 签名密钥，生产环境请修改。 |
| `JWT_ACCESS_EXPIRES_SECONDS` | `900` | Access Token 有效期。 |
| `JWT_REFRESH_EXPIRES_SECONDS` | `604800` | Refresh Token 有效期。 |
| `AUTH_DISABLED` | 未设置 | 设置为 `1` 可在可信单用户局域网部署中关闭登录。 |

生产环境建议至少设置 `JWT_ACCESS_SECRET` 和 `JWT_REFRESH_SECRET`，并将 `/app/data` 挂载为持久化数据卷。

## API 入口

| Endpoint | 协议 |
| --- | --- |
| `POST /api/v1/chat/completions` | OpenAI Chat Completions |
| `POST /api/v1/responses` | OpenAI Responses |
| `POST /api/v1/messages` | Anthropic Messages |
| `GET /api/v1/models` | 模型列表 |

请在控制台创建 API Key，并通过 `Authorization: Bearer sk-gw-...` 调用网关接口。

## Dashboard 路径

- `/dashboard`：首页概览与管理控制台。
- `/dashboard/screen`：智慧大屏实时展示。
- `/dashboard/channels`：上游渠道与模型映射。
- `/dashboard/users`：用户管理。
- `/dashboard/groups`：用户组管理。
- `/dashboard/keys`：密钥管理。
- `/dashboard/logs`：请求日志。
- `/dashboard/settings`：系统设置。

## 许可

本项目在适用范围内沿用上游 MIT License。

[English](#english) | [返回顶部](#modelgate-smart-screen)

---

## English

# ModelGate Smart Screen

ModelGate Smart Screen is a customized edition of ModelGate. Its main update is a new Smart Screen module in ModelGate Dashboard.

This project is modified from the original project: https://cnb.cool/Bring/Tools/ModelGate

Please respect the original author and upstream license.

[中文](#中文) | [Back to top](#modelgate-smart-screen)

## Highlights

- Adds a ModelGate Dashboard Smart Screen module at `/dashboard/screen`.
- Visualizes requests, token usage, success rate, latency, model ranking, channel ranking, and latest requests in real time.
- Supports multiple upstream channels, weighted routing, and failover.
- Provides compatible endpoints for OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, and model listing.
- Supports users, groups, API keys, quotas, rate limits, model access control, and request logs.
- Uses SQLite local storage with Docker volume persistence.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The first registered user becomes the administrator automatically.

## Docker Deployment

Build the image:

```bash
docker build -t model-gate-ss .
```

Run with persistent data:

```bash
docker run -d \
  --name model-gate-ss \
  -p 3000:3000 \
  -v model-gate-ss-data:/app/data \
  -e JWT_ACCESS_SECRET=change-this-access-secret \
  -e JWT_REFRESH_SECRET=change-this-refresh-secret \
  model-gate-ss
```

Windows PowerShell:

```powershell
docker run -d `
  --name model-gate-ss `
  -p 3000:3000 `
  -v model-gate-ss-data:/app/data `
  -e JWT_ACCESS_SECRET=change-this-access-secret `
  -e JWT_REFRESH_SECRET=change-this-refresh-secret `
  model-gate-ss
```

Then open `http://localhost:3000`.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `JWT_ACCESS_SECRET` | `dev-access-secret-change-me` | Access token signing secret. Change it in production. |
| `JWT_REFRESH_SECRET` | `dev-refresh-secret-change-me` | Refresh token signing secret. Change it in production. |
| `JWT_ACCESS_EXPIRES_SECONDS` | `900` | Access token lifetime. |
| `JWT_REFRESH_EXPIRES_SECONDS` | `604800` | Refresh token lifetime. |
| `AUTH_DISABLED` | unset | Set to `1` to disable login for trusted single-user LAN deployments. |

For production, set at least `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, and mount `/app/data` as persistent storage.

## API Endpoints

| Endpoint | Protocol |
| --- | --- |
| `POST /api/v1/chat/completions` | OpenAI Chat Completions |
| `POST /api/v1/responses` | OpenAI Responses |
| `POST /api/v1/messages` | Anthropic Messages |
| `GET /api/v1/models` | Model list |

Create an API key in the dashboard and call the gateway with `Authorization: Bearer sk-gw-...`.

## Dashboard Routes

- `/dashboard`: overview and management console.
- `/dashboard/screen`: real-time Smart Screen.
- `/dashboard/channels`: upstream channels and model mappings.
- `/dashboard/users`: user management.
- `/dashboard/groups`: group management.
- `/dashboard/keys`: API key management.
- `/dashboard/logs`: request logs.
- `/dashboard/settings`: system settings.

## License

This project keeps the upstream MIT License where applicable.

[中文](#中文) | [Back to top](#modelgate-smart-screen)

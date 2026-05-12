# ModelGate Smart Screen

# ModelGate智慧大屏版

ModelGate Smart Screen is a customized edition of ModelGate with a new smart screen module for the ModelGate Dashboard.

ModelGate智慧大屏版是基于 ModelGate 魔改的 LLM 网关与管理控制台版本，重点新增 ModelGate Dashboard 智慧大屏模块。

> Source project / 源项目: https://cnb.cool/Bring/Tools/ModelGate
>
> This project is modified from the original ModelGate project. Please respect the original author and upstream license.
>
> 本项目魔改自源作者 ModelGate 项目，请尊重源作者与上游协议。

## Features / 特色

- ModelGate Dashboard smart screen at `/dashboard/screen`.
- Real-time request, token, success rate, latency, ranking, and latest request visualization.
- Multi-channel LLM gateway with weighted routing and failover.
- Compatible API endpoints for OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, and model listing.
- User, group, API key, quota, rate limit, model access, and request log management.
- SQLite local storage with Docker volume support.

- Dashboard 新增智慧大屏，访问路径 `/dashboard/screen`。
- 实时展示请求量、Token 消耗、成功率、延迟、模型排行、渠道排行与最新请求。
- 支持多上游渠道、权重路由与故障切换。
- 兼容 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 与模型列表接口。
- 支持用户、用户组、API Key、配额、限流、模型权限与请求日志管理。
- 使用 SQLite 本地存储，支持 Docker 数据卷持久化。

## Quick Start / 本地运行

```bash
npm install
npm run dev
```

Open http://localhost:3000.

访问 http://localhost:3000。首个注册用户会自动成为管理员。

## Docker Deploy / Docker 部署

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

Then open http://localhost:3000.

启动后访问 http://localhost:3000。

## Environment / 环境变量

| Variable | Default | Description |
| --- | --- | --- |
| `JWT_ACCESS_SECRET` | `dev-access-secret-change-me` | Access token signing secret. Set a strong value in production. |
| `JWT_REFRESH_SECRET` | `dev-refresh-secret-change-me` | Refresh token signing secret. Set a strong value in production. |
| `JWT_ACCESS_EXPIRES_SECONDS` | `900` | Access token lifetime. |
| `JWT_REFRESH_EXPIRES_SECONDS` | `604800` | Refresh token lifetime. |
| `AUTH_DISABLED` | unset | Set to `1` to disable login for trusted single-user LAN deployments. |

生产环境建议至少设置 `JWT_ACCESS_SECRET` 和 `JWT_REFRESH_SECRET`，并将 `/app/data` 挂载为持久化数据卷。

## API Endpoints / API 入口

| Endpoint | Protocol |
| --- | --- |
| `POST /api/v1/chat/completions` | OpenAI Chat Completions |
| `POST /api/v1/responses` | OpenAI Responses |
| `POST /api/v1/messages` | Anthropic Messages |
| `GET /api/v1/models` | Model list |

Use an API key from the dashboard with `Authorization: Bearer sk-gw-...`.

请在控制台创建 API Key，并通过 `Authorization: Bearer sk-gw-...` 调用网关接口。

## Dashboard / 控制台

- `/dashboard`: overview and management console.
- `/dashboard/screen`: Smart Screen for real-time operations display.
- `/dashboard/channels`: upstream channel and model mapping.
- `/dashboard/users`, `/dashboard/groups`, `/dashboard/keys`, `/dashboard/logs`, `/dashboard/settings`: administration pages.

- `/dashboard`：首页概览与管理控制台。
- `/dashboard/screen`：智慧大屏实时展示。
- `/dashboard/channels`：上游渠道与模型映射。
- `/dashboard/users`、`/dashboard/groups`、`/dashboard/keys`、`/dashboard/logs`、`/dashboard/settings`：用户、权限、密钥、日志和系统设置。

## License / 许可

This project keeps the MIT license from the upstream project where applicable.

本项目在适用范围内沿用上游 MIT License。

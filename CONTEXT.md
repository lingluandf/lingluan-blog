# 个人博客 + 阿里云服务器 · CONTEXT

截至 2026-12-12，本站已完成深空暗色视觉改版与 3D 交互性能优化，构建产物与后台接口已在本地核对。

## 站点与内容

- 博客「凌乱的风&」是 Vite + React 静态站（`HashRouter` + 相对资源路径），公开入口为 [博客首页](https://lingluandf.online/)，GitHub Pages 已停用。
- 前端路由包含：
  - `/`：全屏 WebGL 交互风场与体积星核（[WindHero.jsx](src/wind/WindHero.jsx)），点亮后展开「项目 / 笔记 / 摄影 / 星图」节点，下方衔接精选项目、笔记、摄影与星图入口。
  - `/#/projects`：展示 `chaoxing-ai`（Windows 桌面端）、`AURORA v1.5.0`（Android LSPosed）、`LumaCurve` 与 Agent 学习记录。
  - `/#/notes` 与 `/#/paper`：笔记列表支持分类筛选、搜索（`Ctrl/⌘ + K`）与长文目录跳转。
  - `/#/gallery`：20 张 WebP 摄影作品（含缩略图，按「猫 / 街景 / 风景」分组与灯箱查看）。
  - `/#/neural` 与 `/#/recall`：3D 神经元星图（[GalaxySpace.js](src/neural/GalaxySpace.js)）与四路记忆召回台（[RecallPage.jsx](src/neural/RecallPage.jsx)），支持本地离线示例回退与 2D 降级。
  - `/#/about` 与 `/#/guestbook`：个人简介（仅显示年龄）及免登录访客留言板。
- 全局样式拆分为 `src/styles/`（`tokens.css`、`base.css`、`components.css`、`pages.css`），非首页与滚动后由 [AmbientField.jsx](src/components/AmbientField.jsx) 渲染动态星空背景（在 `/#/neural` 与 `/#/recall` 自动关闭以避免与 WebGL 抢占帧预算）。
- 内容数据位于 `src/content/site-content.json` 与 `src/content/gallery.json`，图库图片位于 `public/images/gallery/`。
- [博客后台](https://lingluandf.online/admin/) 负责编辑内容与上传图片，支持一键发布和留言管理，也能查看记忆、配置总结模型以及管理「星图发布」。

## 项目知识库与神经元服务

- 网站后台的「记忆」与「星图发布」页可查看项目知识库并维护公开星图条目。博客对应项目标识为 `lingluan-blog`。
- 公开星图（`/neural-api/atlas`）和四路召回（`/neural-api/recall`），以及留言（`/neural-api/messages`）与授权知识库接口（`/neural-api/knowledge`、`/neural-api/brief`）均由 `neural/server.mjs` 提供，默认数据库路径为 `/opt/apps/neural/data/neural.db`。
- `tools/neural-upload.mjs` 负责上传会话，`tools/neural-autosummarize.mjs` 用于触发总结，线上摘要则由 `tools/memory-render.mjs` 渲染到本机 `MEMORY.md`。项目与服务器约定见 [AGENTS.md](AGENTS.md)。

## 部署与运维

- 源码仓库推送到 `master` / `main` 后，GitHub Actions（[deploy.yml](.github/workflows/deploy.yml)）使用 Node 24 与 pnpm 9 构建并通过 `rsync --delete` 同步至生产静态目录 `/var/www/lingluan-blog/`。
- 服务器 `/opt/blog` 用于 `blog-admin` 后台编辑与本机构建发布（需与仓库保持同步，避免后台一键发布覆盖旧版源码）；`/opt/apps/neural` 运行 `neural-api` systemd 服务。
- nginx 负责 443 端口 SSH/TLS 分流与反代（`/admin/` → `127.0.0.1:3001`，`/neural-api/` → `127.0.0.1:3002`）。本地 Vite 开发/预览代理在 `vite.config.js` 中通过 `Host: lingluandf.online` 正确命中 nginx 虚拟主机。
- 仓库内留有 2026-12-08 的 Halo 迁移草稿（`HALO-MIGRATION-PLAN.md` 与 `halo-theme-lingluan/`），当前线上仍采用 Vite + React 方案，Halo 尚未部署。

## 主要文件

| 路径 | 用途 |
| --- | --- |
| `src/main.jsx`、`src/styles/` | 博客路由、页面组件与深空主题样式令牌 |
| `src/wind/`、`src/components/AmbientField.jsx` | 首屏 WebGL 风场与全站动态星空层 |
| `src/components/Photography.jsx` | 摄影图库筛选与灯箱组件 |
| `src/content/site-content.json`、`src/content/gallery.json` | 博客正文与图库清单 |
| `src/neural/` | 神经元星图与四路召回台 3D 渲染 |
| `admin/server.js`、`admin/public/index.html` | 博客后台与星图发布管理界面 |
| `neural/server.mjs`、`neural/atlas.mjs`、`neural/recall.mjs` | 留言、公开星图、知识库与四路召回服务 |
| `tools/neural-mcp.mjs`、`tools/memory-render.mjs` | 项目记忆接口与本地摘要同步 |
| `.github/workflows/deploy.yml` | GitHub Actions 自动构建与部署 |
| `AGENTS.md`、`README.md` | 服务器操作约定、博客运行与内容维护 |

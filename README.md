# 凌乱的风& · Personal Blog

> Vite + React 个人博客，构建为静态站点后发布到自有服务器，使用 `HashRouter` 保证静态托管下的多页路由可用。

**在线访问：[https://lingluandf.online/](https://lingluandf.online/)**

## 本地运行

```bash
pnpm install
pnpm dev
```

## 站点结构与设计

| 页面 | 路由 | 内容 |
| --- | --- | --- |
| 首页 | `/` | 全屏 WebGL 风场与体积星核（点亮后展开四向导航），下方衔接精选项目、笔记、摄影与星图入口 |
| 项目 | `/#/projects` | `chaoxing-ai`、`AURORA`、`LumaCurve` 与 Agent 学习记录 |
| 笔记与长文 | `/#/notes`、`/#/paper` | 支持分类筛选、`Ctrl/⌘ + K` 搜索及长文目录跳转 |
| 摄影 | `/#/gallery` | 20 张 WebP 摄影作品（含缩略图），支持「猫 / 街景 / 风景」分组与灯箱查看 |
| 神经元星图 | `/#/neural` | Three.js 3D 项目记忆星图，按项目、关键词与时间轴过滤，支持 2D 回退 |
| 记忆召回台 | `/#/recall` | 词法、激活、图扩散、时效四路记忆检索与 3D 星云可视化 |
| 访客留言与关于 | `/#/guestbook`、`/#/about` | 免登录访客留言板与个人简介 |

全站采用深墨蓝（`#05070F`）与银白（`#E8EDF7` / `#9DC1FF`）配色，非三维页与首屏下滑后由全站动态星空层承托页面纵深。

## 部署

站点地址：**https://lingluandf.online/**（HTTPS 由 Let's Encrypt 签发并自动续期）。

网站构建后发布到自有服务器（nginx，站点目录 `/var/www/lingluan-blog`）。推送到 `master` 后，GitHub Actions 会自动构建并通过 rsync 同步到服务器。也可以登录后台 `https://lingluandf.online/admin/` 直接编辑内容并发布。GitHub Pages 已停用。

## 网站内容与互动管理

网站使用自有服务器托管。访客留言保存在站点的 SQLite 数据库，图库投稿使用 GitHub Issues。笔记、Agent 文章和图库说明由仓库内容文件管理。

神经元星图位于 `/#/neural`，四路记忆召回台位于 `/#/recall`。站点后台的「记忆」页可以查看项目知识库，博客的项目标识为 `lingluan-blog`。

### 星图记录的发布

- 在后台的「星图发布」页搜索私有记录，或新建一条公开稿。填写项目、事项日期、标题和摘要后可保存草稿或发布。已发布的记录可撤回为草稿。
- 同一项目中共享明确主题的公开稿会显示关联。历史学习通相关记录可在私有记录中搜索「超星学习通插件」。
- 本地调试新版星图时，单独启动 `neural/server.mjs`，为它设置 `NEURAL_TOKEN` 和本地 `DB_PATH`，再把 Vite 的 `NEURAL_DEV_API` 指向本地神经元服务。星图初始收录了博客与项目官网已有的公开里程碑，也可在后台撤下。用鼠标或触摸拖动旋转，滚轮或双指缩放。

## 更新网站内容

- 关于我的年龄、笔记与 Agent 文章：编辑 `src/content/site-content.json`。
- 图库标题、分类与封面标记：编辑 `src/content/gallery.json`。
- 自己上传的图片：上传到 `public/images/gallery/`，并在 `gallery.json` 中加入对应文件名、缩略图、标题、分类与尺寸。
- 推送到 `master` 后，GitHub Actions 会自动重新构建并同步到服务器。

## 访客投稿与留言

- 访客从图库的“提交照片”入口创建 GitHub Issue，再在评论区附上图片。投稿需要审核，审核通过后再复制到图库目录并更新清单。
- 访客可在首页底部或 `/#/guestbook` 免登录留言，昵称选填，正文最多 50 字符。同一来源每十分钟可提交一条。留言公开展示，站长可在后台的「留言」页移除。
- 图库投稿需要 GitHub 账号。请勿在留言或投稿中填写隐私信息。

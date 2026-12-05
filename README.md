# 凌乱的风& · Personal Blog

> Vite + React 个人博客，构建为静态站点后发布到自有服务器。

[![Live Site](https://img.shields.io/badge/Site-lingluandf.online-ff6b4a.svg)](https://lingluandf.online/)
[![Stack: Vite + React](https://img.shields.io/badge/Stack-Vite%20%2B%20React-646cff.svg)](#技术栈)
[![Router: HashRouter](https://img.shields.io/badge/Router-HashRouter-61dafb.svg)](#技术栈)

**在线访问：[https://lingluandf.online/](https://lingluandf.online/)**

<!-- TODO: 在此处加入首页截图，例如 docs/screenshot-home.png -->

---

## 目录

- [网站长什么样](#网站长什么样)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [设计排版](#设计排版)
- [组件与设计来源](#组件与设计来源)
- [部署](#部署)
- [更新网站内容](#更新网站内容)
- [访客投稿与留言](#访客投稿与留言)
- [常见问题](#常见问题)

---

## 网站长什么样

| 页面 | 内容 |
| --- | --- |
| 首页 | 头像和「你好，我是凌乱的风&」为第一视觉，下面依次是身份数据、近期动态、精选笔记与图库入口 |
| 关于页 | 个人故事、技能分组和时间线，适合桌面双栏和移动单列阅读 |
| 笔记页 | 可扫描的列表，呈现学习记录 |
| 项目页 | 更紧凑的项目行，承载作品链接 |
| 图库 | 从首页的「进入图库」小入口进入 |

## 技术栈

| 层 | 技术 |
| --- | --- |
| 构建 | Vite |
| 框架 | React |
| 路由 | `HashRouter`，保证静态托管下的多页路由可用 |
| 部署 | 自有服务器（nginx），GitHub Actions 自动构建并通过 rsync 同步 |
| 视觉 | Miuix 设计语言：轻量卡片、列表排布和顶栏语义 |

视觉采用 Miuix 的轻量卡片、列表排布和顶栏语义：暖白背景、深墨文字、珊瑚橙强调色、8–14px 微圆角与低强度阴影。

## 快速开始

```bash
pnpm install
pnpm dev
```

## 设计排版

- 首页以头像和「你好，我是凌乱的风&」为第一视觉，下面依次是身份数据、近期动态、精选笔记与图库入口。
- 关于页用个人故事、技能分组和时间线建立完整人物信息，适合桌面双栏和移动单列阅读。
- 笔记页以可扫描的列表呈现学习记录，项目页用更紧凑的项目行承载作品链接，图库从首页的「进入图库」小入口进入。
- 视觉采用 Miuix 的轻量卡片、列表排布和顶栏语义：暖白背景、深墨文字、珊瑚橙强调色、8–14px 微圆角与低强度阴影。

## 组件与设计来源

以下组件名称与页面均已在官方文档核实；Miuix 仅借鉴设计语言，未在网页中直接复用 Android / Compose 代码。

| 来源 | 官方文档 | 本站用途 |
| --- | --- | --- |
| React Bits Profile Card | https://reactbits.dev/components/profile-card | 首页头像、姓名、身份和外部主页构成个人主视觉 |
| React Bits Masonry | https://reactbits.dev/components/masonry | 图库的错落瀑布流；官方组件依赖 GSAP |
| React Bits Split Text | https://reactbits.dev/text-animations/split-text | 首页姓名标题逐字出现；官方安装示例与 GSAP 依赖见安装页 https://reactbits.dev/get-started/installation |
| Miuix Card | https://compose-miuix-ui.github.io/miuix/zh_CN/components/card | 头像信息块、笔记与项目条目的边界和按压反馈 |
| Miuix TopAppBar | https://compose-miuix-ui.github.io/miuix/zh_CN/components/topappbar | 顶部导航的层级、留白与滚动时的轻量固定感 |
| Miuix NavigationBar | https://compose-miuix-ui.github.io/miuix/zh_CN/components/navigationbar | 移动端底部快捷导航的节奏参考 |
| Miuix IconButton | https://compose-miuix-ui.github.io/miuix/zh_CN/components/iconbutton | 菜单、返回、主题切换等紧凑工具按钮 |
| Miuix SmallTitle | https://compose-miuix-ui.github.io/miuix/zh_CN/components/smalltitle | 个人信息与时间线中的小标题层级 |

## 部署

| 项 | 说明 |
| --- | --- |
| 站点地址 | **https://lingluandf.online/**（HTTPS 由 Let's Encrypt 签发并自动续期） |
| 服务器 | 自有服务器（nginx，站点目录 `/var/www/lingluan-blog`） |
| 自动部署 | 推送到 `master` 后，GitHub Actions 会自动构建并通过 rsync 同步到服务器 |
| 后台编辑 | 登录后台 `https://lingluandf.online/admin/` 直接编辑内容并发布 |
| GitHub Pages | 已停用 |

网站构建后发布到自有服务器（nginx，站点目录 `/var/www/lingluan-blog`）。推送到 `master` 后，GitHub Actions 会自动构建并通过 rsync 同步到服务器。也可以登录后台 `https://lingluandf.online/admin/` 直接编辑内容并发布。GitHub Pages 已停用。

图库草稿使用风景照片并已保存到 `public/images/gallery`，后续可替换目录下的图片，并更新 `src/content/gallery.json`。

## 网站内容与互动管理

网站使用自有服务器托管。访客留言与图片投稿由 GitHub Issues 保存，笔记、Agent 文章和图库说明由仓库内容文件管理。

## 更新网站内容

| 改什么 | 编辑哪里 |
| --- | --- |
| 关于我的简介、技能、成长记录、笔记与 Agent 文章 | `src/content/site-content.json` |
| 图库标题与简介 | `src/content/gallery.json` |
| 自己上传的图片 | 上传到 `public/images/gallery/`，并在 `gallery.json` 中加入对应文件名、标题、简介和布局比例 |

在 GitHub 网页提交修改后，Actions 会自动重新构建并同步到服务器。

## 访客投稿与留言

| 事项 | 说明 |
| --- | --- |
| 图片投稿 | 访客从图库的「提交照片」入口创建 GitHub Issue，再在评论区附上图片。投稿需要审核，审核通过后再复制到图库目录并更新清单 |
| 留言 | 留言保存在固定的 GitHub Issue 中。网站只读取公开评论，写留言会跳转到 GitHub |
| 账号要求 | 访客需要 GitHub 账号；GitHub 用户名和评论内容会公开显示。请不要在留言或投稿中填写隐私信息 |

## 常见问题

**改了内容，网站什么时候更新？**

在 GitHub 网页提交修改后，Actions 会自动重新构建并同步到服务器；也可以登录后台 `https://lingluandf.online/admin/` 直接编辑内容并发布。

**没有 GitHub 账号能留言或投稿吗？**

不能。留言与投稿都通过 GitHub Issues 保存，访客需要 GitHub 账号。

**图库图片怎么换？**

替换 `public/images/gallery/` 下的图片，并更新 `src/content/gallery.json`。

# OpenClaw Token Panel

A lightweight local dashboard for OpenClaw that lets you view runtime status, inspect model usage, track token consumption, and control the Gateway from a clean web UI.

一个轻量的 OpenClaw 本地控制面板，用网页界面查看运行状态、模型信息、Token 消耗，并直接控制 Gateway。

## What it does / 这是干什么的

**English**
- View current OpenClaw / Gateway status
- Start / stop / restart the Gateway
- See current model and default model
- Track token usage for today / week / month / total
- Read recent local logs
- Access from your LAN on phone or tablet

**中文**
- 查看 OpenClaw / Gateway 当前状态
- 一键启动 / 停止 / 重启 Gateway
- 查看当前模型和默认模型
- 统计今日 / 本周 / 本月 / 累计 Token
- 查看最近本地日志
- 支持局域网访问，手机和平板也能打开

## Screenshots / 截图

![Screenshot 1](docs/screenshot-1.jpg)
![Screenshot 2](docs/screenshot-2.jpg)

## How to use / 如何使用

### 1) Clone / 下载

```bash
git clone https://github.com/NIANS336/openclaw-token-panel.git
cd openclaw-token-panel
```

### 2) Start / 启动

```bash
node server.js
```

Or:

```bash
./start.sh
```

Default port / 默认端口：`3188`

### 3) Open in browser / 浏览器打开

- `http://127.0.0.1:3188`
- `http://你的局域网IP:3188`

## Requirements / 运行要求

- Node.js
- OpenClaw installed locally
- Access to local OpenClaw session files and `openclaw gateway` commands

## Notes / 说明

- Backend only uses built-in Node modules, no extra dependency install needed
- Token statistics are read from local OpenClaw session JSONL files
- Gateway actions are powered by `openclaw gateway start|stop|restart|status`
- This project is designed for local/self-hosted use

## Why I built this / 为什么做它

**English**
OpenClaw is powerful, but sometimes you just want a fast visual panel to check whether the Gateway is alive, what model is running, and how many tokens you have burned recently. This project turns that into a simple dashboard you can open anytime.

**中文**
OpenClaw 很强，但很多时候你只是想快速看一眼：Gateway 活没活着、现在跑的是什么模型、最近烧了多少 Token。这个小项目就是把这些信息整理成一个顺手就能打开的面板。

## Social / 社交链接

X / Twitter: https://x.com/jomagonmar

---

If you like this project, feel free to star it.

如果你喜欢这个项目，欢迎点个 Star。

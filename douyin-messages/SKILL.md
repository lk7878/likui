---
name: douyin-messages
description: 导出抖音创作者平台私信到Excel，按时间筛选，提取联系方式（手机/微信/邮箱等）
allowed-tools: Bash(playwright-cli:*) Bash(node:*) Bash(npm:*) Write
---

# 抖音私信导出

## 参数确认

执行前询问：**时间范围**（默认最近3天）和**输出路径**（默认 `./douyin-messages.xlsx`）。

## 操作步骤

### 1. 打开并登录

```bash
playwright-cli open https://creator.douyin.com --browser=chrome --persistent --headed
```

检查页面 URL：若在 `/creator-micro/home` 则已登录，否则提示用户扫码。登录后：

```bash
playwright-cli press Escape
```

### 2. 导航到私信

展开「互动管理」→ 点击「私信管理」：

```bash
playwright-cli click "#douyin-creator-master-menu-nav-interaction"
playwright-cli click "getByRole('menuitem', { name: '私信管理' })"
```

### 3. 提取账号信息

```bash
playwright-cli eval "() => {
  const el = document.querySelector('[class*=container]');
  const t = el?.textContent || '';
  const nick = t.match(/\\S+(?=\\s*抖音号)/)?.[0] || '';
  const id = t.match(/抖音号[：:]\\s*(\\S+)/)?.[1] || '';
  const follow = t.match(/关注\\s*(\\d+)/)?.[1] || '0';
  const fans = t.match(/粉丝\\s*(\\d+)/)?.[1] || '0';
  const likes = t.match(/获赞\\s*(\\d+)/)?.[1] || '0';
  return JSON.stringify({ nickname: nick, douyin_id: id, following: +follow, followers: +fans, likes: +likes });
}"
```

### 4. 提取对话列表含消息内容

用 `run-code` 在浏览器内一次性完成所有提取，避免反复 round-trip：

```bash
playwright-cli run-code --filename="C:\Users\HW\.claude\skills\douyin-messages\scripts\extract-from-page.js"
```

该脚本自动完成：切换标签 → 提取对话列表 → 点开每个对话 → 提取消息详情 → 点击加载更多 → 输出 JSON。

### 5. 生成 Excel

```bash
node "C:\Users\HW\.claude\skills\douyin-messages\scripts\extract-and-save.js" <data.json> --days=<N> --output=<path>
```

### 6. 关闭

```bash
playwright-cli close
```

## 提取规则

联系方式和时间解析由 `extract-and-save.js` 自动处理，无需手动干预。

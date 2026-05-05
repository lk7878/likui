---
name: douyin-messages
description: 导出抖音创作者平台私信数据到本地Excel，支持按时间范围筛选，自动提取消息中的手机号、微信号、邮箱等联系方式。
allowed-tools: Bash(playwright-cli:*) Bash(node:*) Bash(npm:*) Bash(mkdir:*) Bash(ls:*) Write
---

# 抖音私信导出 & 联系方式提取

导出抖音创作者平台私信，按时间筛选，提取联系方式，保存为 Excel。

## 快速开始

用户调用时，询问：
1. **时间范围** — 如"最近3天"、"今天"、"全部"（默认最近3天）
2. **输出路径** — 默认 `./douyin-messages.xlsx`

## 操作流程

### 步骤1：打开抖音创作者平台

```bash
playwright-cli open https://creator.douyin.com --browser=chrome --persistent --headed
```

用 `--persistent` 保留登录状态，下次免登。用 `--headed` 确保用户能看到浏览器窗口。

### 步骤2：处理登录

检查页面 URL：
- 如果仍在 `creator.douyin.com` 根路径且显示登录页 → 提示用户**用抖音APP扫二维码登录**
- 如果已跳转到 `/creator-micro/home` → 已登录，继续

```bash
playwright-cli snapshot --depth=3
```

登录页特征：页面标题"抖音创作者中心"，有"扫码登录"文字和二维码。登录成功后 URL 变为 `/creator-micro/home`。

### 步骤3：关弹窗 + 导航到私信管理

登录后先关掉可能弹出的公告：

```bash
playwright-cli press Escape
```

展开侧边栏「互动管理」，点击「私信管理」子菜单：

```bash
playwright-cli snapshot --depth=6
# 找到 互动管理 对应的 listitem ref，点击展开
playwright-cli click <互动管理-listitem-ref>
# snapshot 确认子菜单出现后，点击 私信管理
playwright-cli click <私信管理-menuitem-ref>
```

页面 URL 变为 `/creator-micro/data/following/chat`。

### 步骤4：遍历所有分类和对话

私信页面有4个分类标签：**全部 / 朋友私信 / 陌生人私信 / 群消息**。

对每个分类：
1. 点击标签切换到该分类
2. 获取分类下的对话列表（grid/gridcell）
3. 逐个点击对话，提取消息内容
4. 如有「加载」按钮，点击加载更多历史消息

**提取消息内容的技巧：**
- 用 `playwright-cli eval` 提取 DOM 中的文本内容
- 对话详情区通常在右侧面板，包含发送者名称、时间戳、消息内容
- 消息可能是文字、图片描述、视频描述，部分显示为"你收到一条新类型消息，请打开抖音app查看"（无法在网页端查看）

**提取账号信息：**
```bash
playwright-cli eval "() => {
  const info = document.querySelector('[class*=\"profile\"], [class*=\"user-info\"]');
  return info ? info.textContent : '';
}"
```

### 步骤5：组装数据并保存

将所有提取到的数据组装成 JSON 文件：

```json
{
  "account": {
    "nickname": "从页面提取",
    "douyin_id": "从页面提取",
    "following": "关注数",
    "followers": "粉丝数",
    "likes": "获赞数"
  },
  "conversations": [
    {
      "tab": "全部",
      "partner": "对方昵称",
      "messages": [
        { "time": "2026-05-05 10:30", "type": "文字", "content": "消息内容" }
      ]
    }
  ]
}
```

时间格式统一为 `YYYY-MM-DD HH:mm`。无法确定具体时间的用日期即可。

### 步骤6：调用处理脚本

```bash
node "C:\Users\HW\.claude\skills\douyin-messages\scripts\extract-and-save.js" <data.json> --days=<N> --output=<path>
```

参数说明：
- `data.json` — 步骤5组装的 JSON 文件路径
- `--days=N` — 筛选最近 N 天的消息（如 `--days=3`），省略则导出全部
- `--output=<path>` — 输出 Excel 路径

脚本自动完成：
- 时间范围筛选
- 手机号/固话/邮箱/微信号/QQ号 提取
- 生成包含4个工作表的 Excel：概览、全部消息、联系方式汇总、按对话查看

### 步骤7：清理

```bash
playwright-cli close
```

## 提取的联系方式类型

| 类型 | 匹配规则 |
|---|---|
| 手机号 | `1[3-9]\d{9}` |
| 固话 | `0xx-xxxxxxxx` / `0xxxxxxxxxx` |
| 400/800热线 | `400-xxx-xxxx` / `800-xxx-xxxx` |
| 邮箱 | `xxx@xxx.xxx` |
| 微信号 | `微信:xxx` / `微信号:xxx` / `VX:xxx` / `wx:xxx` |
| QQ号 | `QQ:xxxxx` / `qq:xxxxx` |

## 时间解析规则

脚本 `extract-and-save.js` 支持以下时间格式：
- `2026-05-05 10:30` — 标准格式
- `昨天 10:12` — 相对时间
- `凌晨 00:23` / `今天 15:30` — 今天
- `星期六 01:11` / `周一 08:00` — 本周某天
- `04-28` — 月日格式（补齐年份）

## 注意事项

- 部分消息类型（表情、卡片、特殊格式）网页端不可见，显示为"请打开抖音app查看"
- 首次使用需扫码登录，后续 `--persistent` 会保留登录态
- 如果 playwright-cli 未安装：`npm install -g @playwright/cli@latest`
- 确保 `xlsx` 包可用：`npm install -g xlsx`

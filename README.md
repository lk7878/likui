# douyin-messages

抖音创作者平台私信数据导出工具 — Claude Code Skill。

自动登录抖音创作者后台，采集私信数据，按时间范围筛选，智能提取消息中的联系方式（手机号、微信号、邮箱等），保存为结构化 Excel 文件。

## 安装

### 前置依赖

```bash
# 安装 playwright-cli（浏览器自动化）
npm install -g @playwright/cli@latest

# 安装 playwright 浏览器
playwright-cli install --skills

# 安装 xlsx（Excel 生成）
npm install -g xlsx
```

### 安装 Skill

将 `douyin-messages/` 目录复制到 `~/.claude/skills/` 下：

```bash
cp -r douyin-messages ~/.claude/skills/
```

## 使用方法

在 Claude Code 中输入以下任一指令即可触发：

```
/douyin-messages
```

或自然语言：

```
帮我导出最近3天的抖音私信
导出抖音私信，筛选近一周的
保存抖音私信到Excel，只要今天的
```

Skill 会自动：
1. 打开 Chrome 浏览器（有头模式）
2. 导航到抖音创作者平台
3. 等待你扫码登录
4. 遍历全部私信（全部/朋友私信/陌生人私信/群消息）
5. 按时间范围筛选
6. 提取联系方式
7. 保存为 Excel

## 输出 Excel 结构

| 工作表 | 内容 |
|---|---|
| **概览** | 账号信息、筛选条件、分类统计 |
| **全部消息** | 所有匹配消息的扁平列表（含联系方式列） |
| **联系方式汇总** | 仅列出检测到联系方式的消息 |
| **按对话查看** | 按对话对象分组展示消息 |

## 联系方式提取规则

| 类型 | 正则 | 示例 |
|---|---|---|
| 手机号 | `1[3-9]\d{9}` | `13812345678` |
| 固话 | `0xx-xxxxxxxx` / `0xxxxxxxxxx` | `010-12345678` |
| 400/800热线 | `[48]00-xxx-xxxx` | `400-123-4567` |
| 邮箱 | `xxx@xxx.xxx` | `abc@example.com` |
| 微信号 | `微信:xxx` / `VX:xxx` / `wx:xxx` | `微信:zhangsan123` |
| QQ号 | `QQ:xxxxx` | `QQ:12345678` |

## 文件结构

```
douyin-messages/
├── SKILL.md                    # Claude Code Skill 主文件
├── scripts/
│   └── extract-and-save.js     # 数据处理 & Excel 生成脚本
└── references/
    └── page-structure.md       # 抖音创作者平台页面结构参考
```

## 参数说明

`extract-and-save.js` 支持以下参数：

```bash
node extract-and-save.js <input.json> --days=N --output=<path>
```

| 参数 | 说明 | 示例 |
|---|---|---|
| `input.json` | 私信数据 JSON 文件 | `data.json` |
| `--days=N` | 筛选最近 N 天 | `--days=3` |
| `--output` | 输出 Excel 路径 | `--output=./messages.xlsx` |

## 时间解析

脚本支持多种中文时间格式：
- `2026-05-05 10:30` — 标准日期时间
- `昨天 10:12` — 相对时间
- `凌晨 00:23` / `今天 15:30` — 今天
- `星期六 01:11` / `周一 08:00` — 本周某天
- `04-28` — 月日格式（补齐当年年份）

## 注意事项

- 部分消息类型（表情、卡片、特殊格式）网页端不可见，显示为"请打开抖音app查看"
- 首次使用需扫码登录，后续 `--persistent` 参数会保留登录态
- 仅支持 Chrome 浏览器
- 需要 `@playwright/cli >= 0.1.11`

## License

MIT

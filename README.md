# douyin-messages

导出抖音创作者平台私信到 Excel 的 Claude Code Skill。扫码登录、时间筛选、联系方式自动提取。

## 安装

```bash
# 前置依赖
npm install -g @playwright/cli@latest xlsx
playwright-cli install --skills

# 安装 Skill
cp -r douyin-messages ~/.claude/skills/
```

## 使用

在 Claude Code 中输入 `/douyin-messages`，或自然语言如：

> "帮我导出最近3天的抖音私信"

Skill 自动：打开浏览器 → 扫码登录 → 提取私信 → 保存 Excel。

## 输出

| 工作表 | 内容 |
|---|---|
| 概览 | 账号信息、筛选条件、分类统计 |
| 全部消息 | 所有消息扁平列表（含联系方式列） |
| 联系方式汇总 | 仅含检测到联系方式的消息 |
| 按对话查看 | 按对话对象分组 |

## 联系方式提取

| 类型 | 示例 |
|---|---|
| 手机号 | `13812345678` |
| 固话 | `010-12345678` |
| 400热线 | `400-123-4567` |
| 邮箱 | `abc@example.com` |
| 微信号 | `微信:zhangsan123` |
| QQ号 | `QQ:12345678` |

## 文件结构

```
douyin-messages/
├── SKILL.md                      # Skill 主文件（成功路径）
├── scripts/
│   ├── extract-from-page.js      # 浏览器内单次提取脚本
│   └── extract-and-save.js       # Excel 生成 & 联系方式解析
└── references/
    └── page-structure.md         # 关键 URL 和 Selector
```

## 注意事项

- 部分消息类型网页端不可见，显示为"请打开抖音app查看"
- `--persistent` 保留登录态，首次需扫码
- 需要 `@playwright/cli >= 0.1.11` 和 Chrome 浏览器

## License

MIT

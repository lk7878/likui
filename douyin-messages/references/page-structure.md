# 抖音创作者平台 - 私信关键信息

## URL
- 首页: `https://creator.douyin.com/creator-micro/home`
- 私信管理: `https://creator.douyin.com/creator-micro/data/following/chat`

## 关键 Selector
- 互动管理: `#douyin-creator-master-menu-nav-interaction`
- 私信管理: `getByRole('menuitem', { name: '私信管理' })`
- 标签页: `getByRole('tab', { name: '朋友私信' })` / `{ name: '全部' }` 等
- 对话列表: `[role="gridcell"]`
- 加载更多: `button:has-text("加载")`

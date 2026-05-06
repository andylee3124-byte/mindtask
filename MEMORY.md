# 项目整体战略记忆

## 产品定位
- **产品名称**：MindTask（脑图 + 任务 + 日历三位一体）
- **核心差异**：市场空白，无直接竞品（蓝海）
- **目标用户**：个人用户为主，未来扩展团队/企业
- **当前阶段**：第一阶段 —— 打磨产品体验，个人使用验证

## 架构决策（重要）

### 当前架构
- 纯前端 Next.js，数据存 localStorage
- 通过 `useDB()` React Context Provider 提供所有数据操作
- 所有数据实体有 `createdAt`/`updatedAt` 时间戳
- 使用 UUID 风格 ID（`Date.now()-random`），非自增ID

### 架构优势 —— 未来迁移成本低
- 组件不直接操作 localStorage，都通过 `useDB()` 接口
- 将来换后端（Supabase / PostgreSQL），只需重写 Provider
- 前端组件改动 ≤ 20%

## 未来三阶段规划

### 第一阶段（现在）：打磨体验
- 完善脑图节点拖拽、方向布局
- 优化移动端适配
- 加浏览器通知（任务到期提醒）
- 加数据导入/导出 JSON
- 保持代码结构清晰，数据层和视图层分离

### 第二阶段（MVP发布前）：加后端
- 选型：Supabase（免费+开箱即用）或自搭 PostgreSQL
- 用户注册登录（手机号或微信）
- 数据迁移：localStorage → 云端同步
- 多设备登录后自动同步

### 第三阶段（正式推广）
- 运营后台（用户管理、内容审核）
- 消息推送系统
- 数据分析

## 现在不能做的事（做了浪费）
- ❌ 自己搭建后端服务（premature optimization）
- ❌ 做用户登录系统（变化最大，放最后）
- ❌ 做实时同步功能（复杂，先专注体验）
- ❌ 买服务器域名（等真的需要对外运营）

## Supabase 云端同步
- Project URL: https://edzizptpsapwsoiclbuv.supabase.co
- anon key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVkeml6cHRwc2Fwd3NvaWNsYnV2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgwNDQwNjEsImV4cCI6MjA5MzYyMDA2MX0.VjeWKjkniaIS8L2DL96wuY9pqYsdok8ivQbUiUzakx8
- service_role key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVkeml6cHRwc2Fwd3NvaWNsYnV2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3ODA0NDA2MSwiZXhwIjoyMDkzNjIwMDYxfQ.WAunkdF3AnEhiJ8G1zbb355Iac6rksgJ1USfaoMcAK0
- 认证方式：邮箱 + 密码
- 同步逻辑：mergeDB（更新优先），debounce 3s 自动推送

## 技术债务清单（未来要加）
1. 数据 schemaVersion 标记（已完成 ✅）
2. 完整 JSON 导入/导出功能（已完成 ✅）
3. 浏览器 Notification API（已完成 ✅）
4. 组件与数据层严格解耦（已完成 ✅，所有数据通过 useDB()）

## 数据库表（Supabase）
- public.mindmaps：脑图数据
- public.tasks：任务数据
- public.events：日历数据
- public.profiles：用户资料
- RLS 已配置，用户只能访问自己的数据

## 产品功能优先级参考

### P0（第一版必须）
- 脑图：创建/编辑/删除节点、拖拽、颜色、导出 XMind/MD/PNG
- 任务：创建/完成/删除、日期、优先级、筛选
- 日历：日/周/月视图、拖拽日程、右键编辑
- 数据：本地持久化、导入/导出

### P1（后续迭代）
- 脑图节点图标emoji、节点备注
- 任务标签/分类、截止提醒
- 多端同步
- 第三方登录

### P2（以后再说）
- 脑图协作/分享
- 运营后台
- 数据分析
- 短信通知

---
*最后更新：2026-05-06*

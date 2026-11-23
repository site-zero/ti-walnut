# AGENTS.md — ti-walnut

`@site0/ti-walnut`：基于 TiJS 的 Walnut 前端组件与数据访问库。别通读 `dist/`、`node_modules/`。

> 维护：本文件由智能体自己维护；改之前先读 [如何编写AGENTS.md](../dev-tools/doc/write-AGENTS.md)。

## 先读

`package.json`（入口/命令）→ `index.d.ts` → `src/core/index.ts` + `src/core/wn.ts`（`Walnut` 单例）→ `src/lib/index.ts`（注册/出口）→ `src/_types/index.ts`；导航看 `doc/reference/INDEX.md`、`SOURCEMAP.md`。

## 按任务定位

| 任务 | 文件 |
|---|---|
| 服务/命令/会话 | `src/core/wn-server.ts`、`src/lib/_store/use-session.store.ts` |
| 对象 CRUD/查询 | `src/lib/_features/use-wn-obj.ts`、`src/core/wn-util.ts` |
| SQLX | `src/lib/_features/use-sqlx.ts`、`src/_types/sql-types.ts`、`src/lib/_store/rds/` |
| 组件 | `src/lib/<分类>/<组件>/`：`*-index.ts`、`*-types.ts`、Vue、`use-*.ts` |
| store | `src/lib/_store/std/`、`src/lib/_store/rds/` |
| 文档 | 先读 `doc/skill/write-ti-walnut-doc.skill.md`，写完跑 `npm run docs:check` |

## TiJS skill 检索（涉及组件/样式/i18n/注册时必须）

1. 先查本仓库 `doc/skill/`；
2. 再查 TiJS 的 `doc/skill/`（组件任务通常命中 `write-tijs-com.skill.md`）；
3. 完整读 skill 及其引用资料，再改代码；本仓库 skill 优先，未覆盖的按 TiJS 规范。

## 本地依赖定位

`LOCAL_REF.md` 列出的路径 → 同级 `../tijs` → 都没有就**停下问调用者**，不要遍历磁盘猜路径。

## 契约

- 行为事实以 `src/` 为准，不猜 Props/事件/默认值；
- 改公开行为同步参考文档、INDEX、SOURCEMAP；`status: done` 只给已逐项核对源码的篇目；
- `npm run build` / `npm test` / `npm run docs:check`。

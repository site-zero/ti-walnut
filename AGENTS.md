# AGENTS.md — ti-walnut

`@site0/ti-walnut`：基于 TiJS 的 Walnut 组件与数据访问库。勿通读 `dist/`。

> 维护：改前读 [write-AGENTS.md](../dev-tools/doc/write-AGENTS.md)。

## 先读

服务与 `Walnut` 单例读 `src/core/wn.ts`，注册与出口读 `src/lib/index.ts`。导航看 `doc/reference/INDEX.md`、`doc/reference/SOURCEMAP.md`，命令见 `package.json`。

## 按任务定位

| 任务 | 文件 |
|---|---|
| 服务/命令/会话 | `src/core/wn-server.ts`、`src/lib/_store/use-session.store.ts` |
| 对象 CRUD/查询 | `src/lib/_features/use-wn-obj.ts`、`src/core/wn-util.ts` |
| SQLX | `src/lib/_features/use-sqlx.ts`、`src/_types/sql-types.ts`、`src/lib/_store/rds/` |
| 组件 | `src/lib/<分类>/<组件>/`：`*-index.ts`、`*-types.ts`、Vue、`use-*.ts` |
| store | `src/lib/_store/std/`、`src/lib/_store/rds/` |
| 文档 | `doc/skill/write-ti-walnut-doc.skill.md`（`docs:check`） |

## TiJS skill 检索

1. 先查本库 `doc/skill/`；
2. 再查 TiJS `doc/skill/`（`write-tijs-com.skill.md` 等）；
3. 读完 skill 及引用再改码；本库优先，未尽按 TiJS。

## 本地依赖定位

宿主链接本库源码联调：宿主 `vite.config.ts` 的 `plugins` 加 `tiWalnutSourcePlugin()`（`@site0/ti-walnut/vite-plugin.mjs`），有 `src/` 自动走源码、无 `src/` 自动走 `dist`，勿在宿主手写 alias（见 `101.dev/01-source-layout.md`）。

依赖看 `LOCAL_REF.md` 或同级 `../tijs`，均无则**停下问调用者**。

## 契约

- 事实以 `src/` 为准，不猜 Props/事件/默认值；
- 改公开行为同步文档与 INDEX、SOURCEMAP；`status: done` 须核源码；
- 验收：`npm run build`、`npm test`、`npm run docs:check`。

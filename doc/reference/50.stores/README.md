---
title: Stores 响应式数据模型
keywords: [stores, 响应式, StdList, RdsList, RdsMeta, RdsSimple, Session, 选型, 本地编辑]
status: done
---

# Stores 响应式数据模型

`src/lib/_store/` 使用 Vue 响应式 API 组织数据、选择和编辑状态，不要求额外的状态管理框架。不同 store 的共享范围不同：会话、侧边栏和视图模式使用模块级状态；列表与 meta 工厂通常每次创建独立模型。

## 选型表

先按数据源、数据形态（集合还是单条）、是否需要本地草稿/保存链/冲突，以及是否需要正文内容来唯一分流；每一行同时给出排除条件，避免把只读查询模型误当可编辑列表，或把不同后端的 Meta store 混为一谈。

| 数据源 / 场景 | 数据形态 | 需要本地草稿、保存链或冲突？ | 需要正文内容编辑？ | 共享范围 | 推荐入口（包根导出） | 关键排除条件 / 边界 |
|---|---|---|---|---|---|---|
| Walnut 登录身份、票据、会话环境变量 | 单份会话状态 | 否（会话字段本身实时响应式） | 否 | **模块级共享** `SE` | `useSessionStore` | 登出/重置必须走 `signOut` 或 `resetSession`，不要只手改 `data.ticket`；见 [会话与认证](session-auth.md)。 |
| 用户 / 角色 / 用户角色映射管理后台 | 三组固定业务列表的组合 | 是（委托三个子列表） | 视子 store 而定 | 每次调用独立（内部新建 3 个子列表） | `useAuthStore` | 必须设 `mainObjType: "user" \| "role" \| "mapping"` 才有聚合 `listData`/`updateCurrent`；未传 `globalStatus` 默认触发一次 `autoReset`；保存失败矩阵见其专节，本页不展开。 |
| Walnut 对象（`o` 命令体系） | **集合**（目录/文件列表） | **是**（本地列表草稿、保存、选择、三方元数据冲突） | 可选（内置 `_content` 支持当前文件正文） | 每次调用独立 | `useStdListStore` | `dropChange`/冲突只管列表元数据草稿；`refreshWhenSave` 默认不开，保存后列表草稿不保证 reset；见 [标准对象列表](std-list.md)。 |
| Walnut 对象（`o` 命令体系） | **单条**详情 | **是**（单条 meta 本地草稿与 `saveMeta`） | 可选（内置 `_content`） | 每次调用独立 | `useStdMetaStore` | `refreshWhenSave`、`patchRemote` 类型有声明但**当前未接线、设置无效**；`saveMeta` 后 `_local` 草稿 ref 不 reset；正文与 meta 分开保存；见 [标准对象 Meta](std-meta.md)。 |
| Walnut 对象 | 单条或集合的一次性异步动作 | **否**（不要响应式草稿模型） | 只需一次性 `loadContent/writeText` | 每次调用一组闭包函数（无共享响应式列表） | `useWnObj`（feature，非 store） | 不在 `_store` 而在 `_features`；需要 `changed`、分页状态、选择状态时改选 `useStdListStore` / `useStdMetaStore`；见 [useWnObj](../40.features/use-wn-obj.md)。 |
| SQLX 关系记录（`useSqlx` / `sqlx` 模板） | **集合** | **是**（`localList`、`changed`、`makeChanges`、`saveChange`、冲突、分页计数） | 不适用（无内置文件正文 store） | 每次调用独立 | `useRdsListStore` | 保存默认与 `strict: true` 的 Promise/清草稿矩阵见 [RDS stores](rds.md#savechange-失败与草稿语义) 的 `saveChange` 专节；需要单条记录编辑时选 `useRdsMetaStore`。 |
| SQLX 关系记录 | **集合**（远端只读列表 + 选择/计数） | **否**（明确无本地草稿、无 `saveChange`、无冲突 API） | 不适用 | 每次调用独立 | `useRdsSimpleStore` | **不要当可编辑列表用**：必填 `query/sqlQuery/sqlCount`，返回只有远端 `listData`、选择、`queryRemoteList`/`countRemoteList`/`refresh` 等；需要本地编辑保存时改选 `useRdsListStore`；见 [RDS stores](rds.md#userdssimplestore)。 |
| SQLX 关系记录 | **单条** meta 记录 | **是**（本地 meta 草稿 + `makeChanges`/`saveChange`） | **无文件正文能力**（与 `useStdMetaStore` 的核心区别） | 每次调用独立 | `useRdsMetaStore` | 必填 `filter`/`sqlFetch`；`makeChange` 类型可选但不配时 `makeChanges` 为空、`saveChange` 不执行 SQL；`patchRemote` 与 `refreshWhenSave` 在 RDS Meta **已接线**（`refreshWhenSave` 默认不开，不开时 resolve 后不重拉也不清草稿；`sqlx.exec` 未开 strict，草稿保留只对 reject 保证）；见 [RDS stores](rds.md#userdsmetastore)。 |
| 自有远端数组 / 单条 `Ref`（数据源不限） | 集合或单条 | 只要本地草稿维护与 SQLX 变更生成，自己执行 SQL | 不需要 | 跟随传入的 `Ref`（草稿状态在各自调用实例内） | `useLocalListEdit` / `useLocalMetaEdit` | 不查库、不执行 SQL：`makeChanges`/`makeChange` 只生成 `{ changes, errors? }`（还须先检查 `errors`）；若还需内置远端查询、分页、选择或冲突模型，直接选 `useRdsListStore`/`useStdListStore` 而非裸 edit hook；见 [本地编辑与内容](local-edit.md)。 |
| 单个文件的文本内容（已有 finger/id） | 单份文本 | 需要文本草稿、行 diff、写文本保存 | **是（正文本身）** | 每次调用独立 | `useObjContentStore` | 通过 `useWnObj` 按 finger `id` 读写文本；保存内容前必须先有 finger（加载内容建立或调用方赋 `_finger`）；见 [本地编辑与内容](local-edit.md#useobjcontentstore)。 |
| 侧边栏 / 布局模式 / 预取 ID / 编辑 ref 组 | UI 辅助状态 | 否 | 否 | 侧边栏与布局**模块级共享**；`useEntityIdStore`、`userObjEdit` 每次独立 | `useSidebar` / `useGuiViewMeasure` / `useEntityIdStore` / `userObjEdit` | `useObjMetaStore` 只是仓库内部模型、**非包公共出口**；见 [GUI 与辅助 stores](gui-and-utils.md)。 |
| 全局 loading/saving/长任务进度（跨组件） | 应用级运行状态 | 否（会被 `resetData` 重置的 8 个运行字段） | 否 | **模块级单例** | `getGlobalStatus` / `useGlobalStatus({ autoReset: false })`（feature，非 `_store`） | `useGlobalStatus()` 默认 `autoReset: true` 会在单例已存在时重置 8 个运行字段；只读取或局部更新请用 `getGlobalStatus()`，见 [useGlobalStatus](../40.features/use-global-status.md)。 |

选型速记（按三个问题依次追问）：

1. **一次性动作还是响应式状态模型？** 只需调命令/读写一次远端数据，优先选 feature 闭包函数（`useWnObj`；上传场景用 uploader feature，见 [useWnObjUploader](../40.features/use-wn-obj-uploader.md)）。既有 Thing 数据集可用 `useThing`，但 Walnut 上游 `thing` 命令已弃用，新开发优先 `useWnObj`（见 [useThing](../40.features/use-thing.md)）。
2. **数据源与形态是什么？** Walnut 对象还是 SQLX 记录？集合还是单条？要不要文件正文？注意 SQLX Meta 没有正文模型，Walnut Meta 的 `refreshWhenSave`/`patchRemote` 当前未接线，而 RDS Meta 的对应键已接线。
3. **要不要本地草稿/保存/冲突，以及状态是否跨组件共享？** SQLX 集合只要远端只读列表就选 `useRdsSimpleStore`，不要选 `useRdsMetaStore`；裸 `useLocalListEdit`/`useLocalMetaEdit` 只生成变更、不查库也不执行 SQL。`useSessionStore`、侧边栏和布局模式天然共享；列表与 meta 工厂默认每次独立，需要共享时由上层保存同一个返回实例并传给子组件。

## 共享范围与实例规则

| 共享方式 | 代表入口 | 说明 |
|---|---|---|
| 模块级共享状态 | `useSessionStore`、`useSidebar`、`useGuiViewMeasure`、`useGlobalStatus` | 多次调用共享同一底层响应式状态；`useGlobalStatus` 是模块级单例，注意默认 `autoReset`。 |
| 每次工厂调用新建独立模型 | `useStdListStore`、`useStdMetaStore`、`useRdsListStore`、`useRdsMetaStore`、`useRdsSimpleStore`、`useAuthStore`、`useObjContentStore`、`useEntityIdStore` | 内部 `ref`/`reactive` 草稿、查询和选择互不共享；跨组件共用同一实例时由调用方持有并传递。 |
| 每次调用新建闭包函数或裸 `ref` 组 | `useWnObj`、`useThing`、`userObjEdit` | 本身不维护共享查询/草稿状态；`useLocalListEdit`/`useLocalMetaEdit` 的草稿状态跟随本次调用与传入 `Ref`。 |

## 篇目导航

- [会话与认证](session-auth.md)：共享会话 `useSessionStore`、登录登出与账户角色组合 `useAuthStore`。
- [标准对象列表](std-list.md)：`useStdListStore` 的对象查询、祖先加载、分页、选择、编辑、内容与冲突。
- [标准对象 Meta](std-meta.md)：`useStdMetaStore` 的单对象元数据、内容编辑与未接线配置说明。
- [RDS stores](rds.md)：SQLX 驱动的 `useRdsListStore`、`useRdsMetaStore` 与 `useRdsSimpleStore`。
- [本地编辑与内容](local-edit.md)：`useLocalListEdit`、`useLocalMetaEdit` 的 remote/local 差异与 SQL 变更生成，以及 `useObjContentStore`。
- [GUI 与辅助 stores](gui-and-utils.md)：`useSidebar`、`useGuiViewMeasure`、`useEntityIdStore` 与辅助模型/函数。

## 源码地图

- `src/lib/_store/auth/`：用户、角色、用户角色映射与密码重置。
- `src/lib/_store/std/`：标准 Walnut 对象列表和单对象。
- `src/lib/_store/rds/`：SQLX 列表、单记录和简单数据模型。
- `src/lib/_store/edit/`：本地列表、本地 meta、变更生成与差异。
- 根目录 `use-*.store.ts`：会话、内容、侧边栏、视图模式、实体 ID 等辅助模型。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/index.ts` —— store 公共出口。
  - `src/lib/_store/wn-store-types.ts` —— 跨 store 的公共接口。
- **相关文档**
  - [数据 store 模型](../10.concepts/05-data-stores.md) —— 共同的状态、草稿边界与冲突概念。

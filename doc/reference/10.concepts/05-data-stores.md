---
title: 数据 store 模型
keywords: [store, 远端快照, 本地草稿, 查询, 选择, 冲突]
status: done
---

# 数据 store 模型

## 要解决的问题

列表页不只有一组远程记录：它还包括查询条件、分页、当前行、勾选项、本地修改、加载状态和保存冲突。把这些状态都塞进组件，会让视图难以复用，也无法统一处理远端变更。更关键的是，不同 store 在“保存成功后是否清草稿”“dropChange 管哪一层草稿”上的真实分支并不相同，不能用一个统一承诺概括。

## 解决思路

本库把远端快照与本地草稿拆开保存。元数据草稿、文件正文草稿是彼此独立的本地状态；查询/刷新是否更新远端快照，与保存后是否清理草稿，是两条不同的链路。

```text
远端快照 remote（_remote / remoteList / remoteMeta）
  ├─ 由查询、fetchRemoteMeta、refresh 或 reload 等远端读取动作更新
  └─ 作为差异比较基线；列表/MetaData 通常优先展示本地草稿，无草稿时展示 remote

本地状态相互独立（不要当成一个统一的“草稿总开关”）
  ├─ 列表元数据草稿 localList（useLocalListEdit，std-list / rds-list）
  ├─ 单条元数据草稿 localMeta（useLocalMetaEdit，std-meta / rds-meta）
  └─ 文件正文草稿 _content._local（useObjContentStore，std-list / std-meta 内组合）
       └─ changed = 对应 store 的元数据改动 || 内容改动（std-list/std-meta），或仅元数据改动（rds-meta）

保存成功后的真实分支（本图只画默认 legacy 路径，不含显式 strict 变体）
  ├─ ① 文件正文 useObjContentStore.saveChange（std-list/std-meta 的 saveCurrentContent 调用）
  │     ├─ 未改动且未 force：直接 resolved，不动 remote/草稿
  │     ├─ 写文本成功：_remote = 已存文本，清 _local 正文草稿，更新 finger 的 len/sha1
  │     └─ 无 finger 或写文本失败：Promise reject，正文草稿保留（异常路径 _status 无 finally 复位）
  ├─ ② std meta 的 saveMeta
  │     ├─ diff 为空：直接 resolved
  │     ├─ update 成功返回非空 re：只把 _remote 更新为 re，不调用 _local.reset()
  │     │   （_local.localMeta 引用仍在，MetaData 仍优先取它；内容草稿也不受影响）
  │     └─ refreshWhenSave / patchRemote 在 std-meta 当前未接线，不参与此流程
  ├─ ③ std list 的 saveMeta / saveChange
  │     ├─ saveMeta 逐条 update/create/removeById，部分结果只改 _remote 槽位或本地列表，不 reset _local
  │     ├─ 只有 refreshWhenSave 为真才额外 queryRemoteList()（该查询本身也不 reset _local）
  │     └─ saveChange = 先 saveMeta 再 saveCurrentContent：正文草稿只按 ① 清理，列表草稿不保证被 reset
  └─ ④ RDS meta 的 saveChange
        ├─ 校验生成 changes 有错误或 changes 为空：resolved 返回，不执行 SQL、不动草稿
        ├─ sqlx.exec(changes) resolve：仅当 refreshWhenSave 为真才 fetchRemoteMeta() 更新 _remote 并 resetLocalChange()
        │   （调 sqlx.exec(changes) 未传 strict:true：只保证 reject 时不清草稿，底层 legacy resolved 错误本层不拦截）
        └─ refreshWhenSave 未开：即使 resolve 也保留 _local 草稿、不重拉 _remote；
            若 sqlx.exec reject：Promise reject 并保留草稿（本函数不自行设置 _action_status）
```

标准对象 store 使用 `useWnObj`，RDS store 使用 `useSqlx`；两者虽然复用本地列表或元数据编辑能力，但保存后的远端更新与草稿清理分支不同，上层组件不能只靠“保存成功就会清草稿”推断后续状态。

## 关键细节

- store 是 composable，不要求安装 Pinia。
- `useSessionStore` 的状态在模块作用域，属于共享会话；列表和 meta store 的主要状态在工厂函数内，每次调用形成独立模型。
- `keepQuery` / `keepSelect` 通过 TiJS `useKeep` 持久化部分查询与选择状态，不代表持久化整个远端列表。
- 保存后只有“文件正文保存成功”保证清正文草稿；元数据/列表草稿是否清理由各 store 分支决定，上层需要确定丢弃草稿时显式调用对应动作。
- `dropChange` 范围按 store 区分（链接各篇）：[标准对象列表](../50.stores/std-list.md)只清列表元数据草稿；[标准对象 Meta](../50.stores/std-meta.md)同时清元数据草稿与正文草稿（`_local.reset()` + `_content.dropLocalChange()`）；[RDS Meta](../50.stores/rds.md#userdsmetastore)只清 meta 草稿。三方冲突 `makeConflict` 均针对元数据，不覆盖文件正文。
- 刷新/重载对草稿的影响同样分支化：`std-meta` 的 `reload` 先 `resetLocalChange`（会重置内容 store `_content.reset()`）再 `refresh`；`refresh` 在 `objPath` 是字符串或 `options.reset` 为真时重新 `fetch`，否则直接用 `jsonClone(_options.objPath)` 赋 `_remote`（不请求服务器），且 `refresh` 本身不清 meta 草稿（只可能因 `autoLoadContent` 触发 `loadCurrentContent`）。`std-list` 的 `reload` 只 `dropChange`（列表元数据）+ 重载目录/列表，正文草稿在 `autoLoadContent` 未开启时保留。
- RDS meta `saveChange` 草稿保留只承诺到 `sqlx.exec` **reject**（调用未开 `strict: true`）：底层 legacy resolved 的非 2xx 错误不在 RDS meta 层拦截，底层默认与 strict 差异链接 [useSqlx](../40.features/use-sqlx.md)，本页不复制矩阵。
- 保存前可生成三方差异（原始 remote、本地 local、最新 server）；冲突解决不是简单覆盖。元数据与内容分别计算改动，`changed` 的来源随 store 组合方式而异。
- 保存失败矩阵不在概念篇复制第二份：RDS 列表保存失败见 [RDS stores](../50.stores/rds.md#savechange-失败与草稿语义)，认证组合保存失败见 [会话与认证](../50.stores/session-auth.md#savechange-失败与草稿语义)。
- `GlobalStatusApi` 是可选的应用级状态接口，不是每个 store 都必须使用。

## 主要代码入口

- `useStdListStore` / `useRdsListStore`：带本地草稿的列表查询、选择和编辑。
- `useRdsSimpleStore`：无本地草稿/保存链的远端只读列表对照入口（见 [RDS stores](../50.stores/rds.md#userdssimplestore)）。
- `useStdMetaStore` / `useRdsMetaStore`：单记录元数据（前者可组合内容，后者仅 SQLX meta）。
- `useLocalListEdit` / `useLocalMetaEdit`：本地草稿和差异（见 [本地编辑与内容](../50.stores/local-edit.md)）。
- `useObjContentStore`：文件内容编辑与保存。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/std/use-std-list.store.ts` —— 标准对象列表。
  - `src/lib/_store/std/use-std-meta.store.ts` —— 标准对象 Meta。
  - `src/lib/_store/rds/use-rds-list.store.ts` —— RDS 列表。
  - `src/lib/_store/rds/use-rds-meta.store.ts` —— RDS Meta。
  - `src/lib/_store/use-obj-content.store.ts` —— 文件正文草稿与保存。
  - `src/lib/_store/edit/` —— 本地编辑与差异逻辑。
- **相关文档**
  - [标准对象列表 store](../50.stores/std-list.md) —— 配置与数据流。
  - [标准对象 Meta store](../50.stores/std-meta.md) —— 单对象 meta 与内容。
  - [RDS store](../50.stores/rds.md) —— SQLX 驱动的数据模型。
  - [本地编辑与内容](../50.stores/local-edit.md) —— 变更生成与草稿边界。

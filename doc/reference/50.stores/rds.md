---
title: RDS stores
keywords: [useRdsListStore, useRdsMetaStore, useRdsSimpleStore, SQLX, RDS]
status: draft
---

# RDS stores

## 职责

RDS stores 以 `useSqlx` 为数据访问层，为关系数据提供列表、单记录和简单数据模型。它们复用本地编辑与差异生成能力，接口风格与标准对象 stores 接近。

## `useRdsListStore`

关键配置：

- **`daoName`**：SQLX DAO 名称。
- **`query`（必填）**：默认查询或其工厂。
- **`sqlQuery`（必填）**：列表查询 SQL 模板名或函数。
- **`sqlCount`**：计数 SQL 模板名或函数。
- **`fixedMatch` / `defaultFilter` / `filterReady` / `patchQuery`**：查询组合与就绪判断。
- **`queryPrefix` / `countPrefix`**：按字段或函数为查询和计数添加字段前缀。
- **`makeChange`**：把本地列表差异转换为 SQLX 执行动作。
- **`newItem` / `newItemVars`**：新建记录模板和命令变量。
- **`keepQuery` / `keepSelect` / `refreshWhenSave` / `patchRemote`**：本地保持、刷新和远端记录加工。

主要状态与动作包括 `listData`、`CurrentItem`、`Pager/Filter/Sorter`、`changed`、`queryRemoteList`、`countRemote`、`createNewItem`、`makeChanges`、`saveChange`、`makeConflict`、`reload/refresh` 以及完整的选择和本地编辑方法。

`ActionBarVars` 包含 `loading`、`saving`、`deleting`、`changed`、`empty`、`hasCurrent`、`hasChecked` 和 `currentItem`，与标准对象列表 store 保持一致。

`queryRemoteList` 查询失败时调用 `console.error` 并继续抛出原错误；`reload`、`refresh` 和 `apply*` 的调用方同样需要处理异常。`countRemoteList` 无论成功还是失败，均通过 `finally` 清除 `ActionStatus`，计数失败仍向调用方抛出异常。

### `saveChange` 失败与草稿语义

组级 `useRdsListStore.saveChange` 的公开默认 Promise 按路径保持既有模式（并非所有失败都 resolved，也不改成全 reject）。修复的是：失败路径不再误触发组内 `_local.reset()` / `refreshWhenSave` 重置草稿，且所有 `AlertError` 弹窗 Promise 均被安全接住（无游离 rejection）。

组级矩阵：

| 组 `saveChange` 失败/结果情形 | 组默认 `saveChange()` Promise（与 HEAD 逐路径一致） | 组 `saveChange({ strict: true })` | 组内草稿 / `refreshWhenSave` | `AlertError` |
|---|---|---|---|---|
| 本地校验 `JoinChange.WithError` / 无变更 | resolved `undefined` | 校验失败 reject（`kind: "validation"`）；无变更 resolved `undefined` | 不 reset 草稿、不执行 SQL | 校验失败安全弹 1 次并接住 rejection（0 游离 rejection） |
| HEAD 传输层 resolved 的失败：非 2xx 普通 JSON 对象/数组 | resolved `undefined`（内部 strict 识别为未成功） | reject（错误携带 HTTP `status` 与解析前 `rawBody`） | **不 reset 草稿，不进 `refreshWhenSave` 内部重置**（修复 HEAD 在此误 reset） | 安全补 1 次 `"Save Failed"` 并接住 rejection |
| HEAD 传输层 resolved 的失败：HTTP 401、默认 `bearAbort` abort | resolved `undefined`（401 仍触发 `clearTicket`） | reject（`status: 401` 错误或 abort 错误） | 不 reset 草稿 | 不弹错误窗（同 HEAD） |
| **`sqlx.exec` 本身 reject**：SQL 失败、非 2xx `e.xxx` reject、非 2xx 普通纯文本、网络异常、200 坏 JSON；以及 `refreshWhenSave` 查询失败 | **安全弹窗后仍 `throw e` → reject 原错误 `e`**（与 HEAD 一致） | reject 原错误 `e` | 不 reset 草稿，`finally` 清 `ActionStatus` | 弹窗 rejection 已安全接住，0 游离 rejection |
| 全部成功 | resolved `undefined` | resolved `undefined` | `refreshWhenSave: true` 时刷新成功后 `_local.reset()`（同 HEAD） | 不弹错误窗 |

外部既有调用链与残余边界（诚实说明）：

- 对 `await rds.saveChange(); await rds.refresh({ reset: true })`（如 `wn-hub` 用户视图 action 的写法）：在 SQL reject、`e.*` reject、网络异常等 **HEAD 本就 reject** 的路径下，第一行 reject 会自然中断第二句 `refresh`，保住本地草稿。若用 `try/catch` 包住整链，外层 `catch (e)` 收到的仍是原错误 `e`。
- 但在非 2xx 普通 JSON、401、默认 abort 这类 **HEAD 默认 resolved** 的失败下，组默认 `saveChange()` 仍 resolved `undefined`；外部若在第一句 resolved 后无条件执行第二句 `refresh({ reset: true })`，`refresh` 内的 `dropChange()` 仍会清本地草稿。需要所有失败都不进入后续刷新时，请改用 `saveChange({ strict: true })` 并配合 `try/catch`。
- 底层公开命令/SQLX 层（`wnRunCommand`、`Walnut.exec`、`useSqlx.exec`）默认仍为非 2xx JSON 解析后 resolved 的 legacy 模式；它们新增的 `strict: true` 只影响显式传入 `strict` 的调用，不会被组默认或 `useSqlx.exec` 默认调用默认开启。

示例（矩阵之后的默认与 strict 用法）：

```ts
const store = useRdsListStore({
  daoName: "main",
  query: {
    filter: {},
    sorter: { nm: 1 },
    pager: { pageNumber: 1, pageSize: 50 },
  },
  sqlQuery: "pet.query",
  sqlCount: "pet.count",
  makeChange: {},
});

await store.reload();

// 默认模式：保持 HEAD 逐路径行为；SQL 失败 reject 会自然阻止后续 refresh 清草稿
try {
  await store.saveChange();
  await store.refresh({ reset: true });
} catch (err) {
  // SQL/网络等 HEAD reject 路径会进这里；本地草稿仍在
  console.error("保存未完成", err);
}

// 显式 strict：校验失败、非 2xx JSON、401、abort 与 SQL 失败都会 reject，且不执行后续 refresh
try {
  await store.saveChange({ transLevel: 1, strict: true });
  await store.refresh({ reset: true });
} catch (err) {
  // 所有失败都在这里处理；组内草稿保留
}
```

SQL 模板名需要存在于应用的 Walnut SQLX 环境中，本库不内置这些业务模板。

## `useRdsMetaStore`

面向单条 SQLX 记录，组合远端 `remoteMeta`、本地 `_local` 草稿与 `LocalMetaMakeChangeOptions` 变更生成。适用于单记录详情编辑：它没有文件正文 store（这是与 `useStdMetaStore` 的核心区别），每次 `useRdsMetaStore` 调用都新建独立模型。

配置（`RdsMetaStoreOptions`）：

- **必填**：`filter`（`QueryFilter | (() => QueryFilter)`）与 `sqlFetch: string`（SQLX 查询模板名）。
- **`filterReady` 的真实时机**：`loadRemoteMeta` **先执行** `sqlx.fetch(options.sqlFetch, flt)`，**然后**才判断 `_is_filter_ready(flt)`（空 filter 直接 false；未配 `filterReady` 为 true；否则 `Match.parse(options.filterReady).test(flt)`）。filter 不就绪时已发出查询，只是给调用方返回 `undefined`，`fetchRemoteMeta` 会把它赋给 `remoteMeta`——不宜把 `filterReady` 当作阻止发 SQL 的开关。
- **`makeChange` 类型可选但保存链路实际必需**：实例 `makeChanges()` 无参读取 `options.makeChange`，未配置时直接返回 `{ changes: [] }`，导致 `saveChange` 静默 resolved 返回、不执行 SQL。
- **`refreshWhenSave`（已接线，默认未开启）** 与 **`patchRemote`（已接线，单参数 `remote: SqlResult`）**：`patchRemote` 在 `loadRemoteMeta` 中当 `re` 非空时被调用并替换返回结果。`refreshWhenSave` 为真时，`saveChange` 在 `sqlx.exec` resolve 后才 `fetchRemoteMeta()` 并 `resetLocalChange()`。
- 其余本地草稿参数继承 `LocalMetaEditSetup`（`isNew`、`getId`、`patchMetaUpdate`）；可选 `daoName`。

状态与动作（以 `src/lib/_store/rds/use-rds-meta.store.ts` 返回对象为准）：

- **数据与状态**：`_local`、`status`（`_action_status` ref）、`remoteMeta`（注意字段名是 `remoteMeta`，不是 `remoteList`）、`MetaId`、`MetaData`、`changed`（只来自 meta 本地草稿 `_local.isChanged()`）、`isNew`、`hasRemoteMeta`、`ActionStatus`、`ActionBarVars`、`LoadStatus`、`isChanged`。
- **本地方法**：`clearRemoteMeta`、`setRemoteMeta`、`updateRemoteMeta`、`reset`、`dropChange`、`setActionStatus`、`updateMeta`、`setMeta`。`dropChange()` 与 `resetLocalChange()` 内部均只执行 `_local.reset()`；`reset()` = `clearRemoteMeta()` + `dropChange()`。
- **差异与冲突**：`makeChanges`（只生成，不执行 SQL）、`joinChanges(changes)`（若 `makeChanges` 的 `errors` 非空则不 push 并直接返回该错误数组，否则追加 `changes`）、`getDiffMeta`、`makeConflict` / `createConflictBy` / `applyConflicts`（只针对 meta 三方差异）。
- **远程方法**：`loadRemoteMeta`（只查询并返回，内部 `try/finally` 清 `_action_status` 的 `loading`）、`fetchRemoteMeta`（把 `loadRemoteMeta()` 结果赋给 `remoteMeta`）、`reload`（`resetLocalChange()` + `fetchRemoteMeta()`）、`saveChange`。**顶层没有 `refresh` 方法**（`refresh` 命名见 std-meta/std-list 或 `useRdsSimpleStore`），列表/单条重拉请用 `fetchRemoteMeta` 或 `reload`。

保存与草稿边界：

- `joinSqlChanges(changes, mcre)` 结果为 `WithError` 或 `changes.length == 0` 时 resolved 返回，不执行 SQL、不动草稿。
- 否则执行 `await sqlx.exec(changes)`：**这里未传 `{ strict: true }`**。草稿保留只在 `sqlx.exec` **reject** 时得到保证（reject 原样抛出，后续刷新/清草稿分支不执行）；若底层 `sqlx.exec` 按 legacy 对某类非 2xx 响应 resolved（未开 strict），本层识别不到失败并会继续走“成功后”分支（`refreshWhenSave: true` 时仍会重拉并清草稿）。底层默认与 strict 差异见 [useSqlx](../40.features/use-sqlx.md)，本页不复制矩阵（与可编辑 RDS 列表的区别仅可对照上方 [保存失败矩阵](#savechange-失败与草稿语义)）。
- `saveChange` 自身不设 `_action_status`；`loading` 只出现在 `loadRemoteMeta` 的 `try/finally` 中并在结束时复位。

示例：

```ts
import { useRdsMetaStore, type RdsMetaStoreOptions } from "@site0/ti-walnut";

  const rmOpt: RdsMetaStoreOptions = {
    filter: { id: "p1" },
    sqlFetch: "pet.get",
    makeChange: { updateSql: "pet.update" },
  };
  const rm = useRdsMetaStore(rmOpt);
  await rm.fetchRemoteMeta();
  rm.updateMeta({ title: "x" });
  await rm.saveChange();
```

## `useRdsSimpleStore`

定位：**远端只读列表查询 + 选择/当前项 + 分页计数模型**。它没有本地列表草稿 ref，没有顶层 `changed` 草稿状态，也没有 `updateItem`/`append*`/`remove*`、`makeChanges`/`saveChange` 或冲突 API——不要当可编辑列表用；需要本地编辑保存时请改用上方 `useRdsListStore`。

配置类型为 `RdsStoreDefination`（保留源码 `Defination` 拼写，类型可从包根导入）：

- **必填**：`query`（`SqlQuery | (() => SqlQuery)`）、`sqlQuery: string`、`sqlCount: string`（注意这两个在类型上只声明 `string`，不像 list store 还支持函数）。
- **可选**：`daoName`、`keepQuery`、`keepSelect`、`fixedMatch`、`defaultFilter`、`queryPrefix`、`countPrefix`、`getId`、`globalStatus`。
- `query` 创建后处理为 `reactive` 查询对象（基础分页默认 `pageNumber: 1, pageSize: 50` 并叠加 `keepQuery` 持久化）；`listData` 是直接映射 `_remote` 的计算属性（初值 `[]`）。工厂不会在创建时自动查询，需要手动调用 `queryRemoteList`/`refresh` 或绑定到控件动作。

返回面精确分组：

- **底层/保持状态**：`_keep_query`、`_keep_select`、`_remote`、`currentId`、`checkedIds`、`query`。
- **计算属性**：`listData`、`ActionStatus`、`ActionBarVars`、`LoadStatus`、`hasCurrent`、`hasChecked`、`isEmpty`、`CurrentItem`。
- **查找 getters**：`getItemId`、`getItemIndex`、`getItemById`、`getItemByIndex`、`getItemByMatch`、`getItemBy`、`getCurrentItem`、`getCheckedItems`、`findItemsById`、`findItemsByMatch`、`findItemsBy`、`getFilterField`。
- **选择与本地保持动作**：`updateSelection`、`cancelSelection`、`saveLocalQuery`、`resetLocalQuery`、`saveLocalSelect`、`resetLocalSelect`、`onSelect`、`selectItem`。
- **远端动作**：`queryRemoteList`、`countRemoteList`、`countRemote`、`refresh`（`refresh()` 内部 `Promise.all([queryRemoteList(), countRemoteList()])`）。

异常与实例边界：`queryRemoteList` 与 `countRemoteList` 都把 `_action_status` 设为 `"loading"` 后执行查询，**没有 `try/finally`**——SQLX reject 时异常原样抛给调用方，`_action_status` 会停在 `"loading"`。`defineRdsSimpleStore` 与 `useRdsSimpleStore` 都从包根导出，二者每次调用均新建独立的 `_remote`、`query` 与选择状态，**不是共享单例**。

示例（`listData.value` 只读渲染；需要编辑保存时改选 `useRdsListStore`）：

```ts
import { useRdsSimpleStore, defineRdsSimpleStore, type RdsStoreDefination } from "@site0/ti-walnut";

  const rOpt: RdsStoreDefination = {
    query: { filter: {}, sorter: { nm: 1 }, pager: { pageNumber: 1, pageSize: 20 } },
    sqlQuery: "pet.query",
    sqlCount: "pet.count",
  };
  const rs = useRdsSimpleStore(rOpt);
  const rs2 = defineRdsSimpleStore(rOpt);
  await rs.queryRemoteList();
  const rows = rs.listData.value;
```


## 注意事项

- 列表工厂每次创建独立模型，没有启用已注释的全局单例缓存。
- 删除变更可排在更新前，以降低主键冲突风险；具体由本地列表 `makeChanges` 生成。
- `saveChange` 的失败 Promise 与草稿语义见上节矩阵（SQL 执行异常默认仍抛出原错误；`refreshWhenSave` 仅在保存成功后执行）；`useSqlx.exec` 本身的默认与 strict 差异见 [useSqlx](../40.features/use-sqlx.md)。
- `queryPrefix` 解决联合查询字段前缀问题，不会修改业务原始数据。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/rds/use-rds-list.store.ts` —— 完整列表模型。
  - `src/lib/_store/rds/use-rds-meta.store.ts` —— 单记录模型。
  - `src/lib/_store/rds/use-rds-simple.store.ts` —— 精简模型。
  - `src/lib/_features/use-sqlx.ts` —— SQLX 数据访问。
- **相关文档**
  - [useSqlx](../40.features/use-sqlx.md) —— 查询与执行接口。
  - [本地编辑与内容](local-edit.md) —— SQL 变更的来源。

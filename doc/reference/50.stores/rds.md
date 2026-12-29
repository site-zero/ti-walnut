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

面向单条 RDS 记录，组合远端 meta、本地 meta 和 SQLX 变更生成。适用于详情编辑，与 `useStdMetaStore` 的对象内容能力不同。

## `useRdsSimpleStore`

提供较精简的 RDS 数据模型；`defineRdsSimpleStore` 是直接工厂，`useRdsSimpleStore` 是公开调用入口。选择它前应阅读源码确认当前返回字段是否满足场景，不要用完整列表 store 的 API 想象它。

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

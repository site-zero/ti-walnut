---
title: WnRdsBrowser RDS 数据浏览与编辑视图
keywords: [WnRdsBrowser, RDS 数据浏览与编辑视图, RDS, dataStore, create:item, VIEW]
status: draft
---

# `WnRdsBrowser` RDS 数据浏览与编辑视图

## 介绍

`WnRdsBrowser` 用一句话概括：基于单个 RDS 列表 store，用统一布局组合动作条、过滤器、分页器、数据表格与当前行详情表单，提供「自动/手动查询 → 本地编辑与本地删除 → 显式保存或放弃」的数据浏览编辑视图。它注册 `TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/rds/rds-browser/`。

本篇已核对最小 `dataStore/table/form` 配置、关键默认值、本地草稿与远端 SQL 的分工、`create:item` 真实触发条件以及 `onSetup`/`defineExpose` 入口；完整字段列配置与 GUI 定制回调组合尚未全量验收，保持 `draft`。

## 例子

### 最小 JSON 配置

`dataStore` 必填；其中 `query`（`SqlQuery` 或工厂函数）与 `sqlQuery` 必填，`SqlQuery.filter` 在 TS 类型上必填（`{}` 合法，运行时默认 `filter: {}`、分页 `pageNumber: 1, pageSize: 50`）。`table` 一旦传入，其 `Omit<TableProps, "data">` 类型里 **`columns` 仍是必填项**（最小用对象列 `{ name, title }`，避免字符串列引用去查未注册的列注册表）。`form` 可选：

```json
{
  "dataStore": {
    "query": { "filter": {}, "pager": { "pageNumber": 1, "pageSize": 20 } },
    "sqlQuery": "list_user"
  },
  "table": {
    "columns": [
      { "name": "id", "title": "ID" },
      { "name": "name", "title": "名称" }
    ]
  },
  "form": {
    "fields": [{ "name": "name", "title": "名称" }]
  }
}
```

`sqlQuery` 字符串原样进入 SQLX 命令的 `@query <字符串> -p` 部分（`getSqlStr` 对字符串原样返回，函数形式则以合并后的查询参数对象调用返回字符串）；它是 SQLX 预置/语句名称还是内联 SQL 写法取决于后端 SQLX 约定，前端命令格式见 [useSqlx](../../../40.features/use-sqlx.md) 专页。`sqlCount` 可省略：省略时只查数据行、不发 count 查询（分页器 `count` 暂用当前列表长度）。

### Vue 最小可运行例子

组件内置动作条自带 `SAVE`、`DROP CHANGES`、`DELETE`、`REFRESH`（`createNewItem` 为真时再插入 `NEW`），按钮点击经 action bar `fire` 事件进入 `onActionFire`，因此最小模板无需手写按钮即可走通本地编辑→保存链路：

```xml
<script setup lang="ts">
  import { WnRdsBrowser } from "@site0/ti-walnut";
  import type { RdsBrowserProps } from "@site0/ti-walnut";

  const dataStore: RdsBrowserProps["dataStore"] = {
    query: { filter: {}, pager: { pageNumber: 1, pageSize: 20 } },
    sqlQuery: "list_user",
  };
  const table: RdsBrowserProps["table"] = {
    columns: [
      { name: "id", title: "ID" },
      { name: "name", title: "名称" },
    ],
  };
  const form: RdsBrowserProps["form"] = {
    fields: [{ name: "name", title: "名称" }],
  };
</script>

<template>
  <WnRdsBrowser :data-store="dataStore" :table="table" :form="form" />
</template>
```

## 控件参数

### 数据

- **`dataStore`（`RdsListStoreOptions`）**：**必填**，传给内部 `useRdsListStore` 建列表 store（`src/lib/_store/rds/use-rds-list.store.ts:80-121`）：
  - `query: SqlQuery | (() => SqlQuery)` 必填；`sqlQuery: string | ((q: Vars) => string)` 必填。运行时初始查询由 `{ filter: {}, sorter: {}, pager: { pageNumber: 1, pageSize: 50 } }` 浅合并 `query` 得到（`__create_data_query`），若 `query` 带 `pager`，SQLX 层按 `pagerToLimit` 换算 `limit`/`skip`（本例 `pageSize: 20` 对应 `limit: 20, skip: 0`）。
  - `sqlCount` 可选：不传时 `countRemoteList()` 直接返回不发 count 请求；传入时每次 `reload` 会并发执行 count 并更新 `pager.totalCount/pageCount`。
  - `dataStore.getId`（`LocalListEditSetup.getId`）是 store 本地编辑使用的行 ID 口径，与组件 Props 的 `getItemId`（只用于新建项选中，见下）不是同一个字段。
  - store 选项合并顺序为 `{ keepQuery: getKeepName(props, "Query"), keepSelect: getKeepName(props, "Selection"), ...props.dataStore, globalStatus: _gb_sta }`：因此 `dataStore.keepQuery`/`keepSelect` 显式传入会覆盖组件按 `keepName` 算出的默认保持配置，而 `globalStatus` 固定被组件全局状态实例覆盖。
- **`table`（`Omit<TableProps, "data">`，可选）**：默认并入 `{ className: "cover-parent", multi: true, emptyRoadblock, currentId, checkedIds, keepColumns }`，再 `_.assign(defaults, props.table, { data: store.listData.value })`——`props.table` 可覆盖前面默认项，但 `data` 最后强制绑定 store 的 `listData`。
- **`form`（`Omit<FormProps, "data">`，可选）**：默认含 `maxFieldNameWidth: 100`、`defaultComType: "TiInput"`、`layoutHint`（6 档宽度数组）与空态 `emptyRoadblock`，同样最后强制 `data: store.getCurrentItem()`。表单 `change` 事件把数据交给 `onCurrentMetaChange` → `store.updateCurrent(payload)` 写入本地草稿（需已有当前选中行）。
- **`filter`（`ComboFilterProps`，可选）**：过滤器配置，默认补 `layout: "oneline"`、`keepMajor` 与当前 `query` 的 `filter`/`sorter` 值；过滤 change/reset/翻页事件会更新查询并重置页码（见「行为」）。

### 行为

- **关键默认值（`WnRdsBrowser.vue:13-22` `withDefaults`）**：
  - `layoutQuickColumns: "50% 1fr"`、`layoutQuickRows: "auto auto 1fr auto"`；
  - `defaultKeepMode: "local"`、`autoReload: true`；
  - `messages: { warn_refresh: "i18n:warn-refresh", warn_drop_change: "i18n:warn-drop-change" }`（工厂函数每次返回新对象）。**注意 `messages` 浅替换**：调用方传部分对象不会深合并默认项；若只传 `{ warn_refresh: "..." }` 省略 `warn_drop_change`，后者为 `undefined`，放弃修改将不弹确认直接执行。
- **初始加载 `autoReload`**：源码 `watch(() => [_store_at.value, props.autoReload], ..., { immediate: true })` 在 `_store_at > 0`（内部 `_store` 首次求值时写入 `Date.now()`）且 `autoReload` 为真时直接调用 `_store.value.reload()`。客户端挂载实测默认恰好触发 **1 次** `reload`，显式 `autoReload: false` 触发 **0 次**（测试 C11）。`reload()` 在 store 内部**先 `dropChange()` 丢弃本地草稿**，再并行 `queryRemoteList()` 与 `countRemoteList()`（`use-rds-list.store.ts:1168-1171`）；初始 `autoReload` 直接调 store.reload，绕过组件的 `canRefreshSafely` 警告判断（正常首屏尚无本地改动）。
- **手动刷新与过滤/翻页保护**：`refresh()`（手动 `reload` 动作及过滤器 `search` 事件）和过滤 change/reset、分页器页码/页大小变化都会先过 `canRefreshSafely()`：当 `messages.warn_refresh` 为真且 `store.changed.value` 为真时，调 `Alert(msg, { type: "warn" })` 并返回 `false` 阻止后续查询/改页；通过保护后更新查询/页码并调 `store.reload()`（过滤器变化同时 `setPager({ pageNumber: 1 })` 或指定页码）。`onFilterReset` 用 `dataStore.query` 初始 `filter`（函数形式则调用 `query()` 取其 `filter`）恢复过滤条件。
- **本地修改、删除与保存分工**（内置动作名分发，`use-rds-browser.ts:256-341`）：
  - `save`：调 `store.saveChange({ transLevel: 1 })`（**未 `await`**，`onActionFire` 不等保存 SQL 完成就 resolve），由 store 合并本地 diff 并交 SQLX `exec` 执行变更 SQL；SQLX 错误矩阵见 [useSqlx](../../../40.features/use-sqlx.md)。
  - `reset`（界面 DROP CHANGES 按钮）：`messages.warn_drop_change` 非空时调 `Confirm(msg, { type: "warn" }).then(yes => { if (yes) store.dropChange() })`（确认 Promise 未 await，`onActionFire` 立即完成）；`warn_drop_change` 为空时同步直接 `store.dropChange()` 放弃本地草稿。
  - `remove`（界面 DELETE 按钮）：调 `store.removeChecked()`，**只从本地列表移除勾选行**并调整当前选择/勾选状态，不发远端 SQL；实际删除 SQL 等后续 `save` 才执行。
  - 行选择（表格 `select`）转发 `store.onSelect(payload)`；表格只把 `data` 绑到 store 本地视图。
- **新建与 `handleAction`**（`use-rds-browser.ts:167-175,260-313`）：
  - `handleAction?: (Data, name, payload) => Promise<RdsBrowserActionHandleMark | void | undefined>`：任何内置动作前先 `await handleAction(store, name, payload)`，返回值 `null/undefined` 归一为 `"unhandled"`；**只有精确返回字符串 `"handled"` 才跳过内置默认动作**。类型注释写的 `true` 不会触发拦截（测试 C12 实测 `true` 仍执行删除、字符串 `"handled"` 才拦截）。未识别的自定义动作名若未被 handled，会 `console.warn("Unhandled action:", name, payload)`。
  - `createNewItem` 默认 `null`/`undefined`（falsy）：内置动作条不显示 NEW 按钮，`create` 分支不做任何操作。`createNewItem` 为真时动作条插入 `NEW`（`action: 'create'`），执行新建前先准备 `ctx: RdsCreateNewItemContext = { store }`；若 `genNewId` 非空字符串，先拼出命令文本（固定前缀 `val @gen` 加空格，再接单引号包裹的 ID 规则），调用精确 1 参 `Walnut.exec` 并 `await` 结果放进 `ctx.newId`。
  - 随后分支存在**类型与实现不一致的 legacy 现状**（测试 C13 逐项锁定，详见「事件」）：字符串走 emit、`true` 不落任何分支、普通对象模板或函数分支在本地新增并选中。对象模板分支用 `Util.explainObj(ctx, createNewItem)` 展开，实际传入的模板上下文是 `ctx`（`{ store, newId? }`），不是类型注释写的 `{id,size,pager}`。函数分支支持同步或 `async` 返回 `Vars | undefined`；返回 truthy `it` 才 `store.addLocalItem(it)`，并在按 `props.getItemId`（函数 / 字符串键名 / 默认 `it.id ?? it.value`）取到的 ID 非 nil 时调 `store.updateSelection(id)` 选中新行（`updateSelection` Promise 未 await），且**不发 `create:item`**。
- **本地状态持久化 `keepName` / `defaultKeepMode` / `keepModes`**（`getKeepName`，`use-rds-browser.ts:29-46`）：
  - 只有 `keepName` 非空时才生成保持配置，键名为 `WnRdsBrowser-<keepName>-<Target>`，五个 `Target` 为 `Query`、`Selection`、`Filter-Major`、`Table-Columns`、`GUI-Layout-Sizes`（分别用于查询过滤/分页、选择态、过滤器主条件、表格列、布局尺寸保持）。
  - 每个键的模式取 `keepModes[target] ?? defaultKeepMode`（默认 `"local"`），设为 `"no-keep"` 或 falsy 时该键返回 `undefined` 不持久化。`defaultKeepMode: "local"` 写入 `localStorage`（`session` 模式写 `sessionStorage`）；未设 `keepName` 时组件层 `getKeepName` 全返回 `undefined`（但仍可通过 `dataStore.keepQuery`/`keepSelect` 显式给 store 查询/选择保持）。
- **副作用归属汇总**：远端副作用来自初始化 `autoReload` 查询、刷新/过滤/翻页触发的重查（以及可选 `sqlCount`）、`genNewId` 的 `val @gen` 命令、`save` 才执行的 SQLX 变更命令；本地删除/编辑本身不发 SQL。本地副作用为 `useKeep` 的 local/session 存储读写与全局 `Alert`/`Confirm` 提示弹窗。

### 外观

- 根节点是 `<TiLayoutGrid v-bind="GUILayout" :schema="GUIScheme" class="wn-rds-browser">`，默认 CSS 网格列 `50% 1fr`、行 `auto auto 1fr auto`，布局区固定为 `actions`、`filter`、`list`（表格）、`pager`（默认 `mode: "jumper"`）、`detail`（当前行表单，带列方向侧栏标题）五块。
- `RdsBrowserProps` 未继承 `CommonProps`；`className`/`style` 不是组件声明 Prop。原生 `class`/`style`/`on...` attrs 按默认 fallthrough 传到根 `TiLayoutGrid`。

### 回调

- **`onSetup`（`(api: ComputedRef<RdsBrowserApi>) => void`，可选）**：在组件 `setup()` 内**同步调用一次**，实参为内部 `ComputedRef<RdsBrowserApi>`（类型与源码完全一致）。若想确保内部 store 在 watch 注册前提前实例化，可在 `onSetup` 内读取 `api.value.store`。
- **`handleAction`、`getItemId`、`guiLayout`、`guiSchema`、`guiActionBar`** 均为函数型定制入口（后三个 GUI 定制函数接收默认配置和当前 `RdsBrowserApi` 后返回替换配置；本篇只核最小契约，其组合顺序可对照 `WnRdsBrowser.vue:48-62` 与 `rds-browser-actions.ts:77-80`）。
- **`defineExpose` / 模板 ref**：组件 `defineExpose({ api: _api })`（`WnRdsBrowser.vue:80-82`）。在 Vue 模板 ref 的暴露代理上 `.api` 会自动解包 `ComputedRef`，得到 `RdsBrowserApi`（与类型 `RdsBrowserExposeApi = { api: RdsBrowserApi }` 一致；自定义渲染器实测 `vm.api` 非 ref）。`RdsBrowserApi` 包含 `store`（`RdsListStoreApi`）、9 个计算属性/配置（`TableEmptyRoadblock`、`StatusVars`、`TableCurrentId`、`TableCheckedIds`、`DefaultFilterQuery`、`DataFilterConfig`、`DataPagerConfig`、`DataTableConfig`、`DataFormConfig`）和 8 个动作/事件方法（`refresh`、`onTableRowSelect`、`onFilterChange`、`onFilterReset`、`onPageNumberChange`、`onPageSizeChange`、`onCurrentMetaChange`、`onActionFire`），共 18 个键（测试 C11 断言）。

### 嵌套

组件模板本身不提供具名/默认插槽；页面子区组合由内部固定 `LayoutSchema` 与可选 `guiSchema` / `guiLayout` 函数调整。

### 事件

- **唯一真实发出的公开事件是 `create:item`**（Emitter 类型签名 `(event: "create:item", ctx: RdsCreateNewItemContext) => void`，载荷为 `{ store: RdsListStoreApi; newId?: string }`，`newId` 仅在配置了 `genNewId` 时出现）。它只在 `onActionFire` 的 `create` 分支里、且 `props.createNewItem` 为 truthy 并满足 `_.isString(props.createNewItem)` 时发出 **1 次**，发完立即 `return`（组件不替宿主把新项加入本地列表，也不发 SQL；宿主拿到 `ctx.store` 自行 `addLocalItem`/`createNewItem` 并后续保存）：
  - **字符串 `createNewItem`（TS 联合类型之外）**：`_.isString` 为真 → 发 1 次 `create:item`。但 `RdsBrowserProps.createNewItem` 声明类型是 `null | Vars | true | function` 并未包含 `string`，按类型写代码无法直接传字符串（文档只如实记录现状，不擅自改窄或改动类型）。宿主若确需事件通知，可在自己的封装层用类型断言或 `handleAction` 拦截 `create` 实现显式协议。
  - **`createNewItem: true`（TS 类型内且注释声称会发事件）**：当前源码先判 `_.isString(props.createNewItem)`，对 `true` 为 `false`，随后 `_.isPlainObject(true)`、`_.isFunction(true)` 也都为 `false`，算出的 `it` 保持 `undefined` → **实测既不发出 `create:item`，也不调用 `addLocalItem`**（只会在 `genNewId` 非空时白白执行一次生成 ID 命令）。新接入代码不要依赖 `createNewItem: true` 触发 `create:item`；需要本地模板新建时改用普通对象模板或函数分支。
  - **对象模板 / 函数 `createNewItem`**：成功产出非空 `it` 时只本地 `addLocalItem`（及可选 `updateSelection`），**不发 `create:item`**。
- **不要监听 `store-ready`**：源码 `WnRdsBrowser.vue:36-38` 中 `emit('store-ready', api.value)` 整段已被注释，运行时从不发出 `store-ready`（旧静态字符串扫描快照把注释字面量计入过 `emitNamesByVue`，不可据此前端绑定 `@store-ready`）。除 `create:item` 外组件没有其他 `emit`。

## 总结

最小接入抓住三点：`dataStore` 必带含 `filter` 的 `query` 和 `sqlQuery`（若传 `table` 必带 `columns`），默认 `autoReload` 会立即拉一次远端并先清本地草稿；表格内改字段和点 DELETE 只改本地草稿，点 SAVE 才真正执行 SQLX 保存。事件上只有 `create:item` 一个真实 emit，且其触发条件与 `createNewItem: true` 的类型注释存在 legacy 偏差，使用前按上面矩阵选择配置。

## 延伸阅读

- **源码入口**
  - `src/lib/view/rds/rds-browser/rds-browser-index.ts` —— 注册名、`VIEW` race 与 `install`。
  - `src/lib/view/rds/rds-browser/rds-browser-types.ts` —— `RdsBrowserProps`、`RdsCreateNewItemContext` 与暴露类型。
  - `src/lib/view/rds/rds-browser/WnRdsBrowser.vue` —— `withDefaults` 默认值、store 合并参数、`onSetup`、`autoReload` watch 与 `defineExpose`。
  - `src/lib/view/rds/rds-browser/use-rds-browser.ts` —— 保持键生成、刷新保护、过滤/分页与动作分发、真实 `create` 分支。
  - `src/lib/view/rds/rds-browser/rds-browser-actions.ts` 与 `src/lib/view/rds/rds-browser/rds-browser-schema.ts` —— 内置按钮项、可用态条件与 `TiActionBar`/`TiTable`/`TiForm` 事件绑定。
  - `src/lib/_store/rds/use-rds-list.store.ts` —— `RdsListStoreOptions` 必填项、`reload`（先 `dropChange`）、`removeChecked` 本地移除与 `saveChange` SQLX 执行。
- **相关文档**
  - [useSqlx](../../../40.features/use-sqlx.md) —— sqlQuery/sqlCount 进入的 SQLX 查询与变更执行接口及 legacy/strict 规则。
  - [RDS stores](../../../50.stores/rds.md) —— 底层 RdsListStore 配置、草稿与查询状态模型。
  - [数据 store 模型](../../../10.concepts/05-data-stores.md) —— 远端快照与本地草稿的一般关系。
  - [组件总目录](../../README.md) —— 返回默认组件目录。

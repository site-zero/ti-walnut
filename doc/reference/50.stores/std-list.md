---
title: 标准对象列表 store
keywords: [useStdListStore, StdListStoreOptions, 对象列表, 查询, 选择, 冲突]
status: done
---

# 标准对象列表 store

## 职责

`useStdListStore` 为 Walnut 对象列表提供完整数据模型：主目录、查询、分页、选择、本地编辑、内容、保存、冲突处理和界面动作状态。

```ts
import { useStdListStore } from "@site0/ti-walnut";

const store = useStdListStore({
  homePath: "~/documents",
  autoCreateHome: true,
  query: {
    filter: { race: "FILE" },
    sorter: { nm: 1 },
    pager: { pageNumber: 1, pageSize: 50 },
  },
});

await store.init();
```

每次调用都通过 `defineStdListStore` 创建新模型，没有启用源码中已注释的全局单例缓存。

## 配置

### 数据位置

- **`homePath`（必填）**：主目录路径、`WnObj` 或返回二者的函数。
- **`indexPath`**：索引对象存储位置，缺省与 `homePath` 相同。
- **`dataPath`**：专用数据附件目录。
- **`autoCreateHome`**：主目录不存在时自动创建。

### 查询与选择

- **`query`**：默认 `SqlQuery` 或其工厂；基础分页默认第一页、每页 50 条。
- **`fixedMatch`**：固定过滤条件或其工厂。
- **`filterReady`**：TiJS Match，判断整个查询是否可执行。
- **`patchQuery`**：发送前修改查询。
- **`keepQuery` / `keepSelect`**：本地保存查询与选择的 TiJS `KeepInfo`。

### 编辑与加载

- **`refreshWhenSave`**：**在 std-list 中已接线**（默认未开启）：`saveMeta` 末尾若原始工厂入参 `options.refreshWhenSave` 为真，会额外调用一次 `queryRemoteList()` 重拉远端列表；该查询本身也不调用 `_local.reset()`。
- **`patchRemote`**：**在 std-list 中已接线**：远端记录进入模型前逐项调用回调（接收查询结果中的原始对象、不额外克隆，以及其下标）；回调返回 falsy 的项会被过滤剔除（源码 `if (li2) list2.push(li2)`），列表接收过滤后的数组。
- **`autoLoadContent`（默认 `false`）**：选中文件或刷新后的内容自动加载开关。
- **`autoLoadAncestors`（默认 `true`）**：监听主目录对象变化，自动加载祖先列表，包括主目录自身。
- **`ancestorUntil`（默认 `"~"`）**：祖先查询截止路径。显式配置时先使用当前 session 的环境变量展开，与 `HomeObj.ph` 比较（忽略两边所有尾部 `/`）；相同时无需请求，`Ancestors` 直接使用 `[HomeObj]`，强制重载时也一样。
- **`globalStatus`**：可选应用级状态接口。
- 其余本地编辑配置继承 `LocalListEditSetup`。

## 状态与动作

### 主要状态

- **数据**：`listData`、`remoteList`、`CurrentItem`、`CurrentContent`。
- **目录**：`HomeObj` 是主目录对象；`Ancestors` 是祖先列表计算属性，包括 `HomeObj`。
- **`AncestorsPath`**：按 `Ancestors` 顺序，以 `/` 拼接各对象的 `nm`（例如 `root/documents`），不额外添加前导或末尾斜杠；祖先列表为空时返回空字符串。
- **查询**：`Pager`、`Filter`、`Sorter`。
- **选择**：`CurrentObjId`、`hasCurrent`、`hasChecked`。
- **过程**：`ActionStatus`、`LoadStatus`、`ActionBarVars`、`changed` 与空态计算属性。`changed` = 列表元数据草稿 `_local.isChanged()` **或** 正文内容草稿 `_content.changed.value`。
- **`ActionBarVars`**：包含 `loading`、`saving`、`deleting`、`changed`、`empty`、`hasCurrent`、`hasChecked` 和 `currentItem`，与 RDS 列表 store 保持一致。

### 查询与目录

- **`init` / `reload` / `refresh` / `queryRemoteList`**：初始化、重载、刷新和远程查询。
- **`openDir`**：切换目录上下文。
- **`reloadAncestors(force: boolean = false)`**：显式截止路径与主目录路径匹配时直接使用 `[HomeObj]`；否则通过 `useWnObj().getAncestors` 加载主目录的祖先。按主目录 ID 记录加载来源，跳过已加载对象并复用同一对象的进行中请求；传入 `true` 跳过缓存。失败向调用方抛出，可再次重试；切换主目录、强制重载或命中路径短路后，旧请求不会覆盖新结果。关闭自动加载后仍可手动调用。
- **`applyFilter` / `applySorter` / `applyPager`**：应用查询条件。
- **`setFilter`**：移除顶层的 `null` / `undefined` 条件后克隆并保存，保留 `false`、`0` 和空字符串。
- **`resetLocalQuery`**：清除持久化查询，并立即根据默认配置重建当前查询。

### 编辑与保存

- **`updateCurrent` / `updateItem(s)` / `remove*` / `append*` / `prepend*`**：维护本地列表。
- **`saveMeta`**：只保存列表元数据修改：`diffs` 非空时逐条 update（成功后替换对应 `_remote` 槽位）、create（已存在则更新本地项，否则前插到本地草稿列表 `_local_list`，**不是**只写 `_remote`）或 `removeById`（只删远端，不删 `_remote` 槽位）；**不调用 `_local.reset()`**。最后仅当原始工厂入参 `options.refreshWhenSave` 为真时调用 `queryRemoteList()`（它只更新 `_remote` 和分页，也不 reset `_local`）。因此 `refreshWhenSave` 未开时，被删项仍留在 `_remote`、新建项在 `_local_list` 而不在 `_remote`，`saveMeta` 后 `changed` 不保证立即变 false。
- **`setCurrentContent` / `saveCurrentContent`**：设置或保存当前文件正文（`saveCurrentContent` 内部调 `_content.saveChange({ force })`，正文保存成功后清正文草稿并更新正文远端快照）。
- **`saveChange(options)`**：当 `!changed && !force` 时直接返回；否则依次 `await saveMeta()`、`await saveCurrentContent({ force })`——它同时涉及元数据与内容，正文草稿只按正文保存结果清理，列表元数据草稿是否清空仍取决于手动 `dropChange` 或刷新/重载，不作统一承诺。
- **`dropChange` 与冲突只作用于列表元数据草稿**：`dropChange()` 只执行 `_local.reset()`，**不调用** `_content.dropLocalChange()` 或 `_content.reset()`。`reload()` = `dropChange()` + `reloadHome()` + `queryRemoteList()`，同样不清正文草稿。`makeConflict` / `makeDifferents` 只基于 `localList`、`remoteList` 生成列表元数据差异/三方冲突，完全不涉及 `_content`。
- **刷新对正文草稿的条件影响**：`refresh(options)` 仅当 `options.reset` 为真时先 `dropChange()`（仍只清列表草稿），随后 `queryRemoteList()`；仅当 `hasCurrent.value && _auto_load_content.value` 同时为真才调 `loadCurrentContent()`。`loadCurrentContent` 在有当前项时调 `_content.loadContent(finger)`（默认 `resetLocal = true`，会重拉正文并清正文草稿）。因此默认 `autoLoadContent: false` 且 `reset` 未开时，`refresh` 通常保留正文草稿。
- **正文草稿的独立清理路径**：顶层没有 `dropContentChange`/`resetLocalChange` 包装函数，需要单独处理正文草稿时：调 `store._content.dropLocalChange()`（只清正文草稿 `_local`，保留正文远端快照与 `finger`）、调 `store.loadCurrentContent()`（有当前项时重拉并默认清正文草稿），或先 `store.saveCurrentContent()` 保存成功。
- **`insertItemsBefore` / `insertItemsAfter`（两层插入规则）**：std 包装层把 `(items, atIndex)` **原样委托**给本地列表编辑层（`insertItemsBeforeId`/`AfterId` 先按 id 求下标再委托），std 层本身不改写越界下标；底层 `useLocalListEdit` 对空 `items` 直接返回（不建立本地列表），否则先 `initLocalList()`，当 `atIndex < 0 || atIndex >= length` 时统一调用 `appendItems` **追加到列表末尾**（包括 `atIndex == length` 这一末尾后一位），只有合法下标 `[0, length - 1]` 才按 `splice` 插入到该位置（before）或该位置后一位（after）。

## 数据流

```text
init / queryRemoteList
  → useWnObj 查询并更新 _remote（可经 patchRemote 过滤/加工）与分页
  → listData 展示本地草稿或远端列表
  → 用户编辑：列表元数据草稿 _local 与正文草稿 _content._local 相互独立
  → changed = 列表元数据改动 || 正文改动
  → saveMeta（不 reset _local；refreshWhenSave 为真时再 queryRemoteList）
     或 saveChange（先 saveMeta 再 saveCurrentContent，正文成功才清正文草稿）
  → dropChange 只清列表元数据草稿；正文草稿需单独 dropLocalChange / loadCurrentContent / 保存
```

## 注意事项

- `keepQuery` 只保存部分查询字段；`keepSelect` 保存当前与勾选 ID，不等于缓存远端数据。
- `queryRemoteList` 自身用 `try/catch` 在捕获异常后 `console.error` 并继续抛出原错误；清 `_action_status` 的 `try/finally` 在其内部调用的 `loadRemoteList` 中，因此查询阶段异常仍会清 `_action_status`。但 `saveMeta` 的逐条保存循环与 `saveCurrentContent` 本体没有用 `try/finally` 包住 `_action_status = "saving"`，中途抛错时 `_action_status` 可能停在 `"saving"`。
- **`Util.jsonClone` 是 `_.cloneDeep`（深拷贝），不是 `JSON.stringify`/`JSON.parse`**（TiJS 实现见纯文本路径 `tijs/src/core/util/util-lang.ts`）：函数引用和 `undefined` 属性都会被保留（函数按引用复制，不复制闭包内部状态），`Date`/`RegExp` 等按 lodash `cloneDeep` 语义复制，不存在“不可 JSON 化配置被序列化丢掉”的问题。
- 真正需要区分的是**克隆配置 `_options` 与原始工厂入参 `options` 两条消费路径**：构造时 `_options = Util.jsonClone(options)` 且 `_options.autoRemoveItemNilValue` 缺省设为 `true`，后续 `patchRemote`、`fixedMatch`、`homePath` 等读 `_options`（`setOptions` 也会重新克隆替换 `_options`）；而 `globalStatus`、`patchQuery`、`filterReady`、`refreshWhenSave` 读的是工厂闭包捕获的**首次原始 `options`**，`setOptions` 不会更新后一组。
- 当前源码没有为此 store 做跨调用的单例复用，需要共享时应由上层保存同一个 API 实例。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/std/use-std-list.store.ts` —— 完整实现与返回 API。
  - `src/lib/_store/std/support/auto-create-home.ts` —— 自动建目录。
  - `src/lib/_store/edit/use-local-list-edit.ts` —— 本地列表编辑与底层插入规则。
  - `src/lib/_store/use-obj-content.store.ts` —— 当前内容状态。
- **相关文档**
  - [useWnObj](../40.features/use-wn-obj.md) —— 远程对象动作。
  - [本地编辑与内容](local-edit.md) —— 差异和草稿机制。

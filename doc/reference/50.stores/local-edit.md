---
title: 本地编辑与内容 stores
keywords: [useLocalListEdit, useLocalMetaEdit, useObjContentStore, 本地草稿, diff]
status: done
---

# 本地编辑与内容 stores

## 职责

这一组 composable 不直接决定业务数据来自对象还是 SQLX，而是维护远端快照与本地草稿，并把差异转换为可保存的数据（或文本写入）。它们是每次调用创建独立草稿状态的裸编辑 hook，不自带远端查询、分页或选择模型，也不执行 SQL。

## `useLocalListEdit`

输入远端列表 `Ref<SqlResult[] | undefined>` 和 `LocalListEditSetup`，返回本地列表、变更状态、记录增删改、查找、差异与 SQLX 变更生成等能力。

- 第一次本地修改时，可从远端列表深拷贝生成 `localList`；`localList` 未建立表示没有本地列表修改，`makeChanges` 此时直接返回 `{ changes: [], errors: [] }`。
- 更新按行 ID 匹配远端记录：远端 map 中已存在 id 进入 update，新 id 进入 insert。
- 配置 `deleteSql` 且存在 `remoteList.value` 时，远端有而本地没有的记录生成删除动作，且 **delete 动作排在 `changes` 数组最前**（降低主键冲突风险）；未配 `deleteSql` 时不生成 delete 动作。

### 配置（`LocalListEditSetup`，类型包根导出）

- **`getId?: string | ((it: SqlResult, index: number) => TableRowID)`**：默认 `"id"`。`getRowId` 取不到值时回退 `` `row-${index}` ``（列表版是 `row-<index>`，不要与 Meta 版的 `"--no-id--"` 混淆）。
- **`patchMetaUpdate?: null | PatchMeta`**：由 `patchMetaBy` 解析三态——默认（`undefined`）在更新差异 `delta` 上补写 `delta.id = id`；传 `null` **完全不补 id**；传函数 `PatchMeta = (diff, id, remote) => void` 时执行自定义补丁（`makeChanges` 里总是把解析后的 `patchMetaWhenUpdate` 传给 maker，只要该回调存在就会在更新差异上调用）。
- **`autoRemoveItemNilValue?: boolean`**：`useLocalListEdit` 的 `updateItem` 仅当该值 truthy 时才 `clearItemNilValue`——裸 hook 默认是 `undefined` 即不开启（`std-list` 包装层把默认设为 `true` 属于 std-list 配置，二者不要混写）。

### `makeChanges` 的 `LocalListMakeChangeOptions` 与生成规则

SQL 与变更选项是调用 `makeChanges(options)` 时的**方法参数**（与上面的构造第二参 `LocalListEditSetup` 区分）：

- **`insertSql` / `updateSql` / `deleteSql`**（`string | (() => string)`）：SQL 模板名或零参函数。未配置对应 `insertSql`/`updateSql` 时，对应 insert/update 分支不生成 SQL action；未配 `deleteSql` 不生成 delete action。
- **`insertSet`**（`SqlExecSetVar | SqlExecSetVar[] | (() => ...)`）：`SqlExecSetVar` 必填 `{ name: string, value: string }`（可选 `savepipe/alias/when`），展开放进 insert action 的 `sets`。
- **`insertPut` / `updatePut`**（`string | ((q: Vars) => string)`）：insert 的 `put` 以首条插入数据（`_.first(insertList) || {}`）计算一次；update 的 `put` 对每个 update action 的 `vars` 分别计算。
- **`noresult?: boolean`**：透传给 insert 与 update action 的 `noresult`；delete action 源码固定写 `noresult: false`、`vars: remote`（远端原行）、`explain: false`、`reset: true`。
- **`fetchBack` 差异（重要）**：类型上 `LocalListMakeChangeOptions` 继承带 `fetchBack`，但 `useLocalListEdit.makeChanges` **根本没有读取或输出它**；只有下方 `useLocalMetaEdit.makeChange` 会消费 `fetchBack`。
- **批量粒度**：多条 insert 合并为 **1 个 action**（`vars` 为插入数组，`explain: true, reset: true`）；update **每行 1 个 action**（`vars` 为单行 diff 对象）；delete 每个被删远端行 1 个 action。

校验与错误边界（`use-make-meta-change.ts`）：

- 未传自定义 `getErrMessageForInsert/Update` 时默认校验：meta 剔除 `undefined` 值与 `id` 后为空对象返回 `"skip"`（跳过空更新），否则 `undefined`。
- 自定义返回 `"skip"`：该行被静默跳过，不进 insert/update 列表也不进 `errors`。
- 自定义返回非空错误字符串：调用 `addError` 记入 `errors`，**但代码不 return**——只要 `delta` 剔除 `undefined` 后非空，该行后续仍继续生成 SQL 并进入 `changes`！因此 **`errors` 非空不代表 `changes` 为空，调用方必须在执行 SQL 前先检查 `errors` 并自行中止或过滤**。`makeChanges` 永远返回 `{ changes, errors }` 两键。

### 最小示例（只生成变更、不执行 SQL）

```ts
import { ref } from "vue";
import { useLocalListEdit, type LocalListMakeChangeOptions } from "@site0/ti-walnut";

  const remote = ref([
    { id: "r1", title: "旧标题" },
    { id: "r2", title: "待删行" },
  ]);
  const editor = useLocalListEdit(remote, { getId: "id" });
  editor.updateItem({ title: "新标题" }, { id: "r1" });
  editor.removeLocalItems("r2");
  editor.appendItems([{ id: "r3", title: "新行" }]);

  const changeOpts: LocalListMakeChangeOptions = {
    insertSql: "pet.insert",
    updateSql: "pet.update",
    deleteSql: "pet.delete",
    noresult: true,
    insertSet: { name: "c", value: "1" },
    insertPut: (q) => `id:${String(q.id ?? "")}`,
    updatePut: (q) => `id:${String(q.id ?? "")}`,
    getErrMessageForInsert: (m) => (m.title ? undefined : "title 必填"),
    getErrMessageForUpdate: (m) => (m.title ? undefined : "title 必填"),
  };
  const { changes, errors } = editor.makeChanges(changeOpts);
  if (!errors?.length) {
    // 此处才交给 sqlx.exec(changes)
  }
```

## `useLocalMetaEdit`

维护单条 `remoteMeta` / `localMeta` 草稿：

- **`updateMeta` / `setMeta`**：更新本地或设置记录（`updateMeta` 首次会从 `Util.jsonClone(remoteMeta.value || {})` 克隆再合并）。
- **`isChanged` / `getDiffMeta`**：判断并读取差异。`isNewMeta()` 为真时看 `_local_meta` 是否非空，否则 `_local_meta` 存在时比较 `!_.isEqual(remoteMeta.value, _local_meta.value)`；`isNewMeta()` 默认规则是自定义 `isNew` 优先，否则 `meta.id === "new" || _.isNil(meta.id)`，另外 `remoteMeta.value` 不存在时 `isNewMeta()` 直接为 true。
- **`reset`**：只把本地 `_local_meta` 置 `undefined`。

### 配置（`LocalMetaEditSetup`）与 `makeChange` 参数（`LocalMetaMakeChangeOptions`）

两组类型不要混淆：构造第二参 `LocalMetaEditSetup` 只有 `isNew`、`getId`、`patchMetaUpdate` 等本地字段配置，**不含** `updateSql/insertSql`。

- **`getId`**：默认 `"id"`；`getMetaId` 取不到值时回退 `"--no-id--"`（注意 `useLocalMetaEdit` 的函数型 `getId` 签名只声明 1 个参数 `it`，与列表版的 `(it, index)` 不同）。
- **`patchMetaUpdate`**：三态规则同列表版 `patchMetaBy`（默认补 `id`、`null` 不补、函数自定义）。
- `makeChange(options: LocalMetaMakeChangeOptions)` 接收 `updateSql?`、`insertSql?`（支持 `string | (() => string)`，内部经 `getSqlStr` 计算）、`insertSet?`、`insertPut?`、`updatePut?`、`fetchBack?`、`noresult?` 以及 diff 校验选项：
  - `fetchBack` 在这里**已接线**：传入时调用 `options.fetchBack(local, remote)` 并把结果挂到生成 action 的 `fetchBack` 字段。
  - 返回 `SqlMakeChangeResult`（`{ changes: SqlExecAction[], errors?: SqlExecPreError[] }`，`errors` 在类型上可选）：当 `_local_meta` 为空或算不出 `sql/vars` 时返回 `{ changes: [] }`（**没有 `errors` 键**）；正常路径返回 `{ changes, errors }`，`changes` 最多 1 个 action（insert 或 update）。
  - `makeChange` 同样遵守报错行仍可能进入 `changes` 的边界；`joinChange` 负责把结果并入外部 changes 数组（可先核对错误）。

最小 `makeChange` 示例：

```ts
import { ref } from "vue";
import { useLocalMetaEdit, type LocalMetaMakeChangeOptions, type SqlResult } from "@site0/ti-walnut";

  const metaRemote = ref<SqlResult | undefined>({ id: "r1", title: "旧标题" });
  const metaEditor = useLocalMetaEdit(metaRemote, { getId: "id" });
  metaEditor.updateMeta({ title: "新标题" });
  const mOpts: LocalMetaMakeChangeOptions = {
    updateSql: "pet.update",
    insertSql: "pet.insert",
    insertSet: { name: "c", value: "1" },
    updatePut: (q) => `id:${String(q.id ?? "")}`,
    fetchBack: (local) => ({ by: "pet.get", vars: { id: local.id } }),
  };
  const mRes = metaEditor.makeChange(mOpts);
```

## `useObjContentStore`

面向单个文件文本内容：

- `_remote` 是服务端文本快照，`_local` 是本地草稿。
- `changed` / `isChanged` 的精确判断是 `!_.isNil(_local.value) && _local.value != _remote.value`：本地草稿为 `""`（空字符串）只要不是 `null/undefined` 且与远端文本不同就算 changed，不是笼统的“本地草稿非空值”。
- `Finger` 保存 `id/len/sha1/mime/tp`（`WnObjContentFinger`），由 `useWnObj` 按 finger `id` 读写文本；保存前必须先有 finger（加载内容建立或调用方赋 `_finger`）。
- `getChange` 使用 `diffLines` 返回行差异。
- `saveChange` 在文本未改且未 `force` 时直接 resolved 返回；保存成功后更新远端文本及 `finger` 的 `len/sha1` 并清 `_local` 草稿。写文本抛错时 Promise 原样 reject、`_local` 草稿保留且 `_status` 无 `finally` 复位（可能停在 `"saving"`）；无 finger 时直接抛字符串错误。
- `refreshContent(resetLocal = true)` 默认丢弃本地草稿；传 `false` 可保留。

## 注意事项

- 本地草稿不是远端缓存副本的永久替代；刷新、重载和放弃修改各有明确语义，`reset()` 只清草稿 ref，不等于远端已同步。
- 内容 `null` 在读取时可归一为空字符串，但本地 `undefined` 表示没有草稿。
- **生成 SQLX 动作不等于已经保存**：上述 `makeChanges`/`makeChange` 只生成 `{ changes, errors? }`，仍需调用方先检查 `errors` 再交给 `useSqlx.exec` 或上层 store 执行。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/edit/use-local-list-edit.ts` —— 列表草稿和变更生成。
  - `src/lib/_store/edit/use-local-meta-edit.ts` —— 单记录草稿。
  - `src/lib/_store/edit/use-make-meta-change.ts` —— 插入/更新变更构造与 `patchMetaBy`。
  - `src/lib/_store/use-obj-content.store.ts` —— 文本内容状态。
- **相关文档**
  - [数据 store 模型](../10.concepts/05-data-stores.md) —— 三方差异与保存草稿分支。
  - [RDS stores](rds.md) —— SQLX 变更的执行入口。

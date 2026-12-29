---
title: 标准对象 Meta store
keywords: [useStdMetaStore, StdMetaStoreOptions, 单对象, 元数据, 内容]
status: draft
---

# 标准对象 Meta store

## 职责

`useStdMetaStore` 管理单个 Walnut 对象的远端元数据 `_remote`、本地元数据草稿 `_local` 和文件内容 `_content`。适合对象详情编辑器，而不是集合列表。每次工厂调用都创建独立模型，不共享远端快照或草稿。

## 配置

- **`objPath`（`string | WnObj`，必填）**：目标对象路径或对象，影响 `loadRemoteMeta`/`refresh` 的加载方式：
  - `isWnObj(objPath)` 为真时按 `fetch("id:" + obj.id)` 读取；若对象无 `id`，弹 `type: "danger"` 的 `Alert` 并 `throw` 消息字符串（`refresh force need obj.id: ...`）。
  - 为字符串时调用 `_obj.fetch(objPath)`。
- **`refreshWhenSave?: boolean`（当前未接线、设置后无效果）**：仅在 `StdMetaStoreOptions` 类型中声明，`useStdMetaStore` 源码从未读取该键，也没有默认值；显式传 `true` 在 `saveMeta` 后不会触发额外查询或刷新。
- **`patchRemote?: (remote: WnObj, index: number) => WnObj`（当前未接线、设置后无效果）**：同样只在类型中声明（注释还沿用了“列表”措辞），`loadRemoteMeta`、`refresh` 和 `saveMeta` 从未调用它，也不存在向它传入 `index` 的实际运行时机。不要与 RDS Meta 或 std-list 中已接线的同名键混淆。
  - 需要保存后重拉或远端补丁时，由调用方在 `saveMeta` 后自行执行 `await store.refresh({ reset: true })`，或自行加工返回对象后调 `setRemoteMeta`。
- **`autoLoadContent`（默认 `false`）**：控制 `_auto_load_content` ref 初值。注意 `setOptions` 只替换 `_options`，不会更新构造期已创建的 `_auto_load_content` ref；后续要改自动加载开关请调用 `setAutoLoadContent(value)`。
- 本地字段行为继承 `LocalMetaEditSetup`（`isNew`、`getId`、`patchMetaUpdate`）。

```ts
import { useStdMetaStore, type StdMetaStoreOptions } from "@site0/ti-walnut";

  const s1 = useStdMetaStore({ objPath: "~/notes/readme.md" });
  await s1.init();
  s1.updateMeta({ title: "新标题" });
  await s1.saveMeta();
  await s1.refresh({ reset: true });
  const smOpt: StdMetaStoreOptions = { objPath: "~/notes/readme.md" };
  void smOpt;
```

## 状态与动作

- **状态**：`MetaData`（`_local.localMeta.value || _remote.value || {}`）、`MetaId`（`MetaData.id`）、`CurrentContent`、`changed`（`_local.isChanged() || _content.changed.value`）、`ActionStatus`、`ActionBarVars`、`LoadStatus`。
- **本地元数据**：`updateMeta`、`setRemoteMeta`、`resetLocalChange`、`dropChange`。
- **内容**：`loadCurrentContent`、`setCurrentContent`、`saveCurrentContent`。
- **`saveMeta` 精确行为**：
  - 若 `MetaId` 缺失，先 `await Alert("StdMeta without init data.id", { type: "danger" })`，**源码此处没有 return**；随后取 `_local.getDiffMeta()`，若为空对象直接 resolved 返回。
  - 非空 `diff` 会执行 `diff.id = MetaId.value` 并设 `_action_status = "saving"` 后调用 `_obj.update(diff)`。当 `MetaId` 缺失走到这里时，`_obj.update` 因缺 `id` 会抛错（Promise reject）。
  - `_obj.update` 返回非空 `re` 时只把 `_remote.value = re`，**不调用 `_local.reset()`**——`_local.localMeta` 草稿引用仍在，`MetaData` 仍优先取它，`MetaData` 看起来是“新值”不代表草稿已清；内容草稿也不受影响。
  - 成功结束时把 `_action_status` 置回 `undefined`；但保存过程没有 `try/finally` 包住 `await _obj.update(diff)`，一旦 reject，Promise 原样 reject 且 `_action_status` 可能停在 `"saving"`，本地草稿保留。
  - `saveMeta` 只保存元数据、不保存正文草稿；保存正文用 `saveCurrentContent`（内部调 `_content.saveChange()`，成功后把 `_remote` 更新为返回的新对象并 `_local.updateMeta({ len, sha1 })` 同步长度与摘要；失败同样无 `finally` 复位 `_action_status`）。
- **三个易混清理/重置方法**：
  - `dropChange()` = `_local.reset()` + `_content.dropLocalChange()`：丢弃元数据草稿和正文草稿，但保留内容远端文本与 `finger`。
  - `resetLocalChange()` = `_local.reset()` + `_content.reset()`：清元数据草稿，并把内容 store 整体重置（含内容远端、草稿、`finger` 与状态）。
  - `clearRemoteMeta()`：只把 `_remote` 置 `undefined`。
- **冲突**：`makeConflict`、`createConflictBy`、`applyConflicts` 只针对元数据三方差异（`buildDifferentItem`/`buildConflict`），不检测文件正文冲突。
- **生命周期与刷新**：`init(options?)` 在有参时先 `setOptions(options)`（内部 `Util.jsonClone` 替换 `_options`）再 `reload()`；`reload()` = `resetLocalChange()` + `refresh()`；`refresh(options = {})` 当 `options.reset` 为真或 `_options.objPath` 为 `string` 时执行 `_remote = await loadRemoteMeta()`，否则直接把 `Util.jsonClone(_options.objPath)` 赋给 `_remote`（**不请求服务器**）。`refresh` 本身不清 meta 草稿，仅在加载到非空 `_remote` 且 `_auto_load_content` 为真时顺带 `loadCurrentContent()`。

## 数据流

`loadRemoteMeta` / `refresh` 更新 `_remote` → `_local` 保存元数据草稿、`_content` 独立保存正文草稿 → `MetaData` 优先展示 `_local.localMeta` → `saveMeta` 与 `saveCurrentContent` 分别提交元数据与正文（互不代管对方保存，也都不自动 `reset` meta 本地草稿）。

## 注意事项

- 当前页面因 `refreshWhenSave` / `patchRemote` 类型声明未接线而降为 `draft` 明示限制；若未来业务确需保存后刷新，必须由调用方显式调用 `refresh({ reset: true })`，不能依赖配置键自动生效。
- 未加载内容指纹（`getObjContentFinger` 返回空）时 `loadCurrentContent` 直接返回，`saveCurrentContent` 底层也会因无 finger 失败；通常先确认 `MetaData` 与内容加载目标正确。
- `reload` 会连内容状态一起 `resetLocalChange()`，调用前应确认是否需要保留元数据或正文草稿。
- 每次调用工厂创建独立模型；需要跨组件共享时请由上层持有同一个返回实例。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/std/use-std-meta.store.ts` —— 单对象模型。
  - `src/lib/_store/edit/use-local-meta-edit.ts` —— 元数据草稿与差异。
  - `src/lib/_store/use-obj-content.store.ts` —— 内容草稿与保存。
- **相关文档**
  - [WnObjViewer](../30.components/view/obj/wn-obj-viewer.md) —— 可组合的详情视图。
  - [标准对象列表](std-list.md) —— 多对象场景及已接线的 `refreshWhenSave`/`patchRemote`。
  - [RDS stores](rds.md#userdsmetastore) —— 对照已接线的 SQLX 单记录 Meta。
  - [本地编辑与内容](local-edit.md) —— 元数据与内容草稿边界。

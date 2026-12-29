---
title: WnObjMultiUploadTiles 多文件上传贴片组
keywords: [WnObjMultiUploadTiles, 多文件上传贴片组, 组件, VIEW, remove, 多文件上传]
status: draft
---

# `WnObjMultiUploadTiles` 多文件上传贴片组

> **删除与数据持久化分工警告（看示例前先读）**
> `WnObjMultiUploadTiles` **不使用** `useWnObjUploader`，也不复用 `WnObjUploadBar` / `WnObjUploadTile` 的删除逻辑：
>
> - **删除按钮只发 `remove` 意图事件，绝不自动执行远端删除**：点击工具条删除图标后，组件先检查勾选（未勾选弹 `Alert("Please Select files to delete", { type: "warn" })`），再弹 `Confirm("i18n:del-hard", { type: "warn" })`；只有用户确认后才 `emit("remove", objs)`（`src/lib/input/obj-multi-upload-tiles/use-wn-omup-api.ts:195-210`）。**它自己不执行 `rm` / `removeById`、不从本地列表移除这些项、不清勾选、不发 `change`、也不改 `status`**。远端删除、业务关联清理、重新加载并把新列表写回 `value`、删除期间设置 `status: "deleting"` **全部属于宿主（监听方）责任**；宿主若只监听 `@remove` 却不改 `value`，界面列表原样不变。
> - **`remove` 载荷里的 `id` 可能带 `mountHome` 前缀**：`objs` 取自 `getCheckedItems()`，内部遍历的是 `ObjList.value`——它是对 `_obj_list` 的深拷贝并给 `!o.id.startsWith(homeId)` 的项拼了 `${homeId}:` 前缀（`use-wn-omup-api.ts:73-83,136-157`）。宿主拼删除 ID 时建议用 `parseObjId` 解析 `homeId` / `selfId`（参考 bunya 真实实现 `bunya/bunya-app/src/components/activity/detail/use-act-detail-api.ts:174-203`），不要盲信 `id` 形态。
> - **删除失败没有内建回滚/重试机制**：因为组件本身不发删除请求，远端删除成功或失败都发生在宿主的 `remove` 回调里；回调抛错不会自动弹组件内提示也不会自动恢复勾选，需宿主自行 `try/catch` 并在 `finally` 中复位 `status`（`DataStoreActionStatus` 不接受 `null`，复位为 `undefined`）。单对象组件的删除主定义另见 [useWnObjUploader](../../40.features/use-wn-obj-uploader.md)，本页不与那套顺序混用。

## 介绍

`WnObjMultiUploadTiles` 是多文件上传与缩略图墙贴片组：**源码目录在 `src/lib/input/obj-multi-upload-tiles/`，但注册的 `TiComRace` 是 `VIEW`**（`src/lib/input/obj-multi-upload-tiles/wn-obj-multi-upload-tiles-index.ts:5,16-33`）。全局注册名与 schema `comType` 均为 **`WnObjMultiUploadTiles`**；`WnObjMultiUploadTilesInfo` 含 `icon: "fas-address-book"`、`defaultProps: ""`、`exampleProps: []`，`com` 为真实 SFC，`install` 注册真实组件（`W-INSTALL` 整合后的当前源码 `:28-30`）。

它由三部分协作完成（见 [useWnObjUploader](../../40.features/use-wn-obj-uploader.md) 中对比说明）：

- `WnObjMultiUploadTiles.vue`：持有 `_upload_files` 队列 ref、拖入高亮 `_drag_enter` 与根元素 `useTemplateRef`，渲染菜单头、`TiActionBar`、空态占位（`isEmpty` 时显示 placeholder，点击调 `api.doUploadFiles()`）、`WnObjWall`（`showChecker: true`）、`TiLoading` 忙碌遮罩和上传队列缩略图（`src/lib/input/obj-multi-upload-tiles/WnObjMultiUploadTiles.vue:102-165`）。
- `useWnObjMultiUploadTilesApi`（`src/lib/input/obj-multi-upload-tiles/use-wn-omup-api.ts`）：管理 `_obj_list`、当前项/勾选项、删除确认与 `emit`、对象加载与挂载目录；内部创建 `_upload_api = useObjDropToUpload(upload)`（`:43`）。
- `useObjDropToUpload`（`src/lib/view/obj/obj-table/use-obj-drop-to-upload.ts`）：真正处理文件选择/拖放加入队列并调用 `Walnut.uploadFile` 上传队列；上传批次收尾时通过 `callback(objs)` 通知本组件发出 `change`（本任务不修改该文件，以下仅按当前源码行号写明其与本组件 `change` 相关的契约）。

**最小必填配置与宿主责任**：

- **`upload` 在本组件 Props 类型上是可选的（`upload?: WnUploadFileOptions`），但要实际上传必须提供且 `upload.target` 非空**。若未提供或 `target` 为空，底层 `_do_upload` 只执行 `console.error("No upload options")` 后返回（`use-obj-drop-to-upload.ts:89-92`）：已加入 `_upload_files` 的预览缩略图不会自动清空、`hasUploading` 保持为真、不发出 `change`。
- **宿主维护 `value` 数组与远端数据同步**：`@change` 收到的是新上传成功的对象列表（不是全量列表，组件也不会把新对象合并进 `_obj_list` 或 `value`）；`@remove` 收到的是用户确认要删的对象列表。宿主在这两个事件里完成持久化后更新传入的 `value`，组件 `watch(() => props.value, ...)` 会触发 `api.reloadObjs()` 重新生成内部列表（`WnObjMultiUploadTiles.vue:79-85`）。
- **`value` 元素当前请传 `WnObj` 对象而非纯字符串**：当前 `reloadObjs` 对字符串 `value` 存在 `list_ids` 漏收集问题（详见「数据」参数与总结），传满足 `isWnObj` 的对象（含字符串 `id`、`race: "DIR" | "FILE"`、字符串 `nm`）可正常显示；`valueType="obj"` 是真实消费项目 bunya 的用法（`bunya/bunya-app/src/components/activity/detail/ActivityDetail.vue:291-299`）。

## 例子

### JSON 配置（schema `comConf` 静态部分）

```json
{
  "valueType": "obj",
  "upload": {
    "target": "~/attachments",
    "mode": "a"
  },
  "screenshotName": "screenshot-${nowInSec}",
  "mountHome": "~/attachments"
}
```

### Vue 标签调用（宿主负责上传落库与远端删除）

下方 `xml` 与 `ts` 配对通过 `strict` `vue-tsc` 编译。示例体现真实宿主分工：上传 `change` 只给本次新增对象；`remove` 需要宿主自行调用远端删除（例如 `useWnObj().removeById` 或业务 API）并在成功后更新 `files`、用 `status` 驱动忙碌遮罩。

```xml
<WnObjMultiUploadTiles
  :value="files"
  value-type="obj"
  :upload="{ target: '~/attachments', mode: 'a' }"
  :status="status"
  screenshot-name="screenshot-${nowInSec}"
  mount-home="~/attachments"
  @change="onUploaded"
  @remove="onRemove" />
```

```ts
import { ref } from "vue";
import { useWnObj } from "@site0/ti-walnut";
import type { DataStoreActionStatus, WnObj } from "@site0/ti-walnut";

const files = ref<WnObj[]>([]);
const status = ref<DataStoreActionStatus>();
const objsApi = useWnObj();

function onUploaded(newObjs: WnObj[]) {
  // 底层 uploadFile 成功回调传来的新对象列表；全失败批次也可能是 []
  if (newObjs.length === 0) return;
  // 持久化业务关联后重新加载列表（或合并后赋值触发 watch）
  files.value = [...files.value, ...newObjs];
}

async function onRemove(targets: WnObj[]) {
  if (targets.length === 0) return;
  status.value = "deleting";
  try {
    const ids = targets.map((o) => o.id);
    // 宿主自行执行远端删除；失败时 catch 保留原 files 供下次重试
    await objsApi.removeById(...ids);
    const removedIds = new Set(ids);
    files.value = files.value.filter((o) => !removedIds.has(o.id));
  } catch (err) {
    console.error("删除附件失败，保留当前列表", err);
  } finally {
    status.value = undefined;
  }
}
```

注意上面 `onRemove` 里 `removeById` 接收的 `o.id` 若经过 `mountHome` 前缀拼接，与 `files.value` 中未加前缀的原始 `o.id` 字符串可能不一致（过滤用 `removedIds` 时同理）；真实项目（如 bunya）会在宿主里先用 `parseObjId` 归一成标准对象 ID 删除，再调用服务端/查询接口整体刷新 `files`，生产代码推荐“删除后直接重新查询并整体替换 `files`”而非依赖字符串过滤。

## 控件参数

### 数据

- **`value`（`WnObjInput[]`，可选）**：显示源数据。`watch(() => props.value, () => api.reloadObjs(), { immediate: true })`（`WnObjMultiUploadTiles.vue:79-85`）非 deep watch，原地 push 数组不触发，需替换数组引用。`reloadObjs`（`use-wn-omup-api.ts:218-263`）的精确规则：
  - 元素通过 `isWnObj`（含 `id` string、`race: "DIR"|"FILE"`、`nm` string）：深拷贝放入 `load_objs`，并把 `oid.id` 推入 `list_ids`（`:225-228`）。
  - 元素为字符串：只把字符串推入 `load_ids`（`:228-229`），若 `load_ids` 非空则按 `"id" == props.valueType` 分别调 `objs.getBy(...load_ids)` 或 `objs.fetchBy(...load_ids)`（`:236-240`），结果按 `o.id` 放入 `load_objs`——**但字符串 ID 从未推入 `list_ids`**，而最终列表 `_obj_list` 只遍历 `list_ids` 生成（`:250-259`）。因此**纯字符串 `value` 当前会渲染成空列表（`isEmpty = true`，显示占位层）**，即使远端已返回这些对象；混合数组也只显示其中的 `WnObj` 元素。本任务不改该源码默认（非本 Issue 独占源码文件），由测试 M2 锁定现状供后续主责任务跟进；**规避方式是 `value` 传 `WnObj[]` 并配 `valueType="obj"`**。
- **`valueType`（`WnObjInputType`，可选，`withDefaults` 默认 `"idPath"`）**：`reloadObjs` 只用它判断 `"id" == props.valueType`（决定是否走 `objs.getBy`）以及单对象/字符串在对象分支的处理；字符串 `value` 加载本身受上条 `list_ids` 限制。
- **`mountHome`（`WnObjInput`，可选）**：挂载目录（`WnObj` 直接深拷贝，字符串经 `objs.fetch` 加载，`:266-276`）。`ObjList` 计算属性把 `mountHome.id` 加给 `!o.id.startsWith(homeId)` 的克隆项 `id`（`:73-83`）——注意用的是裸 `startsWith(homeId)` 字符串判断（没有冒号分隔符边界检查）。`mountHome` 变化有独立 `watch` 触发 `api.reloadMountHome()`（`WnObjMultiUploadTiles.vue:87-93`），但只重读 `_mnt_home` 不自动 `reloadObjs`（`ObjList` computed 依赖 `_mnt_home` 会自动重算前缀）。
- **`status`（`DataStoreActionStatus`，可选）**：值为 `"loading" | "saving" | "deleting"`（`src/_types/wn-store-types.ts:3`）。只要非空 `isBusy` 就为 `true` 并显示 `TiLoading` 覆盖层（`WnObjMultiUploadTiles.vue:135-143`、`use-wn-omup-api.ts:48-60`），同时 `ActionBarVars` 中 `idle` 为 `false` 使下载/删除按钮禁用、`deleting` 驱动删除按钮的加载旋转图标 `altDisplay`（`use-wn-omup-actions.ts:31-50`）。**组件不会自动设置或清除 `status`**，由宿主控制。

### 行为

- **`upload`（`WnUploadFileOptions`，可选但上传必填）**：传给 `useObjDropToUpload` 的是 getter `uploadOptions: () => props.upload`，所以每次开始上传读取最新 `props.upload`（`WnObjMultiUploadTiles.vue:32`）。`props.upload` 引用变化会触发 `watch(() => props.upload, () => api.UploadApi.reset())`（`:72-77`），`onMounted` 时若 `props.upload` 存在也会调一次 `api.UploadApi.reset()`（`:95-99`）。队列上传时 `useObjDropToUpload` 固定覆盖 `uploadName: item.file.name`（原始文件名）与 `progress`、`signal`（`use-obj-drop-to-upload.ts:100-110`），`prefix` 模板仍由底层 `uploadFile` 处理。
- **`screenshotName`（`string | WnUploadFileNameRender`，可选）**：决定工具条“Paste to Upload Screenshot”按钮是否显示（`use-wn-omup-actions.ts:13-19`）。底层剪贴板上传要求 `screenshotName` 在 `useObjDropToUpload` 创建时已非空（其闭包捕获的是 setup 时的 `props.screenshotName`，`use-obj-drop-to-upload.ts:194-198`、`WnObjMultiUploadTiles.vue:31`），所以若使用截图粘贴，**应在初次渲染前就提供稳定的 `screenshotName`**，不要依赖挂载后再动态改成真值。字符串模板上下文真实字段只有 `nowInSec`、`nowInMin`、`today`、`timeInSec`、`timeInMin`、`loginName`、`nickname`（`src/lib/_features/use-upload-name.ts:16-33`）——**没有 `now` 键**，示例请写 `${nowInSec}`，不要照抄 `useUploadName` 内部默认模板里的 `${now}`（后者见 `:37`，属命名模块既有写法，详情链接 [useUploadName](../../40.features/use-upload-name.md)）。

### 外观

- **`placeholder`（`string`，可选，`withDefaults` 默认 `"i18n:wn-obj-multi-upload-tiles-placeholder"`）**：仅当 `api.isEmpty.value`（`_obj_list` 为空）时显示在 `.placeholder` 占位块中，文案经 `I18n.text(props.placeholder)` 渲染（`WnObjMultiUploadTiles.vue:119-125`）。注意它**不会**作为队列文件缺失/空批次的提示显示在已有列表上方。
- **`uploadIcon`（`IconInput`，可选，`withDefaults` 默认 `"fas-upload"`）**：空态占位块内的 `TiIcon` 图标（`WnObjMultiUploadTiles.vue:123`）。
- **`className` / `style` 等 `CommonProps` 字段**：根节点 class 固定为 `"wn-obj-multi-upload-tiles"` 加 `TopClass`（`drag-enter` 在 `_drag_enter` 或 `hasUploading` 为真时开启，`WnObjMultiUploadTiles.vue:37-41,103`）；`CommonProps` 的 `className` / `style` 虽在类型上存在，但模板未把 `props.className` / `props.style` 绑定到根元素，样式自定义建议通过外层容器处理。内部 `WnObjWall` 的布局配置在 `WnObjWallConfig` 中固定（`layoutHint: "<90>"`、72px 预览、`showChecker: true` 等，`:49-70`），不随外部样式 Props 展开。

### 回调

- 本组件 `WnObjMultiUploadTilesProps` **没有函数型回调 Props**；宿主协作全部通过下面的 `change` / `remove` / `refresh` 事件完成（上传队列内部回调由组件自己封装成 `change`，不向外部暴露 `callback` Prop）。

### 嵌套

- 本组件无 `<slot>` 插槽出口与转发。内部子组件固定为 `TiIcon`、`TiActionBar`（`ActionConfig` 来自 `useWnObjMultiUploadTilesActions`，工具条内置“粘贴截图、上传、下载、删除”四项及分隔符，`refresh` 项已注释，`use-wn-omup-actions.ts:12-64`）、`WnObjWall` 和 `TiThumb`。

### 事件

按 `WnObjMultiUploadTilesEmitter`（`src/lib/input/obj-multi-upload-tiles/wn-omup-types.ts:11-16`）与源码实际 `emit` 位置核对：

- **`change`**：类型声明有两个 overload（`objs: WnObj[]` 与 `objs: string[]`），但组件源码唯一 `emit("change", ...)` 在 `WnObjMultiUploadTiles.vue:33` 的 `callback: (objs) => emit("change", objs)`。`objs` 来自 `useObjDropToUpload` 批次收尾收集的各队列项 `item.newObj`（`:63-70`；而 `item.newObj = re.data` 未做 `isWnObj` 过滤，`:123`），因此**实际发出的是对象列表（常规为 `WnObj[]`），组件自身不会发出 `string[]` 的 `change`**。发出时机为当前 `_upload_files` 队列中所有 `item.abort` 为假值（即全部上传 Promise 已 settle）时：只包含成功拿到 `newObj` 的项，**全部失败时也会发出一次 `change` 且载荷为空数组 `[]`**（`use-obj-drop-to-upload.ts:53-71,125-132`）。失败的单个文件会先各自调用 `AlertError("Fail To Upload", null, err)` 弹错（`:125-126`）。上传完成后组件不自动刷新 `ObjList`，必须等宿主更新 `value`。
- **`remove`**：载荷 `WnObj[]`（`getCheckedItems()` 返回的 `ObjList` 克隆项，含 `mountHome` 前缀拼接规则）。触发顺序固定为：检查非空勾选 → `await Confirm("i18n:del-hard", { type: "warn" })` → 用户确认才 `emit("remove", objs)`（`use-wn-omup-api.ts:195-210`）。**组件不发远端删除命令、不发 `change`、不移除本地列表项、不清 `_checked_ids`**（测试 M1 锁定）。
- **`refresh`**：Emitter 有声明，API 也有 `async function refresh() { emit("refresh"); }`（`use-wn-omup-api.ts:212-214`），但当前模板未绑定任何 UI 控件调用 `api.refresh()`，工具条对应的 `refresh` 按钮配置也已注释（`use-wn-omup-actions.ts:53-64`）——因此**当前组件界面交互不会发出 `refresh`**（测试 M3 断言挂载与上传回调过程中 `refresh` 监听不被调用）。
- **`select` / `open`（内部 `WnObjWall` 事件，不外发同名组件事件）**：`WnObjWall` 的 `@select="api.onSelect"` 只更新内部 `_current_id` / `_checked_ids`（`:161-165`），`@open="api.open"` 直接 ``Be.OpenUrl(`/attachment/${obj.id}`)``（`:188-191`），两者都**不向外部 emit 同名事件**。

## 总结

- `WnObjMultiUploadTiles` 位于 `input/` 目录但 `race` 是 `VIEW`。它的删除语义与 Bar/Tile 根本不同：**确认后只发 `remove`，远端请求、持久化、失败处理、`status: "deleting"` 与刷新 `value` 全归宿主**；没有宿主处理 `remove` 时列表不会变化。
- 上传完成按批次发一次 `change`（只含成功项，全失败发 `[]`，失败文件伴随 `AlertError` 弹窗），宿主需自行合并或持久化后回写 `value`。
- `value` 当前请传 `WnObj[]`（配 `valueType="obj"`）避开字符串项未进 `list_ids` 的已知源码限制；截图命名模板使用 `${nowInSec}` 等真实上下文字段。
- 本篇保持 `status: draft`：已逐项核对注册 `race`、Props/Emitter 类型与真实模板接线、`removeChecked` / `reloadObjs` / 队列收尾分支；`useObjDropToUpload` 与 `WnObjWall` 内部全部通用行为未在本篇做全量展开。源码阅读顺序：`src/lib/input/obj-multi-upload-tiles/wn-obj-multi-upload-tiles-index.ts` → `src/lib/input/obj-multi-upload-tiles/wn-omup-types.ts` → `src/lib/input/obj-multi-upload-tiles/WnObjMultiUploadTiles.vue` → `src/lib/input/obj-multi-upload-tiles/use-wn-omup-api.ts` / `src/lib/input/obj-multi-upload-tiles/use-wn-omup-actions.ts` / `src/lib/view/obj/obj-table/use-obj-drop-to-upload.ts`。

## 延伸阅读

- **源码入口**
  - `src/lib/input/obj-multi-upload-tiles/wn-obj-multi-upload-tiles-index.ts` —— 注册名、`TiComRace.VIEW`、安装与示例元数据。
  - `src/lib/input/obj-multi-upload-tiles/wn-omup-types.ts` —— Props 与 `change` / `remove` / `refresh` Emitter 类型。
  - `src/lib/input/obj-multi-upload-tiles/WnObjMultiUploadTiles.vue` —— `upload.callback` → `change` 接线、watch 与各区域渲染。
  - `src/lib/input/obj-multi-upload-tiles/use-wn-omup-api.ts` —— `removeChecked` 确认与 `remove` 事件、`reloadObjs` 列表归纳、`ObjList` 前缀规则。
  - `src/lib/input/obj-multi-upload-tiles/use-wn-omup-actions.ts` —— 工具条按钮启用条件与动作绑定。
  - `src/lib/view/obj/obj-table/use-obj-drop-to-upload.ts` —— 多文件队列上传、`uploadName` 覆盖与批次收尾 `callback`。
  - `src/lib/_features/use-upload-name.ts` —— 截图命名模板上下文的真实七个字段。
- **相关文档**
  - [useUploadName](../../40.features/use-upload-name.md) —— 文件名前缀/截图模板渲染规则。
  - [useWnObj](../../40.features/use-wn-obj.md) —— 宿主在 `remove` 回调中可用的 `removeById` / `fetch` 等对象 API。
  - [useWnObjUploader](../../40.features/use-wn-obj-uploader.md) —— 单对象组件（Bar/Tile）共用的删除机制主定义（与本组件不同）。
  - [WnObjUploadBar](wn-obj-upload-bar.md) —— 单对象上传条。
  - [WnObjUploadTile](wn-obj-upload-tile.md) —— 单对象上传贴片。
  - [组件总目录](../README.md) —— 默认注册组件全量清单。

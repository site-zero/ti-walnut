---
title: WnObjUploadBar 单对象上传条
keywords: [WnObjUploadBar, 单对象上传条, 组件, INPUT, canRemoveFile, onRemoveFile, choose-file]
status: draft
---

# `WnObjUploadBar` 单对象上传条

> **删除与清除安全警告（看示例前先读）**
> `WnObjUploadBar` 的清除按钮和前缀悬浮清除图标最终都调用 `useWnObjUploader` 的 `doRemoveFile()`（模板 `@clear="Uploader.doRemoveFile()"`，`src/lib/input/obj-upload-bar/WnObjUploadBar.vue:86`），**不是单纯清空本地 `v-model` 的轻量操作**：
>
> - 完整的默认顺序、`onRemoveFile` 返回 `false` 只阻止本地清理、`rm` 非 2xx JSON 在 legacy 下 resolved 导致照常清理、`doRemoveFile({ strict: true })` 与 `200 ms` 延迟窗口重入风险，**唯一机制定义在 [useWnObjUploader 删除主定义与矩阵](../../40.features/use-wn-obj-uploader.md)**，本页不复制第二套矩阵。
> - **SFC 默认 `canRemoveFile` 与 hook 直调不同**：本组件 `withDefaults` 只设了 `valueType: "idPath"`、`uploadButton: true`、`clearButton: false`（`WnObjUploadBar.vue:11-15`），没有给 `canRemoveFile` 默认值。Vue 会把未传入的可选 Boolean Prop 转型为 `false`，因此**在 `<WnObjUploadBar>` 上省略 `canRemoveFile` 时 `props.canRemoveFile` 是 `false`**，hook 里的 `?? true` 不再生效——默认**不会执行远端 `rm`**：若同时没传 `onRemoveFile`（或回调返回 falsy），点击清除**连本地对象都不会清、也不会发 `change(null)`**。希望组件自动远端 `rm` 必须**显式传 `:can-remove-file="true"`**（schema `comConf` 中写 `canRemoveFile: true`）；希望宿主自行删远端传 `:can-remove-file="false"` 并处理 `onRemoveFile` 返回 `true`。
> - **有值时即使 `clearButton` 为 `false`（默认），前缀悬浮清除图标仍可能触发清除**：TiJS `TiUploadBar` 在前缀图标位置当 `!nilValue && isPrefixForClean` 时渲染 `.as-cleaner` 清除按钮（`tijs/src/lib/tile/upload/bar/TiUploadBar.vue:109-114`），而 `isPrefixForClean` 在 `prefixForClean` 未指定时等于 `!props.clearButton`（`tijs/src/lib/tile/upload/bar/use-upload-bar.ts:24-29`）。该前缀图标的渲染条件未检查 `readonly`。要彻底不提供前缀清除，可显式设置 `prefix-for-clean="no"` 并按需配置 `clear-button` 或自定义行为；不传 `canRemoveFile` 时前缀清除也不会自动 `rm`（同上 Boolean 转型），但仍会在配置了返回 `true` 的 `onRemoveFile` 时清本地。

## 介绍

`WnObjUploadBar` 是默认组件集中的单对象上传条，全局注册名与 schema `comType` 均为 **`WnObjUploadBar`**，注册的 `TiComRace` 是 **`INPUT`**（`src/lib/input/obj-upload-bar/wn-obj-upload-bar-index.ts:5,18-32`），源码目录也是 `src/lib/input/obj-upload-bar/`（目录与 `race` 一致）。`WnObjUploadBarInfo.com` 为真实 SFC `WnObjUploadBar`，`install` 注册同名全局组件，未声明 `defaultProps` / `exampleProps`。

Props 类型为 `CommonProps & Omit<UploadBarProps, "actions"> & WnObjUploaderProps`（`src/lib/input/obj-upload-bar/wn-obj-upload-bar-types.ts:1-6`）：`actions` 在类型上被排除；核心上传/删除/选择契约来自 `WnObjUploaderProps`（见 [useWnObjUploader 输入](../../40.features/use-wn-obj-uploader.md)），底层外观与按钮配置继承 TiJS `UploadBarProps`（通用机制见纯文本路径 `tijs/doc/reference/30.components/tile/ti-upload-bar.md` 与 `tijs/src/lib/tile/upload/_support/upload-types.ts`）。

**最小必填配置与宿主责任**：

- **`upload` 必填且 `upload.target` 必须是非空字符串**。`BarConfig` 直接读取 `props.upload.accept`（`WnObjUploadBar.vue:46`，无可选链）；运行时若 `upload.target` 为空，`doUpload` 会弹 `i18n:e-upload-target-not-set` danger 提示并早退，把内部 `_file` 留在已选状态（`isUploading` 保持 `true`），不发出 `change`/`fail`（`use-wn-obj-uploader.ts:275-280`）。
- **宿主通常维护 `value`（配合 `@change`）**：上传成功才发 `change`（payload 按 `valueType` 序列化）；删除清理完成后发 `change(null)`；选择已有对象只发 `choose-file` 不发 `change`。组件无 `defineExpose`，外部不能通过模板 ref 直接调 `doUpload`/`doRemoveFile`/`abortUpload`。
- **`value` 加载**：`watch(() => props.value, val => Uploader.value.loadObj(val), { immediate: true })`（`WnObjUploadBar.vue:71-79`）。默认 `valueType: "idPath"` 要求 `value` 为 `"id:..."` 形式字符串（内部 `substring(3)` 去前缀）或提供 `valueType: "id"` 配裸 ID（可配合 `mountHome` 加两段式目录前缀）。`loadObj` 失败只 reject Promise（watch 未 catch），不转成 `fail` 事件。

## 例子

### JSON 配置（schema `comConf` / Props 初值）

下面配置适合“默认不自动远端删文件，由 `onRemoveFile` 决定是否允许本地清值”的表单场景（`upload` 路径按你的 Walnut 目录权限调整）：

```json
{
  "valueType": "idPath",
  "canRemoveFile": false,
  "clearButton": true,
  "upload": {
    "target": "~/attachments",
    "mode": "a",
    "accept": "image/*,.pdf"
  }
}
```

### Vue 标签调用（选择已有对象 + 回调接管本地清理）

下面模板与脚本片段配对通过 `strict` `vue-tsc` 检查（对应 bunya 审核附件场景 `bunya/bunya-app/src/components/audit/_support/audit-attachment-upload.ts` 的 `canEmptyChooseFile` + `onOpenToChooseFile` + `objId.selfId` 用法模式）：

```xml
<WnObjUploadBar
  :value="value"
  value-type="idPath"
  :upload="{ target: '~/attachments', mode: 'a' }"
  :can-remove-file="false"
  :on-remove-file="onRemoveFile"
  :can-empty-choose-file="true"
  :on-open-to-choose-file="onOpenToChooseFile"
  clear-button
  @change="onChange"
  @choose-file="onChooseFile"
  @fail="onFail" />
```

```ts
import { ref } from "vue";
import type {
  AjaxResult,
  WnObj,
  WnObjInput,
  WnUploaderChooseFilePayload,
} from "@site0/ti-walnut";

const value = ref<WnObjInput | null>(null);

function onChange(val: WnObjInput | null) {
  // 上传成功为序列化后的值；删除清理完成或内部无 _obj 时为 null
  value.value = val;
}

function onFail(res: AjaxResult) {
  // 注意：服务端 ok:false / 非 2xx 不一定走 fail，详见 useWnObjUploader 矩阵
  console.warn("uploader fail", res.msg, res.data);
}

async function onRemoveFile(obj: WnObj): Promise<boolean> {
  // 本例 canRemoveFile 为 false：组件不会自动 rm，宿主可在这里处理业务引用或远端删除。
  // 返回 true 才允许 200ms 后本地清空并发出 change(null)；返回 false 则界面保留原值。
  return obj.id.length > 0;
}

async function onOpenToChooseFile(obj: WnObj | null): Promise<WnObj | null> {
  // 返回 null/undefined 表示用户取消；返回 WnObj 时组件发 choose-file 而不发 change
  return obj;
}

function onChooseFile(payload: WnUploaderChooseFilePayload) {
  // objId 结构为 { homeId?: string; selfId: string }，不要写成 payload.objId.id
  value.value = payload.value;
  console.log("chosen selfId:", payload.objId.selfId, "homeId:", payload.objId.homeId);
}
```

若希望上传成功前禁止用户替换已有值，本组件 `onUploadFile` 在 `_obj.value && !props.canReplace` 时弹 `i18n:wn-obj-upload-bar-can-not-replace`（warn）并直接返回（`WnObjUploadBar.vue:63-69`）；`canReplace` 缺省经 Boolean 转型为 `false`，所以默认已有对象时按钮/文件入口会被拦截。若希望远端 `rm` 自动执行，请把上面例子改为 `:can-remove-file="true"`，并注意此时 `onRemoveFile` 返回 `false` 无法恢复已删的远端对象。

## 控件参数

以下只列最小使用与删除/上传主契约相关参数；其余继承参数形态以源码类型为准。`WnObjUploadBar.vue` 的 `BarConfig`（`WnObjUploadBar.vue:23-61`）会用 `_.omit(props, ["value", "valueType", "onChooseFile"])` 展开其余 Props 再覆盖特定项后 `v-bind` 给 `TiUploadBar`（字符串 `"onChooseFile"` 并非本组件声明的 Props 键，属冗余省略，不影响功能）。

### 数据

- **`value`（`WnObjInput`，可选，默认 `undefined`）**：外部值；`hasValue = !!props.value` 决定 `BarConfig` 是否显示可清除状态。无值时 `BarConfig` 强制 `clearButton = false`、`prefixForClean = "no"`、`nilValue = true`（`:49-53`）。
- **`valueType`（`WnObjInputType`，可选，`withDefaults` 默认 `"idPath"`）**：`'obj' | 'id' | 'idPath' | 'path'`；决定 `change` 与 `choose-file` 的 `value` 序列化格式，同时影响 `loadObj` 对字符串输入的解析方式。
- **`preview`（`ImageProps`，可选）**：自定义预览；`BarConfig` 按 `{ objectFit: "cover" }` → `props.preview` → `Uploader.Preview`（当前本地文件或对象图标/base64）合并，后者优先级更高（`:33-39`）。
- **`text` / `tip`（可选）**：`text` 会被 `Uploader.Text` 覆盖（`:42`）；`tip` 在 `isInvalid` 为真时被覆盖为 `FailMessage` 且 `type` 被设为 `"danger"`（`:28-31`）。
- **`placeholder`（`string`，可选）**：`Text` 为空对象且无 `_file` 时经 `I18n.text(props.placeholder || "i18n:wn-obj-upload-bar-placeholder")` 显示（`use-wn-obj-uploader.ts:143`）。

### 行为

- **`upload`（`WnObjUploadSetup`，必填）**：`target` 必填；`progress`、`signal` 字段在类型上已从 `WnObjUploadSetup` 剔除（运行时被 hook 覆盖）。
- **`canRemoveFile`（`boolean`，可选；类型默认注释写 `true`，但本 SFC 省略实参时 Vue Boolean 转型为 `false`）**：控制是否执行内置远端 `rm`；详见顶部警告与 feature 主定义。
- **`canReplace`（`boolean`，可选，缺省经 Boolean 转型为 `false`）**：为 `false` 且内部 `_obj` 已加载时，`onUploadFile` 拦截上传并 `Alert` 警告（`WnObjUploadBar.vue:63-69`）。TiJS 拖拽入口也在 drop 前检查 `canReplace` 与 `hasValue`（`tijs/src/lib/tile/upload/_support/use-uploader.ts:162-171`）。
- **`canEmptyChooseFile`（`boolean`，可选，缺省经 Boolean 转型为 `false`）**：为真时，前缀清除图标未显示的分支（如空值状态，或 `prefix-for-clean="no"` 时）在 `TiUploadBar` 前缀位置渲染 `.as-choose` 按钮，点击发出 TiJS 内部 `"choose-file"` 事件，进而触发本组件模板 `@choose-file`（`tijs/src/lib/tile/upload/bar/TiUploadBar.vue:115-120`、`WnObjUploadBar.vue:87`）。
- **`multi`（`boolean`）**：`BarConfig` **强制 `multi = false`**（`WnObjUploadBar.vue:45`），调用方传 `multi: true` 也会被覆盖；`accept` 固定取 `props.upload.accept`（`:46`）。
- **`readonly`（`boolean`，可选）**：透传给 `TiUploadBar`；TiJS 用 `!props.readonly` 隐藏 ActionBar 按钮区（`tijs/src/lib/tile/upload/bar/TiUploadBar.vue:127`），但前缀清除图标渲染未检查 `readonly`（见顶部警告）。

### 外观

- **`uploadButton` / `clearButton`（`ActionBarItemInfo | boolean`，`withDefaults` 分别默认 `true` / `false`）**：控制 TiJS ActionBar 内置上传/清除按钮；`clearButton` 为 `false` 且 `hasValue` 为真时，默认改为显示前缀悬浮清除图标（除非 `prefixForClean` 显式设为 `"no"`）。
- **`prefixForClean`（`'no' | 'yes'`，可选）**：显式控制前缀是否作为清除区域；`hasValue` 为假时 `BarConfig` 强制写成 `"no"`（`WnObjUploadBar.vue:51`）。
- **`type` / `progress` / `width` / `height` / `style` / `className` / `textSize` 等**：继承自 `UploadBarProps` / `CommonProps`；`isInvalid` 时 `type` 被覆盖为 `"danger"`；仅当 `isUploading && Progress > 0` 时 `BarConfig` 写入 `progress.value = Progress`（`:56-59`）。

### 回调

- **`onRemoveFile`（`(obj: WnObj, emit: WnObjUploaderEmitter) => Promise<boolean>`，可选）**：函数型 Prop，不是事件。`obj` 为浅拷贝快照，`emit` 为组件内部 emitter；返回 `true` 仅表示允许本地延迟清理与 `change(null)`，`false` 不撤销远端 `rm`（统一规则链接本页顶部主定义）。
- **`onOpenToChooseFile`（`(obj: WnObj | null) => Promise<WnObj | null | undefined | void>`，可选）**：函数型 Prop，入参为当前内部 `_obj.value || null`；返回非空 `WnObj` 时才更新内部 `_obj` 并发出 `choose-file` 事件。

### 嵌套

- 本组件没有 `<slot>` 插槽出口，也没有插槽转发；模板只有单个 `<TiUploadBar>` 根组件（`WnObjUploadBar.vue:82-88`）。`actions` 在 `WnObjUploadBarProps` 中被 `Omit` 排除。

### 事件

按组件实际 `emit` 与模板接线核对（`WnObjUploaderEmitter` 声明见 `src/lib/_features/use-wn-obj-uploader.ts:26-30`）：

- **`change`**：payload 为 `WnObjInput | null`。仅在 ① `doUpload` 返回有效 `AjaxResult ok:true` 且 `data` 通过 `isWnObj` 且 `__to_obj_value` 未抛错时发出（payload 为 `valueType` 序列化值）；② 删除流程最终 `del_ok` 为真时延迟约 200 ms 发出 `null`；③ `doRemoveFile` 执行时 `_obj` 或 `_obj.id` 不存在时立即发出 `null`。
- **`fail`**：payload 为 `AjaxResult`（组件发出的固定 `ok: false`，`msg` 为 `"e.web.obj.upload.InvalidResult"` 或 `"e.web.obj.upload.Fail"`）。**服务端 `ok:false`、上传 reject/异常与取消均不发 `fail`**，详见 [上传动作矩阵](../../40.features/use-wn-obj-uploader.md)。
- **`choose-file`**：payload 为 `{ obj: WnObj; objId: { homeId?: string; selfId: string }; value: WnObjInput }`（`WnUploaderChooseFilePayload`）。仅由 `doChooseFile` 在 `onOpenToChooseFile` 返回非空对象时发出，**与 `change` 互斥不同时发**。注意 TiJS ActionBar 的上传按钮内部 action 名虽然也叫 `"choose-file"`，但 `onUploadActionFire` 会把它处理为 `Be.chooseFiles()` 后发 `"upload"`（`tijs/src/lib/tile/upload/_support/use-uploader.ts:50,109-118`），**不会**从 `TiUploadBar` 发出 `"choose-file"` 事件；只有前缀 `.as-choose` 图标点击才走本组件的 `choose-file` 链路。
- **`stop-upload` / `upload` / `clear`（内部底层事件，非 `WnObjUploaderEmitter` 声明项）**：`TiUploadBar` 自身的 `@upload` 和 `@clear` 已分别接到 `onUploadFile` 与 `doRemoveFile`；`TiUploadBar` 在进度中可能发出的 `"stop-upload"` **在本组件模板没有绑定到 `abortUpload()`**（`WnObjUploadBar.vue:83-87` 无 `@stop-upload`）。外层若在 `<WnObjUploadBar>` 上监听未声明为 emits 的 `@stop-upload` 可能按 fallthrough attrs 收到底层同名事件，但它不会中止上传，不要把它当作可靠的取消接口；本组件类型化公开事件仅上述三种。

## 总结

- `WnObjUploadBar` 是 `INPUT` 单值上传条：必填 `upload.target`，默认 `valueType: "idPath"`、`uploadButton: true`、`clearButton: false`，有值时默认可通过前缀悬浮清除图标触发 `clear`。
- 删除行为与 [useWnObjUploader 机制主定义](../../40.features/use-wn-obj-uploader.md) 完全一致：**本 SFC 省略 `canRemoveFile` 时实际为 `false`（不自动远端 `rm`）**；显式 `canRemoveFile: true` 才会先远端 `rm` 再 `onRemoveFile` 最后延迟清理。回调 `false` 从不撤销远端删除。
- 选择已有对象发 `choose-file`（用 `payload.objId.selfId`），不发 `change`；失败恢复不要只依赖 `fail` 事件。
- 本篇保持 `status: draft`：最小配置、默认值、`BarConfig` 覆盖规则、模板接线与删除/上传事件契约已按源码与测试核对；TiJS `UploadBarProps` 其余视觉参数组合及 `useWnObjUploader` 未展开的边缘视觉状态未做全量验收。维护时源码阅读顺序为 `src/lib/input/obj-upload-bar/wn-obj-upload-bar-index.ts` → `src/lib/input/obj-upload-bar/wn-obj-upload-bar-types.ts` → `src/lib/input/obj-upload-bar/WnObjUploadBar.vue` → `src/lib/_features/use-wn-obj-uploader.ts`。

## 延伸阅读

- **源码入口**
  - `src/lib/input/obj-upload-bar/wn-obj-upload-bar-index.ts` —— 注册名、`TiComRace.INPUT`、i18n 与全局安装。
  - `src/lib/input/obj-upload-bar/wn-obj-upload-bar-types.ts` —— `WnObjUploadBarProps` 类型组合。
  - `src/lib/input/obj-upload-bar/WnObjUploadBar.vue` —— `withDefaults`、`BarConfig`、`canReplace` 守卫与模板事件接线。
  - `src/lib/_features/use-wn-obj-uploader.ts` —— 上传、删除、选择与值序列化主逻辑。
- **相关文档**
  - [useWnObjUploader](../../40.features/use-wn-obj-uploader.md) —— 删除顺序、legacy/strict 矩阵与上传事件矩阵的唯一主定义。
  - [WnObjUploadTile](wn-obj-upload-tile.md) —— 同目录单值上传贴片（`choose-file` 与文本/按钮接线不同）。
  - [WnObjMultiUploadTiles](wn-obj-multi-upload-tiles.md) —— 删除只发 `remove`、由宿主请求远端删除的多文件组件。
  - [Walnut 服务单例](../../20.core/10-walnut-server.md) —— `Walnut.uploadFile` 与 `Walnut.exec` 底层契约。
  - [组件总目录](../README.md) —— 默认注册组件全量清单。

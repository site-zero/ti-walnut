---
title: WnObjUploadTile 单对象上传贴片
keywords: [WnObjUploadTile, 单对象上传贴片, 组件, INPUT, canRemoveFile, clearButton]
status: draft
---

# `WnObjUploadTile` 单对象上传贴片

> **删除与清除安全警告（看示例前先读）**
> `WnObjUploadTile` 的 `@clear` 同样接到 `doRemoveFile()`（模板 `@clear="Uploader.doRemoveFile()"`，`src/lib/input/obj-upload-tile/WnObjUploadTile.vue:82`）。远端 `rm` → `onRemoveFile` → 延迟清理的顺序、回调 `false` 不撤销远端删除、`rm` 非 2xx JSON 在 legacy `Walnut.exec` 下 resolved 后仍照常清理等规则，**统一以 [useWnObjUploader 删除主定义与矩阵](../../40.features/use-wn-obj-uploader.md) 为准**，本页不复制第二套矩阵。
>
> - **SFC 省略 `canRemoveFile` 时实际收到的是 `false`**：本组件 `withDefaults` 未给 `canRemoveFile` 默认值（`WnObjUploadTile.vue:11-15`），Vue 对未传入的可选 Boolean Prop 自动转型为 `false`，导致 hook 内 `props.canRemoveFile ?? true` 得到 `false`——默认点击清除**不执行远端 `rm`**；若没有返回 `true` 的 `onRemoveFile`，本地值也不会清、`change(null)` 也不发。要自动远端删除必须显式传 `:can-remove-file="true"`（schema `comConf` 中 `canRemoveFile: true`）。
> - **有 `props.value` 时清除按钮强制显示**：`TileConfig` 在 `hasValue`（`!!props.value`）为真时强制 `clearButton = true`（`WnObjUploadTile.vue:50-52`），即使调用方传了 `clearButton: false` 或 `withDefaults` 默认是 `false`。需要隐藏/禁用清除请结合 `readonly` 或 `canRemoveFile` + `onRemoveFile` 返回值控制，不要假设 `clear-button="false"` 能藏住清除按钮。

## 介绍

`WnObjUploadTile` 是默认组件集中的单对象上传贴片，全局注册名与 schema `comType` 均为 **`WnObjUploadTile`**，注册的 `TiComRace` 是 **`INPUT`**（`src/lib/input/obj-upload-tile/wn-obj-upload-tile-index.ts:5,14-28`），源码目录 `src/lib/input/obj-upload-tile/`（目录与 `race` 一致）。`WnObjUploadTileInfo.com` 为真实 SFC，未声明 `defaultProps` / `exampleProps`。

Props 类型为 `CommonProps & Omit<UploadTileProps, "actions"> & WnObjUploaderProps`（`src/lib/input/obj-upload-tile/wn-obj-upload-tile-types.ts:1-6`）。与 `WnObjUploadBar` 共用 `useWnObjUploader`（共享机制见纯文本 `tijs/doc/reference/30.components/tile/ti-upload-tile.md` 与 [useWnObjUploader](../../40.features/use-wn-obj-uploader.md)），但模板接线、文本显示、`canReplace` 守卫和 `choose-file` 行为存在明确差异（见下）。

**最小必填配置与宿主责任**：

- **`upload` 必填且 `upload.target` 非空**：`TileConfig` 直接读 `props.upload.accept`（`WnObjUploadTile.vue:44`）；空 `target` 会触发底层 `Alert` 早退并使 `isUploading` 卡在 `true`，不发 `change`/`fail`。
- **宿主维护 `value` 与 `@change`**：值变化经 `watch(() => props.value, ..., { immediate: true })` 调 `loadObj`（`WnObjUploadTile.vue:67-75`），加载失败不会转为 `fail` 事件。
- **不要指望 `Tile` 的选择已有对象 UI**：本组件模板没有 `@choose-file` 监听，也没有暴露内部 `doChooseFile` 给外部（无 `defineExpose`），所以 `onOpenToChooseFile` 和 `@choose-file` 在本组件上不会因 UI 操作触发；需要该能力请选 `WnObjUploadBar` 或直接调用 `useWnObjUploader`。

## 例子

### JSON 配置（schema `comConf`）

```json
{
  "valueType": "id",
  "canRemoveFile": false,
  "upload": {
    "target": "~/attachments",
    "mode": "r"
  }
}
```

### Vue 标签调用（默认不自动远端删文件，回调决定能否清本地）

下方 `xml` 与 `ts` 配对通过 `strict` `vue-tsc` 编译。若要让本贴片点击清除时自动删远端对象，把 `:can-remove-file="false"` 改为 `:can-remove-file="true"` 并自行承担远端 `rm` 先于回调执行的后果。

```xml
<WnObjUploadTile
  :value="value"
  value-type="idPath"
  :upload="{ target: '~/attachments', mode: 'a' }"
  :can-remove-file="false"
  :on-remove-file="onRemoveFile"
  clear-button
  @change="onChange"
  @fail="onFail" />
```

```ts
import { ref } from "vue";
import type { AjaxResult, WnObj, WnObjInput } from "@site0/ti-walnut";

const value = ref<WnObjInput | null>(null);

function onChange(val: WnObjInput | null) {
  // 上传成功为序列化后的值；删除清理完成或内部无 _obj 时为 null
  value.value = val;
}

function onFail(res: AjaxResult) {
  console.warn("upload fail payload", res.ok, res.msg);
}

async function onRemoveFile(obj: WnObj): Promise<boolean> {
  // 返回 true 才允许 200ms 后清本地并发 change(null)；false 保留界面旧值
  return obj.id.length > 0;
}
```

## 控件参数

参数按数据、行为、外观、回调、嵌套、事件分组；内部 `TileConfig` 计算属性见 `src/lib/input/obj-upload-tile/WnObjUploadTile.vue:23-61`，它把 `_.omit(props, ["value", "valueType"])` 透传给 `TiUploadTile` 后覆盖特定字段。

### 数据

- **`value`（`WnObjInput`，可选）**：外部值；`hasValue = !!props.value` 同时控制 `clearButton` 与 `nilValue` 覆盖逻辑。注意 `hasValue` 看 `props.value`，而 `doRemoveFile` 的删除主体看异步加载的 `_obj.value`（若 `props.value` 有值但 `loadObj` 尚未完成或返回非对象，点击清除会走 `doRemoveFile` 的 `else` 分支立即发 `change(null)` 而不 `rm`）。
- **`valueType`（`WnObjInputType`，可选，`withDefaults` 默认 `"idPath"`）**：支持 `'obj' | 'id' | 'idPath' | 'path'`；`idPath` 字符串输入按 `substring(3).trim()` 截取 ID，要求 `"id:"` 前缀。
- **`placeholder`（交叉类型，可选）**：`WnObjUploadTileProps` 中同时存在 `UploadTileProps.placeholder?: ThumbProps` 与 `WnObjUploaderProps.placeholder?: string`，TS 交叉后实测类型为 `(ThumbProps & string) | undefined`。最小调用无需传 `placeholder`；内部文字展示另受 `TileConfig.text = ""` 影响。
- **`preview`（`ImageProps`，可选）**：按 `{ objectFit: "cover" }` → `props.preview` → `Uploader.Preview` 合并（`WnObjUploadTile.vue:31-37`）。

### 行为

- **`upload`（`WnObjUploadSetup`，必填）**：`target` 必填；`accept` 取自 `props.upload.accept`；`multi` 被 `TileConfig` 强制为 `false`（`WnObjUploadTile.vue:43-44`）。
- **`canRemoveFile`（`boolean`，可选；SFC 省略实参经 Boolean 转型为 `false`）**：只在显式为 `true` 且 `onRemoveFile` 未阻止（或未配置）时才走完整 `rm → 本地清理`。
- **`canReplace`（`boolean`，可选，缺省 Boolean 转型为 `false`）**：**本组件 `onUploadFile` 不检查 `canReplace`**，直接调用 `doUpload`（`WnObjUploadTile.vue:63-65`，没有 Bar 的 `Alert` 拦截）。TiJS `TiUploadTile` 的拖拽 `useUploadDropping` 在拖拽/落下时检查 `canReplace` 与 `hasValue`（`tijs/src/lib/tile/upload/_support/use-uploader.ts:145-165`），但 TiJS 按钮选文件路径 `onUploadActionFire` 不检查 `canReplace`（`:109-118`）——因此 **`canReplace: false` 不能阻止 Tile 通过上传按钮替换已有值**。
- **`readonly`（`boolean`，可选）**：透传给 `TiUploadTile`；TiJS ActionBar 未在 `TiUploadTile.vue` 做 `readonly` 条件包裹（对比 `TiUploadBar.vue:127` 的 `!props.readonly`），`onUploadActionFire` 内部才在 `props.readonly` 时直接 return（`tijs/src/lib/tile/upload/_support/use-uploader.ts:105-107`），清除按钮的 `clear` action 也在该提前 return 之后——因此 `readonly: true` 时底层按钮 action 会被 TiJS 拦截，但模板暴露的 `@clear` 函数本身不做 `readonly` 判断。

### 外观

- **`clearButton`（`ActionBarItemInfo | boolean`，`withDefaults` 默认 `false`）**：**实际显示规则被 `TileConfig` 改写**——`hasValue` 为假强制 `false` 并置 `nilValue = true`，`hasValue` 为真强制 `true`（`WnObjUploadTile.vue:47-52`）。
- **`uploadButton`（`ActionBarItemInfo | boolean`，`withDefaults` 默认 `true`）**：透传给 `TiUploadTile`；在 `progress.value` 处于进度中状态时 `getActionBarProps` 会切换为 `stop-upload` 按钮（`tijs/src/lib/tile/upload/_support/use-uploader.ts:28-42`），但本组件未把该停止动作接到上传取消。
- **`text` / `tip` / `type`**：`text` 被 `TileConfig` **固定设为 `""`**（`WnObjUploadTile.vue:40`），因此 hook 的 `Text`（文件名/对象名/placeholder）**不会显示在贴片上**；`TiUploadTile` 内部 `ObjThumb` 在 `!nilValue` 时取 `props.text ?? "i18n:nil-obj"`，空串非 nullish 故文本为空（`tijs/src/lib/tile/upload/tile/use-upload-tile.ts:28-33`）。`tip` 与 `type` 在 `isInvalid` 时分别被覆盖为 `FailMessage` 与 `"danger"`（`WnObjUploadTile.vue:26-29`）。
- **`width` / `height` / `borderStyle` / `borderWidth` / `thumbStyle` / `progress` 等**：继承 `UploadTileProps`；`progress` 仅在 `isUploading && Progress > 0` 时由 `TileConfig` 写入当前进度值（`WnObjUploadTile.vue:55-58`）。

### 回调

- **`onRemoveFile`（`(obj: WnObj, emit: WnObjUploaderEmitter) => Promise<boolean>`，可选）**：函数型 Prop；`rm` 之后执行（若 `canRemoveFile` 有效为 true），回调返回值覆盖 `del_ok` 并决定 200 ms 后是否本地清理及发 `change(null)`。
- **`onOpenToChooseFile`（函数型 Prop，可选）**：虽在 `WnObjUploaderProps` 类型中声明，但**本 SFC 模板与 `defineExpose` 均无触发 `doChooseFile` 的入口**（`WnObjUploadTile.vue:78-83` 未绑 `@choose-file`），正常 UI 使用下不会被调用。

### 嵌套

- 本组件无 `<slot>` 插槽出口与转发；模板根节点为 `<TiUploadTile>`（`WnObjUploadTile.vue:78-83`），`actions` 在类型上被 `Omit`。

### 事件

按模板真实接线与 `emit` 核对（`WnObjUploaderEmitter` 类型声明见 `src/lib/_features/use-wn-obj-uploader.ts:26-30`）：

- **`change`**：payload `WnObjInput | null`。触发条件与 Bar 相同：上传成功且通过 `isWnObj` 与序列化、删除清理 `del_ok` 为真时延迟 200 ms、或 `doRemoveFile` 时 `_obj`/`_obj.id` 不存在立即发出。
- **`fail`**：payload `AjaxResult`（`ok: false`，`msg` 为 `"e.web.obj.upload.InvalidResult"` 或 `"e.web.obj.upload.Fail"`）。同样不覆盖 `ok:false` 只写状态、真实 `uploadFile` reject（含非 2xx/`!ok` 解析体）、异常与取消路径（完整矩阵见 [useWnObjUploader](../../40.features/use-wn-obj-uploader.md)）。
- **`choose-file`（类型已声明，但当前组件 UI 永不发出）**：`WnObjUploaderEmitter` 含 `(event: "choose-file", payload: WnUploaderChooseFilePayload)` 签名，`WnObjUploadTile.vue` 的 `defineEmits` 也使用同一 Emitter，但全组件只有 `useWnObjUploader` 的 `doChooseFile` 会 emit 它，而模板未绑 `@choose-file`、SFC 未暴露该方法——因此**实际界面操作不会发出 `choose-file`**（测试 K5 锁定传给 `TiUploadTile` 的 attrs 中无 `onChooseFile` 且外层监听不被调用）。
- **`stop-upload` / `upload` / `clear`（底层 TiJS 事件，非本组件声明 emits）**：`TiUploadTile` 的 `@upload` 与 `@clear` 分别接到 `onUploadFile` 与 `doRemoveFile`；`stop-upload` **未绑定 `abortUpload()`**，外层即使按 fallthrough 监听也不会中止上传。

## 总结

- `WnObjUploadTile` 与 `WnObjUploadBar` 共享 `useWnObjUploader` 的上传/删除核心顺序，但有四点组件层差异必须区分：**未绑 `@choose-file`**、`text` 恒为 `""`、`hasValue` 为真强制 `clearButton = true`、`onUploadFile` 无组件层 `canReplace` 拦截。
- 本 SFC 省略 `canRemoveFile` 时同样因 Vue Boolean 转型得到 `false`，默认清除不自动执行远端 `rm`；需要自动远端删除必须显式 `:can-remove-file="true"`，需要安全自定义删除用 `:can-remove-file="false"` + 返回 `boolean` 的 `onRemoveFile`（机制统一链接 [useWnObjUploader](../../40.features/use-wn-obj-uploader.md)）。
- 本篇保持 `status: draft`：最小配置、`TileConfig` 覆盖、模板接线与删除/上传事件已逐项核对；其余继承 `UploadTileProps` 外观参数组合未全量验收。源码阅读顺序：`src/lib/input/obj-upload-tile/wn-obj-upload-tile-index.ts` → `src/lib/input/obj-upload-tile/wn-obj-upload-tile-types.ts` → `src/lib/input/obj-upload-tile/WnObjUploadTile.vue` → `src/lib/_features/use-wn-obj-uploader.ts`。

## 延伸阅读

- **源码入口**
  - `src/lib/input/obj-upload-tile/wn-obj-upload-tile-index.ts` —— 注册名、`TiComRace.INPUT`、i18n 与安装。
  - `src/lib/input/obj-upload-tile/wn-obj-upload-tile-types.ts` —— `WnObjUploadTileProps` 类型组合。
  - `src/lib/input/obj-upload-tile/WnObjUploadTile.vue` —— `TileConfig` 覆盖规则与模板 `@upload` / `@clear` 接线。
  - `src/lib/_features/use-wn-obj-uploader.ts` —— 共用上传/删除/加载逻辑。
- **相关文档**
  - [useWnObjUploader](../../40.features/use-wn-obj-uploader.md) —— 删除顺序、legacy/strict 矩阵与上传事件矩阵唯一主定义。
  - [WnObjUploadBar](wn-obj-upload-bar.md) —— 支持 `@choose-file` 与 `canReplace` 拦截的上传条。
  - [WnObjMultiUploadTiles](wn-obj-multi-upload-tiles.md) —— 删除只发 `remove` 的多文件贴片组。
  - [Walnut 服务单例](../../20.core/10-walnut-server.md) —— `Walnut.uploadFile` 与 `Walnut.exec` 底层契约。
  - [组件总目录](../README.md) —— 默认注册组件全量清单。

---
title: useWnObjUploader 对象上传
keywords: [useWnObjUploader, 上传, WnObjInput, valueType, canRemoveFile, onRemoveFile, abortUpload]
status: draft
---

# `useWnObjUploader` 对象上传

> **删除安全警告（看任何示例前先读）**
> 本 hook 的 `doRemoveFile()` 在 `canRemoveFile` 判定允许时，默认顺序是**先执行远端 `rm` → 再 `await onRemoveFile(obj, emit)` → 最终 `del_ok` 为真才延迟约 200 ms 清理本地状态并发出 `change(null)`**。
>
> - `onRemoveFile` 返回 `false` **不会撤销已经发出的远端 `rm`**，只会阻止本地清理和 `change(null)`。
> - **公开 `Walnut.exec` 默认是 legacy 模式**：远端 `rm` 收到 HTTP 非 2xx 但响应体能被 JSON5 解析（无论是不是 `{ ok: false }` 的 `AjaxResult`）时会 **resolved 为解析后的对象**，`doRemoveFile` 不看返回体内容，照常置 `del_ok = true` 并继续回调与本地清理；HTTP 401 在 legacy 下完成票据与会话清理后 resolved `undefined`，同样会继续本地清理。不要把非 2xx 当成默认会 reject。底层传输矩阵见 [Walnut 服务单例](../20.core/10-walnut-server.md)，本篇不复制该定义。
> - **普通对象直调 hook 与 SFC 组件的 `canRemoveFile` 默认值不同**：直接以普通对象调用 `useWnObjUploader` 时 `canRemoveFile` 未传为 `undefined`，`props.canRemoveFile ?? true` 得 `true`（会自动执行远端 `rm`）；但在 `<WnObjUploadBar>` / `<WnObjUploadTile>` 组件上**省略 `canRemoveFile` 时 Vue 会把缺省的可选 Boolean Prop 转型为 `false`**（两个 SFC 的 `withDefaults` 均未给 `canRemoveFile` 设默认值），传给 hook 后 `false ?? true` 仍是 `false`，从而**跳过远端 `rm`**。若使用 SFC 希望自动远端删除，必须显式传 `:can-remove-file="true"`（schema `comConf` 中写 `canRemoveFile: true`）；希望调用方完全接管远端删除则显式传 `:can-remove-file="false"` 并在 `onRemoveFile` 中自行处理。
> - `WnObjMultiUploadTiles` **不使用**本 hook，删除按钮确认后只发出 `remove` 事件，不做远端 `rm`，详见各组件入口与本文「配合使用」。

## 解决什么问题

`useWnObjUploader` 把单对象上传控件共用的状态与动作集中到一个 composable：输入值序列化/反序列化、本地文件与对象预览、上传进度与取消、删除确认与本地清理、选择已有对象和失败提示状态。

它不是模块级共享 store：每次调用 `useWnObjUploader` 都会新建独立的 `_cache`（实例内 `Map`）、`_progress`、`_file`、`_fail_message`、`_mnt_home` 和闭包变量 `lastAbort`（`src/lib/_features/use-wn-obj-uploader.ts:79-84,259`）。底层对象读取委托给 `useWnObj()`，远端上传和命令执行分别调用 `Walnut.uploadFile` 与 `Walnut.exec`。

当前消费组件是 `WnObjUploadBar` 与 `WnObjUploadTile`。`WnObjMultiUploadTiles` 走自己的 `useWnObjMultiUploadTilesApi` 与 `useObjDropToUpload`，只共享底层的 `Walnut.uploadFile`，不复用本 hook 的删除/事件编排。

本篇状态保持 `status: draft`：本篇与三个组件入口已逐项核对本 hook 的 Props/事件类型、上传/删除/选择/加载矩阵、SFC 删除与清除接线；尚未对继承自 TiJS 的全部视觉 Props 组合、插槽或 `useObjDropToUpload` 全链路做完整验收，按写作规范不虚升 `done`。

## 输入

函数签名为 `useWnObjUploader(props, emit, _obj, _base64_data)`（`src/lib/_features/use-wn-obj-uploader.ts:72-77`），四个参数含义如下：

- **`props`（`WnObjUploaderProps`）**：
  - `value?: WnObjInput | null`：外部值，`WnObjInput = string | WnObj`（`src/_types/wn-com-types.ts:4`）。`hasValue` 计算属性只看 `!!props.value`，而删除动作看内部 `_obj.value`，二者在异步加载完成前可能不一致。
  - `valueType?: WnObjInputType`：支持 `'obj' | 'id' | 'idPath' | 'path'`，hook 内 `ValueType = props.valueType ?? "idPath"`（`:93`）。
  - `upload: WnObjUploadSetup`：类型为 `Omit<WnUploadFileOptions, "progress" | "signal">`（`:32`），其中 `target: string` 必填；运行时仍会检查 `!props.upload || !props.upload.target`（`:277`）。调用方在 `props.upload` 中传入的 `progress` 和 `signal` 会被 hook 内部进度回调与取消信号覆盖（`:291-297`）。`upload.accept` 由底层 `uploadFile` 做文件类型过滤（`src/core/wn-server.ts:1328-1373`），`upload.prefix` 为字符串时经 `useUploadName` 模板渲染（`src/core/wn-server.ts:1392-1395`）。
  - `mountHome?: WnObjInput`：挂载目录。`isWnObj` 对象直接深拷贝作目录对象，字符串经 `objs.fetch` 加载（`:179-189`）；后续按 ID 加载时取目录对象 `id` 拼前缀。
  - `canRemoveFile?: boolean`：是否允许内置远端 `rm`。hook 内读 `props.canRemoveFile ?? true`（`:375`），源码注释虽写“默认为 true”，但 SFC Boolean 缺省转型见上方警告。
  - `onRemoveFile?: (obj: WnObj, emit: WnObjUploaderEmitter) => Promise<boolean>`：删除回调，类型注释中的“返回 false 表示删除不成功”在源码里只落实为“阻止本地清理与 `change(null)`”（`:387-399`）。第一个参数是点击删除时对 `_obj.value` 做的浅拷贝 `{ ..._obj.value }`（`:377`），不是原引用；运行时按 truthy/falsy 判断结果（若返回 `undefined` 等 falsy 值同样不清理）。
  - `onOpenToChooseFile?: (obj: WnObj | null) => Promise<WnObj | null | undefined | void>`：选择已有对象的自定义弹窗/选择逻辑（`:67-69`）。
- **`emit`（`WnObjUploaderEmitter`）**：三个事件签名（`:26-30`）：
  - `(event: "change", payload: WnObjInput | null): void`
  - `(event: "fail", payload: AjaxResult): void`（`AjaxResult` 为 `{ ok: boolean; errCode?: string; msg?: string; data?: any }`，`src/_types/wn-types.ts:3-8`）
  - `(event: "choose-file", payload: WnUploaderChooseFilePayload): void`，payload 类型为 `{ obj: WnObj; objId: WnObjId; value: WnObjInput }`（`:20-24`）。其中 `WnObjId` 的真实字段是 `{ homeId?: string; selfId: string }`（`src/core/wn-util.ts:146-149`）——取值用 `payload.objId.selfId` / `payload.objId.homeId`，**没有 `objId.id` 字段**。payload 三个顶层键名实测就是 `obj`、`value`、`objId`。
- **`_obj`（`Ref<WnObj | undefined>`）与 `_base64_data`（`Ref<string | undefined>`）**：由调用方持有的响应式 ref，hook 直接读写（组件里由 SFC 传入 `ref<WnObj>()` / `ref<string>()`）。`_obj.value` 读回的是 Vue 响应式代理（如需原始对象引用可用 Vue `toRaw`）。`isWnObj` 判定要求 `obj` 为对象且 `id` 为字符串、`race` 严格匹配 `/^(DIR|FILE)$/`、`nm` 为字符串（`src/_types/wn-types.ts:19-27`），仅有 `id` 的对象不算 `WnObj`。

## 返回值 API

返回 13 个键（`:433-447`）：

- **计算状态**：`ValueType`（`'obj' | 'id' | 'idPath' | 'path'`）、`isUploading`（`!!_file.value`）、`isInvalid`（`!!_fail_message.value`）、`hasValue`（`!!props.value`）、`Preview`、`Text`、`Progress`、`FailMessage`。
  - `Preview` 优先级：`_file.value`（`{ src: File, objectFit: "cover" }`）→ 图片 MIME（`/^image\/(.+)$/`）且 `_base64_data` 非空（`data:image/...;base64,...`）→ 对象图标 `{ src: getWnObjIcon(obj) }`（`src` 为归一化 `IconObj`，由 TiImage 按类型渲染）→ `{}`（`:101-123`）。
  - `Text` 优先级：`_file.value.name` → `_obj.title || _obj.nm` → `I18n.text(props.placeholder || "i18n:wn-obj-upload-bar-placeholder")`（`:134-144`）。注意 `WnObjUploadTile` 模板配置会把自己的文本强制设成 `""`，不使用该 `Text` 结果。
  - `Progress` 与 `FailMessage` 分别只读暴露 `_progress` 与 `_fail_message`。
- **动作方法**：`loadObj`、`doUpload`、`abortUpload`、`doRemoveFile`、`doChooseFile`。它们的 Promise 默认 resolved/reject 模式见下面矩阵。

### `loadObj(input?)`：输入加载与缓存

源码位置 `:207-257,343-362`。所有分支都不发 `change` / `fail` / `choose-file` 事件：

| 输入与 `valueType` 分支 | 行为与状态变化 | Promise 结果 |
| --- | --- | --- |
| `input` falsy（`undefined` / `null` / `""`） | `_obj.value = undefined`、`_base64_data.value = undefined` 后早退（不清 `_fail_message`） | resolved `undefined` |
| `isWnObj(input)` 且 `valueType === "obj"` | `_obj.value = Util.jsonClone(input)`（深拷贝），再走末尾缩略图/base64 处理 | resolved `undefined` |
| `isWnObj(input)` 且 `valueType !== "obj"` | 不进入字符串分支也不更新 `_obj`，仅若原 `_obj.value` 存在则刷新其 base64（`obj` 类型入参只有 `valueType: "obj"` 才替换 `_obj`） | resolved `undefined` |
| 字符串 + `"id"` | `__load_by_obj_id(input)`：若 `_obj.value?.id === input` 直接返回；否则有 `_mnt_home.value?.id` 且 ID 不以 `homeId` 开头时拼成 `${homeId}:${input}`，先查实例 `_cache`，未命中调 `objs.get(theId)`，`__set_obj`（命中缓存存 `_cache`，`_obj.value` 不克隆直接赋值） | resolved `undefined`；`objs.get` reject 时 `loadObj` 原样 reject（无 try/catch） |
| 字符串 + `"idPath"`（默认） | 对入参直接做 `input.substring(3).trim()` 再去走 `__load_by_obj_id`（**假定前三个字符是 `id:`**，若传非 `id:` 开头字符串会被截掉前三字符） | 同上 |
| 字符串 + `"path"` | `objs.fetch(input)` 后 `__set_obj`（非 `WnObj` 结果会把 `_obj.value` 置为 `undefined`） | 同上；`objs.fetch` reject 时原样 reject |
| 字符串 + 其他值 | `console.error("Unknown WnObjInputType:", _input_type)`，`_obj.value = undefined` | resolved `undefined` |

末尾若 `_obj.value` 存在：`obj.thumb` 有值时 `await Walnut.loadBase64Data(obj.thumb)` 赋给 `_base64_data`，否则 `_base64_data = undefined`（`:249-256`）；`loadBase64Data` reject 同样会使 `loadObj` reject。`WnObjUploadBar.vue:71-79` 与 `WnObjUploadTile.vue:67-75` 的 `watch(() => props.value, val => Uploader.value.loadObj(val), { immediate: true })` 未 `await` 也未 `.catch`，因此底层读取异常不会转为组件 `fail` 事件。

### `doUpload(file)` 与 `abortUpload()`：上传动作—结果—状态—事件矩阵

源码位置 `doUpload` `:274-341`、`abortUpload` `:368-372`，底层 `uploadFile` 见 `src/core/wn-server.ts:1294-1530`（`uploadFile` 传输与 `AbortSignal` 定义归 core 文档 [Walnut 服务单例](../20.core/10-walnut-server.md)，本表只列本 hook 的消费结果）。

开始执行时先同步 `_file.value = file`（`:275`），因此 `isUploading` 立即变 `true`、`Text`/`Preview` 切到本地文件。

| 动作 / 底层 `uploadFile` 结果 | `_obj` 与 `_fail_message` 变化 | 发出的公开事件 | 结束后的 `_file` / `isUploading` 与 Promise 结果 | 其他输出（弹窗 / 日志） | 测试编号 |
| --- | --- | --- | --- | --- | --- |
| `upload` 未传或 `upload.target` 为空字符串 | 均不变 | 无 `change` / `fail` | **`_file` 保留为本次 `file`（`isUploading` 保持 `true`）**，`doUpload` resolved `undefined` 早退 | `Alert("i18n:e-upload-target-not-set", { type: "danger" })`（未 await） | U0 |
| `resolve` `AjaxResult`（`ok` 为布尔，`isAjaxResult`）且 `reo.ok` 为真、`isWnObj(reo.data)` 为真 | 进入 `try` 时已先 `_fail_message = undefined`；`__set_obj` 设置 `_obj` 并按 `id` 写入 `_cache`（不克隆） | `change` 一次，payload 为 `__to_obj_value` 结果 | 本次为最新上传时 `_file = undefined`、`isUploading = false`；Promise resolved `undefined`；`_progress` 不归零，保留最后进度回调值 | 无弹窗；进度回调更新 `_progress` | U1、U1b |
| `reo.ok` 为真但 `!isWnObj(reo.data)`（例如缺 `race` 或 `nm`） | `_fail_message = JSON5.stringify(reo.data, null, 2)`；若 `reo.data` 为 `undefined`，`JSON5.stringify` 返回 `undefined`，`isInvalid` 仍为 `false` | `fail` 一次：`{ ok: false, msg: "e.web.obj.upload.InvalidResult", data: reAsStr }`（`data` 为上面的字符串或 `undefined`） | 最新上传时 `_file` 清空；Promise resolved `undefined` | 无弹窗 | U4 |
| `AjaxResult` 但 `reo.ok` 为 `false` | `_fail_message = reo.msg`（`msg` 未提供则 `_fail_message` 为 `undefined`，`isInvalid = false`） | **不发 `fail`，不发 `change`** | 最新上传时 `_file` 清空；Promise resolved `undefined` | 无弹窗 | U3 |
| `uploadFile` resolve 非 `AjaxResult`（`ok` 非布尔或非对象） | `_fail_message = JSON5.stringify(reo, null, 2)` | `fail` 一次：`{ ok: false, msg: "e.web.obj.upload.Fail", data: reo }`（`data` 为原始值引用） | 最新上传时 `_file` 清空；Promise resolved `undefined` | 无弹窗 | U5 |
| `valueType === "path"` 且返回对象缺 `ph` 与 `pid`（`__to_obj_value` 抛 `Error`） | `_obj` **已先被 `__set_obj` 更新**为新对象，随后序列化抛错进 `catch`；`_fail_message` 保持 `undefined` | **不发 `change`，不发 `fail`** | 最新上传时 `_file` 清空；Promise resolved `undefined` | `console.error("Upload Result Fail:", e)` | U2 |
| `uploadFile` reject（`requiredPrefix`/`accept` 校验 Error、非 2xx 或 `!reo.ok` 解析后的 JSON 体、JSON5 解析 `SyntaxError`、网络错误或 `addMeta` 回写 reject） | `_fail_message` 保持进入 `try` 时清空的 `undefined`（`isInvalid = false`），`_obj` 不变 | **不发 `fail`，不发 `change`** | 最新上传时 `_file` 清空；Promise **resolved `undefined`**（异常被 catch 吞掉） | `console.error("Upload Result Fail:", e)` | U6 |
| 主动 `abortUpload()` 或被下一次 `doUpload` 覆盖取消 | 同异常分支：不写 `_fail_message`、不改 `_obj` | 不发 `fail` / `change` | 若无更新上传覆盖则 `_file` 清空、`isUploading = false`；Promise resolved `undefined` | W-SERVER 后 `signal` 真实调用 XHR `abort` 并 reject `name === "AbortError"` 的错误，进入同一 `catch` 打印 `console.error` | U7、X2 |

矩阵要点说明：

1. **真实 `Walnut.uploadFile` 下 `ok:false` 与非 Ajax 分支的触发条件**：底层 XHR 只有在 `status == 200 && reo && reo.ok` 时才 `resolve`（`src/core/wn-server.ts:1468`），其余解析成功的响应体一律 `reject(reo)`（`:1497-1500`）。因此**服务端真实返回非 2xx 或 `ok:false` 时，走的大概率是上面的 `reject` 分支（只 `console.error`，不发 `fail` 事件）**，而不是 `ok:false` 或“非 Ajax 发 `fail`”分支；后两个 resolve 分支主要在 `uploadFile` 被替换/mock 时覆盖。宿主若只用 `@fail` 监听上传失败，会漏掉这类真实失败，需要自行在封装层或 `onRemoveFile`/`change` 状态配合处理；当前源码不改这一事件默认行为。
2. **`valueType` 序列化规则（`__to_obj_value` `:157-177`）**：`"obj"` 返回 `Util.jsonClone(obj)`；`"id"` 返回 `obj.id`；`"idPath"`（默认）返回 `` `id:${obj.id}` ``；`"path"` 优先返回 `obj.ph`，无 `ph` 且有 `pid` 时返回 `` `id:${obj.pid}/${obj.nm}` ``，两者都没有时抛 `Error("Fail to create WnObj Path : ...")`。`Unknown WnObjInputType` 分支在 TS 类型合法时不可达。
3. **`lastAbort` 生命周期与取消**：`doUpload` 每次（通过 target 校验后）取消上一次 `lastAbort` 并新建 `AbortController`（`:283-289`），`lastAbort` 在完成后不置回 `undefined`，因此完成后调用 `abortUpload()` 只会对已完成的旧 controller 再调一次 `abort()`（`uploadFile` 内部 `settled` 已为真，不会二次 reject），无副作用。取消只在传了 `signal` 的 `uploadFile` 上生效；`abortUpload()` **不会**中止 `doRemoveFile` 发出的 `rm` 请求。另外，`uploadFile` 在 `addMeta` 非空且对象有 `id` 时还要异步 `exec` 回写元数据（`src/core/wn-server.ts:1471-1488`），此阶段 `settled` 仍为 `false`，此时触发 abort 也会按取消 reject `AbortError`。
4. **连续上传取消旧任务的 `_file` 竞态（本任务已修默认正常路径不变）**：修复前 `doUpload(A)` 进行中再调 `doUpload(B)`，A 的 `uploadFile` 因 abort reject 后在微任务里走 `catch` 并无条件执行 `_file.value = undefined`（旧 `:340`），会把 B 刚写入的 `_file` 抹掉，导致 B 还在上传时 `isUploading` 已变 `false`、预览/文字退回旧对象。机理是 `AbortController.abort()` 同步触发 XHR abort 与 `reject`，但旧 `doUpload` 的 `await` 恢复发生在之后的微任务（`uploadFile` `settled` 单次落定逻辑见 `src/core/wn-server.ts:1432-1454`）。本任务在 `use-wn-obj-uploader.ts` 中让本次调用持有局部 `controller`，仅当 `lastAbort === controller` 时才清理 `_file.value`：**不取消的单次上传（成功、`ok:false`、异常、手动 `abortUpload()`）结束时 `_file` 清理行为与之前完全一致**，旧上传的 `console.error` 日志也保持不变，只消除了过期回写。测试 U8（微任务立即 settle）与 U9（迟到 reject 且两次传入同一个 `File` 引用）锁定，修复前 U8/U9 红、修复后全绿。若业务需要完全避免旧任务 `console.error` 噪音，可在宿主包装日志，本 hook 默认不吞日志。

### `doRemoveFile(options?: WnObjRemoveFileOptions)`：删除主定义与 legacy / strict 矩阵

类型签名（本任务新增可选参数与导出类型，未改任何 Props / Emitter）：

```text
export type WnObjRemoveFileOptions = {
  strict?: boolean; // 可选，默认 false/未传时走 legacy
};

doRemoveFile(options?: WnObjRemoveFileOptions): Promise<void>
```

默认兼容顺序（逐行对应源码 `:374-405`，组件 `@clear` 模板以 `Uploader.doRemoveFile()` 零参调用）：

1. **入口守卫**：只有 `_obj.value && _obj.value.id` 为真才进入删除流程；否则走 `else` **立即同步调用一次 `emit("change", null)`** 并返回，不读 `canRemoveFile`、不调 `onRemoveFile`、不发 `rm`、不排延迟定时器，也不清 `FailMessage` 或重置 `Progress`（R7）。
2. **远端 `rm`**：`can_remove = props.canRemoveFile ?? true`。为真时先把 `_progress.value` 设为 `_.random(0, 0.8, true)`（0 到 0.8 随机浮点数），再执行 ``await Walnut.exec(`rm 'id:${obj.id}'`)``；成功后 `del_ok = true`、`_progress.value = 1`。`doRemoveFile` 不传 `as`，因此 `exec` 的 `as` 为 `undefined`（默认文本模式），HTTP 2xx 下 resolved 的是**原始响应字符串**（`:319`）。
3. **自定义回调**：若配置了 `onRemoveFile`，执行 `del_ok = await props.onRemoveFile(obj, emit)`——注意是**直接覆盖** `del_ok`（不是 `del_ok && ...`），且 `canRemoveFile: false` 时回调仍会被调用（`:387-389`）。
4. **延迟本地清理**：只有最终 `del_ok` 为 truthy 才用 `_.delay(..., 200)` 排一个约 200 ms 的 `setTimeout`；到期后执行 `_progress = 0`、`_obj = undefined`、`_base64_data = undefined`、`_fail_message = undefined`、`emit("change", null)`（`:391-399`）。**`doRemoveFile()` 返回的 Promise 在定时器排好后立即 resolved `undefined`，不会等待 200 ms**。若 `del_ok` 为 falsy，则不清本地、不发 `change`，`_progress` 保持步骤 2 写入的值（若执行过 `rm` 通常为 `1`，若 `canRemoveFile: false` 则保持原值，R2/R4）。

**`canRemoveFile: false` 这一现有绕行的宿主责任**：

- 配置 `canRemoveFile: false` 后，hook **完全不执行远端 `rm`**，删除与否和怎么删交给调用方在 `onRemoveFile` 中决定：
  - 回调返回 `true`：200 ms 后本地清空并 `emit("change", null)`（本仓库工作区外部项目 bunya 的 `bunya/bunya-app/src/components/audit/_support/audit-attachment-upload.ts` 即采用 `canRemoveFile: isTmp` + `onRemoveFile: async () => true` 模式，非临时附件借回调 true 仅清本地而不删远端）。
  - 回调返回 `false`（或未配置 `onRemoveFile`）：本地保留、不发 `change`。所以 `canRemoveFile: false` 单独使用而又不补返回 `true` 的回调时，清除按钮不会清掉界面上的旧对象。
- 想避免远端删除的 `rm` 失败误清本地，有两种方式：
  - 直接调用 hook 方法时传 `doRemoveFile({ strict: true })`（组件模板 `@clear` 固定无参调用 `doRemoveFile()`，SFC 的 clear 按钮本身不会因此走 strict）；
  - SFC 组件上推荐 `:can-remove-file="false"` + 自定义 `onRemoveFile` 内自行用 `Walnut.exec(cmd, { strict: true })` 删除并在失败时 `catch` 返回 `false`（见「配合使用」TS-2 示例，编译已验证）。

下表覆盖远端 `rm` 结果 × `onRemoveFile` 行为在 **legacy resolved（默认）** 与 **显式 strict** 两种模式下的完整事件顺序。表中“延迟清理”均指 200 ms 后 `_progress=0`、`_obj/_base64_data/_fail_message` 清空并发出唯一一次 `change(null)`；除该行特别注明外，不发生其他公开事件，`change` 之外不会发 `fail` 或 `choose-file`。

| `rm` 传输/响应场景 | `onRemoveFile` 行为 | 模式 | `onRemoveFile` 是否调用与顺序 | 本地清理与事件顺序 | `doRemoveFile()` Promise 结果与弹窗/副作用 | 测试编号 |
| --- | --- | --- | --- | --- | --- | --- |
| 200 OK（任意文本体，含 JSON 文本，因 `as` 未传按文本 resolved） | 未配置（`canRemoveFile` 为 true） | legacy / strict 相同 | 不调用（`del_ok` 已由 rm 置 `true`） | 先 `rm` resolved → 立即排 200 ms 定时器 → 200 ms 后延迟清理 + `change(null)` | 排完定时器即 resolved `undefined`（早于 `change(null)`）；无弹窗 | R1、E1、S1 |
| 200 OK | 返回 `true` | legacy / strict 相同 | `rm` resolved 后调用（`seq = ["rm", "cb"]`） | 回调 resolved `true` → 200 ms 后延迟清理 + `change(null)` | 同上 | R1、E1 |
| 200 OK | 返回 `false`（或其他 falsy） | legacy / strict 相同 | `rm` resolved 后调用 | `rm` 已执行不撤销；不清理、不发 `change(null)`，`Progress` 保持 `1` | 定时器未排，`doRemoveFile` 仍 resolved `undefined` | R2、S5 |
| **非 2xx 但 JSON5 可解析（含 `{ok:false,msg:...}` 或非 Ajax JSON `{error:...}`）** | 未配置 | legacy（默认） | 不调用（`exec` **resolved** 解析后对象，`del_ok` 仍被置 `true`） | **按成功处理**：200 ms 后延迟清理 + `change(null)` | `doRemoveFile` resolved `undefined`；**不弹 `AlertError`** | E2 |
| **非 2xx 但 JSON5 可解析（同上两种 JSON）** | 返回 `true` | legacy（默认） | **仍触发**，在 `exec` resolved 之后 | 200 ms 后延迟清理 + `change(null)` | `doRemoveFile` resolved `undefined`；不弹 `AlertError` | E2 |
| 非 2xx 但 JSON5 可解析 | 返回 `false` | legacy（默认） | **仍触发** | 回调 false 阻止本地清理与 `change(null)` | `doRemoveFile` resolved `undefined` | E2b |
| 非 2xx 但 JSON5 可解析 | 未配置 或 返回任意值（回调在 reject 后才谈不到，故 strict 下不会执行） | strict（`doRemoveFile({ strict: true })` 或 `Walnut.exec(..., { strict: true })`） | **不调用**（`exec` 在 JSON 非 2xx 分支直接 reject） | **不做本地清理、不发 `change(null)`**，`_obj` 与 `_fail_message` 不变，`Progress` 停在随机初值（`< 1`） | **reject `WnCommandHttpError`**：`status`、`rawBody`、`body`（解析后对象）、`cmdText` 与 `legacyTransportResolved: true`；**不弹 `AlertError`** | S2 |
| 非 2xx 纯文本（如 `e.cmd.rm : ...` 或任意非 JSON 文本；注意 `doRemoveFile` 未传 `as: "json"`，不走 `parseLogicError`） | 任意 | legacy（默认） | **不调用** | 不清理、不发 `change(null)`，`Progress` 停在随机初值（`< 1`） | `JSON5.parse` 失败后 `console.error` 并 `await AlertError("Fail To Process", cmd, str)`；**弹窗关闭后 reject 原始字符串 `str`（不是 `Error` 实例）** | E4 |
| 非 2xx 纯文本（`as` 未传） | 任意 | strict | **不调用** | 不清理、不发 `change(null)`，`Progress` `< 1` | `console.error` 后 `alertErrorSafe` 等待弹窗 settle（期间 `doRemoveFile` Promise 挂起），随后 **reject `WnCommandHttpError`**（`message === rawBody === str`、`status`、`alerted: true`；不带 `legacyTransportResolved`） | S3 |
| HTTP 401 | 未配置 | legacy（默认） | 不调用，但继续置 `del_ok = true` | 先同步清理票据/会话 → 200 ms 后延迟清理 + `change(null)` | `exec` resolved `undefined`；`clearTicket` 与 `session.resetSession()` 已执行（不 reload）；不弹 `AlertError` | E3 |
| HTTP 401 | 返回 `true` / `false` | legacy（默认） | **会调用**（因为 401 默认 resolved `undefined`） | 返回 `true` 走 200 ms 延迟清理 + `change(null)`；返回 `false` 不清理不发 `change` | 票据与 `resetSession` 清理已完成（会话仍已被登出清掉） | E3 |
| HTTP 401 | 任意 | strict | **不调用** | 不清理、不发 `change(null)` | 完成同样票据与会话清理后 reject `WnCommandHttpError`（`status: 401`、`rawBody` 原文、`legacyTransportResolved: true`）；不弹 `AlertError` | S4 |
| 网络错误导致 `fetch` reject（非 abort） | 任意 | legacy（默认） | **不调用** | 不清理、不发 `change(null)`，`Progress` `< 1` | `console.error("run-command fail: ", reason)` + `AlertError` 后 reject 原 `reason`（若自定义 `AlertError` resolve 则由下一行 `throw reason` 抛出） | E5 |
| 网络错误导致 `fetch` reject（非 abort） | 任意 | strict | **不调用** | 不清理、不发 `change(null)` | `alertErrorSafe` 后 reject 原 `reason` | S6 |
| `rm` reject（任何模式） | 任意 | legacy / strict | **不调用** | 不清理、不发 `change(null)` | `doRemoveFile` reject `rm` 的拒绝原因（无 `try/catch` 包装）；若 `onRemoveFile` 自身 throw/reject 则 reject 该回调错误且远端 `rm` 已先执行过 | R5、R6 |

与取消/并发竞态的组合表现（均已锁定或源码核实）：

- **`abortUpload()` 不影响 `rm`**：`doRemoveFile` 调 `Walnut.exec` 未传 `signal`（`fetch` `init.signal` 为空），所以删除 `rm` 在途时调用 `abortUpload()` 不会中止 `rm`；`rm` 落定后仍按上表执行回调与清理（X1 实测）。
- **200 ms 延迟窗口与重入风险（保留 legacy 未改）**：`doRemoveFile` 返回后定时器尚未执行。若在这 200 ms 内调用方重新 `loadObj` 或上传/选择了新对象写入了 `_obj`，旧定时器到期仍会把新 `_obj`、`_base64_data`、`_fail_message` 清空并发出 `change(null)`（R9 实测锁定）。**规避方式**：在宿主收到本次 `change(null)`（或把 `doRemoveFile()` Promise resolved 后再额外等待约 200 ms）之前，不要复用同一 hook 实例写入新值；需要立即换值时先完成或放弃本次删除。
- **与 legacy 非 2xx resolved 的组合风险**：legacy 非 2xx JSON 或 401 resolved 导致本地照常 200 ms 后清空的场景，若调用方以为远端文件一定已删而立即在服务端重建/重传同名对象，会出现“远端未删但本地已清空”的状态分叉；如业务不能接受，请使用上述 `doRemoveFile({ strict: true })` 或 `canRemoveFile: false` + strict `onRemoveFile` 方案（strict 只拦 HTTP 非 2xx/401/默认中止，不拦截 HTTP 200 `{ok:false}` 文本结果——`rm` 的 `as` 为文本，200 下本就返回原文本字符串，如需校验业务内容仍需在 `onRemoveFile` 中自行处理，见 [Walnut 服务单例](../20.core/10-walnut-server.md)）。
- **取消上传 settle 与删除并发**：旧上传被取消 settle 只走 `doUpload` 的 `catch`（`console.error`）和条件式 `_file` 清理，不写 `_obj`、不发事件；与 `doRemoveFile` 并发时最终只有删除定时器发出一次 `change(null)`（X2 实测）。上面第 4 点说明的 `_file` 守卫同时保证：即使 `rm` 在 legacy 非 2xx JSON 下 resolved 并继续回调/排定时器，期间被新 `doUpload` 启动的前一次在途上传也不会再误清新上传的 `_file` 标记。

### `doChooseFile()`：选择已有对象

源码位置 `:407-418`。无 `try/catch`：

- 未配置 `onOpenToChooseFile`：直接 resolved `undefined`，不发事件（C2）。
- 已配置：先 `await props.onOpenToChooseFile(_obj.value || null)`（注意传的是 `_obj.value` 或 `null`，不是原始 `props.value` 字符串）。
  - 返回 `null` / `undefined` / 其他 falsy 值：视为取消或放弃，`_obj` 不变、不发任何事件，resolved `undefined`（C2）。
  - 返回 truthy `WnObj`：`newObj` 先赋值给 `_obj.value`（**直接赋引用，不走 `__set_obj`，不克隆也不写 `_cache`**），再计算 `val = __to_obj_value(newObj)` 与 `objId = parseObjId(newObj.id)`，发出 `emit("choose-file", { obj: newObj, value: val, objId })`（源码对象键顺序为 `obj`、`value`、`objId`），**绝不发 `change`**（C1）。
  - 若 `newObj` 缺 `ph`/`pid` 且 `valueType === "path"`：`__to_obj_value` 抛错导致 `doChooseFile()` **reject**，此时 `_obj.value` 已被赋成 `newObj`，且不发 `choose-file`（C3）。
  - 若 `onOpenToChooseFile` 自身 reject：`doChooseFile` 原样 reject。
- `parseObjId(id)`（`src/core/wn-util.ts:151-157`）：仅当 `id` 严格匹配两段式 `home:self`（`/^([^:]+):([^:]+)$/`，各一段不含冒号）时返回 `{ homeId, selfId }`，否则返回 `{ selfId: id }`（对象字面量不带 `homeId` 键）。

## 配合使用

下面两个 TypeScript 示例均已在工作区 `strict` 配置下通过 `vue-tsc` 类型检查。示例一演示直接调用 hook（组件 `WnObjUploadBar` 内部同样这样调用），示例二演示组件上推荐的“调用方接管远端 strict 删除”写法。

```ts
import { ref } from "vue";
import { useWnObjUploader } from "@site0/ti-walnut";
import type {
  WnObj,
  WnObjUploaderEmitter,
  WnObjUploaderProps,
} from "@site0/ti-walnut";

const props: WnObjUploaderProps = {
  upload: { target: "~/attachments", mode: "a", accept: "image/*,.pdf" },
  valueType: "idPath",
  canRemoveFile: true,
  onRemoveFile: async (obj) => {
    console.log("onRemoveFile 收到快照对象", obj.id);
    return true;
  },
};

const _obj = ref<WnObj>();
const _base64_data = ref<string>();
const emit: WnObjUploaderEmitter = (event, payload) => {
  console.log("uploader event", event, payload);
};

export async function runUploaderDemo() {
  const uploader = useWnObjUploader(props, emit, _obj, _base64_data);
  await uploader.doRemoveFile();
  await uploader.doRemoveFile({ strict: true });
}
```

使用 SFC 组件且需要“只有远端确认删除成功才清本地”时，用 `canRemoveFile: false` 配合 `onRemoveFile`（下方配置对象可直接展开到组件 `:can-remove-file` / `:on-remove-file`，也可在 `setup` 里展开进 props）：

```ts
import { Walnut } from "@site0/ti-walnut";
import type { WnObjUploaderProps } from "@site0/ti-walnut";

export const customRemoveProps: WnObjUploaderProps = {
  upload: { target: "~/attachments" },
  canRemoveFile: false, // 关闭内置 rm，让回调成为真正的远端删除决策点
  onRemoveFile: async (obj) => {
    try {
      await Walnut.exec(`rm 'id:${obj.id}'`, { strict: true });
      return true; // 远端确认成功才允许 200ms 后清本地并 emit change(null)
    } catch (err) {
      console.error("远端删除失败，保留本地对象与显示", err);
      return false; // 阻止本地清理，不触发 change(null)
    }
  },
};
```

三个组件入口共用本页的删除顺序与 `onRemoveFile` false 语义定义（各页只写自己的接线差异与最小调用，不另立规则）：

- [WnObjUploadBar](../30.components/input/wn-obj-upload-bar.md)：绑定 `@clear`、`@upload`、`@choose-file`。
- [WnObjUploadTile](../30.components/input/wn-obj-upload-tile.md)：绑定 `@clear`、`@upload`，未绑定 `@choose-file`。
- [WnObjMultiUploadTiles](../30.components/input/wn-obj-multi-upload-tiles.md)：不使用本 hook；其删除由宿主监听 `remove` 事件自行请求远端删除并刷新 `value`（工作区 bunya 的 `bunya/bunya-app/src/components/activity/detail/use-act-detail-api.ts` 中 `removeAttachments` 就是在 `remove` 回调里做 `rm`/`removeById`、关联清理、设置 `status: "deleting"` 与重新加载 `value` 的真实样本）。TiJS 底层上传条/贴片机制见纯文本路径 `tijs/doc/reference/30.components/tile/ti-upload-bar.md`、`tijs/doc/reference/30.components/tile/ti-upload-tile.md`。

## 注意事项

- **缓存是 hook 实例级 `_cache`**：按拼接 `mountHome` 后的 `theId` 缓存 `WnObj` 引用（`__set_obj` 不克隆），同一实例内再次 `loadObj` 命中缓存不会重新请求服务端，外部对象被改名后也不会因缓存失效自动刷新；新建 `useWnObjUploader` 实例缓存隔离。
- **`valueType` 与输入形态匹配**：`value` 传入字符串时，`"id"` / `"idPath"` / `"path"` 分别走对应字符串分支；`value` 传入 `WnObj` 对象时只有 `valueType: "obj"` 会直接采用该对象（否则 `_obj` 不被这次输入更新）。默认 `"idPath"` 期望 `id:xxx` 格式字符串。
- **`path` 序列化前置要求**：上传成功分支虽在 `__to_obj_value` 前已改 `_obj`，但异常会使 `change` 不发出；选择对象分支同样会 reject。若业务用 `path` 输出，请确保服务端返回的对象含 `ph`（或 `pid`）。
- **`fail` 事件不是全量错误通知**：服务端 `AjaxResult` `ok:false` 分支只写 `FailMessage`；真实 `uploadFile` reject（含非 2xx、HTTP 200 但 `ok:false` 的响应体、`accept`/`requiredPrefix` 校验失败、取消）只 `console.error`。`FailMessage` 在 `doUpload` 进入 `try` 时会先清空。
- **函数类型 Props 与事件同名混淆**：`onRemoveFile`、`onOpenToChooseFile` 是 Props 字段（函数值），`change`、`fail`、`choose-file` 才是 `WnObjUploaderEmitter` 事件。Bar/Tile 两个 SFC 均无 `defineExpose`，外部模板 ref 拿不到内部 `Uploader` 动作对象。
- **跨库引用路径**：TiJS 文档与源码引用统一使用 `tijs/...` 纯文本路径（相对工作区根），不写 `./` / `../` 前缀。

## 延伸阅读

- **源码入口**
  - `src/lib/_features/use-wn-obj-uploader.ts` —— hook Props、事件、上传/删除/选择与加载编排主定义。
  - `src/core/wn-server.ts` —— `Walnut.exec`、`uploadFile`（XHR、进度、signal 中止与响应分支）实现。
  - `src/core/wn-run-command.ts` —— `wnRunCommand` 的 legacy/strict 非 2xx、401 与弹窗/reject 分支。
  - `src/_types/wn-types.ts` —— `isAjaxResult`、`isWnObj`、`AjaxResult` 与 `WnObj` 类型守卫。
  - `src/core/wn-util.ts` —— `WnObjId` 与 `parseObjId` 实现。
  - `src/lib/input/obj-upload-bar/WnObjUploadBar.vue` —— Bar 模板事件接线与 `canReplace` 拦截。
  - `src/lib/input/obj-upload-tile/WnObjUploadTile.vue` —— Tile 模板事件接线与显示配置。
- **相关文档**
  - [Walnut 服务单例](../20.core/10-walnut-server.md) —— `Walnut.exec` / `wnRunCommand` 完整 legacy 与 strict 传输矩阵、`uploadFile` 契约（底层机制唯一权威说明）。
  - [useWnObj](use-wn-obj.md) —— 本 hook 内部用于加载目录和对象的 `useWnObj` 读取接口。
  - [useUploadName](use-upload-name.md) —— `uploadFile` 的 `prefix` 字符串模板命名上下文。
  - [WnObjUploadBar](../30.components/input/wn-obj-upload-bar.md) —— 单对象上传条组件入口。
  - [WnObjUploadTile](../30.components/input/wn-obj-upload-tile.md) —— 单对象上传贴片组件入口。
  - [WnObjMultiUploadTiles](../30.components/input/wn-obj-multi-upload-tiles.md) —— 多文件上传贴片组组件入口（删除只发 `remove`）。

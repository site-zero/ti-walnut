---
title: WnCmdRunner Walnut 命令执行与输出视图
keywords: [WnCmdRunner, Walnut 命令执行与输出视图, stdin, sucessAs, command, VIEW]
status: draft
---

# `WnCmdRunner` Walnut 命令执行与输出视图

## 介绍

`WnCmdRunner` 用一句话概括：**挂载即按 `command` Prop 自动执行一次 Walnut 命令并把命令回显、结果文本和结束提示逐行输出的视图**。它注册 `TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/misc/cmd-runner/`。

组件模板**只有输出日志区域，没有任何命令输入框**（`WnCmdRunner.vue:39-50`）。`input` Prop 是传给服务端命令的 **stdin 输入流**，不是界面上的命令输入框模型。本篇已核对最小运行配置、默认值、输出时序与三个事件的真实触发顺序；非 2xx 网络/弹窗底层规则以服务端单例专页为准，本页只链接，保持 `draft`。

## 例子

### 最小 JSON 配置

`command` 在 TS 类型中可选（省略或空串会回退到默认兜底命令，见「数据」），但作为一次明确命令执行的最小配置应显式给出 `command`：

```json
{
  "command": "echo hello ${name}",
  "vars": { "name": "Walnut" }
}
```

### Vue 最小可运行例子

```xml
<script setup lang="ts">
  import { ref } from "vue";
  import { WnCmdRunner } from "@site0/ti-walnut";

  // 组件无 props watch、无对外暴露的 reload 方法：需要重跑时用 key 重新挂载
  const runKey = ref(0);
  const stdinText = "line-1\n";
  const lastSuccess = ref("");

  function onSuccess(payload: unknown) {
    lastSuccess.value = String(payload);
  }
</script>

<template>
  <div>
    <button type="button" @click="runKey++">重新执行</button>
    <p>上次成功输出：{{ lastSuccess }}</p>
    <WnCmdRunner
      :key="runKey"
      command="echo hello ${name}"
      :vars="{ name: 'Walnut' }"
      :input="stdinText"
      @success="onSuccess"
    />
  </div>
</template>
```

## 控件参数

### 数据

- **`command`（`string`，可选）**：要执行的命令文本，默认 `undefined`。
- 若 `!props.command`（省略或空串），执行兜底命令字面量（自身含反引号，外层用双反引号标注）：`` echo `-NO COMMAND-` ``。
  - 若 `props.vars` 为 truthy（包括 `{}`），先用 TiJS `Tmpl.exec(props.command, props.vars, false)` 渲染命令模板（占位符语法 `${key}`，`showKey=false`）；`vars` 未传时直接使用原始 `command`。
- **`input`（`string`，可选）**：**stdin 输入流，不是命令输入框**。内部固定调用 `Walnut.exec(cmdText, { input: props.input })`；当 `props.input` 省略时，第二参仍是对象字面量 `{ input: undefined }`（`use-cmd-runner.ts:49`）。底层如何写入请求字段 `in` 与编码由 `Walnut.exec` 负责。
- **`sucessAs`（`'json' | 'text'`，可选）**：控制 `success` 事件载荷格式。公开 Prop 名是源码里的特殊拼写 **`sucessAs`**（少一个 `c`，不要改写成 `successAs`），模板 kebab 写法对应 `sucess-as`。仅当值精确等于 `'json'` 时对 `re` 执行 `JSON5.parse(re)` 后发出解析值；省略、`'text'` 或其他值均发出 `Walnut.exec` resolve 的原始 `re`。
- **`preface` / `epilog`（`string | string[]`，可选）**：`withDefaults` 运行时默认分别为 `"# It will run a command, please wait ..."` 和 `"Command done"`。
  - `preface` 只在 `reload()` 开始时通过 `appendInfo` 追加到输出行（`appendInfo` 跳过 falsy 值，传 `""` 则不打印前缀行；数组逐项追加）。
  - `epilog` 在每次 `exec` 成功取得响应并解析出文本行后，以 `[props.epilog, duText].join(' : ')` 拼成完成行追加（`duText` 来自 `DateTime.parseTime(du).toString()`）。

### 行为

- **触发时机**：`onMounted` 自动调用一次 `CR.reload()`（`WnCmdRunner.vue:27-31`），`reload` 打印 `preface` 后调用 `exec()`。**源码没有对 `command`/`input`/`vars` 注册 watch**：挂载后修改这些 Props 不会自动重新执行（测试 C05 已验证），需要重跑时由父层改 `:key` 重新挂载。
- **执行与事件时序**（`use-cmd-runner.ts:42-67`）：
  1. 确定 `cmdText`（内部 `exec(input?)` 的形参 `input` 若提供会**覆盖命令文本**——注意这是内部 hook 函数的命令覆盖参数名，跟 Props `input` stdin 完全不是一回事；组件本身无 `defineExpose`，父层模板 ref 拿不到这个内部 `exec`）。
  2. 追加执行前回显行（固定前缀 `~:> ` 后接命令文本），置 `_processing=true`（显示旋转图标行 `.cmd-line.as-process`）。
  3. `await Walnut.exec(cmdText, { input: props.input })`（默认 legacy 调用：不传 `strict`、不传 `as`）。成功后先把 `_processing=false`，再把 `_.trim(re).split(/\r?\n/g)` 逐行追加，追加 `epilog` 完成行，最后发 `success` 和 `finished`。
  4. 若 `Walnut.exec` reject 或 `JSON5.parse` 抛错，进入 catch：`console.warn("command error", err)`，发出 `fail` 再发出 `finished`；catch 不追加错误正文行到 `_lines`。
- **legacy 加载态边界（已实测锁定）**：`Walnut.exec` reject 时跳过了 try 块内第 50 行的 `_processing.value = false`，catch 中也没有复位，因此 **`_processing` 会保持 `true`、加载图标持续显示直到重新挂载**；而 `Walnut.exec` resolve 但 `JSON5.parse` 失败时，`_processing` 已在解析前复位为 `false`（测试 C06 断言两者差异）。
- **Promise 与 legacy 网络契约**：本组件直接用 `Walnut.exec` legacy 默认，非 2xx JSON5 在 legacy 下可能 **resolved 解析对象**而非 reject（组件只做字符串/JSON 处理，不检查 `ok` 字段），因此收到 `success` 只代表 `Walnut.exec` resolved 且（若开 `json`）JSON5 解析成功，不等于 Walnut 业务 `ok=true`。完整非 2xx、401、弹窗与 strict 矩阵只链接阅读 [Walnut 服务单例](../../../20.core/10-walnut-server.md)。
- **副作用归属**：
  - 远端副作用为挂载/手动内部 reload 时调用一次 `Walnut.exec` 执行命令；命令本身的远端副作用取决于命令文本（前端组件不做只读限制）。
  - 本地 DOM 副作用：setup 顶层 `new MutationObserver(...)`，`onMounted` 观察日志 `<main>` 的子节点新增（`{ childList: true, subtree: false }`）并把 `scrollTop` 设为 `scrollHeight` 自动滚到底，`onUnmounted` 断开观察。浏览器环境原生提供 `MutationObserver`；在纯 Node SSR 中 setup 会实例化它且 `renderToString` 不执行 `onMounted`（不会发命令），SSR 宿主需自行提供该全局构造器。
  - 相关 core 便捷入口：`src/core/wn-cmds.ts` 的 `openCmdRunner(options)` 打开内置 `comType: "WnCmdRunner"` 模态框并把 `model.event` 设为 `"success"`（弹窗结果事件与 `success` 联动）；本组件自身不做弹窗管理。

### 外观

- 根节点固定类 `wn-cmd-runner`，日志容器 `<main>` 下每行一个 `<div class="cmd-line">`；`_processing` 为真时末尾多一行 `<div class="cmd-line as-process">` 带旋转图标和 `...`。
- `WnCmdRunnerProps` **没有继承 `CommonProps`**；`className`/`style` 不是声明 Props，模板根只写死 `class="wn-cmd-runner"`，传入普通 `class`/`style`/`id` 按默认 `inheritAttrs` fallthrough 合并到根节点（`className` 作为普通未声明 attr 不会变成标准 HTML `class`）。

### 回调

本组件无函数类型回调 Props（不通过 Props 传 `onSuccess` 回调配置，Vue 模板中的 `@success` 属于组件事件监听）。

### 嵌套

本组件无插槽；固定渲染日志区，前后提示用 `preface` / `epilog` 文本配置。

### 事件

Emitter 声明与真实 `emit` 完全一致，按以下时序与次数发出：

- **`success`（payload：`any`）**：`Walnut.exec` resolved 且 JSON5 解析（仅 `sucessAs === 'json'` 时）成功后发 **1 次**，载荷为原始返回 `re` 或 JSON5 解析结果。
- **`fail`（payload：`any`）**：`Walnut.exec` reject 或 `JSON5.parse` 抛错时发 **1 次**，载荷为原始 reject 原因或解析异常 `Error`；与 `success` **互斥**，同一次执行不会两个都发。
- **`finished`（无载荷，回调收到 `undefined`）**：每次执行结束必发 **1 次**，严格在 `success` 或 `fail` 之后触发（顺序恒为 `success → finished` 或 `fail → finished`，源码 `emit` 为同步调用）。
- 不发出 `change`、`input` 或其他事件；也不支持 `v-model`。

## 总结

把 `WnCmdRunner` 当作「挂载执行 + 日志输出」视图：用 `command` 指定命令、`input` 传 stdin、`vars` 做 `${key}` 模板变量，监听互斥的 `success`/`fail` 与兜底的 `finished`；重跑用改 `key` 重新挂载。注意拼写 `sucessAs`、失败时 `_processing` 可能不复位的 legacy 边界，以及非 2xx legacy resolved 不等于业务成功。

## 延伸阅读

- **源码入口**
  - `src/lib/view/misc/cmd-runner/wn-cmd-runner-index.ts` —— 注册名、`VIEW` race 与 `install`。
  - `src/lib/view/misc/cmd-runner/wn-cmd-runner-types.ts` —— Props（含 `sucessAs` 拼写）与三个事件类型。
  - `src/lib/view/misc/cmd-runner/WnCmdRunner.vue` —— `preface`/`epilog` 默认、`onMounted` 执行、`MutationObserver` 与输出模板。
  - `src/lib/view/misc/cmd-runner/use-cmd-runner.ts` —— 命令回退、模板渲染、stdin 调用、JSON5 解析与事件时序。
  - `src/core/wn-cmds.ts` —— `openCmdRunner` 弹窗封装（`model.event: 'success'`）。
- **相关文档**
  - [Walnut 服务单例](../../../20.core/10-walnut-server.md) —— Walnut.exec legacy/strict、非 2xx JSON resolved、弹窗与 401 规则的唯一主定义。
  - [组件总目录](../../README.md) —— 默认组件目录入口。

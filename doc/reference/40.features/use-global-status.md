---
title: useGlobalStatus 应用全局状态
keywords: [useGlobalStatus, getGlobalStatus, 全局状态, loading, process]
status: done
---

# `useGlobalStatus` 应用全局状态

## 解决什么问题

应用标题、加载/保存状态、当前对象、选择数量和长任务进度往往需要跨组件共享。`useGlobalStatus` / `getGlobalStatus` 提供一个**模块级单例 API**，让这些状态不必经过每个组件逐层传递（它不在 `_store/` 目录，而是 `_features/` 下的单例 feature）。

## 状态与动作

`GlobalStatus` 包含应用信息、服务配置入口、域和站点、加载/保存/删除/修改状态、长任务 `process`，以及列表选择和当前对象。

### 读取状态的入口（`Data` 与 `_data`）

`useGlobalStatus` 返回对象中同时暴露 `Data` 与 `_data`：

- **`Data`**：`computed(() => _data.value)`，类型 `ComputedRef<GlobalStatus>`，业务读取优先用这个只读计算入口（在 TS/脚本中写 `status.Data.value.<field>`）。
- **`_data`**：底层 `ref<GlobalStatus>`，与 `Data.value` 指向同一数据对象，也一并返回；业务更新仍优先调用 `setData` 等动作方法而不是直接改底层 ref。

注意 `appLoading`（以及 `loading`、`saving`、`removing`、`processing`）的类型是 **`boolean | string`**（可存字符串提示或 `"busy"` 等状态文本），只有 `changed`、`exposeHidden` 是纯 `boolean`。因此条件判断用真值判断，或声明 `boolean | string` 变量，**不要**直接赋给纯 `boolean`：

```ts
import { getGlobalStatus } from "@site0/ti-walnut";

  const status = getGlobalStatus();
  if (status.Data.value.appLoading) {
    console.log("app loading");
  }
  const rawLoading: boolean | string = status.Data.value.appLoading;
```

### 主要动作

- **`setData(delta)`**：`_.assign` 局部合并到 `_data.value`。
- **`resetData()`**：通过 `_.assign(_data.value, { ... })` **只重置 8 个运行字段**：
  - 重置为 `false` 的 7 个：`appLoading`、`loading`、`saving`、`removing`、`changed`、`exposeHidden`、`processing`；
  - 置为 `undefined` 的 1 个：`process`；
  - **保留不动**其余字段，例如 `serverBase`（若运行中被改成 `"/custom/"`，不会被重置回默认 `"/"`）、`configName`、`appName`、`appLogo`、`appBase`、`appPath`、`domain`、`loginSite`、`appSidebar`、`selectedRows`、`selectedCols`、`currentObj` 等。它不是“清空整个应用状态或恢复初始默认值”。
- **`setProcessing(value)`**：接受 `string | boolean`，设置全局处理中状态。
- **`updateProcess` / `setProcessProgress` / `pushProcessLog` / `setProcessAbort`**：更新长任务进度、日志或中断信息。`process` 未设置时 `updateProcess`/`pushProcessLog` 等静默不生效，`setProcessProgress` 还要求 `process.progress` 存在才会写入。
- **`setAppPath` / `getPathOfApp`**：应用路径状态。
- **`onListSelect`**：同步列表选择到全局状态。

## 单例规则

```ts
import { useGlobalStatus, getGlobalStatus } from "@site0/ti-walnut";

const a = useGlobalStatus();                    // 首次创建；后续默认 resetData
const b = getGlobalStatus();                    // 取得单例，不自动重置
const c = useGlobalStatus({ autoReset: false }); // 同义于不自动重置
```

`useGlobalStatus(setup)` 的参数类型 `GlobalStatusApiSetup` 未从包根单独导出（参数类型可正常推导），`GlobalStatusApi` 类型与 `getGlobalStatus`/`useGlobalStatus` 函数均可从包根导入。`autoReset` 默认是 `true`：首次创建单例时初始化 `_data`，单例已存在且 `autoReset` 为真时会立即调用 `__G.resetData()`。`getGlobalStatus()` 内部等价 `useGlobalStatus({ autoReset: false })`。

## 配合使用

在组件 `setup` 中只读取或局部更新全局状态时，优先用 `getGlobalStatus()` 或 `useGlobalStatus({ autoReset: false })`，避免把同应用其他组件正在进行的 `loading`/`saving`/`process` 抹掉；需要显式清空那 8 个运行字段时再调 `resetData()`。会话 store 的 `signIn`/`reload` 内部也已改用 `getGlobalStatus()`（见 [会话与认证](../50.stores/session-auth.md)）。

## 注意事项

- `resetData()` 只清 8 个运行字段，不重置 `serverBase`、`appName` 等应用信息；退出登录或切换会话时的票据/会话字段清理由会话 store 负责。
- 所有共享字段都挂在同一个模块级 `_data` ref 上，多个组件会互相看到对方的修改。

## 延伸阅读

- **源码入口**
  - `src/lib/_features/use-global-status.ts` —— 状态、动作和单例规则。
  - `src/core/wn-server.ts` —— 服务初始化对全局状态的写入。
- **相关文档**
  - [架构分层](../10.concepts/01-architecture.md) —— 应用级状态与独立 store 的区别。
  - [会话与认证](../50.stores/session-auth.md) —— 登录、重载与全局运行状态的联动。

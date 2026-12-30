---
title: Walnut 服务单例
keywords: [Walnut, WalnutServer, exec, fetchAjax, uploadFile, getUrl]
status: done
---

# `Walnut` 服务单例

## 职责

`Walnut` 是 `WalnutServer` 的全局单例，统一处理服务配置、会话票据、HTTP 请求、命令执行、对象内容 URL、动态 UI 资源和文件上传。业务代码通常直接导入单例，而不是自行创建多个服务实例。

```ts
import { Walnut } from "@site0/ti-walnut";
```

## 主要 API

### 初始化与配置

- **`loadSettingFromDocument(doc, appVersion, appTitle)`**：从 `<body>` 属性读取应用和服务配置入口，并把 body 的 `session-ticket` 写入 `TiStore.local`（`Walnut-Ticket`）。
- **`prepare()`**：加载远程 `server.config.json`，合并全局状态并调用 `init`。
- **`init(conf)`**：保存 `ServerConfig`，初始化语言、字典和公共资源（字典经 `loadDicts("public")` 加载 `dicts` 中的 `load://` 资源路径并解析安装，格式与动态/重复注册边界见 [Walnut 字典适配](30-wn-dict.md)）。
- **`getConfig(key, dft?)`**：按 lodash 路径读取服务配置。
- **`getAppStaticPath(path)`**：拼接应用静态资源路径。

### URL 与请求

- **`getUrl(path, params?)`**：根据协议、主机和端口生成服务 URL，并序列化查询参数。
- **`getApiUrl(path, params?)`**：基于 `apiPrefix` 生成 API URL；未配置时抛错。
- **`getRequestInit(signal?, options?)`**：以 `options` 为基础合并生成带 `X-Walnut-Ticket` 的请求初始化普通对象（不是 `Headers` 实例）。自定义 `options.headers`（纯对象、`[string, string][]` 数组或 `Headers` 实例）与票据头按 header 名**大小写不敏感归并**：同一名称的多个大小写变体以**后出现的值覆盖先出现的值**，**键名保留首次出现的拼写**；调用方显式传入任意大小写的 `X-Walnut-Ticket` 时**优先采用调用方的值**（不自动覆盖、不产生第二个大小写变体键），未提供且服务层 `_ticket` 非空时才自动补 `"X-Walnut-Ticket": this._ticket`；`_ticket` 为空时不自动注入票据头，但自定义票据头仍保留。`signal` 优先取第一参，第一参为 `undefined` 时保留 `options.signal`（不再覆盖成 `undefined`），两者都无则 `signal` 值为 `undefined`（保留该键）。不传 `options.headers` 时输出的 `headers` 与旧版相同（如 `{ "X-Walnut-Ticket": ticket }`）。
- **`fetchAjax(path, options?)`**：请求并返回 `AjaxResult` 形态的数据。
- **`fetchText` / `fetchJson`**：加载文本或 JSON 资源。

### 会话

- **`hasTicket()`**：判断服务层内存 `_ticket` 是否非空（不直接读 `TiStore.local` 或 `SE`）。
- **`fetchMySession()`**：仅当服务层 `_ticket` 存在时请求 `/a/me` 并返回 `AjaxResult`（无 `_ticket` 时直接 resolved `{ ok: false }`）；成功时同步时区环境；`!re.ok` 时清内存 `_ticket`、移除 `TiStore.local` 的 `Walnut-Ticket` 并把时区环境重置（`ENV_KEYS.TIMEZONE` 设为 `null`、`TIMEZONE_OFFSET` 设为 `0`），**不清理 `<body>` 的 `session-ticket` 属性与 `SE`**（store 的 `reload` 在 `!re.ok` 后会继续调 `resetSession()` 补齐清理）。
- **`signInToDomain(info)`**：按站点配置选择登录端点，成功且有 `re.data` 时调 `saveTicketToLocal` 保存票据。
- **`saveTicketToLocal(ticket, tz?)`**：同步内存 `_ticket`（`ticket || undefined`）、`TiStore.local` 的 `Walnut-Ticket`（无票据时 `remove`）与 `TIMEZONE` 环境变量；传 `undefined`/`null`/`""` 即清空内存与 local 票据，不修改 `<body>` 属性、不影响其他 local 键。
- **`signOut()`**：登出当前会话，支持恢复父会话。

### 对象内容与命令

- **`getObj` / `fetchObj`**：按 ID 或路径获取对象。
- **`loadContent` / `loadContentAsList`**：加载对象内容。
- **`getUrlForObjContent`**：生成对象内容 URL，可控制下载方式、文件名和是否携带票据。
- **`getUrlForObjDownload` / `getUrlForObjOpen`**：生成下载或打开所需的 URL 与参数。
- **`exec(cmdText, options?)`**：执行 Walnut 命令，默认（`as` 未传或 `"text"`）成功时返回原文文本，`as: "json"` 时用 JSON5 解析成功响应。
  - **非 2xx legacy 默认**：无论 `as` 为何都先尝试 `JSON5.parse`；解析成功则 resolved 解析后的值（**不 reject、不弹窗**，包括 JSON 错误对象）——因此不能仅凭默认 Promise resolved 判断命令执行成功。解析失败时（默认 `alertError` 为 `true`）：`as: "json"` 且文本 trim 后整串匹配 `^(e\.[^ :]+)(?:\s*:\s*([\s\S]+))?$` 的弹一次 `Fail To Process` 后 reject 带 `name`/`code` 的具名 `Error`；其余纯文本（含带类名前缀不命中正则的文本、`as: "text"` 下的 `e.*` 文本）弹 `Fail To Process` 后 reject 原文串 `str`。
  - **`strict: true`（新增可选，默认 `false`）**：非 2xx 一律 reject——JSON5 可解析体直接 reject `WnCommandHttpError`（含 `status`/`statusText`/`rawBody`/`body`/`cmdText` 与 `legacyTransportResolved: true`，不弹窗）；纯文本在默认 `alertError` 为 `true` 时安全弹一次 `Fail To Process`（`alertErrorSafe` 内部接住弹窗 reject）后 reject 具名 `Error`（`as: "json"` 且命中上述正则，`alerted: true`）或 `WnCommandHttpError`（`message` 为原文、`alerted: true`）。默认 `bearAbort: true` 中止在 strict 下 reject（`name: "AbortError"`、`isAbort: true`、`legacyTransportResolved: true`），legacy 下 resolved `undefined`；`bearAbort: false` 时两者都直接抛原 reason。内部保存链路用 `legacyTransportResolved` 区分 strict 错误中 legacy 本会 resolved 的子集。
  - **`alertError: false`（静默开关，默认 `true`）**：关闭失败路径上的 `AlertError` 弹窗，包括网络异常、非 2xx 纯文本与 200 响应 JSON 解析失败；Promise 落定方式、reject 的原始错误形状与 `console.error` 日志均不受影响。strict 纯文本错误因未弹窗不再带 `alerted: true`；401 原本就不弹窗。
  - **401 行为**：先完成完整票据与响应式会话清理（见「注意事项」），不弹窗、**不调用 `location.reload()`**；默认（legacy）resolved `undefined`，`strict: true` reject `WnCommandHttpError`（`status: 401`、`rawBody` 为响应原文、`legacyTransportResolved: true`）。
  - **参数与回调处理**：`Walnut.exec` 不会原地修改调用方传入的 `options` 对象，而是构造新的 `execOptions`（`{ ...options, clearTicket }`）传给底层 `wnRunCommand`；`options` 中的 `strict`、`alertError`、`input`、`mos` 等透传给 `wnRunCommand`。内部包装的 `clearTicket` 先清服务层 `_ticket`、`TiStore.local` 的 `Walnut-Ticket` 与 body `session-ticket` 属性，再链式调用调用方传入的 `options.clearTicket`，多次复用同一 `options` 不会嵌套累积回调。
  - **服务端宏与 `change_session`**：传 `mos` 分隔符时，响应文本先按 `"\n" + mos` 切分，首段作为业务响应体，后续宏段在 `if (!resp.ok)` 判断**之前**逐个处理——因此非 2xx（如 500）响应中携带的宏也会先执行（`update_envs` 同步更新 `SE.env`；`change_session` 无 `seid` 时调 `resetSession`、有 `seid` 时启动 `switchSession`）。`change_session` 默认不等切换完成（传 `awaitChangeSession: true` 可 opt-in 等待），时序与错误矩阵详见 [服务与会话](../10.concepts/03-server-session.md)。
  - **SQLX 衔接**：SQLX `useSqlx` 各方法在此之上的结果转换（如非 2xx 错误对象在查询方法中变成 `[]`/`undefined`/`-1` 的 legacy 规则与查询族 `strict` 尾参）与完整矩阵见 [useSqlx](../40.features/use-sqlx.md)，本篇不重复定义。
- **`uploadFile(file, options)`**：上传文件到 `/o/save/stream`，支持进度回调（`options.progress`）、真实 `AbortSignal` 取消与 `addMeta` 附加元数据回写。详细 Promise 与取消契约见下节表格。

### `uploadFile` Promise 与取消契约（legacy 与取消对照）

未传 `signal` 时的正常完成行为与 legacy 完全一致：

- **前置校验失败**：`requiredPrefix` 为真但未给 `prefix`、`accept` 与文件扩展名/MIME 不匹配时，在构造 XHR、发出网络请求前抛出 `Error`（因函数为 `async`，表现为 Promise reject 该 `Error`）。
- **成功（HTTP 200 且解析体 `reo.ok` 为真）**：若过滤 `undefined`/`null` 后的 `addMeta` 非空且 `reo.data` 含 `id`，调实例 `exec` 回写元数据（`o 'id:<id>' @update @json -cqn`，参数 `{ as: "json", input: JSON.stringify(addMeta) }`，**不传 `strict` 保持 legacy**），回写 resolve 后返回 `{ ok: true, data: newObj }`，回写 reject 则原样 reject 该错误引用；否则直接 resolved 响应体 `reo`。
- **非 2xx 或 `reo.ok` 不为真**：reject `JSON5.parse` 后的响应体 `reo`（**是普通对象/值而非 `Error`**，legacy reject 形状不变）。
- **响应体为空或非合法 JSON5**：reject 解析错误（`name === "SyntaxError"`），不再像旧版那样在回调里抛出未捕获异常并让 Promise 永久悬挂。

`signal` 取消行为对照：

| 场景 | legacy 旧行为（修复前） | 当前行为 |
|---|---|---|
| 不传 `signal` | XHR 自然完成，按上述规则 resolve/reject | **完全不变** |
| 传 `signal` 且触发 `abort()` | `signal` 完全未接线被忽略，XHR 继续上传到完成或失败 | 先置单次落定标记并移除 `abort` 监听，再真实调用 `$req.abort()`（同步触发的 `readystatechange`/`onabort` 不会二次落定），最后 **reject `name === "AbortError"` 的错误**（浏览器/`DOMException` 可用时为 `new DOMException("The upload was aborted", "AbortError")`，否则降级 `Error` 并设 `name`） |
| 传入前 `signal.aborted === true`（预中止） | 忽略，正常发请求 | **不调用 `$req.open`、不调用 `$req.send`**（网络请求不发出），reject `AbortError`（注册监听后还有二次预检消除竞态） |
| XHR 自身触发非 signal 原因的 `abort` | 走 `readyState=4` 解析空响应抛未捕获异常并悬挂 | `onabort` 兜底以 `AbortError` reject（若已落定则忽略） |
| `addMeta` 回写阶段取消且 Promise 尚未落定 | 忽略 `signal` | Promise reject `AbortError`，忽略迟到的回写 `then/catch`（已发出的回写 HTTP 本身不会中止） |

取消以 Promise reject（而非 resolved `undefined`）表达：内部 `useWnObjUploader` 的 `try/catch` 在取消时进入 `catch` 分支而不把取消结果误判为失败响应去触发 `fail` 事件。调用方自行 `try/catch` 时可用 `err.name === "AbortError"` 识别主动取消并跳过错误提示。**注意取消只中止客户端 HTTP 请求/回写等待与 Promise 结果，不会回滚或删除服务端已经落盘的目标文件。**

## 典型用法

```ts
const obj = await Walnut.exec("o @fetch '~' @json -cqn", {
  as: "json",
});

const url = Walnut.getUrlForObjContent(obj.id, {
  download: "auto",
  withTicket: true,
});

// 需要在上传组件中识别主动取消时：
const ac = new AbortController();
try {
  await Walnut.uploadFile(file, { target: "~/uploads", signal: ac.signal });
} catch (err: any) {
  if (err?.name !== "AbortError") {
    throw err;
  }
}
```

上面的调用说明参数形态，不预设具体服务对象或返回内容。

## 注意事项

- `protocal` 是配置类型的既有字段名。
- 单例构造依赖浏览器 `document`（读取 `document.body.getAttribute("session-ticket")`，回退 `TiStore.local.getString("Walnut-Ticket")`），不适合直接在无 DOM 的 Node.js 环境实例化使用。
- `getRequestInit` 返回普通可枚举对象 `headers`：`uploadFile` 内部用 `_.forOwn(init.headers, ...)` 逐个 `setRequestHeader`，外部也可按对象键直接读取或遍历；大小写与票据优先级规则见上文 `getRequestInit` 条目。
- **`exec` 遇到 HTTP 401 会在返回前同步完成会话票据清理**：清空 `Walnut` 内存 `_ticket`、移除 `TiStore.local` 的 `Walnut-Ticket`、删除 `<body>` 的 `session-ticket` 属性，并重置 `useSessionStore` 的模块级 `SE` 全部身份字段（不清理 `TiStore.local` 的其他键）；**不会调用 `location.reload()` 强制刷新页面**。默认（legacy）下 Promise 仍 resolved `undefined`（不弹错不 reject）；`strict: true` 时完成同样清理后 reject 带 `status: 401` 的 `WnCommandHttpError`。清理步骤各自有 `try/catch` 兜底（用户 `clearTicket` 或 `resetSession` 抛错也不会打断清理或改变 Promise 契约），Promise 落定前清理已全部完成——随后刷新页面或新建 `WalnutServer()` 都不会恢复旧票据。应用应监听 `session.hasTicket` 或由路由守卫引导重新登录。
- 默认 `bearAbort: true` 下请求中止在 legacy 传输层被视为可忽略（resolved `undefined`），设置 `bearAbort: false` 可改为直接抛出原中止 reason（strict 下 `bearAbort: true` 也会 reject 中止错误）。
- 使用 `withTicket` 会把票据放到内容 URL 查询参数中，应仅在确有访问需求时开启。

## 延伸阅读

- **源码入口**
  - `src/core/wn-server.ts` —— 类实现与 `Walnut` 单例。
  - `src/core/wn-run-command.ts` —— 命令传输与响应处理。
  - `src/_types/wn-server-config.ts` —— 服务配置类型。
  - `src/_types/wn-store-types.ts` —— `WnLoadOptions`、`WnExecOptions` 等加载与执行选项类型。
- **相关文档**
  - [服务与会话](../10.concepts/03-server-session.md) —— 票据三层落点、`resetSession` 与响应式会话的关系。
  - [useSqlx](../40.features/use-sqlx.md) —— SQLX 完整 legacy / strict 错误矩阵。

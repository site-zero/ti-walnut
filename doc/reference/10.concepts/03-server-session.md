---
title: 服务与会话
keywords: [WalnutServer, 会话, session, ticket, useSessionStore, 登录]
status: done
---

# 服务与会话

## 要解决的问题

HTTP 请求需要统一服务地址和票据，界面又需要响应当前用户、环境变量、登录错误和过期时间。服务层与会话 store 分别承担传输和响应式状态，避免把两种职责揉进登录组件。此外，会话票据同时存在于内存、浏览器存储/文档属性和响应式状态三处，只有理解三者的读写关系，才能避免“登出/过期后刷新页面旧票据复活”或“重置会话漏清身份字段”。

## 解决思路

```text
WnSignin.submit
  → useSessionStore.signIn
  → Walnut.signInToDomain（saveTicketToLocal 同步 core 内存与 localStorage）
  → _translate_session_result 写入模块级 SE
  → 界面通过 session.data / session.hasTicket 响应式更新
```

`Walnut` 是 `WalnutServer` 单例。构造时按 `<body session-ticket>` 优先、其次 `TiStore.local` 的 `Walnut-Ticket` 键读取初始票据；请求通过 `getRequestInit` 合并生成 `X-Walnut-Ticket` 头携带（自定义同名头优先，规则见 [Walnut 服务单例](../20.core/10-walnut-server.md)）。`useSessionStore` 内部的 `SE` 是模块级 `reactive` 对象，所以多次调用拿到的是同一会话状态。

票据的**三层落点**及其观察点：

| 层 | 存储位置 | 主要写入/清除入口 | 观察方式 |
|---|---|---|---|
| 服务层内存 | `WalnutServer._ticket`（实例私有字段） | `saveTicketToLocal`、构造器、`fetchMySession` 失败清理、`exec` 401 `clearTicket` | `Walnut.hasTicket()`（非响应式方法） |
| 持久与引导票据 | `TiStore.local` 的 `"Walnut-Ticket"` 键 + `<body>` 的 `session-ticket` 属性 | `TiStore.local` 由 `saveTicketToLocal`/`setTicketToLocalStore` 维护；body 属性来自服务端页面模板，`resetSession`/`exec` 401 清理会删属性 | 页面刷新/新建 `WalnutServer()` 时重新读取这两个来源 |
| 响应式会话状态 | `useSessionStore` 模块级 `SE`（`ticket/me/env/loginName/...`） | `_translate_session_result`（登录/重载/切换成功）与 `resetSession` | `session.data`、`session.hasTicket`（computed ref） |

只清其中一两层就会留下隐患：例如旧版 `exec` 401 只把 `_ticket` 置 `undefined`，`TiStore.local` 的 `Walnut-Ticket`、`<body session-ticket>` 和 `SE` 都没清，刷新页面后构造器又从 local/body 把旧票据读回来。当前实现三层一起清，保证刷新后不再复活旧票据。

## 关键细节

### 会话加载、登录与登出

- 本地票据键为 `Walnut-Ticket`（常量 `TICKET_KEY`）。
- `signInToDomain` 根据 `ServerConfig.site` 选择域账户（`/a/auth_login_by_domain_passwd`）或系统账户（`/a/sys_login_by_passwd`）登录端点。
- `fetchMySession` 在 `_ticket` 存在时请求 `/a/me`：`!re.ok` 时清服务层 `_ticket`、移除 local 的 `Walnut-Ticket` 并重置时区环境（`TIMEZONE`/`TIMEZONE_OFFSET`），但不清 body 属性和 `SE`；store 的 `reload` 拿到 `!re.ok` 后再调 `resetSession()` 完成全部响应式字段与票据清理。
- `signIn` / `reload` 读取全局状态使用 `getGlobalStatus()`（即 `useGlobalStatus({ autoReset: false })`），**不会触发全局单例默认 `autoReset` 去清空已有的 `loading/saving/processing` 等运行状态**；它们只设置自己的 `setProcessing("正在执行登录")` 或 `setData({ appLoading: true })`，并在 `finally` 中恢复（`setProcessing(false)` / `setData({ appLoading: false })`）。`afterOk` 在 `re.ok` 时执行并被 `await`。
- `signOut` 调 `Walnut.signOut()` 后，若 `re.ok` 且 `re.data.parent` 存在则切回父会话（`_translate_session_result` + 服务层同步父票据）；无父会话时调 `resetSession()` 全清。
- `switchSession(newTicket, exit, oldTicket?)` 请求 `/u/ajax/chse`（经 `Walnut.fetchAjax` → `fetchJson`，`query` 拼到 URL 查询串、浏览器默认 GET）：`re.ok` 时转换 `SE` 并 `saveTicketToLocal`；`!re.ok` 时 `await Alert("Fail to switchSession: ...", { type: "warn" })` 弹警告框（已核实 Walnut 后端 `SwitchSessionController` 的业务失败如自切换、非父子关系返回 **HTTP 200** `{ ok: false, errCode, msg }` JSON 信封）。
- 会话的 `env` 会提供 `HOME`、`PWD`、`THEME`、`TIMEZONE` 等运行环境，命令执行也会把 `session.data.env.PWD` 作为请求参数 `PWD` 发送。
- 登录组件只发出 `submit`，不直接保存票据。

### `resetSession(options?)` 同步契约

`resetSession` 是**同步函数，返回 `void`**（不是 Promise）。签名 `resetSession(options?: { keepCoreTicket?: boolean })`：

- **清空 `SE` 的全部会话身份字段**（回到未登录初值）：`ticket`、`parentTicket`、`childTicket`、`me`、`env`（置 `{}`）、`loginAt`、`expireAt`、`homePath`、`theme`、`lang`、`loginName`、`userId`、`mainGroup`、`mainRole`、`errCode`，以及 `timezone`（复位为初值 `"GMT+8"`）。
- **移除 `<body>` 的 `session-ticket` 属性**。
- **默认再调 `Walnut.saveTicketToLocal(undefined)`**：同步清掉 `Walnut._ticket` 和 `TiStore.local` 的 `Walnut-Ticket`（不影响 `TiStore.local` 里主题等其他用户偏好键）。
- **传 `{ keepCoreTicket: true }`**：只重置 `SE` 与 body 属性，**保留** core 内存 `_ticket` 与 local `Walnut-Ticket`（仅供明确只想重置 store 状态的调用方使用；401 链路不使用它）。判断条件是严格的 `options?.keepCoreTicket === true`（即 `!== true` 走全清），因此把 `resetSession` 直接当事件回调传入时传入的事件对象不会误触保留票据分支，也不会因额外参数抛错。

### HTTP 401 与 Promise 契约（三层同步清理、不刷新页面）

`wnRunCommand` 在 `fetch` 返回 `resp.status == 401` 时（在 `if (!resp.ok)` 与其他解析之前提前分支）依次执行：

1. `try { options.clearTicket?.() } catch { ... }`：经 `Walnut.exec` 包装的 `clearTicket` 同步清内存 `_ticket`、`TiStore.local` 的 `Walnut-Ticket` 与 body `session-ticket` 属性，并链式调用用户自定义 `clearTicket`（用户回调抛错被吞掉不影响后续步骤）。
2. `try { session.resetSession() } catch { ... }`：再全清响应式 `SE` 与票据（内部同样幂等清理票据）。
3. 同步清理全部完成后，按 `options.strict` 决定 Promise 落定方式：
   - **默认（legacy，`strict` 未传或为 `false`）**：返回 `resolved undefined`，**不弹错、不调用 `location.reload()`**。
   - **`strict: true`**：reject `WnCommandHttpError`（`status: 401`、`rawBody` 为 401 响应原文、`legacyTransportResolved: true`，不弹窗）。

因此 `await Walnut.exec(...)` 返回时（无论 resolve 还是 strict reject）三层清理都已就绪，紧接着 `location.reload()`（若业务自己触发）或 `new WalnutServer()` 都读不到旧票据。界面引导重新登录可监听 `session.hasTicket`（响应式）或结合 `Walnut.hasTicket()`。更完整的传输层矩阵见 [Walnut 服务单例](../20.core/10-walnut-server.md)，store 动作边界见 [会话与认证 store](../50.stores/session-auth.md)。

### `change_session` 与 `update_envs` 宏时序

传 `options.mos` 时，`wnRunCommand` 在 `resp.text()` 后按 `"\n" + mos` 切分响应文本：`results[0]` 作为业务响应体，后续每段交给 `processMOC` 处理。**宏处理位于 `if (!resp.ok)` 判断之前**，因此带 `<mos>`（或自定义 `mos` 值）的 500 等非 2xx 响应中的宏同样会先执行，然后才进入非 2xx 错误处理。

`processMOC` 支持两种宏（调用时刻与 `fn(session, body)` 同步 kickoff 均与 legacy 一致）：

- **`:MACRO:update_envs`**：`session.data.env = JSON5.parse(body)` —— 在函数第一个 `await` 之前同步完成，`exec` 返回前已生效（默认与 opt-in 相同）。
- **`:MACRO:change_session`**：解析 body JSON5 得到 `{ seid, exit, old_seid }`：
  - 无 `seid`（如退出会话回到匿名态）：同步调 `session.resetSession()`。
  - 有 `seid`：调用 `session.switchSession(seid, exit, old_seid)` 请求 `/u/ajax/chse`。

外层 `processMOC` 对 handler 返回 Promise 的处理分两种模式（由 `WnExecOptions.awaitChangeSession` 控制）：

| 模式 | 默认 `awaitChangeSession` 未传 / `false`（legacy 完成时机） | opt-in `awaitChangeSession: true` |
|---|---|---|
| `exec` Promise 完成时机 | 宏 handler 在同一同步时刻启动（kickoff）后即继续返回；`switchSession` 的 HTTP `/u/ajax/chse` 尚未完成时 `exec` 就可能已 resolved（此时读 `SE.ticket` 等仍可能是旧会话） | `processMOC` 对 `change_session` handler `await p`，外层 `exec` 等切换 handler 完成（包括 `!re.ok` 时 `Alert` 警告框关闭）后才落定并返回业务响应文本/解析对象 |
| handler 抛错/reject（如 body 非合法 JSON5、`switchSession` 异常） | 给 handler Promise 附加 `.catch(console.error)` 安全兜底，**不产生游离 `unhandledRejection`**，也不改变 `exec` 默认 Promise 的落定 | 异常沿 `wnRunCommand` 外层 `try/catch` 传播：`exec` **reject**（legacy 先弹 `Fail To Process` 后抛原异常，strict `alertErrorSafe` 弹窗后抛原异常），不会吞错当成功 |

### 命令响应解析与非 2xx / strict 对齐

- 200 响应：`as: "json"` 用 `JSON5.parse` 解析，失败默认弹一次 `Fail To Parse JSON` 模态框后 reject 原始 `SyntaxError`（legacy 与 strict 相同，不转成 `e.*` 具名 Error）；`as` 未传或 `"text"` 原样返回文本。
- 非 2xx 响应：无论 `as` 为何都先尝试 `JSON5.parse`（错误体也可能是 JSON 或单引号 JSON5）：
  - 解析成功：legacy **resolved** 解析后的值（含 `{ok:false}` 普通错误对象，不弹窗不 reject）；`strict: true` reject `WnCommandHttpError`（`body` 为解析结果、`rawBody` 为原文、`legacyTransportResolved: true`，不弹窗）。
  - 解析失败（纯文本）：默认弹一次 `Fail To Process` 模态框，关闭后 reject。其中仅 `as: "json"` 且文本 trim 后整串匹配 `^(e\.[^ :]+)(?:\s*:\s*([\s\S]+))?$` 时抛带 `name`/`code` 的 `e.xxx` 具名 `Error`；其余情况（含带类名前缀文本、`as: "text"`）legacy reject 原字符串 `str`。strict 纯文本分支使用 `alertErrorSafe` 安全弹窗后抛带 `status`/`rawBody`/`alerted: true` 的具名 `Error` 或 `WnCommandHttpError`（均无 `legacyTransportResolved`）。
  - `options.alertError: false`：静默开关，默认 `true`。关闭网络异常、200 JSON 解析失败与非 2xx 纯文本等失败路径上的 `AlertError` 弹窗；仍按原 legacy / strict 规则 reject，`console.error` 照常，strict 纯文本错误不再带 `alerted: true`。适用于把错误输出到自身控制台/日志、不弹模态框的调用方（如 `Walnut.exec(cmd, { alertError: false })`）。
- 401 与默认 `bearAbort: true` 中止见上文与下述链接；SQLX 各方法在底层 Promise 之上的转换与完整矩阵统一由 [useSqlx](../40.features/use-sqlx.md) 主定义，本篇不重复。

## 主要代码入口

- `WalnutServer`：票据、登录、登出和请求头。
- `useSessionStore`：响应式用户会话与登录动作。
- `wnRunCommand`：读取会话 `PWD`、处理会话响应宏、执行 401 清理与 legacy/strict 分支。

## 延伸阅读

- **源码入口**
  - `src/core/wn-server.ts` —— 服务单例和票据持久化、`getRequestInit` 合并与 401 `clearTicket` 包装。
  - `src/lib/_store/use-session.store.ts` —— 会话转换、`resetSession`、`getGlobalStatus()` 调用与共享状态。
  - `src/core/wn-run-command.ts` —— 命令请求、`processMOC` 宏处理、401 分支与 `WnCommandHttpError`。
- **相关文档**
  - [Walnut 服务单例](../20.core/10-walnut-server.md) —— 服务 API、`getRequestInit` 请求头合并、`exec`/`uploadFile` 契约与 401 细节。
  - [useSqlx](../40.features/use-sqlx.md) —— SQLX 错误与 strict 矩阵唯一主定义。
  - [会话与认证 store](../50.stores/session-auth.md) —— store 使用边界与 `saveChange` 等说明。

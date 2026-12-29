---
title: useSqlx SQLX 数据访问
keywords: [useSqlx, defineSqlx, SQLX, query, fetch, count, exec]
status: done
---

# `useSqlx` SQLX 数据访问

## 解决什么问题

`useSqlx` 把 Walnut `sqlx` 命令封装成查询、单条读取、计数和执行 API，并按 DAO 名称缓存 API 对象。RDS stores 与业务代码可以共享这一套命令构造和错误处理逻辑。

## 输入与缓存

```ts
const sqlx = useSqlx("main");
```

- **`daoName`（`string`，可选）**：DAO 名称；未提供时使用缓存键 `__sqlx_default__`。非空 `daoName` 会拼入命令 `sqlx <daoName> ...`。
- `useSqlx` 使用模块级 `Map` 按 DAO 名称缓存 API。
- `defineSqlx(daoName?)` 每次直接创建新 API，不读取该缓存。

## 返回值 API

`useSqlx` / `defineSqlx` 返回的对象只有以下 5 个实例方法（`getSqlStr` 与变更合并辅助函数是模块独立导出，见下节）：

- **`query(sql, query, options?)`**：`sql` 为 `string | ((q: Vars) => string)`，`query` 为 `SqlQuery`。上下文先取 `{ filter: query.filter, sorter: query.sorter, ...getQueryLimit(query) }`，再用 `_.defaults(q, query.vars)` 补充 `vars`（只填上下文中值为 `undefined` 的键与新键，不覆盖已存在的 `limit` 等值），最后把非空 `query.columns` 用 `_.concat(...).join(",")` 拼成逗号字符串。分页优先级为 **正数 `limit`（`skip` 取 `query.skip ?? 0`，不截断负 `skip`）> `pager`（`skip = Math.max(0, pageSize * (pageNumber - 1))`）> 默认 `{ limit: 10, skip: 0 }`**；注意 **`limit <= 0` 或省略 `limit` 且带 `pager` 时会落入 `pager` 分支，省略分页不等于查全部而是默认 `limit: 10`**。可选第 3 参 `options: { strict?: boolean }`（默认 `false`）。
- **`select(sql, q, options?)`**：`sql` 类型为 `string | ((q: Vars) => string)`（`() => string` 零参函数同样兼容），直接把第 2 参 `q` 原样作为上下文调用底层 `__query`，**不经过 `getQueryLimit`、不自动注入默认分页**。可选第 3 参 `{ strict?: boolean }`（默认 `false`）。
- **`fetch(sql, filter, options?)`**：`sql` 为 `string`。期望单条结果：数组长度为 1 时返回该记录；长度为 0 或底层返回非数组（legacy）时隐式返回 `undefined`；**多条结果（`length > 1`）调用浏览器全局原生 `alert(errMsg)` 弹阻塞式对话框并返回 `undefined`**（源码内 `console.warn` 仅在常量 `debug = true` 时执行，当前为 `false`，不走 TiJS `Alert` 或 `AlertError` 模态框）。可选第 3 参 `{ strict?: boolean }`（默认 `false`）。
- **`count(sql, filter, countKey = "total", options?)`**：以 `filter` 序列化为 `input`、同样拼 `sqlx ... -cqn @vars @query <sql> -p` 命令查询。空数组返回 `0`，非数组在 legacy 返回 `-1`、在 `strict: true` 下 reject `Error`；非空数组返回 `list[0][countKey] ?? 0`（缺键也是 `0`）。可选第 4 参 `{ strict?: boolean }` 位于 `countKey` 之后（默认 `false`）。
- **`exec(infos, options?)`**：执行一个或一组 `SqlExecAction`，支持 `transLevel`（默认 `1`，`0` 不追加 `@trans`）、`pipeContext`、版本检查（`versionCheckBy`/`verVars`/`verKey` 等）与 `fetchBack` 回查。以 `as: "json"` 调底层命令；`options.strict` 默认 `false`（legacy：非 2xx JSON 错误对象按普通对象 resolved，不能仅凭 Promise resolved 判定 SQL 成功）；`{ strict: true }` 时非 2xx（含 JSON 错误对象与 401）及默认 `bearAbort` 中止向上 reject，内部保存链路（如 `useRdsListStore.saveChange`）用 `legacyTransportResolved` 标记区分 legacy 本会 resolved 的失败子集，避免把未保存误判成功。`exec` 的非 plain object 且非数组结果返回 `undefined`；异常时默认 `logError: true` 打印 `console.error` 后原样抛出（传 `logError: false` 关闭日志）。默认调用 `Walnut.exec` 的参数精确为 `{ input, as: "json" }`（不含 `strict` 键），`strict: true` 时为 `{ input, as: "json", strict: true }`。

## 独立导出函数与变更合并辅助

以下均从 `@site0/ti-walnut` 模块导出，**不是 `useSqlx()` 实例上的方法**：

- **`getSqlStr(sql, q)`**：`sql` 为函数时返回 `sql(q)`，否则原样返回 `sql`（类型允许 `undefined | string | ((q: Vars) => string)`）。
- **`joinSqlChanges(changes, mcre, setup = {})`**：同步返回 `JoinChange` 枚举。`setup.quiet` 为真且 `mcre.errors` 非空时，`console.warn` 后直接返回 `JoinChange.WithError`（不弹窗、不 push）；非 quiet 或无错时经 `tryAlertJoinChangeError` 判断：有错误则弹安全 `AlertError` 并返回 `WithError`（**不 push `mcre.changes`**）；无错把 `mcre.changes` 逐个 `push` 进 `changes` 并返回 `NoError`。
- **`tryAlertJoinChangeError(errors)`**：同步返回 `boolean`（不是 Promise）。空数组或 `undefined` 返回 `false` 无副作用；非空时 `console.warn`、安全 fire-and-forget 调用 `AlertError("Fail to joinChanges", null, errMsgs)`（外层有 `try/catch` 防同步 throw，`.catch` 吞异步 reject 不产生游离 rejection）并返回 `true`。
- **`joinSqlChangesAndErrors(changes, errors, mcre)`**：同步返回枚举，不弹窗也不 `console.warn`。`mcre.errors` 非空时 push 进 `errors` 并记 `WithError`；**即使出错也把非空的 `mcre.changes` push 进 `changes`**（与 `joinSqlChanges` 出错不 push 不同）。
- **`JoinChange`**：数值枚举 `{ WithError: 1, NoError: 0 }`。
- **`compactSqlChanges(changes)`**：返回新数组 `_.values(map)`（顺序为首次出现顺序）。跳过 `_.isEmpty(change.vars)` 或 SQL 为空的项；以 `[getSqlStr(change.sql, change.vars), JSON.stringify(_.omit(change, "vars"))].join("::")` 为合并键，同键后续项执行 `ea.vars = _.concat([], ea.vars, change.vars)` —— **会直接改写输入数组中首个同键元素对象的 `vars` 属性**（拼成数组或展开拼接结果），非重复首项保留原对象引用。

## 错误、默认 Promise 与 strict 矩阵

本节是 SQLX 错误与 Promise 契约的**唯一主定义**，其他文档只链接本节，不复制矩阵。

底层调用方式：`query`/`select`/`fetch`/`count` 与 `exec` 均以 `as: "json"` 调 `Walnut.exec`。默认 legacy 传精确 `{ input, as: "json" }`（无 `strict` 键），显式 `strict: false` 与未传相同；仅当 `strict: true` 时传 `{ input, as: "json", strict: true }`。

| 传输/响应场景 | SQLX 方法 | legacy 默认（未传 `strict` 或 `false`） | 显式 `strict: true` | 弹窗与 reject 时序 |
|---|---|---|---|---|
| HTTP 200 JSON 数组（如 `[{"id":1}]`） | `query` / `select` / `fetch` / `count` | 数组 / 数组 / 单条（多条 `alert` 后 `undefined`）/ 按 `countKey` | 同 legacy（`fetch` 多结果规则不变） | 无 `AlertError` 弹窗；`Walnut.exec` 参数形状如上所述 |
| HTTP 200 JSON 普通对象（如 `{updateCount:1}`） | `exec` | resolved 该 plain object | resolved 该 plain object | 无弹窗；非 plain object 且非数组时 `exec` 返回 `undefined` |
| HTTP 200 收到 `e.cmd.xxx : reason` 或其他非法 JSON5 文本 | `exec` 及全部查询族（固定 `as: "json"`） | 弹一次 `Fail To Parse JSON` 后 reject 原始 **`SyntaxError`**（`name === "SyntaxError"`，**不是** `e.*` 具名 Error） | **同 legacy**（strict 不改变 2xx JSON 解析分支） | `AlertError` 模态框关闭前 Promise 一直 pending，关闭落定后才抛 `SyntaxError` |
| HTTP 200 JSON 非数组值（如 `{"a":1}`、`null`） | `query` / `select` / `fetch` / `count` | `query`/`select` resolved `[]`；`fetch` resolved `undefined`；`count` resolved `-1` | **reject `Error`**（查询层 strict 非数组保护，`__query` 消息 `SQLX: expected array result in strict mode`，`count` 带 `for count`，原始值挂 `err.result`），不返回假空集/`-1` | legacy 无弹窗不 reject；strict 由查询层 `catch` 记录日志（`__query` 用 `console.error`，`count` 用 `console.warn`）后抛出，无 `AlertError` 弹窗 |
| 非 2xx（如 500）JSON5 可解析普通错误对象（含单引号/尾逗号 JSON5） | `exec` | **resolved 解析后的普通对象**（不弹窗、不 reject） | **reject `WnCommandHttpError`**（`status`/`statusText`/`rawBody` 原串/`body` 解析后对象/`cmdText`，`legacyTransportResolved: true`），无普通错误对象当成功 | 两者均不弹 `AlertError`；`exec` catch 按 `logError`（默认 `true`）打 `console.error` 后原样 rethrow |
| 非 2xx（如 500）JSON5 可解析体（含普通错误对象） | `query` / `select` / `fetch` / `count` | 底层 resolved 非数组对象 → `query`/`select` `[]`、`fetch` `undefined`、`count` `-1`（**resolved 不 reject**） | **全部 reject `WnCommandHttpError`**（属性同上，`body` 为解析后的值，`legacyTransportResolved: true`） | 不弹 `AlertError`；查询层 `catch` 打日志（`__query` `console.error` 两条、`count` `console.warn` 一条）后原样抛出 |
| 非 2xx 纯文本形如 `e.xxx : reason`（trim 后整串匹配 `^(e\.[^ :]+)(?:\s*:\s*([\s\S]+))?$`） | `exec` 及查询族（`as: "json"`） | 弹一次 `Fail To Process` 后 reject 带 **`name = code = "e.xxx"`、`message = reason`** 的 `Error`（查询族经 catch 原样抛出） | 安全弹一次 `Fail To Process` 后 reject 同一具名 Error，并附加 `status`/`rawBody`/`alerted: true`（**无** `legacyTransportResolved`） | 弹窗关闭前 Promise pending；内部 `try/catch`/`alertErrorSafe` 接住弹窗 reject，**不产生游离 rejection**，关闭后才 reject 具名 Error |
| 非 2xx 其他纯文本（含带类名前缀如 `org.nutz.web.WebException: e.x : y` 不命中全串正则的文本） | `exec` 及查询族 | 弹一次 `Fail To Process` 后 **reject 原文串 `str`**（非 Error；查询族 catch 原样抛出该字符串） | 安全弹一次 `Fail To Process` 后 reject **`WnCommandHttpError`**（`message = str`、`status`/`rawBody`/`alerted: true`，无 `legacyTransportResolved`） | 弹窗关闭后 reject；无游离 rejection |
| HTTP 401（如 `/a/run/**` 无会话返回 HTML 错误页） | `exec` 及查询族 | 先完成票据与响应式会话清理（见下文链接），底层 resolved `undefined` → `exec` `undefined`、`query`/`select` `[]`、`fetch` `undefined`、`count` `-1` | 完成同样清理后 reject **`WnCommandHttpError`**（`status: 401`、`rawBody` 响应原文、`legacyTransportResolved: true`） | 清理全部同步完成后才 resolved/reject；不弹 `AlertError`、不 `location.reload()` |
| 请求中止（默认 `bearAbort: true`，fetch reject `AbortError`） | `exec` 及查询族 | 底层 resolved `undefined` → `exec` `undefined`、`query`/`select` `[]`、`fetch` `undefined`、`count` `-1` | reject 原/包装中止错误（`name: "AbortError"`、`isAbort: true`、`legacyTransportResolved: true`，查询族原样 rethrow） | legacy 与 strict 均不弹 `AlertError`；`bearAbort: false` 时两者都直接抛原 reason |
| 网络异常（非 abort 的 fetch reject，如 `Error("socket down")`） | `exec` 及查询族 | 弹 `Fail To Process` 后 reject 原错误引用 `reason`（无 `legacyTransportResolved`） | `alertErrorSafe` 弹窗后 reject 原错误引用 `reason` | 弹窗关闭后 reject，原错误引用不变 |
| HTTP 200 Ajax 错误信封 `{"ok":false,"errCode":"e.app.noexists",...}`（如后端 controller 前置 WebException `businessFailure` 路径） | `exec`（strict 同样适用） | resolved 该 `{ok:false,...}` 对象 | **同样 resolved 该对象**（strict 只按 HTTP 状态、401 与 abort 判失败，不拦截 2xx JSON 业务信封） | 无弹窗；调用方不能以为 `strict: true` 就能拦下所有 200 `ok:false` 信封 |

补充约定：

- **弹窗与 reject 时序**：`AlertError` 是 TiJS 模态框（真实实现关闭时以传入 `reason` reject），不是 Promise 立即完成的提示；非 2xx 错误分支在弹窗关闭后才向外 reject。`fetch` 多结果用的是浏览器原生 `alert`（同步阻塞对话框，返回 `undefined`），不是 `AlertError` Promise。`joinSqlChanges` 的 `AlertError` 是同步函数内 fire-and-forget 启动，函数本身立即返回枚举值。
- **查询族日志**：查询族没有 `logError` 开关；`__query`（供 `query`/`select`/`fetch` 共用）在 catch 固定输出 `console.error` 两条后 `throw err`，`count` 在 catch 输出 `console.warn` 后 `throw err`。非数组在 legacy 下走正常返回分支不打错误日志。
- **Walnut 后端协议核实边界**：只读核实 Walnut Java 源码可知，无会话时 `/a/run/**` 返回 HTTP 401 与 HTML 错误页；`sqlx` 原子执行内部失败（含 `sqlx_dvcheck`）写 stderr 时通常触发 HTTP 500 纯文本（`println` 输出），但若 stdout 已先写入字节或异常在沙盒原子运行前于 controller 抛出（`WebException` 走 `businessFailure`），则可能返回 HTTP 200（纯文本错误或 `{ok:false}` JSON 信封）。因此上表按前端实际收到的 HTTP 状态与响应体形态分支，**不承诺服务端所有 SQL 错误固定使用某一种状态码**。另外本机缺少 Nutz jar，Nutz `WebException.toString()` 的精确前缀格式**未核实**；上表同时列出无类名前缀（命中全串正则转具名 Error）与带类名前缀（走普通纯文本分支）两种文本形态的契约。
- **401 清理细节与传输层 `strict` 参数**：见 [Walnut 服务单例](../20.core/10-walnut-server.md)；会话三层票据与 `resetSession` 分层关系见 [服务与会话](../10.concepts/03-server-session.md)。

## 典型用法

```ts
import { useSqlx } from "@site0/ti-walnut";

const sqlx = useSqlx();

const users = await sqlx.query("user.query", {
  filter: { blocked: false },
  sorter: { nm: 1 },
  pager: { pageNumber: 1, pageSize: 50 },
});

const total = await sqlx.count("user.count", { blocked: false });
```

SQL 也可以由函数根据查询上下文生成（第 1 参类型已加宽为 `string | ((q: Vars) => string)`，下例在 strict TS 下可直接编译）：

```ts
const rows = await sqlx.select(
  (q) => (q.detail ? "user.detail" : "user.summary"),
  { detail: true }
);
```

需要失败向上 reject 而不把非数组错误体吞成空结果时，显式开启 opt-in strict（可选参数默认关闭）：

```ts
const strictRows = await sqlx.query(
  "user.query",
  { filter: { blocked: false } },
  { strict: true }
);
```

## 注意事项

- `query` 默认带 `limit: 10, skip: 0`（除非提供正数 `limit` 或 `pager`）；`select` 直接透传第 2 参上下文，不自动分页；`count` 只传 `filter` 作为 `input` 序列化上下文。
- `exec` 默认启用事务（`transLevel` 默认 `1`）；设为 `0` 可不追加 `@trans`。版本检查开启（`verCheckBy` 非空）但 `verVars`/`verKey`/`ver0` 缺失时，`exec` 会原生 `alert` 并抛字符串错误。
- `query` / `select` / `count` 传 `sql` 为函数时会调用 `getSqlStr(sql, filter)` 执行回调；查询族错误日志（`console.error`/`console.warn`）不受 `logError` 控制。
- `useSqlx` 缓存的是操作 API，不是查询结果；不要把它当作数据缓存 store。

## 延伸阅读

- **源码入口**
  - `src/lib/_features/use-sqlx.ts` —— 查询、执行、查询族 strict 选项、独立导出辅助函数和 DAO 缓存。
  - `src/lib/_support/rds-util.ts` —— `getQueryLimit` 分页默认值与优先级来源。
  - `src/_types/sql-types.ts` —— `SqlQuery`、`SqlExecAction`、`SqlExecOptions` 与结果类型。
  - `src/core/wn-run-command.ts` —— 底层 `strict` 错误矩阵、`WnCommandHttpError` 与 `legacyTransportResolved` 标记实现。
- **相关文档**
  - [RDS store](../50.stores/rds.md) —— SQLX 如何驱动响应式列表与 `saveChange` strict 链路。
  - [Walnut 服务单例](../20.core/10-walnut-server.md) —— 底层 `Walnut.exec` 传输契约。

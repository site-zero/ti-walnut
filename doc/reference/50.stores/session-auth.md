---
title: 会话与认证 stores
keywords: [useSessionStore, useAuthStore, 会话, 认证, 用户角色]
status: draft
---

# 会话与认证 stores

## `useSessionStore`

会话 store 将 Walnut 登录响应转换为响应式 `UserSession`，包括票据、当前用户、环境变量、登录/过期时间、主组、主题、语言、时区和错误码。

状态 `SE` 定义在模块作用域，因此所有调用方共享同一会话。

```ts
import { useSessionStore } from "@site0/ti-walnut";

const session = useSessionStore();

await session.reload(async () => {
  // 会话有效后的应用初始化。
});

console.log(session.hasTicket.value, session.data.me, session.data.env);

// 使用当前会话的 HOME、PWD 等环境变量展开路径。
const path = session.normalizeFullPath("~/documents/");
```

`useSessionStore()` 每次返回一组闭包函数，但共享模块级 `SE`，`hasTicket` 是 `Boolean(SE.ticket)` 的计算属性。主要动作：

- **`normalizeFullPath(ph, applyEnv = true)` / `isSamePath(path1, path2)`**：`normalizeFullPath` 调用 core 同名工具，环境变量取当前 `session.data.env`；可关闭模板变量展开，不查询 `id:` 对象或折叠 `..`。`isSamePath` 将两边归一化并去掉尾部 `/` 后比较相等。
- **`signIn(info, afterOk)`**：第一行取 `getGlobalStatus()`（不触发 `autoReset`），先设 `processing` 为 `"正在执行登录"` 并 `await Walnut.signInToDomain(info)`；`re.ok` 时翻译会话响应、清 `SE.errCode` 并 `await afterOk()`，`!re.ok` 时只设 `SE.errCode = re.errCode`（不执行 `afterOk`）。正常路径 Promise **resolved `undefined`**（包括 `re.ok = false`）；若 `signInToDomain` 或 `afterOk` reject 则原样 reject，但 `finally` 总会执行 `setProcessing(false)`。`afterOk` 在 TS 签名中是必填参数，不需要回调时传 `async () => {}`。
- **`reload(afterOk)`**：同样取 `getGlobalStatus()`，`try` 内先 `setData({ appLoading: true })` 再 `await Walnut.fetchMySession()`；成功翻译会话并 `await afterOk()`，`!re.ok` 时调用默认 `resetSession()` 做完整清理；`finally` 恢复 `appLoading: false`。正常路径 resolved `undefined`，异常原样 reject；`afterOk` 类型必填。
- **`signOut()`**：先 `await Walnut.signOut()`（请求 `/a/sys_ajax_logout`；core 在 `re.ok` 时按有无父会话更新或清除 `_ticket` 与 local 票据，`!re.ok` 时 core 打印 `console.error` 并 `alert`）。store 仅在 `re.ok` 时处理：有 `re.data.parent` 则恢复父会话并清 `errCode`（不额外清票据），否则调用默认 `resetSession()` 完整重置。`!re.ok` 时 store 不做本地重置；正常返回 `Promise<void>` resolved `undefined`。
- **`switchSession(newTicket, exit, oldTicket?)`**：请求 `/u/ajax/chse`（query 带 `seid`，`exit` 为真带 `exit: true`，`oldTicket` 非空带 `old_seid`；`exit: boolean` 是必填位置参数）。成功翻译会话并调 `Walnut.saveTicketToLocal(SE.ticket, SE.me?.meta?.TIMEZONE)`；失败弹 `type: "warn"` 的 `Alert` 且不覆盖票据。
- **`resetSession(options?: { keepCoreTicket?: boolean }): void`**：**同步执行并返回 `void`**（不是 Promise），发请求与否取决于别的动作，本函数本身不发起远端登出请求：
  - 清空 `UserSession` 全部 16 个字段：14 个字段（`ticket`、`parentTicket`、`childTicket`、`me`、`loginAt`、`expireAt`、`homePath`、`theme`、`lang`、`loginName`、`userId`、`mainGroup`、`mainRole`、`errCode`）置 `undefined`；`env` 重置为新空对象 `{}`；`timezone` 复位为默认 `"GMT+8"`（不是 `undefined`）。
  - `document` 存在时移除 `<body>` 的 `session-ticket` 属性。
  - 默认（`keepCoreTicket !== true`）在 `try/catch` 内调用 `Walnut.saveTicketToLocal(undefined)`，同时清除服务单例内存 `_ticket` 和 local 存储的 `"Walnut-Ticket"`（失败仅 `console.warn` 不抛出）。
  - 传 `{ keepCoreTicket: true }` 时**只清响应式 `SE` 和 body 属性**，保留 core `_ticket` 与 local `"Walnut-Ticket"`，下次页面刷新仍可能从 local 恢复票据——不要把 `keepCoreTicket: true` 当登出手段。
  - 直接当事件回调传入（如 `@click="session.resetSession"`）时，第一个参数 `Event` 的 `keepCoreTicket` 不等于 `true`，因此走默认完整清理。

### 全局运行状态联动（不触发 autoReset）

`signIn` 与 `reload` 内部均使用 `getGlobalStatus()`（等价 `useGlobalStatus({ autoReset: false })`），**不会调用 `resetData()` 去清空 `loading`、`saving`、`process` 等其他运行字段，也不会清 `appName` 等应用信息**；它们只会短暂覆写并在结束时复位 `processing`（`signIn`）或 `appLoading`（`reload`）为 `false`（若进入动作前这两个字段已由调用方设为其他值，结束后同样被复位为 `false`）。全局状态入口与 `resetData` 范围详见 [useGlobalStatus](../40.features/use-global-status.md)。

HTTP 401 时网络层默认路径会清票据并调用会话重置，本页不复制第二套机制，详见 [服务与会话](../10.concepts/03-server-session.md) 与 [Walnut 服务](../20.core/10-walnut-server.md)。

最小类型与调用契约示例：

```ts
import { useSessionStore } from "@site0/ti-walnut";

  const session = useSessionStore();
  const r0: void = session.resetSession();
  const r1: void = session.resetSession({ keepCoreTicket: true });
  const s1: Promise<void> = session.signIn({ username: "u", password: "p" }, async () => {});
  const s2: Promise<void> = session.reload(async () => {});
  const s3: Promise<void> = session.signOut();
  const s4: Promise<void> = session.switchSession("t", true, "t0");
  const onClick = () => session.resetSession();
```

## `useAuthStore`

认证 store 面向用户、角色、用户角色映射管理界面。它按配置分别为三组数据选择 `std` 或 `rds` store，并组合当前项、角色映射、加载/保存状态与密码重置动作。

配置中的 `userStoreType`、`roleStoreType`、`userRoleMappingStoreType` 决定三组数据各自使用哪种模型；选择某类型时要提供对应的 `StdListStoreOptions` 或 `RdsListStoreOptions`（三组均用 `std` 时传 `userStdStoreOptions`、`roleStdStoreOptions`、`userRoleMappingStdStoreOptions`；选 `rds` 时传 `userRdsStoreOptions`、`roleRdsStoreOptions`、`userRoleMappingRdsStoreOptions`；源码以非空断言调用子工厂，选错类型或缺对应配置会在子 store 构造时报错）。

### mainObjType 与主模型

`mainObjType?: "user" | "role" | "mapping"` 决定聚合主模型 `Main` 指向哪个子列表：

| `mainObjType` 取值 | `Main.value` | 聚合 `listData` / `CurrentItem` / `updateCurrent` 表现 |
|---|---|---|
| 未设置或非法值 | `undefined` | `listData` 与 `CurrentItem` 均为 `undefined`；`updateCurrent` 直接返回不改数据。三个子 store `users`/`roles`/`userRoleMappings` 仍可单独使用。 |
| `"user"` | `users` 子列表 | `listData` 深拷贝 `_users.listData` 并为每行补 `roles`（角色组）与 `domainRoleValue`；`CurrentItem` 融合当前用户角色串与 `domainRoleValue`（无当前用户为 `undefined`）；`updateCurrent(delta)` 先处理 `delta.roles`（清建角色映射）与数值 `delta.domainRoleValue`（更新或插入主组域角色映射），剩余字段交 `users.updateCurrent`。 |
| `"role"` | `roles` 子列表 | `listData` 为 `jsonClone(roles.listData.value)`，`CurrentItem` 与 `updateCurrent` 委托 `roles` 子列表。 |
| `"mapping"` | `userRoleMappings` 子列表 | `listData` 经 `jsonClone` 拷贝，`CurrentItem` 与 `updateCurrent` 委托 `userRoleMappings`，无 `user` 分支额外融合字段。 |

需要注意的边界：

- **构造期固定（非响应式切换）**：`mainObjType` 在构造时解构为普通局部常量，`computed` 闭包捕获该常量；构造后修改 `options.mainObjType` 不会切换主模型，只能重新创建 `useAuthStore`。
- **`"user"` 分支会原地改入参**：`updateCurrent(delta)` 会 `delete delta.roles` 和 `delete delta.domainRoleValue`，需要复用入参时先传副本。另有早退守卫：当 `delta.domainRoleValue` 为数值，但 `uid`（当前用户 ID）、`unm`（当前用户 `nm`）或 `grp`（`session.data.mainGroup`）任一缺失时，源码会在 `delete delta.domainRoleValue` 之前提前 `return`——若前面的 `delta.roles` 分支已执行，`roles` 已被删除且角色映射已清建，但子列表 `updateCurrent` 被跳过且 `domainRoleValue` 仍留在原 `delta` 中。
- **默认 `globalStatus` 触发一次 `autoReset` 副作用**：不传 `globalStatus` 时内部走 `useGlobalStatus()`（`autoReset` 默认 `true`），若全局单例已存在会立即调用 `resetData()` 清 8 个运行字段。不希望重置时显式传 `globalStatus: getGlobalStatus()` 或 `useGlobalStatus({ autoReset: false })`。
- **返回面与组合动作**：返回 `users`、`roles`、`userRoleMappings`、`Main`、`UserRoles`、`ActionBarVars`、`changed`、`CurrentUserRoles`、`CurrentUserRoleGrps`、`CurrentItem`、`listData`、`dropChange`、`getChanges`、`updateCurrent`、`resetCheckedUserPassword`、`saveChange`、`reload`、`refresh`。其中 `dropChange()` 依次调三个子 store 的 `dropChange()`（对 `std` 子列表只清列表元数据草稿，见 [标准对象列表](std-list.md)）；`getChanges()` 拼接三组 `makeDifferents()`；`reload()` 与 `refresh(options = {})` 用 `Promise.all` 并发等待三组子列表对应动作（任一子列表 reject 会使整体 Promise reject，不捕获），`refresh` 原样透传 `RefreshOptions`。

最小可编译示例（显式传 `getGlobalStatus()` 避免构造时触发 `autoReset`）：

```ts
import { useAuthStore, getGlobalStatus, type AuthStoreOptions, type RdsListStoreOptions } from "@site0/ti-walnut";

  const userCfg: RdsListStoreOptions = { query: { filter: {} }, sqlQuery: "sys_user.query" };
  const roleCfg: RdsListStoreOptions = { query: { filter: {} }, sqlQuery: "sys_role.query" };
  const mapCfg: RdsListStoreOptions = { query: { filter: {} }, sqlQuery: "sys_user_role.query" };
  const authOpts: AuthStoreOptions = {
    mainObjType: "user",
    userStoreType: "rds",
    userRdsStoreOptions: userCfg,
    roleStoreType: "rds",
    roleRdsStoreOptions: roleCfg,
    userRoleMappingStoreType: "rds",
    userRoleMappingRdsStoreOptions: mapCfg,
    globalStatus: getGlobalStatus(),
  };
  const auth = useAuthStore(authOpts);
  const first = auth.listData.value;
  auth.updateCurrent({ nickname: "新昵称" });
```

### `saveChange` 失败与草稿语义

先区分两层语义，避免把组合器默认行为与组级默认行为混为一谈：

- **公开 `AuthStore.saveChange` 组合器（本节）**：默认 Promise 保持现状——无论全部成功、部分失败还是全部失败，均 **resolved `undefined`**（不新增 reject，也不会产生未捕获的 `AlertError` 游离 rejection）。但它内部一律以 `strict: true` 调用三组 `saveChange` 并用 `Promise.allSettled` 等待三组全部落定，只对确认成功的组执行 `dropChange()`，失败组草稿保留。
- **内部 strict 与公开 `{ strict: true }` opt-in**：组合器内部始终走组级 strict 判定真实成败；调用方显式传 `{ strict: true }` 时，只要存在失败组就在三组全部落定后 reject `AuthSaveChangeError`（`failures` 数组含 `group: "users" | "roles" | "userRoleMappings"` 与 `reason` 原始原因），成功组草稿已清、失败组草稿保留。
- **组级 `useRdsListStore.saveChange` 默认 Promise 并不全 resolved**：SQL、`e.*` 文本、网络异常等 HEAD 本就 reject 的路径在组默认下仍会 reject 原错误；只有校验失败与非 2xx 普通 JSON/401/默认 abort 在组默认下 resolved。组级逐路径矩阵见 [RDS stores](rds.md#savechange-失败与草稿语义)。

组合器草稿矩阵：

| 组级结果情形（`AuthStore` 内部 strict 判定） | `AuthStore.saveChange()` 默认 | `AuthStore.saveChange({ strict: true })` | 草稿与 `AlertError` |
|---|---|---|---|
| 全部三组真实成功 | resolved `undefined` | resolved `undefined` | 三组 `dropChange()`；不弹窗 |
| 三组部分成功（其余组因校验、非 2xx JSON、401、SQL reject 等任一原因失败） | resolved `undefined` | reject `AuthSaveChangeError`（含 `failures`） | 只对成功组 `dropChange()`，失败组草稿保留；弹窗统一 await 并安全接住，不抛游离 rejection |
| 三组全部失败 | resolved `undefined` | reject `AuthSaveChangeError` | 三组草稿全保留 |

边界说明：三组各自可配置为 `rds` 或 `std`。RDS 组走上述 strict 链路；`std` 组（`use-std-list.store.ts` 不在本次修改范围内）会忽略多余的 `strict` 字段，组合器仍能捕获其原生 rejection 并保留该组草稿，但 `std` 组内部对非 2xx JSON 响应的原生处理残余边界不在本节承诺范围内。

默认调用示例（不抛错，失败组草稿保留，适合沿用现状的外部代码）：

```ts
const auth = useAuthStore(options);

await auth.saveChange(); // 始终 resolved undefined；失败组草稿已保留
if (auth.changed.value) {
  // 仍有失败组草稿未保存，可提示用户重试或查看弹窗
}
```

显式 opt-in strict 示例（需要按失败原因分支处理时使用）：

```ts
try {
  await auth.saveChange({ force: false, strict: true });
} catch (err) {
  // AuthSaveChangeError：err.failures 列出失败组与原始原因；失败组草稿已保留，成功组草稿已清
}
```

## 注意事项

- `signIn` 与 `reload` 的 `afterOk` 参数在源码类型中是必填函数，调用时提供异步空函数或实际初始化逻辑。
- 会话票据同时涉及服务单例 `_ticket`、local 存储 `"Walnut-Ticket"` 和响应式 `SE`：普通登出走 `signOut()`，本地重置走默认 `resetSession()`（两者默认都会处理 core/local 票据），不要只手改 `data.ticket` 单字段，也不要用 `{ keepCoreTicket: true }` 做登出。
- `useAuthStore` 是三个列表模型的组合器，不替代 `useSessionStore` 的当前登录身份；不传 `globalStatus` 时构造过程会走默认 `useGlobalStatus()`（`autoReset: true`）。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/use-session.store.ts` —— 共享会话状态和动作。
  - `src/lib/_store/auth/use-auth.store.ts` —— 用户角色组合模型。
  - `src/lib/_store/auth/use-auth-reset-passwd.ts` —— 密码重置流程。
  - `src/lib/_store/auth/auth-user-roles.ts` —— 用户角色转换。
  - `src/lib/_features/use-global-status.ts` —— `getGlobalStatus` 与 `autoReset` 规则。
- **相关文档**
  - [对象与命令工具](../20.core/20-wn-util.md) —— `normalizeFullPath` 的完整路径展开规则。
  - [服务与会话](../10.concepts/03-server-session.md) —— 服务层票据与 store 的关系。
  - [useGlobalStatus](../40.features/use-global-status.md) —— 全局运行状态与 `resetData` 范围。
  - [RDS stores](rds.md)、[标准对象列表](std-list.md) —— 认证 store 可组合的两类列表。

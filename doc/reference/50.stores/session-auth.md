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
const session = useSessionStore();

await session.reload(async () => {
  // 会话有效后的应用初始化。
});

console.log(session.hasTicket.value, session.data.me);

// 使用当前会话的 HOME、PWD 等环境变量展开路径。
const path = session.normalizeFullPath("~/documents/");
```

主要动作：

- **`normalizeFullPath(ph, applyEnv = true)`**：调用 core 同名工具，环境变量直接取当前 `session.data.env`；可关闭模板变量展开，不查询 `id:` 对象或折叠 `..`。
- **`signIn(info, afterOk)`**：登录并转换会话；成功后执行异步回调，失败记录 `errCode`。
- **`reload(afterOk)`**：重新获取当前会话；失败重置为未登录。
- **`signOut()`**：退出当前会话，存在父会话时恢复父会话。
- **`switchSession(newTicket, exit, oldTicket?)`**：切换或退出嵌套会话。
- **`resetSession()`**：清理本地响应式状态并移除 body 的会话票据属性。

## `useAuthStore`

认证 store 面向用户、角色、用户角色映射管理界面。它按配置分别为三组数据选择 `std` 或 `rds` store，并组合当前项、角色映射、加载/保存状态与密码重置动作。

配置中的 `userStoreType`、`roleStoreType`、`userRoleMappingStoreType` 决定三组数据各自使用哪种模型；选择某类型时要提供对应的 `StdListStoreOptions` 或 `RdsListStoreOptions`。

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
- 会话票据同时涉及服务单例、本地存储和响应式状态，不要只修改其中一处。
- `useAuthStore` 是三个列表模型的组合器，不替代 `useSessionStore` 的当前登录身份。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/use-session.store.ts` —— 共享会话状态和动作。
  - `src/lib/_store/auth/use-auth.store.ts` —— 用户角色组合模型。
  - `src/lib/_store/auth/use-auth-reset-passwd.ts` —— 密码重置流程。
  - `src/lib/_store/auth/auth-user-roles.ts` —— 用户角色转换。
- **相关文档**
  - [对象与命令工具](../20.core/20-wn-util.md) —— `normalizeFullPath` 的完整路径展开规则。
  - [服务与会话](../10.concepts/03-server-session.md) —— 服务层票据与 store 的关系。
  - [RDS stores](rds.md)、[标准对象列表](std-list.md) —— 认证 store 可组合的两类列表。

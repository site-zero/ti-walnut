---
title: WnHubSession Hub 会话操作区
keywords: [WnHubSession, logout, signOut, 会话菜单, 修改密码, 切换用户]
status: draft
---

# `WnHubSession` Hub 会话操作区

## 介绍

`WnHubSession` 是会话徽章与弹出操作菜单，注册名与 schema `comType` 均为 `WnHubSession`，`TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/hub/hub-session/`。它提供改密、满足条件时的“以其他用户身份登录”（管理员切号）和 Sign Out 菜单项；未登录时只渲染 `No Session` 文本，**不包含登录表单**（登录表单见 [WnSignin](../misc/wn-signin.md)，Hub 组合导航见 [组件总目录](../../README.md)）。

使用前必须知道的边界：

- **点 Sign Out 不等于已经登出**：菜单项的点击处理只有 `emit('logout')`（`src/lib/view/hub/hub-session/WnHubSession.vue:85`），0 个参数、不携带 payload。它**不调用 `session.signOut()`、不调用 `resetSession()`、不清票据、不发登出请求、不刷新页面**。若宿主没有监听 `logout` 并执行登出动作，共享会话保持原样（已用挂载探针实测锁定）。
- **真正登出由宿主调用 `signOut()`**：宿主应在 `@logout` 中调用 `await session.signOut()`（或按业务需要在 `signOut` 失败后补本地处理），具体远端请求、父会话回退、`resetSession` 本地清理与 `!re.ok` 行为统一见 [会话与认证 stores](../../../50.stores/session-auth.md)，本篇不复制第二套矩阵。
- **未接线 Props 不要当作可用**：`keepName` 与继承自 `CommonProps` 的 `className`/`style` 只出现在类型声明里（`src/lib/view/hub/hub-session/wn-hub-session-types.ts:7-8`），视图和 composable 都未读取，根 `<div class="wn-hub-session">` 也未绑定它们。因为 `className` 和 `style` 被声明为组件 props，它们**不会**作为普通 HTML 属性透传到根节点（实测根节点 class 与 style 均不变）。
- **无插槽**：模板没有 `<slot>`，不能自定义菜单项或徽章内容。

## 例子

### 宿主接线：监听 `logout` 调 `session.signOut()` 并切换登录/主界面

下面是最小宿主接线：有票据时显示会话操作区（演示打开“以其他用户身份登录”菜单项的双条件配置），无票据时由宿主显示自己的登录入口；退出意图回调里真正调用 `session.signOut()`。

配套 `<script setup lang="ts">` 逻辑：

```ts
import { WnHubSession, useSessionStore } from "@site0/ti-walnut";

const session = useSessionStore();

async function onLogout() {
  // 组件只发意图；真正向服务端登出并清理共享会话由宿主完成
  await session.signOut();
}

```

对应模板（`xml` 片段，放入 `<template>`）：

```xml
<div class="session-area">
  <WnHubSession
    v-if="session.hasTicket.value"
    :login-site-path="'~/www/login'"
    :passwd-strength="0"
    :show-sign-in-by-another-user="true"
    @logout="onLogout"
  />
  <div v-else class="no-session-placeholder">宿主登录表单占位（可放 WnSignin）</div>
</div>
```

- 若希望“无论远端 `signOut` 业务是否返回 `re.ok` 都强制本地清场”，宿主可在 `await session.signOut()` 后自行检查并显式调用默认 `session.resetSession()`（同步 `void`，不要用 `{ keepCoreTicket: true }` 当登出手段）；默认语义与字段清理范围请直接查阅 [会话与认证 stores](../../../50.stores/session-auth.md) 的 `signOut()` 与 `resetSession()` 条目，即前置任务 W-STORES 已核定的 store 契约（同链接页）。

## 控件参数

### 数据

本组件没有列表/选项数据 Props；用户身份、票据和管理员角色都来自共享 `useSessionStore()` 的模块级状态（`src/lib/view/hub/hub-session/use-wn-hub-session-api.ts:15-36`）：

- **登录态**：`isLoggedIn = !!session.hasTicket.value`（即共享票据字符串非空）。未登录时模板只渲染 `<div class="no-session">No Session</div>`，不显示徽章也不显示登录按钮（`WnHubSession.vue:50-52`）。
- **显示名与图标**：`UserName` 为 `me?.nickname || me?.loginName || "???"`（注意回退是 `"???"`，与 Avatar 的 `"-???-"` 不同）；`UserRace` 由 `me?.userRace` 经 `toWnUserRace` 转换，图标映射为 `SYS → "fas-user-tie"`、`DOMAIN → "fas-circle-user"`、其他/空 → `"far-user"`（`use-wn-hub-session-api.ts:20-28`、`WnHubSession.vue:30-38`）。
- **管理员判定**：`isAdmin = session.data.mainRole == props.adminRole`（默认 `adminRole` 为 `"ADMIN"`），与 Avatar 硬编码 `"ADMIN"` 不同，这里可通过 `adminRole` 改门槛。

### 行为

- **默认值汇总**（`withDefaults` 在 `WnHubSession.vue:14-18`）：
  - `loginSitePath: "~/www/login"`
  - `adminRole: "ADMIN"`
  - `passwdStrength: 0`
  - `showSignInByAnotherUser`：**无默认补值**，未传时为 `undefined`（falsy），即默认**不显示**“以其他用户身份登录”项。`keepName` 同样无默认且无运行效果。
- **菜单开关与结构**（`WnHubSession.vue:40-92`）：
  - 点击徽章 `.part-badge` 翻转内部 `_show_menu`；菜单打开时渲染遮罩 `.part-mask`（点击关闭菜单）与浮层 `.part-menu`（样式由 TiJS `useDocking` 计算）。
  - 菜单内容外层 `.menu-con` 绑定了 `@click="_show_menu = false"`：浏览器里点击菜单项后事件冒泡到 `.menu-con` 会把菜单收起（同时各菜单项自身的 `@click` 已先执行）。
  - 菜单项顺序固定：① `Change Password`（已登录即可见，不要求管理员）→ 分隔线 → ② 仅 `api.CanSignInByAnotherUser.value` 为真时显示 `Sign In With Other User` 与分隔线 → ③ `Sign Out`。
  - **切换用户菜单显示双条件**：`CanSignInByAnotherUser = Boolean(props.showSignInByAnotherUser && isAdmin.value)`（`use-wn-hub-session-api.ts:34-36`）——必须同时显式传真 `showSignInByAnotherUser` 且当前 `mainRole == adminRole`（实测 `showSignInByAnotherUser: true` 但 `mainRole` 不等于 `adminRole` 时仍不显示；`adminRole` 改成自定义角色值时按新值判定）。
- **点击 Sign Out**：只触发 `emit('logout')`（无参），外层冒泡收起菜单；会话票据与 `hasTicket` 不变（实测确认）。
- **修改密码 `do_change_password`**（点击菜单项调 `api.doChangePassword()`，`src/lib/view/hub/hub-session/support/do-change-password.ts:20-216`）：
  1. 先读 `getMe()`，无 `me` 时 `await Alert("User Not Found", { type: "danger" })` 并返回。
  2. 打开 `openAppModal`（`comType: "TiForm"`，`width: "480px"`、`height: "320px"`、`position: "top"`、`clickMaskToClose: true`、`beforeClose` 跑同一套 `passwd_result_is_ok` 校验）。表单字段为旧密码 `oldpasswd`（必填）、新密码 `newpasswd`（必填）、确认密码 `passwd_2`（必填，附实时匹配状态 `TiLabel` 提示）。
  3. 校验规则（`passwd_result_is_ok`，`:162-215`）：旧密码非空 → 新密码非空 → 新密码与确认一致 → 新旧不能相同 → 若 `passwdStrength` 非 0 且大于 0，则 `evalPasswdStrength(newpasswd) >= passwdStrength`（期望等级文案用 `_.clamp(passwdStrength, 1, 5)`）。任一失败弹对应提示并返回 `false`；用户在弹窗取消（`result` falsy）不发命令。
  4. 远端命令分支：
     - **`me.userRace == "SYS"`（系统用户）**：只传一个参数执行 `Walnut.exec("passwd -old '<oldpasswd>' '<newpasswd>'")`（默认文本返回，未传 `as`/`strict`）；若返回值非空且字符串匹配 `/^e./`（以 `e.` 开头），弹 `Alert("i18n:" + _.trim(re), { type: "danger" })` 并中止。
     - **非 SYS 且 `loginSitePath` 非空**：执行 ``Walnut.exec(`webx -cqn -ajax "${loginSitePath}" @passwd -oldpass "${oldpasswd}" -newpass "${newpasswd}"`, { as: "json" })``；`!re.ok` 时弹 `Alert("i18n:" + _.trim(re.errCode), { type: "danger" })` 并中止。
     - **非 SYS 且 `loginSitePath` 为空**：弹 `Alert("Cannot change password: no valid method found", { type: "danger" })` 并中止。
  5. 校验与命令均通过后只 `await Alert("Password changed successfully", { type: "success" })`。**改密成功不刷新页面、不改变当前会话票据**（挂载探针在完成后推进 1000ms 验证无 `location.reload`）。命令文本直接插入密码原值（单/双引号包裹），源码未对密码内引号做转义处理。`Walnut.exec` 默认 legacy 下非 2xx 可解析 JSON 仍会 resolved（再按上述 `re`/`re.ok` 检查），网络/解析异常 reject 未被组件内部 `try/catch` 捕获（契约链接见 [Walnut 服务单例](../../../20.core/10-walnut-server.md)）。
- **以其他用户身份登录 `sign_in_by_another_user`**（菜单项在双条件满足时可见；`src/lib/view/hub/hub-session/support/sign-in-by-another-user.ts:10-49`）：
  - 内部先查 `!loginSitePath`：空则弹 `Alert("loginSitePath without defined", { type: "danger" })`（未 `await`）并返回；再查 `isAdmin()`（用 Session 的 `adminRole` 判定）。
  - 后续与 [WnHubAvatar](wn-hub-avatar.md) 的切号流程相同：`Prompt` 输入用户名 → 去首尾空白和单双引号 → 空串取消 → `login -site "<loginSitePath>" "<newName>"` + `{ as: "json", mos, forceFlushBuffer: true }`（`mos` 为 `%%` 包围随机串）→ `re.ok` 为真延迟 300ms 执行 `window.location.reload()`，否则 `await AlertError("Fail to login", cmdText, re)`。
  - 这两个 support 函数（`do_change_password` 与 `sign_in_by_another_user`）也经 `wn-hub-session-index.ts:33` 的 `export * from "./support"` 从包根导出；它们的入参类型别名本身未 `export`，跨模块调用可依赖函数参数推导。

### 外观

- `className` 与 `style` 类型继承自 `CommonProps`，但当前未绑定到根节点或子元素，传入不产生样式效果（不要与 Sky/SideNav 的消费方式混淆）。根节点固定 `<div class="wn-hub-session">`，样式见同目录 `wn-hub-session.scss`。
- 菜单定位用 TiJS `useDocking({ getElement: () => $badge.value, space: 10 })`（`WnHubSession.vue:23-26`）。

### 回调

- 无函数类型回调 Props；所有菜单结果都通过组件内部动作或唯一的 `logout` 事件体现。

### 嵌套

- 不提供 Vue 插槽；改密弹窗内部字段由 `do-change-password.ts` 固定写死，外部不能通过插槽增删改密字段。

### 事件

- **`logout`**：无 payload（`emit('logout')` 调用时参数个数为 0）。只在已登录菜单里点击 `Sign Out` 项时触发恰好一次；组件内部不会因为改密或切号失败而 emit 该事件，也不会自动调用 `signOut`。

### 注册元信息补充

`WnHubSessionInfo` 的 `install` 已注册真实 SFC `WnHubSession`（`app.component(COM_TYPE, WnHubSession)`，`src/lib/view/hub/hub-session/wn-hub-session-index.ts:26-28`），但 `defaultProps` 当前是字符串 `""`、`exampleProps` 是 `[]`（`:26-30`）——不要把 `defaultProps` 当作开箱即用的示例 Props 对象。组件与 `Info` 及类型均可从包根导入；`race` 为 `TiComRace.VIEW`。组件注册通用规则见 [组件注册模型](../../../10.concepts/02-component-registration.md)。

## 总结

把 `WnHubSession` 记成“**会话菜单壳 + 两个自带副作用工具动作 + 一个纯意图 `logout` 事件**”就不会接错：改密与切换用户由组件自己弹窗、发命令并（仅切号成功时）刷新页面；退出登录只发一次无参 `logout`，宿主必须在 `@logout` 里调用 `session.signOut()`。`keepName` 与 `CommonProps` 虽在类型里但未生效；想配切换用户入口，必须同时给 `showSignInByAnotherUser` 并满足 `mainRole == adminRole`。

## 延伸阅读

- **源码入口**
  - `src/lib/view/hub/hub-session/wn-hub-session-index.ts` —— 注册信息、`defaultProps: ""`、`exampleProps: []` 与 support 导出。
  - `src/lib/view/hub/hub-session/wn-hub-session-types.ts` —— Props 类型、`WnHubSessionEmitter` 与默认值注释。
  - `src/lib/view/hub/hub-session/WnHubSession.vue` —— `withDefaults` 默认值、徽章菜单与仅 `emit('logout')` 的退出项。
  - `src/lib/view/hub/hub-session/use-wn-hub-session-api.ts` —— 登录态、用户名、角色与 `CanSignInByAnotherUser` 双条件。
  - `src/lib/view/hub/hub-session/support/do-change-password.ts` —— 改密弹窗、强度/匹配校验与 SYS/域用户命令分支。
  - `src/lib/view/hub/hub-session/support/sign-in-by-another-user.ts` —— 管理员切号命令与 300ms 刷新逻辑。
  - `src/lib/_store/use-session.store.ts` —— `signOut`、`resetSession`、`hasTicket` 的 store 实现。
- **相关文档**
  - [WnHubSky](wn-hub-sky.md) —— 内嵌固定参数 Session 的顶部组合，注意 Sky 里内嵌参数的覆盖边界。
  - [WnHubAvatar](wn-hub-avatar.md) —— 同源切号逻辑的头像快捷入口，但无菜单和事件。
  - [WnSignin](../misc/wn-signin.md) —— 未登录时可由宿主挂载的登录表单组件。
  - [会话与认证 stores](../../../50.stores/session-auth.md) —— `signOut`/`resetSession`/`signIn` 的精确 Promise 与清理契约（唯一主定义）。
  - [服务与会话](../../../10.concepts/03-server-session.md) —— 票据三层落点、401 清理与 `change_session` 宏时序。
  - [组件总目录](../../README.md) —— Hub 区域组合与宿主责任导航。

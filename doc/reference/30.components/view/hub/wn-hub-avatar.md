---
title: WnHubAvatar Hub 用户头像与会话入口
keywords: [WnHubAvatar, 管理员切号, 用户头像, loginSitePath, VIEW, Hub]
status: draft
---

# `WnHubAvatar` Hub 用户头像与会话入口

## 介绍

`WnHubAvatar` 的准确定位是**当前用户身份图标与显示名 + 仅管理员可用的切换账号入口**，注册名与 schema `comType` 均为 `WnHubAvatar`，`TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/hub/hub-avatar/`。它不是通用登出菜单、不是头像上传/修改组件，也不提供会话操作列表；要完整会话菜单（改密/退出）请用 [WnHubSession](wn-hub-session.md)，Hub 区域组合见 [组件总目录](../../README.md)。

使用边界（均在源码中逐项核实）：

- **无事件、无插槽**：`logout` 的 `defineEmits` 在源码中被注释掉（`src/lib/view/hub/hub-avatar/WnHubAvatar.vue:17-19`），组件没有任何对外 emit，模板也没有 `<slot>`。不要监听 `@logout`。
- **Props 只有 `loginSitePath`**：类型 `WnHubAvatarProps` 仅声明可选 `loginSitePath?: string`（`src/lib/view/hub/hub-avatar/wn-hub-avatar-types.ts:1-3`），未继承 `CommonProps`，也不消费 `className`/`style` Prop（实测传 `className` 不会在根节点生成对应 class；普通 HTML `class`/`style` 属性的透传由 Vue 处理，但组件 Props 层没有这两个声明）。没有默认配置对象或注册示例（`wn-hub-avatar-index.ts` 未设 `defaultProps`/`exampleProps`）。
- **普通用户点击名字无交互**：非管理员名字渲染为纯文本 `<div>`，没有 `<a>` 与点击处理（`WnHubAvatar.vue:97-100`）。
- **管理员切号成功会整页刷新**：切号成功不是局部响应式更新就结束，而是在约 300ms 后调用 `window.location.reload()` 刷新整个页面（`WnHubAvatar.vue:83-86`）。
- **图标硬编码规则**：图标名字符串交给 TiJS `TiIcon` 渲染（如 `"fas-user-secret"` 渲染为字体类 `fas fa-user-secret`），`MyIcon` 计算规则不开放 Props 覆盖。

## 例子

### 宿主最小配置（普通用户与管理员共用同一模板）

组件从共享 `useSessionStore()` 自动读取身份，宿主不需要给当前用户名、角色传 Props。只要确保挂载前会话已由宿主加载（会话加载与登录见 [会话与认证 stores](../../../50.stores/session-auth.md)），并把 `loginSitePath` 指向当前站点登录页路径即可。普通用户与管理员的差异完全由共享会话的 `mainRole` 自动决定。

配套宿主 `<script setup lang="ts">` 逻辑：

```ts
import { WnHubAvatar, useSessionStore } from "@site0/ti-walnut";

const session = useSessionStore();
// 会话加载由宿主在应用引导阶段执行：await session.reload(async () => { ... })
// 若组件在无会话状态下渲染，显示回退名 "-???-" 与普通用户图标（本例用 v-if 仅在有票据时挂载）
void session;
```

对应模板（`xml` 片段，放入宿主 `<template>`）：

```xml
<div class="hub-avatar-slot">
  <WnHubAvatar v-if="session.hasTicket.value" login-site-path="~/www/login" />
</div>
```

### 普通用户与管理员对照

- 普通用户（`session.data.mainRole !== "ADMIN"`）：左侧显示按性别映射的图标，右侧 `<div class="as-part is-user">` 显示名称；点击名字不会触发 `Prompt` 或任何命令。
- 管理员（`session.data.mainRole === "ADMIN"`）：图标固定 `"fas-user-secret"`，名字渲染为 `<a>`，左键点击（`.left.stop`，阻止冒泡）触发下述切号流程。即使给普通用户手工传了 `loginSitePath`，页面也没有可点击的 `<a>` 入口。

## 控件参数

### 数据

- **`loginSitePath`（`string`，类型可选，默认无/ `undefined`）**：仅用于拼接管理员切号命令的 `-site` 参数（形如 `login -site "<loginSitePath>" "<用户名>"`）。组件不会拿它去请求登录页资源或做路径校验。管理员点击切号时若该值为空（如 `undefined` 或空串），直接弹危险提示并返回，不执行命令；因此管理员场景下**实际必填**。

### 行为

- **显示名 `MyName`**：`session.data.me.nickname || session.data.me.loginName || "-???-"`（回退串带短横线，与 Session 组件的 `"???"` 不同）。当 `session.data.me` 为空时用回退对象 `{ roles: {}, mainRole: "BLOCK" }` 计算（`WnHubAvatar.vue:25-36`）。
- **管理员判定 `isAdmin`**：严格比较 `session.data.mainRole == "ADMIN"`，硬编码 `"ADMIN"`，不读取 `adminRole` Prop（组件也没有该 Prop，`WnHubAvatar.vue:38-40`）。
- **图标 `MyIcon`**（`WnHubAvatar.vue:42-53`）：管理员为 `"fas-user-secret"`；非管理员按 `me.gender || "UNKNOWN"` 查表：`UNKNOWN → "fas-user-tie"`、`MALE → "fab-twitter"`、`FEMALE → "fab-facebook"`，查不到再回退 `"fas-user-tie"`。
- **管理员点击切号 `onClickMyName` 完整时序**（`WnHubAvatar.vue:55-91`）：
  1. `!props.loginSitePath` 时调用 `Alert("loginSitePath without defined", { type: "danger" })`（源码此处未 `await`）并立即 `return`。
  2. 弹 `Prompt("Input the User you want to Login", { type: "primary" })`；对结果 `_.trim` 并用 `.replaceAll(/['"]/g, "")` 去掉单双引号；处理后为空串（含用户取消 `Prompt` 得到 `null`/`undefined` 或空输入）直接返回，不发命令。
  3. 生成命令 `login -site "${props.loginSitePath}" "${newName}"`；生成宏分隔串 `mos = ["%%", Alg.genSnowQ(20, "%wn.meta."), "%%"].join("")`（`%%` 包围随机串），调用 `Walnut.exec(cmdText, { as: "json", mos, forceFlushBuffer: true })`（不传 `strict`）。
  4. 返回 `re.ok` 为真：`_.delay(() => window.location.reload(), 300)` 延迟约 300ms 整页刷新；返回 `re.ok` 为假：`await AlertError("Fail to login", cmdText, re)` 弹失败详情，不刷新页面。
- **请求与 Promise 副作用归属**：切号 HTTP 请求由组件自己发出，服务端会话切换依赖响应中的 `change_session` 宏处理（宏默认处理时机与票据三层写入见 [服务与会话](../../../10.concepts/03-server-session.md)）。`Walnut.exec` 默认 legacy 模式下非 2xx 可解析 JSON 会 resolved 给 `re`（再按 `re.ok` 分支处理），而网络异常、JSON 解析失败等 reject 未被 `onClickMyName` 的 `try/catch` 捕获，会沿异步点击处理器的 Promise 传播；传输层完整契约见 [Walnut 服务单例](../../../20.core/10-walnut-server.md)。命令字符串直接插入输入的用户名（已去引号），宿主应把站点路径与可切号权限控制在自己服务端。

### 外观

- 无 `CommonProps` 声明；根节点固定 `<div class="wn-hub-avatar">`，内部网格布局与 `max-width: 8em` 省略号来自 `WnHubAvatar.vue` 内非 scoped 的 `<style lang="scss">`（`WnHubAvatar.vue:103-122`）。需要控制占位宽度时用外层容器（如例子中的 `hub-avatar-slot`）。

### 回调

- 无函数类型回调 Props。

### 嵌套

- 不提供任何 Vue 插槽，也无法替换图标或文字模板。

### 事件

- 无任何已声明或已触发的事件；`logout` 仅在注释代码里出现过（`WnHubAvatar.vue:17-19`）。

## 总结

`WnHubAvatar` 只适合做“当前身份展示 + 管理员一键切人”小组件：管理员看到 `<a>`、缺 `loginSitePath` 只弹提示、切号成功 300ms 后整页刷新；普通用户只有静态图标和名字。它需要完整退出登录、改密菜单或自定义头像入口时，请改用 [WnHubSession](wn-hub-session.md) 或由宿主自行组合；Sky 顶部区若已用内嵌 Session 且不需要头像区，也不必重复堆叠（区域选型见 [组件总目录](../../README.md)）。

## 延伸阅读

- **源码入口**
  - `src/lib/view/hub/hub-avatar/wn-hub-avatar-index.ts` —— 注册名、`race`、真实 SFC `install` 与导出。
  - `src/lib/view/hub/hub-avatar/wn-hub-avatar-types.ts` —— 唯一的 `loginSitePath` Props 定义。
  - `src/lib/view/hub/hub-avatar/WnHubAvatar.vue` —— 名称/图标回退、管理员判定、切号命令与 300ms 刷新模板。
  - `src/lib/_store/use-session.store.ts` —— 共享会话 `data` 与 `hasTicket` 来源。
- **相关文档**
  - [WnHubSession](wn-hub-session.md) —— 带改密与退出菜单的完整会话操作区。
  - [WnHubSky](wn-hub-sky.md) —— 顶部区内嵌会话组合及固定参数边界。
  - [组件总目录](../../README.md) —— Hub 四区域壳组合导航与共享 store 责任。
  - [会话与认证 stores](../../../50.stores/session-auth.md) —— `signOut`、`resetSession`、`reload` 的唯一 store 契约。
  - [服务与会话](../../../10.concepts/03-server-session.md) —— 会话切换宏与票据三层落点时序。
  - [Walnut 服务单例](../../../20.core/10-walnut-server.md) —— `Walnut.exec` 的 legacy/strict 响应与 Promise 契约。

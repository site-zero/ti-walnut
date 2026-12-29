---
title: WnHubSky Hub 顶部区域
keywords: [WnHubSky, 顶部区域, gohome, logout, 内嵌 Session, Hub]
status: draft
---

# `WnHubSky` Hub 顶部区域

## 介绍

`WnHubSky` 是 Hub 顶部条组合组件，注册名与 schema `comType` 均为 `WnHubSky`，`TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/hub/hub-sky/`。它把 logo 图标、应用标题/版本、一段 `appPath` 文本和**一个已经内嵌的 `WnHubSession`** 固定排成一行（`src/lib/view/hub/hub-sky/WnHubSky.vue:37-59`）。

使用前必须知道的组合边界：

- **Sky 已经内嵌了 Session**：不要再因为“顶部还没有用户菜单”而在 Sky 旁边重复放一个 Session 来期待同一个菜单——内嵌 Session 自己会显示当前会话徽章或 `No Session`（区域图见 [组件总目录](../../README.md)）。
- **内嵌 Session 的两个参数由 Sky 写死，不能通过 Sky Props 配置**：模板固定传 `login-site-path="~/www/login"` 和 `:passwd-strength="5"`（`WnHubSky.vue:54-57`），其余 `WnHubSessionProps`（如 `showSignInByAnotherUser`、`adminRole`、`keepName`）Sky 都没传——所以内嵌 Session 的切号菜单默认不出现（`showSignInByAnotherUser` 未传为 falsy），`adminRole` 用 Session 默认值 `"ADMIN"`。给 `<WnHubSky>` 传 `loginSitePath` 或 `passwdStrength` 不会覆盖内嵌值（Sky 没声明这些 Props，内嵌值仍固定，挂载探针已验证）。
- **`gohome` 与 `logout` 都只是意图事件**：点 logo 只 `emit('gohome')`（不自行跳首页），内嵌 Session 点退出只把 `logout` 原样向上转发（不自行调 `session.signOut()`）。两个事件都不带参数，动作归宿主。
- **`.is-crumb` 区不是可配置面包屑**：该槽位模板里写死的是文本 ``appPath: [{{ _gb_sta.Data.value.appPath }}]``（`WnHubSky.vue:50-52`），字面输出 `appPath: [...]` 包围当前全局路径，不是 `TiCrumb` 也不接受面包屑配置。
- **别与 `WnSky` 混淆**：同目录还有一个 `WnSky.vue`（只渲染文本 `I am sky`，`src/lib/view/hub/hub-sky/WnSky.vue:4`）与 `WnSkyInfo`（`wn-sky-index.ts`），但 `src/lib/view/hub/index.ts:1-5` 和 `src/lib/view/index.ts:38-43` 都**没有**导出或注册它，它不在默认注册的组件清单内。Hub 顶栏请使用 `WnHubSky`。
- **无插槽**：模板没有 `<slot>`，不能通过插槽替换 logo、标题或内嵌 Session。

## 例子

### 最小宿主接线：设置全局标识 + 处理 `@gohome` 与 `@logout`

Sky 显示数据全部来自共享全局状态，因此先由宿主 `setData` 写入 `appLogo`/`appTitle`/`appVersion`/`appPath`，再挂组件即可；登出处理与单独使用 Session 时完全一致。

配套 `<script setup lang="ts">` 逻辑：

```ts
import { WnHubSky, getGlobalStatus, useSessionStore } from "@site0/ti-walnut";

const g = getGlobalStatus();
const session = useSessionStore();

// 通常在应用配置加载后写入；这里给出最小展示初值
g.setData({
  appTitle: "文件中心",
  appVersion: "5.10",
  appLogo: "fas-home", // 留空/undefined 时回退默认地球图标 "fas-globe"
  appPath: "/home",
});

function onGoHome() {
  // Sky 只发 gohome，回首页跳转归宿主；真实项目替换为 router.push("/")
  g.setData({ appPath: "/home" });
}

async function onLogout() {
  // Sky 转发的 logout 来自内嵌 Session：由宿主调用 signOut 才真正登出
  await session.signOut();
}
```

对应模板（`xml` 片段，放入 `<template>`）：

```xml
<WnHubSky class-name="app-top-sky" :style="{ height: '40px' }" @gohome="onGoHome" @logout="onLogout" />
```

- 想给内嵌 Session 配自定义登录站点路径、密码强度或打开切号入口？当前 Sky 没有透传这些参数的 Props；要么接受固定参数，要么由宿主在自定义顶栏里直接组合自己的容器与 `<WnHubSession>`（并把 logo/标题元素放在旁边），不要用改 `WnHubSky` Props 的方式硬传。

## 控件参数

### 数据

- 无业务数据 Props（`WnHubSkyProps` 只含 `CommonProps` 的 `className`/`style`，`src/lib/view/hub/hub-sky/wn-hub-sky-types.ts:1-3`）。
- **内部读取的共享全局字段**（`_gb_sta = useGlobalStatus()`，`WnHubSky.vue:9,14-28,44-52`）：
  - `appLogo`：为空（`undefined`/`""` 等 falsy）时 `LogoIcon` 回退为 `"fas-globe"`（TiIcon 渲染为地球字体图标类 `fa-globe`）；非空时直接作为 `TiIcon` 的 `value` 传入（不额外拼接前缀；源码里注释掉的 `img` 与 `^icon:` 分支均未启用，不要按已支持特殊格式理解）。
  - `appTitle`：在 `<strong>` 中直接插值显示；`appVersion`：显示为字面 `V ` 加版本文本（`.as-version`）；`appPath`：显示在字面文本 `appPath: [...]` 中。
- **内嵌会话数据**：内嵌 `WnHubSession` 自己从共享 `useSessionStore()` 读取 `hasTicket`、`me`、`mainRole` 等，与单独调用 `useSessionStore()` 的宿主共享同一模块级会话。

### 行为

- **`gohome` 触发**：点击左侧 logo 区 `<a>`（`WnHubSky.vue:39`）执行 `emit('gohome')`，0 参数；Sky 不做任何路径计算或路由调用。
- **内嵌 Session 的 `logout` 转发**：内嵌 `<WnHubSession ... @logout="emit('logout')" />`（`WnHubSky.vue:57`）——只有内嵌 Session 发出 `logout` 时才向外转发一次 `logout`（同样 0 参数）。改密成功、内嵌切号成功等内部动作不会转成 Sky 的 `logout`（切号成功由 Session 内部自行 300ms 刷新页面）。
- **内嵌 Session 固定配置清单**：
  - `loginSitePath`（模板 `login-site-path`）固定 `"~/www/login"`；
  - `passwdStrength`（`:passwd-strength`）固定数值 `5`（改密要求密码强度评估不低于 5）；
  - `showSignInByAnotherUser` 未传 → 内嵌菜单不显示 `Sign In With Other User`；
  - `adminRole` 未传 → 内嵌默认 `"ADMIN"`。
  以上 Session 行为细节（默认值、命令与刷新）以 [WnHubSession](wn-hub-session.md) 为唯一主定义，本篇不重复展开。

### 外观

- **`className` 与 `style`（继承 `CommonProps`，真实消费）**：`TopClass = CssUtils.mergeClassName(props.className)`、`TopStyle = CssUtils.toStyle(props.style)`，与根节点固定类 `wn-hub-sky fit-parent` 合并绑定（`WnHubSky.vue:11-12,37`）。挂载探针实测传入 `className` 与 `style` 均落在根 `<div class="wn-hub-sky fit-parent ...">` 上。TiJS 共享 Props 通用说明见纯文本路径 `tijs/doc/reference/10.concepts/02-common-props.md`。
- 四个子区域类名固定：`.as-part.is-logo`（图标容器宽 60px）、`.as-part.is-name`（标题+版本）、`.as-part.is-crumb`（`flex: 1 1 auto` 的路径文本）、`.as-part.is-user`（内嵌 Session），样式见同目录 `wn-hub-sky.scss`。

### 回调

- 无函数类型回调 Props；交互通过下面两个事件交给宿主。

### 嵌套

- 无 Vue 插槽；模板内部的 `WnHubSession` 是固定内置嵌套关系，不属于公开插槽定制点。组件 `setup` 里同样调用了默认 `useGlobalStatus()`（`autoReset` 默认 `true`），与其他 Hub 组件一样在单例已存在时会重置那 8 个运行字段（见 [useGlobalStatus](../../../40.features/use-global-status.md)）。

### 事件

- **`gohome`**：无参数；点击 logo 链接触发恰好一次。未声明为数组字符串形式以外的额外事件，类型签名是 `(event: "logout" | "gohome"): void`（`WnHubSky.vue:30-32`）。
- **`logout`**：无参数；内嵌 Session 发出 `logout` 时向上转发恰好一次。Sky 自己不消费它（不自行登出）。

## 总结

`WnHubSky` = 全局应用标识（logo/标题/版本/`appPath` 文本）+ 固定参数的 `WnHubSession` + 两个纯意图事件（`gohome`/`logout`）。用 Sky 就不要在顶栏重复放 Session；想改内嵌 Session 的路径或密码强度，当前 Sky Props 做不到，需宿主自搭顶栏或显式使用 `<WnHubSession>`。退出时依然记得在宿主 `@logout` 里 `await session.signOut()`。

## 延伸阅读

- **源码入口**
  - `src/lib/view/hub/hub-sky/wn-hub-sky-index.ts` —— `WnHubSky` 注册信息、`install` 与类型导出（不含 `WnSky`）。
  - `src/lib/view/hub/hub-sky/wn-hub-sky-types.ts` —— 仅含 `CommonProps` 的 Props 类型。
  - `src/lib/view/hub/hub-sky/WnHubSky.vue` —— 全局字段读取、`gohome`/`logout` 声明与固定内嵌 Session 模板。
  - `src/lib/view/hub/hub-sky/WnSky.vue`、`src/lib/view/hub/hub-sky/wn-sky-index.ts` —— 未进入默认注册集的同名近似占位组件（区分用）。
  - `src/lib/view/hub/index.ts`、`src/lib/view/index.ts` —— 默认导出的 5 个 Hub 组件清单核对依据。
- **相关文档**
  - [WnHubSession](wn-hub-session.md) —— 内嵌会话组件的 Props 默认值、菜单与 `logout` 语义主定义。
  - [WnHubSideNav](wn-hub-side-nav.md) —— 同样依赖全局 `appPath` 的侧边导航（高亮规则不同，注意对照）。
  - [组件总目录](../../README.md) —— `sky / chute / arena / foot` 四区域组合图与宿主责任。
  - [useGlobalStatus](../../../40.features/use-global-status.md) —— `appLogo`/`appTitle`/`appVersion`/`appPath` 字段与 `autoReset` 规则。
  - [会话与认证 stores](../../../50.stores/session-auth.md) —— 宿主处理 `@logout` 时调用的 `signOut()` 契约。

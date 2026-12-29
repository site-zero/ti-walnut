---
title: 组件总目录
keywords: [组件, components, WnObj, WnHub, 注册组件, 28]
status: done
---

# 组件总目录

本页是默认注册组件的唯一全量清单，共 **28 个**（6 组默认 TiComSet：action 1、edit 2、input 4、shelf 1、tile 1、view 19）。分组与数量取自六个分组 `index.ts` 的默认 `TiComSet`，`scripts/check-docs.mjs` 每次自动反向核对；展示分区按源码目录组织（`view` 组因数量多拆成下方三个小标题），`race` 以各组件 `TiComInfo` 为准，因此少数组件的目录与 `race` 不同（如 `WnObjCrumb` 在 `action/` 而 `race` 为 `TILE`）。

`WnSky` 虽有自己的组件索引，但未加入 `src/lib/index.ts` 汇总注册的默认组件集，不计入本清单。

## Hub 壳怎么选组件（组合场景导航）

`sky / chute / arena / foot` 是 Walnut Hub 外壳的**四个区域槽位名**，不是本库导出的 Props，也不是四个组件名。本库没有内置一个“开箱即用的 Hub 总壳组件”；参考宿主 `wn-hub` 的做法是用布局容器（`TiLayoutGrid` 块名 `sky / chute / arena / foot`）加路由命名视图 `<RouterView name="...">` 把下面组件放进对应区域（`sky` 横跨整行、`chute` 为左栏、`arena` 为主工作区、`foot` 横跨底部）。

```text
+--------------------------------------------------------------+
| sky    WnHubSky（已内嵌 WnHubSession）                         |
+-------------------+------------------------------------------+
| chute             | arena                                    |
| WnHubSideNav      | 宿主业务/路由视图（如对象视图或仪表盘）    |
| （侧边导航）      | 数据与保存闭环由宿主/store 负责            |
+-------------------+------------------------------------------+
| foot   WnHubFoot（状态、视图与选择计数、提示）                  |
+--------------------------------------------------------------+
```

四个区域的职责、数据来源与事件归宿：

- **`sky` 顶部区：选 [WnHubSky](view/hub/wn-hub-sky.md)**。读取全局状态 `useGlobalStatus` 的 `appLogo`、`appTitle`、`appVersion`、`appPath`；**内部已经嵌了一个 `WnHubSession`**，不要在 `sky` 区再并排摆一个 Session（除非你要在别的独立位置再放一份）。logo 点击只发 `gohome`，内嵌 Session 的退出向上转发 `logout`；回首页和真正登出都由宿主执行。
- **`chute` 侧边栏：选 [WnHubSideNav](view/hub/wn-hub-side-nav.md)**。只读取共享 `useSidebar().sidebar` 渲染，**自身不请求数据、不跳转路由**。宿主须先 `await useSidebar().reload()` 拉数据，在 `@fire` 里执行路由跳转，并把当前路由写回全局 `appPath` 以驱动高亮。
- **`arena` 主工作区：由宿主放业务组件或路由视图**（本库的 `WnObjBrowser`、`WnObjViewer` 等对象组件只是可选业务内容，不负责 Hub 壳的路由编排）。例如对象浏览有自己的分页、加载与事件边界，选型前看 [WnObjBrowser](view/obj/wn-obj-browser.md) 和 [WnObjViewer](view/obj/wn-obj-viewer.md)，不要假设放进 `arena` 就自动完成数据保存。
- **`foot` 底部状态栏：选 [WnHubFoot](view/hub/wn-hub-foot.md)**。默认内容来自全局状态 `currentObj`、`viewName`、`selectedRows` 与共享会话；默认视图项会向外发字符串事件 `show:hub:view`，需要宿主监听处理。Foot 提示功能依赖宿主提供 `TI_TIP_API_KEY`（提示 API 注入键，见 Foot 篇）。
- **嵌套组件 Session 与管理员切号入口 Avatar**：[WnHubSession](view/hub/wn-hub-session.md) 的退出菜单项**只发 `logout` 意图**，宿主在 `@logout` 中调用 `session.signOut()` 才真正登出；[WnHubAvatar](view/hub/wn-hub-avatar.md) 不是通用会话菜单，而是“身份图标 + 仅管理员可用的切号入口”（没有 `logout` 事件）。

**共享 store 与宿主的四条责任线**（多组件共享模块级单例，不通过 Props 互相传数据）：

1. **会话共享**：`useSessionStore()` 的响应式状态 `SE` 在模块级共享，Sky 内嵌的 Session 与单独放置的 Session/Avatar 读的是同一个登录身份。会话动作语义见 [会话与认证 stores](../50.stores/session-auth.md) 与 [服务与会话](../10.concepts/03-server-session.md)。
2. **全局显示状态共享**：`getGlobalStatus()`（不触发 `autoReset`）与 `useGlobalStatus()` 读写同一份全局 `Data`；注意 Hub 这几个组件内部调用的是默认 `useGlobalStatus()`（`autoReset` 默认 `true`），组件 `setup` 时若单例已存在会触发 `resetData()` 清 8 个运行字段（不清 `appTitle`/`currentObj` 等业务字段），范围以 [useGlobalStatus](../40.features/use-global-status.md) 为唯一主定义。
3. **侧边栏数据与路由归宿主**：`useSidebar()` 共享同一份列表数据；加载数据、监听 `fire` 后 `router.push`、路由变化时同步 `appPath` 三件事都归宿主。`useSidebar` 接口见 [GUI 与辅助 stores](../50.stores/gui-and-utils.md#usesidebar)。
4. **登出归宿主**：所有 `logout` 事件都只是“用户点了退出”的意图通知，真正请求服务端登出并清理本地三层票据的入口是 `session.signOut()`；不要用只清响应式状态的捷径代替正常登出，更不要依赖未监听 `logout` 的 Session 自动登出。

### 最小 Hub 壳组合例

下面示例用普通布局容器摆出 `sky / chute / arena / foot` 四个区域（`arena` 先用一个简单宿主占位视图，真实项目可换成 `<RouterView name="arena">` 或业务组件）。示例中的 `hostNavigate` 在真实 `vue-router` 应用里直接替换为 `router.push`；宿主在挂载壳之前应已完成 Walnut 服务与会话初始化（初始化入口教程见 [快速上手](../00.start-here/01-getting-started.md)）。

配套 `<script setup lang="ts">` 逻辑：

```ts
import { provide } from "vue";
import { TI_APP_TIPS, TI_TIP_API_KEY, type SideBarItem } from "@site0/tijs";
import {
  WnHubFoot,
  WnHubSideNav,
  WnHubSky,
  getGlobalStatus,
  useSessionStore,
  useSidebar,
  type DisplayFootPartItem,
} from "@site0/ti-walnut";

provide(TI_TIP_API_KEY, TI_APP_TIPS.api);

const session = useSessionStore();
const sidebar = useSidebar();
const g = getGlobalStatus();

g.setData({ appTitle: "Walnut 工作台", appVersion: "1.0.0", appPath: "/home" });

function hostNavigate(href: string) {
  // 真实应用替换为 router.push(href)；同步 appPath 供 SideNav 高亮与 Sky 显示
  g.setData({ appPath: href });
}

async function loadSidebar() {
  // SideNav 不自取数据：宿主显式拉取（需已登录并有可用服务连接）
  await sidebar.reload();
}
void loadSidebar;

function onNavItem(item: SideBarItem) {
  if (item.href) hostNavigate(item.href);
}

function onGoHome() {
  hostNavigate("/home");
}

function onFootView(raw: unknown) {
  const item = raw as DisplayFootPartItem;
  // 动态字符串事件在模板监听器类型上是 (...args: unknown[]) => any，函数体内再断言/收窄
  g.setData({ viewName: item.rawValue === "wall" ? "table" : "wall" });
}

async function onLogout() {
  // Sky 转发的也是内嵌 Session 的 logout 意图：真正登出由宿主执行
  await session.signOut();
}
```

对应模板（`xml` 片段，放入宿主 `<template>`）：

```xml
<div class="hub-shell" style="display: grid; grid-template-rows: 40px 1fr auto; grid-template-columns: 200px 1fr; height: 100vh">
  <header style="grid-column: 1 / 3">
    <WnHubSky class-name="shell-sky" @gohome="onGoHome" @logout="onLogout" />
  </header>
  <aside>
    <WnHubSideNav class-name="cover-parent" @fire="onNavItem" />
  </aside>
  <main class="arena">
    <section>arena 业务工作区</section>
  </main>
  <footer style="grid-column: 1 / 3">
    <WnHubFoot @show:hub:view="onFootView" />
  </footer>
</div>
```

真实参考宿主 `wn-hub` 的等价接法是用 `TiLayoutGrid` 的四个块名 `sky/chute/arena/foot` 配合 `<RouterView name="sky">` 等命名视图（`wn-hub/src/app/WnHubApp.vue` 与 `wn-hub/src/router/wn-hub-router.ts`），路由跳转、侧边栏 `reload` 与 `session.signOut()` 同样都写在宿主层。

样式入口提醒：Hub 组件自身的 SFC `<style>` 由构建抽进包内 `dist/style.css`（当前 `package.json` 的 `exports` 只声明了包根 `.`，样式子路径导出与快速接入约定归 W-PKG 包入口整改，以 [快速上手](../00.start-here/01-getting-started.md) 最新说明为准）；它们内部使用的 `TiIcon`、`TiSidebar` 等 TiJS 组件样式在 TiJS 包的 `dist/style.css`（TiJS `exports` 已含 `./style.css` 入口 `@site0/tijs/style.css`）。只写两行 `@use "@site0/tijs/sass/_all.scss" as *;` 与 `@use "@site0/tijs/sass/app.scss";` **不包含组件 CSS 规则**（参考宿主 `wn-hub` 的 `wn-hub/src/style.scss` 现状就是只有这两行，未 import `style.css`）。样式与安装的完整教程归 [快速上手](../00.start-here/01-getting-started.md)，TiJS 侧说明见纯文本路径 `tijs/doc/reference/00.start-here/01-getting-started.md`。

阅读顺序建议：先看 [WnHubSky](view/hub/wn-hub-sky.md) 理解顶部与内嵌会话，再看 [WnHubSideNav](view/hub/wn-hub-side-nav.md) 接导航与路由，然后看 [WnHubFoot](view/hub/wn-hub-foot.md) 配状态栏，最后按需查 [WnHubSession](view/hub/wn-hub-session.md)（登出/改密/切号）与 [WnHubAvatar](view/hub/wn-hub-avatar.md)（管理员快捷切号头像）。

## action · 动作与路径

- [WnObjCrumb](action/wn-obj-crumb.md)（`TILE`）：把 `WnObj` 列表渲染为对象面包屑，点击发出原始对象 `change` 事件（分组 `action`，race 为 `TILE`）。

## edit · 编辑与配置

- [WnSetupTheme](edit/wn-setup-theme.md)（`EDIT`）：主题设置编辑器。
- [WnSliderEditor](edit/wn-slider-editor.md)（`TILE`）：幻灯片编辑器。

## input · 对象输入与上传

- [WnObjMultiUploadTiles](input/wn-obj-multi-upload-tiles.md)（`VIEW`）：多文件上传贴片组。
- [WnObjTitle](input/wn-obj-title.md)（`VIEW`）：对象图标、标题与快捷重命名。
- [WnObjUploadBar](input/wn-obj-upload-bar.md)（`INPUT`）：单对象上传条。
- [WnObjUploadTile](input/wn-obj-upload-tile.md)（`INPUT`）：单对象上传贴片。

## shelf · 容器

- [WnLazyProxy](shelf/wn-lazzy-proxy.md)（`SHELF`）：按条件延迟加载内容的代理容器；规范名 `WnLazyProxy`，兼容旧拼写 `WnLazzyProxy`。

## tile · 小片

- [WnObjThumb](tile/wn-obj-thumb.md)（`TILE`）：对象缩略图、标题与标记卡片。

## view · 冲突与 Hub

- [WnConflictView](view/conflict/wn-conflict-view.md)：展示本地值、远端值及双方差异类型的冲突视图。
- [WnHubAvatar](view/hub/wn-hub-avatar.md)：用户身份图标与仅管理员可用的切换账号入口（无 `logout` 事件）。
- [WnHubFoot](view/hub/wn-hub-foot.md)：底部状态栏；默认显示当前对象信息、视图与选择计数，支持自定义条目与提示。
- [WnHubSession](view/hub/wn-hub-session.md)：会话徽章与操作菜单；退出只发 `logout` 意图，需宿主调用 `signOut()`。
- [WnHubSideNav](view/hub/wn-hub-side-nav.md)：共享侧边栏薄壳；不自取数据也不自行跳转，向上转发 `fire`。
- [WnHubSky](view/hub/wn-hub-sky.md)：顶部应用标识区（logo、标题、版本、路径文本），已内嵌一个固定参数的 `WnHubSession`。

## view · 对象

- [WnObjBrowser](view/obj/wn-obj-browser.md)：组合路径、对象列表与详情的浏览器。
- [WnObjBrowserSkyBar](view/obj/wn-obj-browser-sky-bar.md)：对象浏览器的顶部操作条。
- [WnObjGallery](view/obj/wn-obj-gallery.md)：对象列表的可切换展示形态。
- [WnObjList](view/obj/wn-obj-list.md)：Walnut 对象列表。
- [WnObjMeta](view/obj/wn-obj-meta.md)：对象元数据表单。
- [WnObjPreview](view/obj/wn-obj-preview.md)：按对象类型预览内容。
- [WnObjTable](view/obj/wn-obj-table.md)：Walnut 对象表格。
- [WnObjViewer](view/obj/wn-obj-viewer.md)：元数据、预览与内容编辑的组合视图。
- [WnObjWall](view/obj/wn-obj-wall.md)：对象墙贴布局。

## view · RDS 与其他

- [WnRdsBrowser](view/rds/wn-rds-browser.md)：RDS 数据浏览与编辑视图。
- [WnCmdRunner](view/misc/wn-cmd-runner.md)：Walnut 命令执行与输出视图。
- [WnSignin](view/misc/wn-signin.md)：登录表单；注册名为 `WnSignin`。
- [WnSignInOTP](view/misc/wn-sign-in-otp.md)：支持密码与 OTP 组合的登录表单（默认 `PASSWD_ONLY`），含人机验证与 OTP 冷却，提交只发 `submit`；注册名为 `WnSignInOTP`。

## 页面状态

搭建 Hub 外壳优先从上方「Hub 壳怎么选组件（组合场景导航）」进入；5 个 Hub 篇与新增的 [WnObjCrumb](action/wn-obj-crumb.md)、[WnSignInOTP](view/misc/wn-sign-in-otp.md) 篇已补齐最小使用契约但仍保持 `draft`。详细对象视图用法可从 `WnObjBrowser`、`WnObjViewer` 等已核对页面开始，其余登记页按各自 `status` 判断核对程度。

## 延伸阅读

- **源码入口**
  - `src/lib/index.ts` —— 默认组件注册入口。
  - `src/lib/action/index.ts`、`src/lib/edit/index.ts`、`src/lib/input/index.ts`、`src/lib/shelf/index.ts`、`src/lib/tile/index.ts`、`src/lib/view/index.ts` —— 六组默认 `TiComSet` 核对依据。
- **相关文档**
  - [组件注册模型](../10.concepts/02-component-registration.md) —— 注册名与目录分类规则。

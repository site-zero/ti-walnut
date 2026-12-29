---
title: WnSignInOTP 一次性密码登录表单
keywords: [WnSignInOTP, OTP登录, 一次性密码, otp, captcha, 登录表单, PASSWD_AND_OTP, submit]
status: draft
---

# WnSignInOTP 一次性密码登录表单

## 介绍

`WnSignInOTP` 是支持密码与一次性密码（OTP）组合的登录表单视图，内置用户名/密码/OTP 输入、获取 OTP 前的 TIANAI-CAPTCHA 人机验证弹窗与发送冷却倒计时。用户点提交时它只发出 `submit` 意图事件（载荷为 `SignInForm`），**不自行执行登录、不写票据、不跳转路由**；真正登录通常由宿主调用 `useSessionStore().signIn` 完成。

注册与发现元信息（已对照源码核对）：

- **源码目录**：`src/lib/view/misc/signin-with-otp/`，所属分组入口 `src/lib/view/index.ts` 默认 `TiComSet` 的 `WnSignInOTP` 键（`view/index.ts:61`），经 `src/lib/index.ts` 的 `tiPutComponents(_com_set_view)` 默认注册。
- **schema `comType` / `COM_TYPE`**：`"WnSignInOTP"`（`wn-sign-in-otp-index.ts:6,11`）。
- **全局 Vue 组件名**：`"WnSignInOTP"`（`install` 执行 `app.component(COM_TYPE, WnSignInOTP)`，`wn-sign-in-otp-index.ts:15-17`）。注意与同目录登录组件 `WnSignin`（全局名 `WnSignin`）拼写不同。
- **TiComRace**：`VIEW`（`wn-sign-in-otp-index.ts:10`），与目录分类 `view` 一致。
- **`Info` 元信息与 i18n**：`icon: "fas-address-book"`、`text: "i18n:wn-sign-in-otp-com-name"`（中文语言包值为「高级登录表单」）、`i18n` 自带 `en_us`/`en_uk`/`zh_cn`/`zh_hk` 语言包（含表单按钮与错误提示键）；未定义 `defaultProps`/`exampleProps`。组件、`WnSignInOTPInfo` 以及 `WnSignInOTPProps`/`WnSignInMode`/`WnSignInAuthWay`/`WnSignInOTPEmitter` 类型均从 `@site0/ti-walnut` 包根导出。

本篇已逐项核对最小契约、默认值（含一处 JSDoc 与运行时默认值不一致）、模式显示与事件/异步边界，但未做真实浏览器视觉与服务端 OTP 联调，保持 `status: draft`。

## 例子

### JSON 配置

`mode` 省略时运行时默认是 `PASSWD_ONLY`（不是注释里的 `PASSWD_AND_OTP`）。下面示例显式开启密码 + OTP 双重认证：

```json
{
  "mode": "PASSWD_AND_OTP",
  "otp": "mail-default",
  "otpCooldown": 60,
  "errCode": ""
}
```

### Vue 最小可运行例子

完整 SFC（挂载本身不发网络请求；只有用户点「获取 OTP」完成人机验证或点提交才会触发对应动作/事件）：

```xml
<script setup lang="ts">
  import { ref } from "vue";
  import { WnSignInOTP, useSessionStore } from "@site0/ti-walnut";
  import type { SignInForm, WnSignInMode } from "@site0/ti-walnut";

  const mode = ref<WnSignInMode>("PASSWD_AND_OTP");
  const lastPayload = ref<string>("");
  const session = useSessionStore();

  async function onSubmit(form: SignInForm) {
    lastPayload.value = JSON.stringify(form);
    // 表单只发意图：真实登录与会话票据写入由 session.signIn → Walnut.signInToDomain 完成
    await session.signIn(form, async () => {
      // 登录成功后的宿主初始化（例如 router.push 或重新拉取侧边栏）
    });
  }
</script>

<template>
  <div>
    <WnSignInOTP
      :mode="mode"
      otp="mail-default"
      :otp-cooldown="60"
      err-code=""
      @submit="onSubmit"
    >
      <template #header><h3>统一身份认证</h3></template>
      <template #footer><p class="login-tip">如需帮助请联系管理员</p></template>
    </WnSignInOTP>
    <p>上次提交：{{ lastPayload }}</p>
  </div>
</template>
```

注意 `WnSignInOTP` 使用的是组件自带 i18n 键（如 `wn-sign-in-otp-*`）与基础登录键（`wn-signin-*`）；宿主需按 [快速上手](../../../00.start-here/01-getting-started.md) 安装语言包与 `installTiComponents(app)`（或确保 `WnSignInOTPInfo.i18n` 已进入 TiJS i18n 注册），避免按钮文案只显示原始 key。

## 控件参数

### 数据

- **`mode`（`"PASSWD_AND_OTP" | "PASSWD_OR_OTP" | "OTP_ONLY" | "PASSWD_ONLY"`，可选）**：登录框模式。
  - **运行时默认值是 `"PASSWD_ONLY"`**（`WnSignInOTP.vue:12-15` 的 `withDefaults`）。`wn-sign-in-otp-types.ts:46` JSDoc 写的 `@default "PASSWD_AND_OTP"` 与运行时不一致，以 `withDefaults` 为准；`use-wn-sign-in-otp-api.ts:51` 另有 `props.mode || "PASSWD_AND_OTP"` 兜底，但正常省略时已被 `withDefaults` 填成 `PASSWD_ONLY`（只有显式传空串等 falsy 值才会落到该兜底）。
  - 各模式显示矩阵（用户名 `<dl>` 与提交按钮在所有模式下恒显示；`use-wn-sign-in-otp-api.ts:52-66`、`WnSignInOTP.vue:73-133`）：
    - `PASSWD_ONLY`：显示密码框，隐藏 OTP 框与方式切换器，校验与提交载荷只含密码逻辑（见「事件」）。
    - `PASSWD_AND_OTP`：同时显示密码框和 OTP 输入框 + 获取 OTP 按钮，不显示方式切换器。
    - `OTP_ONLY`：隐藏密码框，显示 OTP 输入框 + 获取 OTP 按钮（仍需用户名非空才能通过提交校验与解锁获取 OTP 按钮）。
    - `PASSWD_OR_OTP`：显示 `TiSwitcher` 认证方式切换器（选项 `password`/`otp`，内部 `_auth_way` 初始为 `"password"`，`use-wn-sign-in-otp-api.ts:38,70-84`）。选 `password` 只显示密码框，选 `otp` 只显示 OTP 框；切换方式只改内部 `_auth_way`，不清空已输入值，也不向外发事件。
  - `watch(() => props.mode, ...)` 只在新值变为 `PASSWD_ONLY` 时关闭已打开的人机验证码弹窗（`WnSignInOTP.vue:43-50`）。
- **`username`（`string`，可选，默认 `undefined`）**：用户名输入框初始值。仅在 setup 创建 `reactive` 时赋给 `_info.username`（`use-wn-sign-in-otp-api.ts:31-36`），**没有 watch 同步后续 `props.username` 变化**——挂载后再改该 Prop 不会覆盖用户已输入或已编辑的值。输入框 `v-model.trim` 会去除用户输入的首尾空白。
- **`password`（`string`，可选，默认 `undefined`）**：密码初始值，同样只在 setup 初始化一次、**后续 Prop 变化不同步到输入框**。密码输入框用 `v-model`（不加 `.trim`，保留前后空白），判空用 `!_info.password`。
- **`otp`（`string`，可选，默认 `undefined`）**：这是服务端 OTP 配置的 **`otpConfigName`**，**不是用户输入的一次性验证码**（`wn-sign-in-otp-types.ts:50-54`）。组件对它注册了 `watch`，后续变化会同步到 `_info.otp`（`WnSignInOTP.vue:36-41`）；非空时作为 `otp` 字段放进发送 OTP 请求表单，并在显示 OTP 框时的 `submit` 载荷里作为 `payload.otp` 回传。用户实际键入的验证码绑定在内部 `_info.otp_val`（模板 `name="otp"` 的 input），通过 `payload.otp_val` 发出。省略 `otp` 时服务端自行决定 OTP 配置。
- **`captcha`（`string`，可选，默认 `undefined`）**：人机验证码 `captchaName`，不传时服务端自行决定。点击获取 OTP 初始化 TAC 时作为查询参数与请求链 `validCaptcha` 参数传入（`use-wn-sign-in-otp-captcha.ts:179-187,210-219`），发送 OTP 时非空才写入 `form.captcha`（`use-wn-sign-in-otp-api.ts:175-177`）。
- **`domain`（`string`，可选，默认 `undefined`）**：域登录域名。`buildWnSignInOTPApiPath(name, domain)` 取 `domain?.trim()`，非空拼成 `/a/<name>/<encodeURIComponent(域名)>`，省略或纯空白时拼 `/a/<name>`（`use-wn-sign-in-otp-captcha.ts:131-137`）。影响 OTP 发送与 captcha 拉取/校验地址；`PASSWD_ONLY` 模式下仅「获取 OTP」不可见所以不触发这些地址（登录请求地址由 `session.signIn`/`Walnut.signInToDomain` 自己决定，本组件不传 `domain` 给 `submit` 事件或自动登录请求）。
- **`errCode`（`string`，可选，默认 `undefined`）**：truthy 时表单底部渲染 `<div class="as-error">{{ I18n.get(props.errCode) }}</div>`（`WnSignInOTP.vue:137-139`）——参数被当作 **i18n key** 传给 `I18n.get`，调用方应传错误码/语言键（如会话 store 的 `errCode`），不要期望把任意英文句子原样直出而不经 i18n 查找。

### 行为

- **异步验证码与发码链路**（`use-wn-sign-in-otp-captcha.ts`、`use-wn-sign-in-otp-api.ts:120-125,163-196`）：
  1. 获取 OTP 按钮 `:disabled` 由 `IsOtpButtonDisabled` 决定：用户名为空或纯空白、`PASSWD_AND_OTP` 下密码为空、正在发送（`IsSending`）、验证码弹窗已打开（`IsCaptchaVisible`）或冷却进行中任一成立即禁用；按钮 disabled 时点击函数也直接 return。
  2. 点击后 `openCaptcha()` 先把遮罩置为可见并 `await nextTick()`，再动态 `import("#assets/tac/js/tac.min.js")` 与对应 css 加载 TAC SDK（挂载全局 `window.TAC`；模块级 `_tac_loading` 缓存加载 Promise，加载失败会清缓存允许重试）。构建时 Vite 会把该动态导入打成包内独立 chunk（实测 `dist/` 下生成 `tac.min-*.js` 块；`scripts/check-pack.mjs` 另断言产物不含未解析的 `#assets/` 或 `src/assets/` 字面路径），消费方直接按包入口构建即可。
  3. 创建 TAC 实例并 `init()`：请求地址用 `Walnut.getUrl` 拼接 `captcha/get`（带 `captcha`、`account` 查询参数）和 `captcha/verify`，注入请求链把 Walnut 响应适配为 TAC 格式并把 `domain`（trim 后或 `null`）、`account`、`captcha` 写进 `validCaptcha` 请求。若用户在 SDK 异步加载期间已关闭弹窗或组件已卸载，加载完成后会直接 return 不再创建实例。
  4. 验证成功回调从 `data.ticket || data.id || ticket || id` 取 ticket，先 `closeCaptcha()` 销毁弹窗；无 ticket 时 `Alert` danger 提示且不发码，有 ticket 才调用 `_send_otp(ticket)`。
  5. `_send_otp` 调 `Walnut.postFormToGetAjax(url, { account, ticket, ...(otp ? {otp} : {}), ...(captcha ? {captcha} : {}) })`（精确形式为依次条件赋值 `form.otp`/`form.captcha`）。仅当返回 `result?.ok` 为真时启动冷却；返回非 ok 或 Promise reject 都 `Alert("i18n:wn-sign-in-otp-e-send", { type: "danger" })`，`finally` 复位 `IsSending`。这些 async 错误均在 hook 内部捕获处理，**不会形成对外未处理 rejection**，也**不发 `otp-sent`/`fail` 事件**给模板。
  - 请求与返回结构基础机制不在此重复，见 [Walnut 服务单例](../../../20.core/10-walnut-server.md)；TiJS 组件注册通用机制见纯文本跨库路径 `tijs/doc/reference/10.concepts/01-component-model.md`。
- **提交校验与本地状态**：表单 `<form @submit.prevent="api.onClickSubmit">` 阻止浏览器默认提交；校验失败仅 `Alert`（type `warn`）提示并 return（各错误键见源码 `wn-sign-in-otp-e-unm-empty` 等），不发 `submit`、不发请求。校验规则见「事件」。
- **定时器与 SDK 清理（卸载安全）**：
  - 冷却用 `window.setInterval`（1000ms 一跳，每秒减 1 到 0 自清）；组件卸载 `onBeforeUnmount` 调 `resetCooldown()` 清 interval 并复位冷却和 `IsSending`（`use-wn-sign-in-otp-cooldown.ts:64-68,73-75`（`resetCooldown` 与 `onBeforeUnmount`））。冷却秒数取 `Math.max(0, Math.floor(props.otpCooldown ?? 60))`（`use-wn-sign-in-otp-cooldown.ts:37-41`）。
  - 验证码弹窗 `closeCaptcha()` 调实例 `destroyWindow()`、置空 `_tac` 并隐藏遮罩；`onBeforeUnmount` 自动调用（`use-wn-sign-in-otp-captcha.ts:172-176,241-243`），不会把 TAC 浮窗残留在卸载后的页面上。
  - 已发出的 OTP HTTP POST 没有 `AbortController` 取消逻辑：若卸载时请求仍在途，`finally`/`startCooldown` 只会改已卸载组件的内部 ref（不触发远端额外副作用之外的 UI 挂载），远端发码动作本身不会因前端卸载而撤回。

### 外观

- **`style`（`Vars`，可选，默认 `undefined`）**：`WnSignInOTPProps` 只有这一个外观字段，经 `CssUtils.toStyle(props.style)` 计算为 `TopStyle` 绑定到根节点 `<div class="wn-signup-panel as-signin wn-sign-in-otp" :style="TopStyle">`（`WnSignInOTP.vue:19,54`）。
- **不继承 `CommonProps`**：不要传 `className` 期待根类名变化——`className` 未声明为 Prop，只会作为普通属性 fallthrough 到根 `<div>`（属性名 `classname`/`className` 由浏览器处理），不会变成 CSS 类。需要额外类名或 `id` 请直接写普通 `class` / `id`，按默认 `inheritAttrs` 合并到单根 `<div>`。TiJS 共享 Props 通用说明见纯文本跨库路径 `tijs/doc/reference/10.concepts/02-common-props.md`。
- **样式作用域**：组件 `<style lang="scss" scoped>` 引入内部 `wn-sign-in-otp.scss`（`WnSignInOTP.vue:153-155`），类名如 `.part-auth-way`、`.part-otp-input`、`.part-captcha-mask` 用于内部布局与弹窗遮罩。消费工程仍需显式引入 `@site0/ti-walnut/style.css`（见 [快速上手](../../../00.start-here/01-getting-started.md)），组件不会自动注入 CSS。

### 回调

没有函数类型回调 Props（登录、发码成功通知均不通过 `onSubmit`/`onSuccess` Prop 传入）；动作通过 `submit` 事件或 slot 交给宿主。

### 嵌套

只提供两个具名插槽（`WnSignInOTP.vue:55,141`），**没有默认插槽 `<slot>` 出口**——传未指定名字的默认插槽内容不会被渲染：

- **`header`**：渲染在根节点最上方、`<form>` 之前。
- **`footer`**：渲染在 `</form>` 之后、人机验证码遮罩 `<div class="part-captcha-mask">` 之前（验证码遮罩默认隐藏，显示时按 CSS 定位覆盖）。

### 事件

- **`submit`（payload：`SignInForm`，类型 `{ username?: string; password?: string; otp?: string; otp_val?: string }`）**：通过非空校验后同步发出 **1 次**（`use-wn-sign-in-otp-api.ts:102-117`）：
  - 校验规则（`use-wn-sign-in-otp-api.ts:130-151`）：
    - `PASSWD_ONLY`：要求 `_info.username` 与 `_info.password` 均为 truthy，否则 `Alert("i18n:wn-signin-e-unm-pwd-empty", { type: "warn" })` 并拦截。
    - 其余模式：要求 `_info.username` 非空；若当前 `ShowPassword`（`PASSWD_AND_OTP`，或 `PASSWD_OR_OTP` 切到密码方式）要求 `_info.password` 非空；若当前 `ShowOtp`（`PASSWD_AND_OTP` 或 `OTP_ONLY`，或 `PASSWD_OR_OTP` 切到 OTP 方式）要求 `_info.otp_val?.trim()` 非空。任一不满足即 `Alert` 对应 warn 并 return。
  - 载荷组装：`payload` 初始为 `{ username: _info.username }`；当前 `ShowPassword` 时附 `payload.password = _info.password`；当前 `ShowOtp` 时附 `payload.otp = props.otp`（即使 `props.otp` 为 `undefined`，`otp` 键也会被赋值为 `undefined`）与 `payload.otp_val = _info.otp_val?.trim()`。`PASSWD_ONLY` 下载荷只有 `username` 和 `password` 两个键。
  - 事件不包含 `domain`、`captcha` 或内部方式字段；组件不做 `emit` 转发链之外的二次发出，不发 `change`、`update:*`、`input` 或 `close`，不支持 `v-model`。

## 总结

`WnSignInOTP` 把「收集凭据 + 人机验证 + 发 OTP + 冷却倒计时」封装在视图内，把「提交登录」通过 `submit`（`SignInForm`）留给宿主。接入时牢记四点：默认 `mode` 运行时是 `PASSWD_ONLY`；`otp` 是配置名而用户验证码走 `otp_val`；用户名/密码初始值仅取一次、改 Prop 不回写输入框；组件自身不登录也不发 `login` 结果事件，会话与票据流转配合 `useSessionStore`（见 [会话与认证](../../../50.stores/session-auth.md) 与 [服务与会话](../../../10.concepts/03-server-session.md)）。

## 延伸阅读

- **源码入口**
  - `src/lib/view/index.ts` —— `view` 分组默认 `TiComSet`（`WnSignin`、`WnSignInOTP`、`WnCmdRunner` 等）。
  - `src/lib/view/misc/signin-with-otp/wn-sign-in-otp-index.ts` —— `COM_TYPE`、`VIEW` race、`icon`/`text`/`i18n` 与 `install`。
  - `src/lib/view/misc/signin-with-otp/wn-sign-in-otp-types.ts` —— Props、`WnSignInMode` 与 `submit` 载荷类型。
  - `src/lib/view/misc/signin-with-otp/WnSignInOTP.vue` —— `withDefaults` 默认值、`otp`/`mode` watch、插槽与表单模板接线。
  - `src/lib/view/misc/signin-with-otp/use-wn-sign-in-otp-api.ts` —— 显示矩阵、提交校验/载荷、OTP 发送与 Alert 分支。
  - `src/lib/view/misc/signin-with-otp/support/use-wn-sign-in-otp-captcha.ts` —— TAC SDK 动态加载、API 路径、响应适配与销毁清理。
  - `src/lib/view/misc/signin-with-otp/support/use-wn-sign-in-otp-cooldown.ts` —— 冷却倒计时与定时器卸载清理。
  - `src/_types/wn-server-config.ts` —— `SignInForm` 字段定义。
- **相关文档**
  - [WnSignin](wn-signin.md) —— 纯账号密码登录表单（无 OTP 与人机验证）。
  - [会话与认证](../../../50.stores/session-auth.md) —— `session.signIn` 的成功/失败状态与票据保存。
  - [服务与会话](../../../10.concepts/03-server-session.md) —— 登录流程、`SignInForm` 到服务端的调用链与 401 清理。
  - [组件总目录](../../README.md) —— 返回默认注册组件全量清单。

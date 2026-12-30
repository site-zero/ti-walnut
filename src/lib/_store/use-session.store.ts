import {
  getGlobalStatus,
  SignInForm,
  toWnRoles,
  toWnUserRace,
  WnRole,
  WnUserRace,
} from "@site0/ti-walnut";
import { Alert, Gender, toGender, Vars } from "@site0/tijs";
import _get from "lodash/get";
import { computed, reactive, ref } from "vue";
import { Walnut } from "../../core";
import { normalizeFullPath as _normalize_full_path } from "../../core/wn-util";

/*
Read data from response:
{
  "ok": true,
  "data": {
    "id": "65hv47vrliha7qs0g8947j9mee",
    "ticket": "sa68cb0t2giofp6pgs54q14dj8",
    "parentTicket": "pd902mprqehbupepbl35r8gugg",
    "childTicket": null,
    "uid": "3vuek5r1vug1hrg3ui70uaiknp",
    "unm": "demo",
    "me": {
      "id": "3vuek5r1vug1hrg3ui70uaiknp",
      "loginName": "demo",
      "mainGroup": "walnut",
      "role": "user,robot,shenhe",
      "jobs": ["CH_NNLC"],
      "depts": ["HC", "CH", "CH_W", "CH_NN"],
      "nickname": "Demo User",
      "login": 1707324470690,
      "saltedPasswd": true,
      "roleInDomain": "GUEST"
    },
    "grp": "walnut",
    "by_tp": "auth_by_domain",
    "by_val": "u96lqi8032j44ra7tgpq9tero5:passwd",
    "expi": 1707410870978,
    "du": 86399985,
    "pwd": "~",
    "envs": {
      "SALTEDPASSWD": true,
      "ROLEINDOMAIN": "GUEST",
      "PWD": "/home/walnut/",
      "QUIT": "/a/login/",
      "ROLE": "user,robot,shenhe",
      "DEPT": "chispo,CH,CH_W,CH_NN",
      "JOBS": "CH_NNLC",
      "HOME": "/home/walnut/",
      "THEME": "light",
      "PATH": "/bin:/sbin:~/bin",
      "OPEN": "wn.manager",
      "APP_PATH": "/rs/ti/app:/app",
      "VIEW_PATH": "/mnt/project/chispo/view/:/rs/ti/view/",
      "SIDEBAR_PATH": "~/.ti/sidebar-crystal.json",
      "ENABLE_CONSOLE": "yes",
      "WWW_SITE_ID": "u96lqi8032j44ra7tgpq9tero5"
    }
  }
}
*/
export type UserSession = {
  ticket: string | undefined;
  parentTicket: string | undefined;
  childTicket: string | undefined;
  me: UserInfo | undefined;
  env: Vars;
  loginName: string | undefined;
  userId: string | undefined;
  mainGroup: string | undefined;
  mainRole: string | undefined;
  loginAt: Date | undefined;
  expireAt: Date | undefined;
  homePath: string | undefined;
  theme: string | undefined;
  lang: string | undefined;
  timezone?: string;
  errCode: string | undefined;
};

export type UserSessionApi = ReturnType<typeof useSessionStore>;

export type UserInfo = {
  loginName?: string;
  userRace?: WnUserRace;
  roles: Record<string, WnRole>;
  mainGroup?: string;
  mainRole: WnRole;
  nickname?: string;
  gender?: Gender;
  sysAccount?: boolean;
  avatar?: string;
  meta?: Vars;
};

const SE = reactive({
  ticket: undefined,
  me: undefined,
  env: ref({}),
  loginAt: undefined,
  expireAt: undefined,
  homePath: undefined,
  loginName: undefined,
  userId: undefined,
  mainGroup: undefined,
  mainRole: undefined,
  theme: undefined,
  lang: undefined,
  errCode: undefined,
  timezone: "GMT+8",
}) as UserSession;

function _translate_session_result(data: any) {
  let env = data.envs || {};
  let me = data.me || {};
  let roles = toWnRoles(me.roles);
  let mainGroup = data.mainGroup || me.grp;
  let mainRole = roles[mainGroup] || "BLOCK";
  SE.ticket = data.ticket;
  SE.me = {
    loginName: data.unm || me.name || me.loginName || me.nm,
    userRace: toWnUserRace(me.userRace),
    roles,
    mainGroup,
    mainRole,
    gender: toGender(me.sex),
    nickname: me.nickname,
    sysAccount: me.userRace === "SYS",
    meta: me.meta || {},
  };
  SE.env = env;
  SE.mainGroup = data.grp || me.groupName || me.mainGroup || me.grp;
  SE.mainRole = data.mainRole;
  SE.userId = data.userId;
  SE.loginName = SE.me.loginName;
  SE.loginAt = new Date(data.me.login || 0);
  SE.expireAt = new Date(data.expi || 0);
  SE.homePath = env["HOME"];
  SE.theme = env["THEME"];
  SE.lang = env["LANG"];
  SE.timezone = env["TIMEZONE"] || _get(me.meta, "TIMEZONE");
}

export type SessionStore = ReturnType<typeof useSessionStore>;

/**
 * 创建并返回会话管理的 store。
 * 提供登录、登出、重置会话、获取对象路径和重新加载会话等功能。
 */
export function useSessionStore() {
  function normalizeFullPath(ph: string, applyEnv = true): string {
    return _normalize_full_path(ph, SE.env, applyEnv);
  }

  function isSamePath(path1: string, path2: string): boolean {
    let p1 = normalizeFullPath(path1);
    let p2 = normalizeFullPath(path2);
    p1 = p1.replace(/\/+$/, "");
    p2 = p2.replace(/\/+$/, "");
    return p1 === p2;
  }

  /**
   * 执行用户登录操作。
   *
   * **功能**：
   * - 使用提供的登录表单数据（用户名和密码）向 Walnut 服务器发起登录请求。
   * - 登录成功时，更新本地会话状态并执行回调函数（若提供）；失败时记录错误码。
   *
   * **参数**：
   * - `info: SignInForm` - 登录表单数据，包含 `username`（用户名）和 `password`（密码）。
   * - `afterOk?: () => Promise<void>` - 登录成功后执行的回调函数（可选），支持异步操作。
   *
   * **返回值**：
   * - 无显式返回值（异步函数，通过会话状态 `SE` 反映结果）。
   *
   * **设计动机**：
   * - 提供统一的登录入口，封装与 Walnut 服务器的交互逻辑，简化调用。
   * - 支持异步处理并通过 `getGlobalStatus()`（不触发 autoReset）显示处理状态，提升用户体验。
   * - 允许开发者在登录后执行自定义操作，例如跳转页面或加载数据。
   */
  async function signIn(info: SignInForm, afterOk: () => Promise<void>) {
    const _gl_sta = getGlobalStatus();
    try {
      _gl_sta.setProcessing("正在执行登录");
      let re = await Walnut.signInToDomain(info);
      // Sign-in successfully
      if (re.ok) {
        _translate_session_result(re.data);
        SE.errCode = undefined;
        if (afterOk) {
          await afterOk();
        }
      }
      // Sign-in Failed
      else {
        SE.errCode = re.errCode;
      }
      // console.log('signIn', re);
    } finally {
      _gl_sta.setProcessing(false);
    }
  }

  /**
   * 重置会话状态到未登录状态（同步执行，返回 void）。
   *
   * **功能**：
   * - 清空全部会话身份字段（ticket/parentTicket/childTicket/me/env/loginAt/expireAt/
   *   homePath/theme/lang/loginName/userId/mainGroup/mainRole/errCode/timezone）并移除
   *   `<body>` 的 `session-ticket` 属性。
   * - 默认同时调用 `Walnut.saveTicketToLocal(undefined)` 清除服务层内存 `_ticket` 与
   *   `TiStore.local` 的 `"Walnut-Ticket"`（不影响其他本地存储键）。
   *
   * **参数**：
   * - `options?: { keepCoreTicket?: boolean }`：传 `{ keepCoreTicket: true }` 时只重置
   *   响应式 `SE` 与 body 属性，保留 core `_ticket` 与 local 持久票据。
   */
  function resetSession(options?: { keepCoreTicket?: boolean }): void {
    SE.ticket = undefined;
    SE.parentTicket = undefined;
    SE.childTicket = undefined;
    SE.me = undefined;
    SE.env = {};
    SE.loginAt = undefined;
    SE.expireAt = undefined;
    SE.homePath = undefined;
    SE.theme = undefined;
    SE.lang = undefined;
    SE.loginName = undefined;
    SE.userId = undefined;
    SE.mainGroup = undefined;
    SE.mainRole = undefined;
    SE.errCode = undefined;
    SE.timezone = "GMT+8";
    if (typeof document !== "undefined") {
      document.body?.removeAttribute("session-ticket");
    }
    if (options?.keepCoreTicket !== true) {
      try {
        Walnut.saveTicketToLocal(undefined);
      } catch (e) {
        console.warn("resetSession clear core ticket fail:", e);
      }
    }
  }

  /**
   * 执行用户登出操作。
   *
   * **功能**：
   * - 向 Walnut 服务器发送登出请求。
   * - 登出成功时，若存在父会话则恢复到父会话状态，否则重置会话。
   *
   * **参数**：
   * - 无。
   *
   * **返回值**：
   * - 无显式返回值（异步函数，通过会话状态 `SE` 反映结果）。
   *
   * **设计动机**：
   * - 支持 Walnut 的嵌套会话特性，允许从模拟用户会话退回到父会话（如管理员会话）。
   * - 在无父会话时清空状态，确保登出后应用程序恢复到未登录状态。
   */
  async function signOut() {
    let re = await Walnut.signOut();
    if (re.ok) {
      if (re.data && re.data.parent) {
        _translate_session_result(re.data.parent);
        SE.errCode = undefined;
      }
      // Cancel Session
      else {
        resetSession();
      }
    }
  }

  async function switchSession(
    newTicket: string,
    exit: boolean,
    oldTicket?: string
  ) {
    let query = {} as Vars;
    query.seid = newTicket;
    if (exit) {
      query.exit = true;
    }
    if (oldTicket) {
      query.old_seid = oldTicket;
    }
    let re = await Walnut.fetchAjax("/u/ajax/chse", { query });
    if (re.ok) {
      _translate_session_result(re.data);
      Walnut.saveTicketToLocal(SE.ticket, SE.me?.meta?.TIMEZONE);
    }
    // 处理错误
    else {
      await Alert(`Fail to switchSession: ${JSON.stringify(re)}`, {
        type: "warn",
      });
    }
  }

  /**
   * 重新加载当前会话信息。
   *
   * **功能**：
   * - 从 Walnut 服务器获取最新会话数据并更新本地状态。
   * - 获取失败时重置会话状态。
   *
   * **参数**：
   * - `afterOk?: () => Promise<void>` - 加载成功后执行的回调函数（可选），支持异步操作。
   *
   * **返回值**：
   * - 无显式返回值（异步函数，通过会话状态 `SE` 反映结果）。
   *
   * **设计动机**：
   * - 保持本地会话与服务器同步，适用于会话可能变更的场景（如过期或修改）。
   * - 在失败时重置状态以便使用者可以有契机提示用户登录，增强安全性和一致性。
   */
  async function reload(afterOk: () => Promise<void>) {
    const status = getGlobalStatus();
    try {
      status.setData({ appLoading: true });
      let re = await Walnut.fetchMySession();
      if (re.ok) {
        _translate_session_result(re.data);
        SE.errCode = undefined;
        if (afterOk) {
          await afterOk();
        }
      }
      // Outpu error
      else {
        resetSession();
      }
    } finally {
      status.setData({ appLoading: false });
    }
  }

  return {
    data: SE,
    // ........................ Getters
    hasTicket: computed(() => (SE.ticket ? true : false)),
    // ........................ Actions
    normalizeFullPath,
    isSamePath,
    signIn,
    signOut,
    resetSession,
    switchSession,
    reload,
  };
}

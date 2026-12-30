import {
  AjaxResult,
  DomainConfig,
  getGlobalStatus,
  isAjaxResult,
  isWnObj,
  ServerConfig,
  SignInForm,
  UserSidebar,
  useUploadName,
  WnApplication,
  WnAssociation,
  WnExecOptions,
  WnFetchObjOptions,
  WnLoadOptions,
  WnObj,
  WnSignInMode,
} from "@site0/ti-walnut";
import {
  Alert,
  ENV_KEYS,
  getEnv,
  I18n,
  installTiCoreI18n,
  openAppModal,
  OpenUrlOptions,
  setEnv,
  SideBarItem,
  Str,
  TiStore,
  updateInstalledComponentsLangs,
  useObjColumns,
  useObjFields,
  Util,
  Vars,
} from "@site0/tijs";
import JSON5 from "json5";
import _concat from "lodash/concat";
import _defaults from "lodash/defaults";
import _forEach from "lodash/forEach";
import _forOwn from "lodash/forOwn";
import _get from "lodash/get";
import _isBoolean from "lodash/isBoolean";
import _isEmpty from "lodash/isEmpty";
import _isNil from "lodash/isNil";
import _isUndefined from "lodash/isUndefined";
import _omit from "lodash/omit";
import _trim from "lodash/trim";
import _uniq from "lodash/uniq";
import { installWalnutI18n } from "../i18n";
import { getTimezoneOffset } from "./support";
import { installWalnutDicts } from "./wn-dict";
import { wnRunCommand } from "./wn-run-command";

const TICKET_KEY = "Walnut-Ticket";
const debug = false;

/**
 * 定义加载模式类型，用于指定加载 i18n 资源的模式。
 * - "public": 加载公共内容，通常对应以 `load://` 开头的静态路径。
 * - "protected": 加载受保护内容，通常对应需要用户登录才能访问的 Walnut 动态路径。
 */
type LoadMode = "public" | "protected";

export type WnLoginSetup = {
  system: WnSignInMode;
  domain: WnSignInMode;
};

export function setTicketToLocalStore(ticket?: string | null) {
  if (ticket) {
    TiStore.local.set(TICKET_KEY, ticket);
  }
}

export type GetUrlForObjContentOptions = {
  download?: "auto" | "force" | "raw";
  downName?: string;
  withTicket?: boolean;
};

export class WalnutServer {
  //private _gl_sta: GlobalStatusApi;

  /**
   * 记录远端服务器属性
   */
  private _conf: ServerConfig;

  /**
   * 会话票据
   */
  private _ticket?: string;

  /**
   * 系统登录模式（懒加载）
   */
  private _loginSetup?: WnLoginSetup;

  /**
   * 全局缓存
   */
  private _cache: Map<string, any>;

  private _dynamic_ui_loading: boolean;
  private _dynamic_ui_ready: boolean;

  // 缓冲的应用列表
  private _applications: Map<string, WnApplication>;
  private _associations: WnAssociation[];

  constructor() {
    //this._gl_sta = useGlobalStatus();
    this._conf = {
      protocal: "http",
      host: "localhost",
      port: 8080,
      site: undefined,
      sidebar: "cat ~/.domain/sidebar.json",
    };
    // 如果 body 里指定了，那么就获取 session 会话
    this._ticket =
      document.body.getAttribute("session-ticket") ||
      TiStore.local.getString(TICKET_KEY, undefined);
    this._cache = new Map<string, any>();
    this._dynamic_ui_loading = false;
    this._dynamic_ui_ready = false;
    this._applications = new Map<string, WnApplication>();
    this._associations = [];
  }

  loadSettingFromDocument(doc: Document, appVersion: string, appTitle: string) {
    // 一切从 body 属性读取
    const $body = doc.body;
    // 读取服务器配置
    const configName =
      $body.getAttribute("server-config") || "server.config.json";
    const serverBase = $body.getAttribute("server-base") || "/";

    // 如果从 app 加载，则会增加一个 appPath 属性，
    // 这样 exit 命令时，会退到一个指定路径
    const appName = $body.getAttribute("app-name");
    const quitPath = $body.getAttribute("quit-path");
    const domain = $body.getAttribute("domain");
    const loginSite = $body.getAttribute("login-site");

    // 确保 appBase 是以 ‘/' 结尾的，因为根据 hubPath
    // 读取真实的打开路径 appPath 的时候，需要的是一个相对路径
    let appBase = $body.getAttribute("app-base");
    if (appBase && !appBase.endsWith("/")) {
      appBase += "/";
    }

    // 更新本地存储的会话票据
    const ticket = $body.getAttribute("session-ticket");
    setTicketToLocalStore(ticket);

    // 初始化全局状态
    const _gl_sta = getGlobalStatus();
    _gl_sta.setData({
      appVersion: appVersion ?? "0.0.0",
      appTitle: appTitle ?? "Walnut",
      appName: appName || undefined,
      appBase: appBase || "/",
      quitPath: quitPath || undefined,
      serverBase: serverBase,
      configName: configName,
      domain: domain || undefined,
      loginSite: loginSite || undefined,
    });
  }

  async prepare() {
    const _gl_sta = getGlobalStatus();
    let { serverBase, configName, domain, loginSite } = _gl_sta.Data.value;

    // 准备服务配置文件路径
    let configPath = [serverBase, configName].join("/");
    if (configPath.startsWith("//")) {
      configPath = configPath.substring(1).trim();
    }

    // 读取配置文件
    let resp = await fetch(configPath);
    let config = (await resp.json()) as ServerConfig;

    // 设置默认值
    _defaults(config, {
      lang: "zh-cn",
    });

    // // 确保 config 里面有正确的 domain
    // config.domain = domain || undefined;
    // config.site = loginSite || undefined;

    // 根据配置文件，设置全局状态管理
    if (config.logo) {
      _gl_sta.setData({
        appLogo: config.logo,
      });
    }
    if (config.mainLogo) {
      _gl_sta.setData({
        signupMainLogo: config.mainLogo,
      });
    }
    if (config.appTitle) {
      _gl_sta.setData({
        appTitle: config.appTitle,
      });
    }
    if (config.site) {
      _gl_sta.setData({
        loginSite: config.site,
      });
    }
    if (config.domain) {
      _gl_sta.setData({
        domain: config.domain,
      });
    }

    // 初始化服务器
    return await this.init(config);
  }

  async init(conf: ServerConfig) {
    this._conf = conf;

    // 加载 i18n 资源
    if (conf.i18n) {
      await this.loadI18n("public");
    }

    await this._setup_config(conf);

    return conf;
  } // async init(conf: ServerConfig) {

  /**
   * 根据传入的域名配置初始化相关设置
   *
   * 该方法会执行以下操作：
   * 1. 初始化语言环境
   * 2. 初始化字典
   * 3. 初始化系统界面相关设定
   * 4. 加载 i18n 资源
   *
   * @param conf - 域名配置对象，包含语言、字典、界面等相关配置
   */
  async _setup_config(conf: DomainConfig) {
    // 初始化语言
    let lang = conf.lang;
    if (lang) {
      installTiCoreI18n(lang);
      installWalnutI18n(lang);
      updateInstalledComponentsLangs(lang);
    }

    // 初始化字典
    if (conf.dicts) {
      await this.loadDicts("public");
    }

    // 加载 i18n 资源
    if (conf.i18n) {
      await this.loadI18n("public");
    }

    // 读取登录配置
    const loginSetup = await this.loadLoginSetup();
    if (debug) {
      console.log("Login setup:", loginSetup);
    }
  }

  getDomain() {
    return this._conf.domain;
  }

  hasTicket() {
    return this._ticket ? true : false;
  }

  async loadLoginSetup(force = false) {
    if (!this._loginSetup || force) {
      let url = this.getUrl("/a/login_mode");
      let resp = await fetch(url);
      let re = (await resp.json()) as AjaxResult;

      // 报错
      if (!re.ok) {
        console.error("Failed to get login setup:", re);
        return;
      }
      // 设置一下
      this._loginSetup = re.data as WnLoginSetup;
    }
  }

  getLoginSetup(): WnLoginSetup {
    return (
      this._loginSetup || {
        system: "PASSWD_ONLY",
        domain: "PASSWD_ONLY",
      }
    );
  }

  getConfig<T>(key: string, dft?: T): T {
    let re = _get(this._conf, key);
    return re ?? dft;
  }

  getAppStaticPath(path: string) {
    const _gl_sta = getGlobalStatus();
    let { serverBase = "/" } = _gl_sta.Data.value;
    return Util.appendPath(serverBase, path);
  }

  toSearchParams(params: Vars = {}) {
    const sp = new URLSearchParams();
    _forEach(params, (v, k) => {
      if (_isUndefined(v)) return;
      sp.append(k, v || "");
    });
    return sp;
  }

  toQueryString(params: Vars = {}) {
    const sp = this.toSearchParams(params);
    return sp.toString();
  }

  getUrl(path: string, params?: Vars) {
    let sep = path.startsWith("/") ? "" : "/";
    let { protocal, host, port } = this._conf;
    let ports = port == 80 ? "" : ":" + port;
    let server_path: string;
    if (host) {
      server_path = `${protocal}://${host}${ports}${sep}${path}`;
    } else {
      server_path = `${sep}${path}`;
    }
    let queryString = this.toQueryString(params);

    // let qs = [] as string[];
    // if (params) {
    //   _.forEach(params, (v, k) => {
    //     qs.push(`${k}=${encodeURIComponent(v)}`);
    //   });
    // }
    // let queryString = "";
    // if (qs.length > 0) {
    //   queryString = "?" + qs.join("&");
    // }
    return [server_path, queryString].filter(Boolean).join("?");
  }

  getApiUrl(path: string, params?: Vars) {
    let { apiPrefix } = this._conf;
    if (!apiPrefix) {
      throw new Error("server.config.json: apiPrefix is required");
    }
    let url = Util.appendPath(apiPrefix, path);
    if (!params || _isEmpty(params)) {
      return url;
    }
    let queryString = this.toQueryString(params);
    return [url, queryString].filter(Boolean).join("?");
  }

  getUrlForObjContent(id: string, options: GetUrlForObjContentOptions = {}) {
    let { download = "auto", downName, withTicket } = options;
    if (id && id.startsWith("id:")) {
      id = id.substring(3).trim();
    }
    let uri = [];
    if (downName) {
      uri.push(`/o/content/${encodeURIComponent(downName)}?str=id:${id}`);
    } else {
      uri.push(`/o/content?str=id:${id}`);
    }
    if (download) {
      uri.push(`d=${download}`);
    }
    if (withTicket && this._ticket) {
      uri.push(`_wn_ticket_=${this._ticket}`);
    }
    return this.getUrl(uri.join("&"));
  }

  getUrlForObjDownload(
    id: string,
    options: GetUrlForObjContentOptions = {}
  ): [string, OpenUrlOptions] {
    let { download = "auto", downName, withTicket } = options;
    let url: string;
    let params: Vars = {
      str: `id:${id}`,
    };
    if (downName) {
      url = `/o/content/${encodeURIComponent(downName)}`;
    } else {
      url = `/o/content`;
    }
    if (download) {
      params.d = download;
    }
    if (withTicket && this._ticket) {
      params._wn_ticket_ = this._ticket;
    }
    return [
      this.getUrl(url, params),
      { target: "_blank", method: "GET", params },
    ];
  }

  getUrlForObjOpen(
    id: string,
    options: GetUrlForObjContentOptions = {}
  ): [string, Vars] {
    let { download = "auto", downName, withTicket } = options;
    let params: Vars = {
      str: `id:${id}`,
    };
    let uri: string;
    if (downName) {
      uri = `/o/content/${encodeURIComponent(downName)}`;
    } else {
      uri = `/o/content`;
    }
    if (download) {
      params.d = download;
    }
    if (withTicket && this._ticket) {
      params._wn_ticket_ = this._ticket;
    }
    return [this.getUrl(uri), params];
  }

  /**
   * 以 `options` 为基础合并请求头：大小写不敏感归并、首拼写保留后值覆盖；
   * 自定义 `X-Walnut-Ticket` 优先于自动票据头；返回普通对象供 `_.forOwn` 遍历。
   * `signal` 优先取第一参，第一参为 `undefined` 时保留 `options.signal`。
   */
  getRequestInit(signal?: AbortSignal, options: RequestInit = {}): RequestInit {
    const merged = new Map<string, { key: string; value: string }>();
    const put = (k: string, v: unknown) => {
      const lk = k.toLowerCase();
      const prev = merged.get(lk);
      merged.set(lk, { key: prev ? prev.key : k, value: String(v) });
    };
    const h = options.headers;
    if (h) {
      if (typeof Headers !== "undefined" && h instanceof Headers) {
        h.forEach((v, k) => put(k, v));
      } else if (Array.isArray(h)) {
        for (const pair of h) if (pair) put(String(pair[0]), pair[1]);
      } else {
        for (const [k, v] of Object.entries(h as Record<string, unknown>)) {
          if (v !== undefined) put(k, v);
        }
      }
    }
    if (this._ticket && !merged.has("x-walnut-ticket")) {
      put("X-Walnut-Ticket", this._ticket);
    }
    const headers: Record<string, string> = {};
    for (const { key, value } of merged.values()) {
      headers[key] = value;
    }
    return {
      ...options,
      headers,
      signal: signal !== undefined ? signal : options.signal,
    };
  }

  async fetchMySession(): Promise<AjaxResult> {
    if (debug) console.log(`fetchMySession: ticket=[${this._ticket}]`);
    if (this._ticket) {
      let re = await Walnut.fetchAjax("/a/me");
      if (debug) console.log("fetchMySession:", re);
      if (!re.ok) {
        this._ticket = undefined;
        TiStore.local.remove(TICKET_KEY);
        setEnv(ENV_KEYS.TIMEZONE, null);
        setEnv(ENV_KEYS.TIMEZONE_OFFSET, 0);
      } else {
        setEnv(ENV_KEYS.TIMEZONE, re.data.me?.meta?.TIMEZONE);
        let tzOffset = getTimezoneOffset(re.data.me?.meta?.TIMEZONE);
        setEnv(ENV_KEYS.TIMEZONE_OFFSET, tzOffset);
      }
      return re;
    }
    return new Promise((resolve) => {
      resolve({
        ok: false,
      });
    });
  }

  getEnvTimezoneOffset(): number {
    let tz = getEnv(ENV_KEYS.TIMEZONE_OFFSET) as number;
    return tz || 0;
  }

  async signInToDomain(info: SignInForm): Promise<AjaxResult> {
    // 对于没有指定站点的配置，那么自然只能采用系统账号登录
    let postUrl = this._conf.site
      ? "/a/auth_login_by_domain_passwd"
      : "/a/sys_login_by_passwd";

    // 提交请求
    let re = await this.postFormToGetAjax(postUrl, {
      site: this._conf.site,
      name: info.username,
      passwd: info.password,
      ajax: true,
      otp: info.otp || undefined,
      otp_val: info.otp_val || undefined,
    });

    // 处理返回
    if (re && re.ok && re.data) {
      this.saveTicketToLocal(re.data.ticket, re.data.me?.meta?.TIMEZONE);
    }
    return re;
  }

  saveTicketToLocal(ticket: string | null | undefined, tz?: string) {
    this._ticket = ticket || undefined;
    // 移除
    if (!ticket) {
      TiStore.local.remove(TICKET_KEY);
      //document.body.removeAttribute("session-ticket");
    }
    // 设置
    else {
      TiStore.local.set(TICKET_KEY, ticket);
      //document.body.setAttribute("session-ticket", ticket);
    }

    // 设置时区
    setEnv(ENV_KEYS.TIMEZONE, tz || null);
  }

  async signOut(): Promise<AjaxResult> {
    let re = await this.fetchAjax("/a/sys_ajax_logout");
    if (re.ok) {
      // Quiet parent Sesssion
      if (re.data && re.data.parent) {
        this._ticket = re.data.parent.ticket;
        TiStore.local.set(TICKET_KEY, this._ticket);
      }
      // Cancel session
      else {
        this._ticket = undefined;
        TiStore.local.remove(TICKET_KEY);
      }
    }
    // Handler error
    else {
      console.error("Session SignOut Fail!!", re);
      alert(JSON.stringify(re));
    }
    return re;
  }

  async postFormToGetText(
    path: string,
    form: Record<string, any>,
    options: WnLoadOptions = {}
  ): Promise<string | null> {
    let { quiet, signal } = options;
    let url = this.getUrl(path, options.query);
    const search = this.toSearchParams(form);

    try {
      let init = this.getRequestInit(signal, {
        method: "post",
        body: search,
        signal,
      });
      let resp = await fetch(url, init);
      return await resp.text();
    } catch (err) {
      if (!quiet) {
        console.error("postFormToGetText Fail:", err, path, form);
      }
      return null;
    }
  }

  async postFormToGetJson(
    path: string,
    form: Record<string, any>,
    options: WnLoadOptions = {}
  ): Promise<any> {
    let { quiet, signal } = options;
    let url = this.getUrl(path, options.query);
    const sp = this.toSearchParams(form);

    try {
      let init = this.getRequestInit(signal, {
        method: "post",
        body: sp,
        signal,
      });
      let resp = await fetch(url, init);
      let text = await resp.text();
      return JSON5.parse(text);
    } catch (err) {
      if (!quiet) {
        console.error("postFormToGetJson Fail:", err, path, form);
      }
      return null;
    }
  }

  async postFormToGetAjax(
    path: string,
    form: Record<string, any>,
    options: WnLoadOptions = {}
  ): Promise<AjaxResult> {
    let reo = await this.postFormToGetJson(path, form, options);
    return reo as AjaxResult;
  }

  /**
   * 异步加载指定对象路径的内容。
   *
   * 该方法会尝试从缓存中获取内容，如果缓存中不存在，则根据对象路径的类型（静态路径或 Walnut 动态路径）进行加载。
   * 静态路径以 `load://` 开头，可直接通过 `fetch` 请求加载；动态路径需要用户登录后才能读取。
   *
   * @param objPath - 对象的路径，可以是静态路径或 Walnut 动态路径。
   * @param options - 加载选项，包含是否使用缓存、是否静默处理错误等信息。
   * @returns 如果成功加载内容，则返回内容字符串；否则返回 `null`。
   */
  async loadContent(
    objPath: string,
    options: WnLoadOptions = {}
  ): Promise<string | null> {
    // 尝试缓存
    let cache: Map<string, any> | undefined = undefined;
    if (options.cache) {
      cache = _isBoolean(options.cache) ? this._cache : options.cache;
      let re = cache.get(objPath);
      if (re) {
        return re;
      }
    }

    // 静态路径
    if (objPath.startsWith("load://")) {
      let { signal } = options;
      let loadPath = this.getAppStaticPath(objPath.substring(7));
      let resp = await fetch(loadPath, { signal });
      let re = await resp.text();
      if (cache) {
        cache.set(objPath, re);
      }
      return re;
    }

    // Walnut 的动态路径，只有登录才能读取
    if (this._ticket) {
      let urlPath = this.cookPath(objPath);
      let re = await this.fetchText(urlPath, _omit(options, "cache"));
      if (cache) {
        cache.set(objPath, re);
      }
      return re;
    }

    // 啥都木有
    return null;
  }

  /**
   * 异步加载指定对象路径列表的内容，并将加载结果以字符串数组的形式返回。
   *
   * 该方法会遍历传入的对象路径列表，调用 `loadContent` 方法异步加载每个路径的内容。
   * 加载成功的内容会被添加到结果数组中，最终返回该数组。
   *
   * @param objPath - 对象的路径，可以是单个路径字符串或路径字符串数组。
   * @param options - 加载选项，包含是否使用缓存、是否静默处理错误等信息，会传递给 `loadContent` 方法。
   * @returns 一个 Promise，解析为包含所有成功加载内容的字符串数组。
   */
  async loadContentAsList(
    objPath: string | string[],
    options: WnLoadOptions = {}
  ): Promise<string[]> {
    let re = [] as string[];
    let paths = _concat(objPath);
    let loading: Promise<void>[] = [];
    let that = this;
    async function __load_path(path: string) {
      if (path) {
        let content = await that.loadContent(path, options);
        if (content) {
          re.push(content);
        }
      }
    }
    for (let path of paths) {
      if (!path) {
        continue;
      }
      loading.push(__load_path(path));
    }
    await Promise.all(loading);
    return re;
  }

  /**
   * 异步加载公共内容。
   *
   * 该方法会过滤出以 `load://` 开头的对象路径，然后调用 `loadContentAsList` 方法异步加载这些路径的内容。
   * 如果没有符合条件的路径，将返回一个空数组。
   *
   * @param objPath - 对象的路径，可以是单个路径字符串或路径字符串数组。
   * @param options - 加载选项，包含是否使用缓存、是否静默处理错误等信息，会传递给 `loadContentAsList` 方法。
   * @returns 一个 Promise，解析为包含所有成功加载的公共内容的字符串数组。
   */
  async loadPublicContents(
    objPath: string | string[],
    options: WnLoadOptions = {}
  ) {
    let paths = [] as string[];
    for (let path of _concat(objPath)) {
      if (path.startsWith("load://")) {
        paths.push(path);
      }
    }
    if (_isEmpty(paths)) {
      return [];
    }
    return await this.loadContentAsList(paths, options);
  }

  /**
   * 异步加载受保护的内容。
   *
   * 该方法会过滤出不以 `load://` 开头的对象路径，这些路径通常代表需要用户登录才能访问的 Walnut 动态路径。
   * 然后调用 `loadContentAsList` 方法异步加载这些路径的内容。如果没有符合条件的路径，将返回一个空数组。
   *
   * @param objPath - 对象的路径，可以是单个路径字符串或路径字符串数组。
   * @param options - 加载选项，包含是否使用缓存、是否静默处理错误等信息，会传递给 `loadContentAsList` 方法。
   * @returns 一个 Promise，解析为包含所有成功加载的受保护内容的字符串数组。
   */
  async loadProtectedContents(
    objPath: string | string[],
    options: WnLoadOptions = {}
  ) {
    let paths = [] as string[];
    for (let path of _concat(objPath)) {
      if (path.startsWith("load://")) {
        continue;
      }
      paths.push(path);
    }
    if (_isEmpty(paths)) {
      return [];
    }
    return await this.loadContentAsList(paths, options);
  }

  /**
   * 异步加载国际化资源。
   *
   * 根据传入的加载模式（`public` 或 `protected`），加载对应的国际化资源文件。
   * 首先会根据配置中的语言设置获取对应语言的资源路径，然后根据加载模式调用不同的方法加载资源。
   * 加载成功后，将资源内容解析为 JSON 并安装到国际化系统中。
   *
   * @param mode - 加载模式，`public` 表示加载公共内容，`protected` 表示加载受保护内容。
   */
  async loadI18n(mode: LoadMode) {
    let lang = this._conf.lang ?? "zh-cn";
    let paths = this._conf.i18n?.[lang] || this._conf.i18n?.["zh-cn"];
    // 防空
    if (!paths || _isEmpty(paths)) {
      return;
    }
    // 收集结果
    let results = [] as string[];
    if (mode == "public") {
      results = await this.loadPublicContents(paths);
    } else {
      results = await this.loadProtectedContents(paths);
    }
    // 安装
    for (let result of results) {
      if (result) {
        let json = JSON5.parse(result);
        I18n.putAll(json);
      }
    }
  }

  /**
   * 异步加载字典资源。
   *
   * 根据传入的加载模式（`public` 或 `protected`），加载对应的字典资源文件。
   * 首先会根据配置中的字典设置获取字典路径，然后根据加载模式调用不同的方法加载资源。
   * 加载成功后，将资源内容解析为 JSON 并安装到字典系统中。
   *
   * @param mode - 加载模式，`public` 表示加载公共内容，`protected` 表示加载受保护内容。
   */
  async loadDicts(mode: LoadMode) {
    const paths = this._conf.dicts;
    // 防空
    if (_isEmpty(paths)) return;
    // 收集结果
    let results = [] as string[];
    if (mode == "public") {
      results = await this.loadPublicContents(paths!);
    } else {
      results = await this.loadProtectedContents(paths!);
    }
    // 安装
    for (let result of results) {
      if (result) {
        let json = JSON5.parse(result);
        installWalnutDicts(json);
      }
    }
  }

  /**
   * 异步加载指定路径的文件并将其转换为Base64编码的字符串。
   *
   * @param objPath - 文件的路径。
   * @param signal - 可选的AbortSignal对象，用于中止请求。
   * @returns 返回一个Promise对象，解析为Base64编码的字符串。
   * @throws 如果请求失败或无法将Blob转换为Base64编码字符串，则抛出错误。
   *
   * @example
   *
   * ```
   * let base64Data = await Walnut.loadBase64Data('id:xxx');
   * img.src = `data:image/jpeg;base64,${base64Data}`
   * ```
   */
  async loadBase64Data(
    objPath: string,
    options: WnLoadOptions = {}
  ): Promise<string> {
    let { quiet, signal } = options;
    let urlPath = this.cookPath(objPath);
    let url = this.getUrl(urlPath);
    let init = this.getRequestInit(signal);
    let resp = await fetch(url, init);
    if (!resp.ok) {
      throw new Error(`Fail to loadBase64(${objPath}): ${resp.statusText}`);
    }
    const blob = await resp.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (reader.result) {
          const base64Data = reader.result.toString().split(",")[1];
          resolve(base64Data);
        } else if (quiet) {
          resolve("");
        } else {
          reject(new Error("Failed to convert blob to base64"));
        }
      };
      reader.readAsDataURL(blob);
    });
  }

  /**
   * 将对象路径转换为可用于获取内容的 URL。
   *
   * @param objPath 对象系统路径。譬如 `~/.tmp/a.txt`
   * @returns 编码后的 URL 字符串，可用于获取指定路径的内容。
   */
  cookPath(objPath: string): string {
    return `/o/content?str=${encodeURIComponent(objPath)}`;
  }

  async loadJson(objPath: string, options: WnLoadOptions = {}): Promise<any> {
    if (options.cache) {
    }

    let re = await this.loadContent(objPath, options);
    if (_isNil(re)) {
      return re ?? null;
    }
    try {
      return JSON5.parse(re);
    } catch (err) {
      console.error(`loadJson(${objPath}) fail to parse JSON:`, re, err);
    }
  }

  async loadJsModule(jsPath: string, options: WnLoadOptions = {}) {
    let { quiet, signal } = options;
    //let jsUrl = this.getUrl(jsPath);
    //document.cookie = `SEID=${this._ticket}; path=/`;
    let text = await this.fetchText(jsPath, options);
    if (!text || Str.isBlank(text)) {
      return {};
    }
    // 假设， text 的代码类似
    // (function(ex){/* you can export your module */})(exports)
    let exports = {};
    try {
      let installModule = new Function("outputs", text);
      installModule(exports);
      //console.log('loadJsModule', jsPath, text, exports);
      return exports;
    } catch (error) {
      if (quiet) {
        return {};
      }
      console.error(`Fail to loadJsModule: ${jsPath} :: ${error}`);
    }
  }

  async getObj(id: string, options: WnFetchObjOptions = {}) {
    return await this.fetchObj(`id:${id}`, options);
  }

  async fetchObj(
    objPath: string,
    options: WnFetchObjOptions = {}
  ): Promise<WnObj> {
    let { loadAxis, loadPath, signal } = options;
    let urlPath = `/o/fetch?str=${encodeURIComponent(objPath)}`;
    if (loadPath) {
      urlPath += "&path=true";
    }
    if (loadAxis) {
      urlPath += "&axis=true";
    }
    let re: AjaxResult = await this.fetchAjax(urlPath, options);
    if (re.ok && isWnObj(re.data)) {
      return re.data;
    }
    throw new Error(JSON.stringify(re));
  }

  async fetchText(
    urlPath: string,
    options: WnLoadOptions = {}
  ): Promise<string | null> {
    // 尝试缓存
    let cache: Map<string, any> | undefined = undefined;
    if (options.cache) {
      cache = _isBoolean(options.cache) ? this._cache : options.cache;
      let re = cache.get(urlPath);
      if (re) {
        return re;
      }
    }
    let { quiet, signal } = options;
    let url = this.getUrl(urlPath, options.query);
    let init = this.getRequestInit(signal);
    try {
      let resp = await fetch(url, init);
      let re = await resp.text();
      if (cache) {
        cache.set(urlPath, re);
      }
      return re;
    } catch (err) {
      if (!quiet) {
        console.error("fetchText Fail:", err, urlPath);
      }
      return null;
    }
  }

  async fetchJson(urlPath: string, options: WnLoadOptions = {}): Promise<any> {
    // 尝试缓存
    let cache: Map<string, any> | undefined = undefined;
    if (options.cache) {
      cache = _isBoolean(options.cache) ? this._cache : options.cache;
      let text = cache.get(urlPath);
      if (text) {
        return JSON5.parse(text);
      }
    }
    let { quiet, signal } = options;
    try {
      let url = this.getUrl(urlPath, options.query);
      let init = this.getRequestInit(signal);
      let resp = await fetch(url, init);
      let text = await resp.text();
      if (cache) {
        cache.set(urlPath, text);
      }
      return JSON5.parse(text);
    } catch (err) {
      if (!quiet) {
        console.error("fetchJson Fail:", err, urlPath);
      }
      return null;
    }
  }

  async fetchAjax(
    urlPath: string,
    options: WnLoadOptions = {}
  ): Promise<AjaxResult> {
    let reo = await this.fetchJson(urlPath, options);
    if (isAjaxResult(reo)) {
      return reo;
    }
    if (reo) {
      return {
        ok: true,
        data: reo,
      };
    }
    return { ok: false, errCode: "e.wn-server.fetchAjaxNil", data: reo };
  }

  async fetchSidebar(): Promise<UserSidebar> {
    let sidebar = this._conf.sidebar;
    if (debug) console.log("fetchSidebar:", sidebar);
    let re: UserSidebar = { sidebar: [] };
    if (sidebar) {
      //  Load the  Static sidebar.
      if (sidebar.startsWith("load://")) {
        let sidebarPath = this.getAppStaticPath(sidebar.substring(7));
        if (debug) console.log("fetchSidebar:url=>", sidebarPath);
        let resp = await fetch(sidebarPath);
        let text = await resp.text();
        let json = JSON5.parse(text);
        if (debug) console.log("sidebar is:", json);
        re = json as UserSidebar;
      }
      //  load the side bar of Walnut
      else {
        let cmdText = sidebar || "cat ~/.domain/sidebar.json";
        if (debug) console.log("fetchSidebar:cmd=>", cmdText);
        let json = await this.exec(cmdText, { as: "json" });
        if (debug) console.log("sidebar is:", json);
        re = json as UserSidebar;
      }
    }

    // 确保每个菜单项目的链接是正确的
    const _gl_sta = getGlobalStatus();
    let { appBase = "/" } = _gl_sta.Data.value;
    const _tidy_href_of_bar_item = (sbItem: SideBarItem) => {
      if (sbItem.href) {
        if (!sbItem.href.startsWith(appBase)) {
          sbItem.href = Util.appendPath(appBase, sbItem.href);
        }
      }
      if (sbItem.items) {
        for (let subItem of sbItem.items) {
          _tidy_href_of_bar_item(subItem);
        }
      }
    };
    for (let sbItem of re.sidebar) {
      _tidy_href_of_bar_item(sbItem);
    }

    return re;
  }

  async fetchUIFields(path: string) {
    const _ofs = useObjFields();
    let json = await this.loadJson(path);
    // 获取失败
    if (false === json.ok) {
      await Alert(`Fail to fetchUIFields: ${path}`);
      console.error(`Fail to fetchUIFields: ${path}`, json);
      return;
    }
    // 逐个注册
    _forEach(json, (fld, key) => {
      _ofs.addFieldIfNoExists(key, fld);
    });
  }

  async fetchUIColumns(path: string) {
    const _cols = useObjColumns();
    let json = await this.loadJson(path);
    // 获取失败
    if (false === json.ok) {
      await Alert(`Fail to fetchUIColumns: ${path}`);
      console.error(`Fail to fetchUIColumns: ${path}`, json);
      return;
    }
    // 逐个注册
    _forEach(json, (col, key) => {
      _cols.addColumnIfNoExists(key, col);
    });
  }

  async loadMyDynmicUISettings() {
    let loading = [] as Promise<void>[];
    if (this._ticket) {
      // 动态加载数据字典
      if (this._conf.dicts) {
        loading.push(this.loadDicts("protected"));
      }

      // 动态加载保护多国语言
      if (this._conf.i18n) {
        loading.push(this.loadI18n("protected"));
      }

      // 开始加载 ...
      if (loading.length > 0) {
        this._dynamic_ui_loading = true;
        await Promise.all(loading);
        this._dynamic_ui_loading = false;
        this._dynamic_ui_ready = true;
      }
    }
  }

  /**
   * 动态 UI 相关的配置是否已经加载完毕
   */
  get isDynamicUIReady() {
    return this._dynamic_ui_ready;
  }

  /**
   * 动态 UI 相关的配置是否正在加载
   */
  get isDynamicUILoading() {
    return this._dynamic_ui_loading;
  }

  /**
   * 根据传入的 WnObj 对象，获取与之关联的应用列表。
   *
   * 该方法会遍历服务器缓存的关联关系（`_associations`），检查每个关联规则是否匹配传入的对象。
   * 对于匹配的关联规则，将其对应的应用名称收集起来，去重后从应用缓存（`_applications`）中获取对应的应用对象。
   *
   * @param obj - 用于匹配关联规则的 WnObj 对象。
   * @returns 与传入对象关联的 WnApplication 对象数组，如果没有匹配的应用，则返回空数组。
   */
  getObjApplications(obj: WnObj) {
    let appNames: string[] = [];
    for (let as of this._associations) {
      if (as.test.test(obj)) {
        appNames.push(...as.apps);
      }
    }
    let apps = _uniq(appNames);
    let re = [] as WnApplication[];
    for (let appName of apps) {
      let app = this._applications.get(appName);
      if (app) {
        re.push(app);
      }
    }
    return re;
  }

  /**
   * 获取对象的默认应用程序。
   *
   * 该方法会调用 `getObjApplications` 方法获取对象关联的应用程序列表，
   * 如果列表不为空，则返回列表中的第一个应用程序。
   *
   * @param obj - 要查询的对象
   * @returns 对象的默认应用程序，如果没有关联应用程序则返回 undefined
   */
  getObjDefaultApplication(obj: WnObj) {
    let apps = this.getObjApplications(obj);
    if (apps.length > 0) {
      return apps[0];
    }
  }

  async showRuntimeInfo() {
    let re = await this.exec(
      [
        `sys -runtime -nice`,
        `echo "#\n# LOGIN USER:\n#"`,
        `me`,
        `echo "#\n# SESSION:\n#"`,
        `session`,
      ].join(";")
    );
    await openAppModal({
      title: "Walnut Runtime Info",
      type: "info",
      position: "right",
      minWidth: "640px",
      maxWidth: "900px",
      width: "70%",
      height: "100%",
      clickMaskToClose: true,
      textOk: null,
      textCancel: null,
      comType: "TiHtmlSnippet",
      comConf: {
        className: "cover-parent",
        style: {
          overflow: "auto",
        },
        content: `<pre>${re}</pre>`,
      },
    });
  }

  async genIds(n = 1, mode = "snowQ::10"): Promise<string[]> {
    let ids = await this.exec(`val @gen '${mode}' -n ${n} -json`, {
      as: "json",
    });
    return ids as string[];
  }

  async genId(mode = "snowQ::10"): Promise<string> {
    let ids = await this.genIds(1, mode);
    return ids[0];
  }

  async serverLocalToday_yyyyMMdd(): Promise<string> {
    return await this.serverLocalToday("yyyyMMdd");
  }

  async serverLocalToday(fmt = "yyyy-MM-dd"): Promise<string> {
    let re = await this.exec(`datex @fmt '${fmt}'`);
    return _trim(re as string);
  }

  async serverLocalNow(fmt = "yyyy-MM-dd HH:mm:ss"): Promise<string> {
    let re = await this.exec(`datex @fmt '${fmt}'`);
    return _trim(re as string);
  }

  async serverUTCToday(fmt = "yyyy-MM-dd", timezone = "UTC"): Promise<string> {
    let re = await this.exec(`datex @fmt '${fmt}' @timezone ${timezone}`);
    return _trim(re as string);
  }

  async serverUTCNow(
    fmt = "yyyy-MM-dd HH:mm:ss",
    timezone = "UTC"
  ): Promise<string> {
    let re = await this.exec(`datex @fmt '${fmt}' @timezone ${timezone}`);
    return _trim(re as string);
  }

  /**
   * 执行 Walnut 命令。`options.strict` 默认 false 保持 legacy（非 2xx JSON 解析后 resolved）；
   * 传 `true` 时非 2xx（含 401）与默认 bearAbort 中止一律 reject。
   * 遇到 401 会先完成内存/local/body 票据与响应式会话清理（不刷新页面、不修改调用方 options），
   * 默认 resolved `undefined`，strict reject `WnCommandHttpError`。
   */
  async exec(cmdText: string, options: WnExecOptions = {}): Promise<any> {
    // 执行命令
    if (debug) console.log("exec>:", cmdText, options);

    /**
     * 如果设置了 beacon 模式， 很多时候，执行命令是需要跨域的
     * 因此一定需要带上这个参数，以便把会话票据加入到 query string 里
     * 否则服务器从 session 里会取得不了会话票据
     */
    let url: string;
    if (options.beacon && this._ticket) {
      url = this.getUrl("/a/beacon_run/wn-term", {
        _wn_ticket_: this._ticket,
        log_off: options.logOff ? true : undefined,
      });
    } else {
      url = this.getUrl("/a/run/wn-term", {
        log_off: options.logOff ? true : undefined,
      });
    }

    // 准备请求细节
    let init = this.getRequestInit(options.signal);

    // 401（会话过期/无会话）时清空本地票据，链式调用户 clearTicket，且不突变调用方 options
    const userClearTicket = options.clearTicket;
    const execOptions: WnExecOptions = {
      ...options,
      clearTicket: () => {
        this._ticket = undefined;
        try {
          TiStore.local.remove(TICKET_KEY);
        } catch {}
        try {
          if (typeof document !== "undefined") {
            document.body?.removeAttribute?.("session-ticket");
          }
        } catch {}
        userClearTicket?.();
      },
    };

    // 执行
    let reo = await wnRunCommand(url, init, cmdText, execOptions);
    if (debug) console.log("exec>:", reo);
    return reo;
  }

  async uploadFile(
    file: File,
    options: WnUploadFileOptions
  ): Promise<AjaxResult> {
    let {
      target,
      uploadName = file.name,
      mode = "a",
      tmpl = "${major}(${nb})${suffix}",
      prefix,
      requiredPrefix,
      progress,
      signal,
      addMeta = {},
    } = options;

    const fileName = file.name.toLowerCase();
    const fileType = file.type.toLowerCase();

    // 检查文件上传前缀
    if (requiredPrefix && !prefix) {
      let msg = I18n.textf("i18n:warn-upload-required-prefix", {
        fileType,
        fileName,
        accept: options.accept,
      });
      //await Alert(msg, { type: "warn" });
      throw new Error(msg);
    }

    // 判断是否支持该文件类型
    // 这个 accept 就是标准的 input.accept 属性
    // 支持 ".txt, text/plain, image/*" 这种格式的值
    // 如果检查失败直接抛错
    if (options.accept && file) {
      const _accepts = options.accept
        .toLowerCase()
        .split(",")
        .map((item) => item.trim());
      let isAccepted = false;

      for (const _accept of _accepts) {
        // 后缀模式: .pdf
        if (_accept.startsWith(".")) {
          // 检查文件扩展名
          const extension = _accept.toLowerCase();
          if (fileName.endsWith(extension)) {
            isAccepted = true;
            break;
          }
        }
        // 通配符: image/*
        else if (_accept.includes("*")) {
          // 使用正则表达式处理包含 * 的 MIME 类型
          const pattern = _accept.replace(/\*/g, ".*");
          const regex = new RegExp(`^${pattern}$`);
          if (regex.test(fileType)) {
            isAccepted = true;
            break;
          }
        }
        // 直接比较 MIME 类型
        else {
          if (fileType === _accept) {
            isAccepted = true;
            break;
          }
        }
      }

      if (!isAccepted) {
        let msg = I18n.textf("i18n:warn-unaccept-file", {
          fileType,
          fileName,
          accept: options.accept,
        });
        //await Alert(msg, { type: "warn" });
        throw new Error(msg);
      }
    }

    // 空值就没必要更新了
    addMeta = Util.filterRecordNilValue(addMeta || {});

    // 构建请求投
    let init = this.getRequestInit(signal);

    // 构建查询参数
    const params: Vars = {
      str: target,
      nm: uploadName,
      sz: file.size,
      mime: file.type,
      m: mode,
      tmpl,
    };

    // 可能是动态前缀，因此需要渲染一下
    if (prefix) {
      const upname = useUploadName({ name: prefix });
      params.prefix = upname();
    }

    // 将 params 转换为查询字符串
    const queryString = this.toQueryString(params);

    // 构建上传的 URL，包含查询字符串
    const url = `${this.getUrl("/o/save/stream")}?${queryString}`;

    // 构建请求对象
    let $req = new XMLHttpRequest();

    // 监控请求进度
    if (progress) {
      $req.upload.addEventListener("progress", (ev) => {
        let info: WnUploadFileProgress = {
          percent: ev.loaded / ev.total,
          loaded: ev.loaded,
          total: ev.total,
        };
        progress(info);
      });
    }

    // 保留本对象指针
    const wn = this;

    const makeAbortError = (): any => {
      if (typeof DOMException !== "undefined") {
        return new DOMException("The upload was aborted", "AbortError");
      }
      const err: any = new Error("The upload was aborted");
      err.name = "AbortError";
      return err;
    };

    // 发送请求（signal 真实中止 XHR，Promise 单次落定）
    return new Promise<AjaxResult>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        signal?.removeEventListener("abort", onSignalAbort);
      };
      const onSignalAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          $req.abort();
        } catch {}
        reject(makeAbortError());
      };

      // 预中止：不 open/send，网络请求不发出
      if (signal?.aborted) {
        settled = true;
        try {
          $req.abort();
        } catch {}
        reject(makeAbortError());
        return;
      }

      // Done
      $req.onreadystatechange = () => {
        if (settled || 4 != $req.readyState) return;
        let reo: any;
        try {
          reo = JSON5.parse($req.responseText);
        } catch (parseErr) {
          settled = true;
          cleanup();
          reject(parseErr);
          return;
        }
        if (200 == $req.status && reo && reo.ok) {
          let obj = reo.data;
          // 需要额外更新文件的元数据
          if (addMeta && !_isEmpty(addMeta) && obj && obj.id) {
            wn.exec(`o 'id:${obj.id}' @update @json -cqn`, {
              as: "json",
              input: JSON.stringify(addMeta),
            })
              .then((newObj) => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve({ ok: true, data: newObj });
              })
              .catch((err) => {
                if (settled) return;
                settled = true;
                cleanup();
                reject(err);
              });
          }
          // 无需增加额外元数据，直接返回
          else {
            settled = true;
            cleanup();
            resolve(reo);
          }
        }
        // 哎呀妈呀，出错了（保留 legacy reject 解析体形状）
        else {
          settled = true;
          cleanup();
          reject(reo);
        }
      };

      // 非 signal 原因触发 XHR 自身 abort 时的兜底
      $req.onabort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(makeAbortError());
      };

      // Open Connection
      $req.open("POST", url, true);

      // Set headers
      _forOwn(init.headers, (val, key) => {
        $req.setRequestHeader(key, val);
      });

      signal?.addEventListener("abort", onSignalAbort, { once: true });
      // 加完监听后再查一次 aborted，消除竞态窗口
      if (signal?.aborted) {
        onSignalAbort();
        return;
      }

      // Send Data
      $req.send(file);
    });
  }
}

export type WnUploadFileProgress = {
  /**
   * 上传进度百分比: 0-1
   */
  percent: number;
  /**
   * 已上传字节数
   */
  loaded: number;
  /**
   * 文件总字节数
   */
  total: number;
};

/**
 * 上传模式
 *
 * - "a": 追加模式，默认值
 * - "r": 替换模式: `target`可以存在，如果是目录根据`nm`创建。
 * 如果不存在，如果以 `/` 结尾则被当做目录，否则是目标文件路径
 * - "s": 严格模式: `target`必须存在，且是一个文件，将会将其替换
 */
export type WnUploadMode = "a" | "r" | "s";

export type WnUploadFileOptions = {
  uploadName?: string;
  target: string;
  mode?: WnUploadMode;
  tmpl?: string;
  /**
   * 上传的文件，需要自动加上这个指定的前缀
   */
  prefix?: string | null;

  /**
   * 开启这个选项，没有指定 prefix 传，将被拒绝
   */
  requiredPrefix?: boolean;
  // accept="image/*, text/*, .jpg, .jpeg, .pdf"
  accept?: string;
  progress?: (info: WnUploadFileProgress) => void;
  signal?: AbortSignal;
  addMeta?: Vars;
};

export const Walnut = new WalnutServer();

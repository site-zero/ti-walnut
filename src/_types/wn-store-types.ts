import { ConflictItem, DiffItem, SideBarItem, Vars } from "@site0/tijs";

export type DataStoreActionStatus = "loading" | "saving" | "deleting";

export type DataStoreLoadStatus = "unloaded" | "partial" | "full";

export type RefreshOptions = {
  reset?: boolean;
};

export type MetaStoreConflicts = {
  server?: Vars | undefined;
  local?: Vars | undefined;
  remote?: Vars | undefined;
  localDiff?: DiffItem | undefined;
  remoteDiff?: DiffItem | undefined;
  conflict?: ConflictItem | undefined;
};

export type ListStoreConflicts = {
  server: Vars[];
  local?: Vars[] | undefined;
  remote?: Vars[] | undefined;
  localDiff: DiffItem[];
  remoteDiff: DiffItem[];
  conflicts: ConflictItem[];
};

export type WnExecOptions = {
  input?: string;
  /**
   * 成功响应的解析方式：
   * - "json"：按 JSON5 解析；非 2xx 纯文本若形如 `e.xxx : reason`，会抛带
   *   `name`/`code` 的 Error（调用方可按 `err.name` 分流）
   * - "text"（默认）：原样返回文本；错误保持原文本
   *
   * 默认（非 strict）非 2xx 的 JSON 错误体无论 as 为何都会按 JSON 返回；
   * `strict: true` 时非 2xx 一律 reject。
   */
  as?: "json" | "text";
  signal?: AbortSignal;

  /**
   * 开启这个选项，将不采用 fetch 接口向服务器发起数据，
   * 而是采用 `navigator.sendBeacon()` 发送。
   * 通常在页面关闭的 `unload` 或者 `beforeunload` 时想执行
   * 一个命令，需要开启这个选项，以便确保请求能到达服务器
   */
  beacon?: boolean;
  /**
   * 明确指定为 `false` 遇到 abort 到值的运行异常则会抛出
   */
  bearAbort?: boolean;
  /**
   * 发送这个分隔符，服务器会在后面吧 Session 的环境变量
   * 更新一份出来，这样一个请求即完成了命令也更新了环境变量
   */
  mos?: string;
  /**
   * 命令输出的时候，服务器是否应该尽量强制输出缓冲里的信息
   * 以便让客户端尽快得到内容。
   * 如果我们运行一个长耗时的命令，这个选项或许是调用者期望的
   */
  forceFlushBuffer?: boolean;

  /**
   * 本次请求默认关闭日志
   */
  logOff?: boolean;

  /**
   * 服务器返回 401（会话过期/无会话）时回调。
   * 通常用于清空本地票据（如 `this._ticket = undefined`），
   * 以便后续请求走重新登录流程
   */
  clearTicket?: () => void;

  /**
   * 严格失败模式（默认 false，保持 legacy）：
   * - false：非 2xx JSON 仍解析后 resolved，401 仍清票据后 resolved undefined
   * - true：非 2xx（含 401）reject Error（携带 status/rawBody/body/cmdText）；
   *         bearAbort 下的中止也 reject（避免把未保存误判成功）
   */
  strict?: boolean;

  /**
   * 失败时是否弹 AlertError（默认 true）。
   * 设为 false 时只把错误 reject 给调用方，由调用方决定如何展示；
   * 不改变 strict / legacy 的 Promise 落定与错误形状。
   */
  alertError?: boolean;

  /**
   * 命令响应带 :MACRO:change_session 宏时，是否等待会话切换 handler 完成后再让 exec 落定。
   * 默认 false（legacy）：exec 在宏 handler 启动后即继续返回，不等 switchSession HTTP 完成；
   * true：processMOC await change_session handler，handler 完成（或异常落定）后才返回 exec。
   */
  awaitChangeSession?: boolean;
};

export type WnLoadOptions = {
  signal?: AbortSignal;
  /**
   * 默认 false, 如果 true 表示即使加载不到资源
   * 也不要抛错，尽量容忍
   */
  quiet?: boolean;

  /**
   * 是否开启缓存 默认 false
   * 如果是 true, 那么会使用全局缓存
   * 如果是 Map<string, any> 那么会使用这个 Map 作为缓存
   */
  cache?: boolean | Map<string, any>;

  /**
   * 路径上带的 Query String
   */
  query?: Vars;
};

export type WnFetchObjOptions = WnLoadOptions & {
  loadAxis?: boolean;
  loadPath?: boolean;
};

export type UserSidebar = {
  statusStoreKey?: string;
  sidebar: SideBarItem[];
};

// export type StoreStatus = {
//   loading: boolean;
//   saving: boolean;
//   removing: boolean;
//   processing: boolean;
//   changed: boolean;
// };

export type WnMetaSaving = {
  update: (meta: Vars) => Promise<Vars | undefined>;
  create: (meta: Vars) => Promise<Vars | undefined>;
};

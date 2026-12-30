import { SessionStore, useSessionStore, WnExecOptions } from "@site0/ti-walnut";
import { AlertError, Vars } from "@site0/tijs";
import JSON5 from "json5";

const LOGIC_ERROR_RE = /^(e\.[^ :]+)(?:\s*:\s*([\s\S]+))?$/;

/**
 * 服务端命令失败时可能输出 `e.cmd.xxx : reason` 纯文本。
 * as:"json" 的调用方按 Error.name 分流；把它还原为带 name/code 的 Error，
 * 不要退化成字符串（那样 err.name 会丢失）。
 */
function parseLogicError(str: string): (Error & { code?: string }) | undefined {
  let m = LOGIC_ERROR_RE.exec(str.trim());
  if (!m) return;
  let err: Error & { code?: string } = new Error(m[2]?.trim() || m[1]);
  err.name = m[1];
  err.code = m[1];
  return err;
}

/**
 * strict 命令通道下非 2xx / 401 失败错误，携带 HTTP 状态与解析前原始响应文本。
 * `legacyTransportResolved` 为内部标记：标识该错误在 legacy 传输默认下本会 resolved。
 */
export class WnCommandHttpError extends Error {
  readonly status: number;
  readonly statusText?: string;
  readonly rawBody: string;
  readonly body?: unknown;
  readonly cmdText?: string;
  readonly cause?: unknown;
  alerted?: boolean;
  legacyTransportResolved?: boolean;
  isAbort?: boolean;

  constructor(
    message: string,
    init: {
      status: number;
      statusText?: string;
      rawBody: string;
      body?: unknown;
      cmdText?: string;
      cause?: unknown;
    }
  ) {
    super(message);
    this.name = "WnCommandHttpError";
    this.status = init.status;
    this.statusText = init.statusText;
    this.rawBody = init.rawBody;
    this.body = init.body;
    this.cmdText = init.cmdText;
    if (init.cause !== undefined) {
      this.cause = init.cause;
    }
  }
}

/** 防御冻结对象 / 非扩展对象：写失败绝不抛出，保证默认 resolved 或原错误 throw 不被标记赋值打断 */
export function markErrorMeta(
  target: unknown,
  meta: Record<string, unknown>
): void {
  if (
    (typeof target !== "object" && typeof target !== "function") ||
    target === null
  ) {
    return;
  }
  try {
    Object.assign(target, meta);
  } catch {
    // 冻结/seal 对象忽略标记；调用方只依赖 Promise 控制流，不依赖标记一定写入成功
  }
}

export function isErrorAlerted(target: unknown): boolean {
  try {
    return !!(target as any)?.alerted;
  } catch {
    return false;
  }
}

export function isLegacyTransportResolved(target: unknown): boolean {
  try {
    return !!(target as any)?.legacyTransportResolved;
  } catch {
    return false;
  }
}

/** 所有内部弹窗统一 await 并接住 AlertError 的 throw reason / 同步 throw */
export async function alertErrorSafe(
  title: string,
  cmdText: string | null,
  reason: any
): Promise<void> {
  try {
    await AlertError(title, cmdText, reason);
  } catch {
    // 弹窗已展示；reject 或 resolved 由本层按 strict / legacyTransportResolved 统一决定
  }
}

export async function wnRunCommand(
  url: string,
  init: RequestInit,
  cmdText: string,
  options: WnExecOptions = {}
): Promise<any> {
  // 准备会话接口
  const session = useSessionStore();
  //
  // Beacon 发送模式
  //
  if (options.beacon) {
    let body = {
      mos: options.mos || null,
      cmd: cmdText,
      ffb: false,
      in: options.input,
    } as Vars;
    navigator.sendBeacon(url, JSON5.stringify(body));
    return;
  }

  //
  // 普通发送模式
  //
  const bearAbort = options.bearAbort ?? true;
  const shouldAlert = options.alertError !== false;

  // 获取当前工作目录
  let currentWorkDir = session.data.env?.PWD || "";

  // 准备参数
  init.method = "post";
  init.body = new URLSearchParams();
  init.body.append("mos", options.mos ?? "");
  init.body.append("cmd", cmdText);
  init.body.append("ffb", options.forceFlushBuffer ? "true" : "false");
  if (currentWorkDir) {
    init.body.append("PWD", currentWorkDir);
  }
  if (options.input) {
    init.body.append("in", options.input);
  }

  let resp: Response;
  let str: string;
  try {
    resp = await fetch(url, init);

    // 401：同步完成票据与响应式会话清理；默认仍 resolved undefined，strict 抛 WnCommandHttpError
    if (resp.status == 401) {
      try {
        options.clearTicket?.();
      } catch (e) {
        console.warn("401 clearTicket fail:", e);
      }
      try {
        session.resetSession();
      } catch (e) {
        console.warn("401 resetSession fail:", e);
      }
      if (options.strict) {
        const raw401 = await resp.text().catch(() => "");
        const err = new WnCommandHttpError("HTTP 401 Unauthorized", {
          status: 401,
          statusText: resp.statusText,
          rawBody: raw401,
          cmdText,
        });
        markErrorMeta(err, { legacyTransportResolved: true });
        throw err;
      }
      //window.location.reload();
      return;
    }

    str = await resp.text();
    // 处理一下文本
    if (options.mos) {
      const results = str.split("\n" + options.mos);
      str = results[0];
      // 挨个处理服务器宏
      for (let i = 1; i < results.length; i++) {
        await processMOC(results[i], options.awaitChangeSession ?? false);
      }
    }
  } catch (reason) {
    // strict 401 由上方抛出，避免被当成网络异常重复弹窗并丢失标记
    if (options.strict && reason instanceof WnCommandHttpError) {
      throw reason;
    }
    // 仅仅是 abort 那么很正常
    let err = reason as any;
    if (err?.abort || err?.name == "AbortError") {
      if (bearAbort) {
        if (options.strict) {
          let abortErr: any =
            reason &&
            (typeof reason === "object" || typeof reason === "function") &&
            Object.isExtensible(reason)
              ? reason
              : new Error("aborted");
          try {
            abortErr.name = "AbortError";
          } catch {}
          markErrorMeta(abortErr, {
            legacyTransportResolved: true,
            isAbort: true,
          });
          if (!isLegacyTransportResolved(abortErr)) {
            const wrapped: any = new Error("aborted");
            wrapped.name = "AbortError";
            markErrorMeta(wrapped, {
              legacyTransportResolved: true,
              isAbort: true,
              cause: reason,
            });
            throw wrapped;
          }
          throw abortErr;
        }
        return;
      }
      throw reason;
    }
    // 要警告一下
    if (options.strict) {
      if (shouldAlert) {
        await alertErrorSafe("Fail To Process", cmdText, reason);
      }
      throw reason;
    }
    console.error("run-command fail: ", reason);
    if (shouldAlert) {
      await AlertError("Fail To Process", cmdText, reason);
    }
    throw reason;
  }

  // 非 2xx：响应体也可能是 JSON，先按 JSON 解析；解析失败再按纯文本报错
  if (!resp.ok) {
    if (options.strict) {
      let parsed: any;
      let jsonOk = true;
      try {
        parsed = JSON5.parse(str);
      } catch {
        jsonOk = false;
      }

      if (jsonOk) {
        const err = new WnCommandHttpError(`HTTP ${resp.status} command failed`, {
          status: resp.status,
          statusText: resp.statusText,
          rawBody: str,
          body: parsed,
          cmdText,
        });
        markErrorMeta(err, { legacyTransportResolved: true });
        throw err;
      }

      console.error("run-command fail: ", str);
      const logicErr = "json" == options.as ? parseLogicError(str) : undefined;
      if (logicErr) {
        if (shouldAlert) {
          await alertErrorSafe("Fail To Process", cmdText, str);
        }
        markErrorMeta(logicErr, {
          status: resp.status,
          rawBody: str,
          ...(shouldAlert ? { alerted: true } : {}),
        });
        throw logicErr;
      }
      if (shouldAlert) {
        await alertErrorSafe("Fail To Process", cmdText, str);
      }
      const textErr = new WnCommandHttpError(str, {
        status: resp.status,
        statusText: resp.statusText,
        rawBody: str,
        cmdText,
      });
      if (shouldAlert) {
        markErrorMeta(textErr, { alerted: true });
      }
      throw textErr;
    }

    try {
      return JSON5.parse(str);
    } catch (errParse) {
      console.error("run-command fail: ", str, errParse);

      // as:"json" 时，服务端逻辑错误（e.xxx : reason）也按结构化 Error 抛出，
      // 让上层可以按 err.name 分流；as:"text" 时维持原文本。
      let logicErr = "json" == options.as ? parseLogicError(str) : undefined;
      if (logicErr) {
        if (shouldAlert) {
          try {
            await AlertError("Fail To Process", cmdText, str);
          } catch {
            // AlertError 以 reason 拒绝；这里继续抛按 name 分类后的 Error
          }
        }
        throw logicErr;
      }

      if (shouldAlert) {
        await AlertError("Fail To Process", cmdText, str);
      }
      throw str;
    }
  }

  // 处理响应文本的格式
  if ("json" == options.as) {
    try {
      return JSON5.parse(str);
    } catch (errParse) {
      console.error("run-command re-fail to parse json: ", str, errParse);
      if (shouldAlert) {
        await AlertError("Fail To Parse JSON", cmdText, errParse);
      }
      throw errParse;
    }
  }
  // 那么默认就是返回文本咯
  return str;
}

/**
 * 逐个执行服务器处理宏，一个宏的格式可能如下:
 *
 * ```
 * %%%wn.meta.md5tzk4hfn62iv8qlvet8iwejq9l%%:MACRO:update_envs
 * {
 *    "APP_PATH": "/rs/ti/app:/app",
 *    "OPEN": "wn.console",
 *    "PATH": "/bin:/sbin:~/bin",
 *    "UI_PATH": "/etc/ui",
 *    "GRP": "root",
 *    "HOME": "/root",
 *    "MY_GRPS": ["root"],
 *    "LOGIN": 1752109212401,
 *    "ABC": "100",
 *    "SALTED_PASSWD": true,
 *    "THEME": "light",
 *    "PWD": "~",
 *    "APP_HOME": "/rs/ti/app/wn.manager"
 * }
 * ```
 *
 * @param input 输入服务器处理宏
 */
async function processMOC(input: string, awaitChangeSession = false) {
  // 分析宏，得到宏名称
  let pos = input.indexOf("\n");
  if (pos <= 0) {
    console.warn(`Fail to processMOC pos=${pos}:`, input);
    return;
  }
  let head = input.substring(0, pos).trim();
  let body = input.substring(pos + 1).trim();

  //console.log(`processMOC: head=[${head}]`, "\nbody\n", body);
  const fnSet: Record<
    string,
    (session: SessionStore, body: string) => Promise<void>
  > = {
    ":MACRO:update_envs": async (session: SessionStore, body: string) => {
      session.data.env = JSON5.parse(body);
    },
    ":MACRO:change_session": async (session: SessionStore, body: string) => {
      let { seid, exit, old_seid } = JSON5.parse(body);
      // 退出当前会话
      if (!seid) {
        session.resetSession();
      }
      // 切换到这个新会话
      else {
        await session.switchSession(seid, exit, old_seid);
      }
    },
  };
  let fn = fnSet[head];
  if (fn) {
    const session = useSessionStore();
    const p = Promise.resolve(fn(session, body));
    if (awaitChangeSession && head === ":MACRO:change_session") {
      await p;
    } else {
      p.catch((err) => {
        console.error(`processMOC ${head} handler fail:`, err);
      });
    }
  }
}

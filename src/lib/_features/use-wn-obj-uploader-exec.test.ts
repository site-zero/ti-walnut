import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ref, toRaw } from "vue";
import type { Ref } from "vue";
import type { WnObj } from "@site0/ti-walnut";
import { useWnObjUploader } from "./use-wn-obj-uploader";
import type {
  WnObjUploaderEmitter,
  WnObjUploaderProps,
} from "./use-wn-obj-uploader";

const h = vi.hoisted(() => ({
  walnutRef: undefined as any,
  fetchMock: vi.fn(),
  alertMock: vi.fn(),
  alertErrorMock: vi.fn(),
  resetSessionMock: vi.fn(),
  switchSessionMock: vi.fn(),
  localMap: new Map<string, string>(),
  bodyAttrs: new Map<string, string>(),
  sessionData: { env: {} as Record<string, any> },
}));

vi.mock("@site0/ti-walnut", async () => {
  const wnTypes = await import("../../_types/wn-types");
  return {
    Walnut: {
      exec: (cmd: string, opts?: Record<string, unknown>) =>
        h.walnutRef.exec(cmd, opts),
      uploadFile: (f: File, opts: unknown) => h.walnutRef.uploadFile(f, opts),
      loadBase64Data: (id: string) => h.walnutRef.loadBase64Data(id),
    },
    useSessionStore: () => ({
      data: h.sessionData,
      resetSession: h.resetSessionMock,
      switchSession: h.switchSessionMock,
    }),
    getGlobalStatus: () => ({
      Data: { value: {} },
      setData: vi.fn(),
      setProcessing: vi.fn(),
    }),
    isAjaxResult: wnTypes.isAjaxResult,
    isWnObj: wnTypes.isWnObj,
    parseObjId: (id: string) => {
      const m = /^([^:]+):([^:]+)$/.exec(id);
      return m ? { homeId: m[1], selfId: m[2] } : { selfId: id };
    },
    getWnObjIcon: () => "far-file",
    useWnObj: () => ({ fetch: vi.fn(), get: vi.fn() }),
    useUploadName: () => () => "nm",
  };
});

vi.mock("@site0/tijs", async () => {
  const { default: _ } = await import("lodash");
  return {
    Alert: h.alertMock,
    AlertError: h.alertErrorMock,
    ENV_KEYS: { TIMEZONE: "TIMEZONE", TIMEZONE_OFFSET: "TIMEZONE_OFFSET" },
    getEnv: () => undefined,
    setEnv: () => {},
    I18n: {
      text: (k: string) => k,
      textf: (k: string) => k,
      toLangKey: (l: string) => l,
      putAll: () => {},
    },
    installTiCoreI18n: () => {},
    openAppModal: () => {},
    Str: { isBlank: (s: any) => !s || !String(s).trim() },
    TiStore: {
      local: {
        getString: (k: string, dft?: string) =>
          h.localMap.has(k) ? h.localMap.get(k) : dft,
        set: (k: string, v: string) => h.localMap.set(k, String(v)),
        remove: (k: string) => h.localMap.delete(k),
      },
    },
    updateInstalledComponentsLangs: () => {},
    useObjColumns: () => [],
    useObjFields: () => [],
    Util: {
      jsonClone: <T,>(v: T): T => _.cloneDeep(v),
      filterRecordNilValue: (o: any) => o,
      appendPath: (...ps: string[]) => ps.filter(Boolean).join("/"),
    },
    appendPath: (...ps: string[]) => ps.filter(Boolean).join("/"),
    Icons: {
      parseIcon: (x: unknown) => x,
      getIcon: () => "far-file",
    },
    Tmpl: { exec: (s: string) => s },
    toGender: (g: any) => g,
  };
});

vi.mock("../../core/support", () => ({ getTimezoneOffset: () => 0 }));
vi.mock("../../core/wn-dict", () => ({ installWalnutDicts: vi.fn() }));
vi.mock("../../i18n", () => ({ installWalnutI18n: vi.fn() }));

let WnCommandHttpError: any;

function makeWnObj(id: string): WnObj {
  return { id, nm: "a.txt", race: "FILE", mime: "text/plain" };
}

function setupResponse(status: number, body: string, statusText = "") {
  return {
    status,
    ok: status >= 200 && status < 300,
    statusText,
    text: async () => body,
  };
}

function makeHook(
  propsPatch: Partial<WnObjUploaderProps> = {},
  initialObj: WnObj | undefined = makeWnObj("o1")
) {
  const props: WnObjUploaderProps = {
    upload: { target: "~/upload" },
    ...propsPatch,
  };
  const _obj: Ref<WnObj | undefined> = ref(initialObj);
  const _base64_data = ref<string | undefined>("b64");
  const emit = vi.fn();
  const api = useWnObjUploader(
    props,
    emit as unknown as WnObjUploaderEmitter,
    _obj,
    _base64_data
  );
  return { api, _obj, _base64_data, emit };
}

describe("useWnObjUploader 删除 + 真实 Walnut.exec/wnRunCommand（mock fetch）legacy/strict 矩阵", () => {
  beforeAll(async () => {
    vi.stubGlobal("document", {
      body: {
        getAttribute: (k: string) => h.bodyAttrs.get(k) ?? null,
        removeAttribute: (k: string) => {
          h.bodyAttrs.delete(k);
        },
        setAttribute: (k: string, v: string) => h.bodyAttrs.set(k, String(v)),
      },
    });
    const wsMod = await import("../../core/wn-server");
    h.walnutRef = wsMod.Walnut;
    const rcMod = await import("../../core/wn-run-command");
    WnCommandHttpError = rcMod.WnCommandHttpError;
  });

  beforeEach(() => {
    vi.useFakeTimers();
    h.fetchMock.mockReset();
    vi.stubGlobal("fetch", h.fetchMock);
    vi.stubGlobal("document", {
      body: {
        getAttribute: (k: string) => h.bodyAttrs.get(k) ?? null,
        removeAttribute: (k: string) => {
          h.bodyAttrs.delete(k);
        },
        setAttribute: (k: string, v: string) => h.bodyAttrs.set(k, String(v)),
      },
    });
    h.localMap.clear();
    h.bodyAttrs.clear();
    h.localMap.set("Walnut-Ticket", "old-ticket");
    (h.walnutRef as any)._ticket = "old-ticket";
    h.alertMock.mockReset();
    h.alertMock.mockResolvedValue(undefined);
    h.alertErrorMock.mockReset();
    // 与真实 TiJS AlertError 一致：弹窗完成后 throw reason
    h.alertErrorMock.mockImplementation(
      async (_t: string, _c: string | null, reason: unknown) => {
        throw reason;
      }
    );
    h.resetSessionMock.mockReset();
    h.switchSessionMock.mockReset();
    h.sessionData.env = {};
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("E1 legacy HTTP 200 rm：resolved 原文本字符串；先 onRemoveFile 再延迟 200ms change(null)，POST 命令串正确", async () => {
    const seq: string[] = [];
    h.fetchMock.mockImplementation(async () => {
      seq.push("fetch");
      return setupResponse(200, "removed ok");
    });
    const onRemoveFile = vi.fn(async () => {
      seq.push("cb");
      return true;
    });
    const u = makeHook({ onRemoveFile });
    await expect(u.api.doRemoveFile()).resolves.toBeUndefined();
    expect(seq).toEqual(["fetch", "cb"]);
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = h.fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/a/run/wn-term");
    expect(init.method).toBe("post");
    const body = init.body as URLSearchParams;
    expect(body.get("cmd")).toBe("rm 'id:o1'");
    expect(onRemoveFile).toHaveBeenCalledTimes(1);
    expect(h.alertErrorMock).not.toHaveBeenCalled();
    expect(u.emit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(200);
    expect(u._obj.value).toBeUndefined();
    expect(u.emit).toHaveBeenCalledTimes(1);
    expect(u.emit).toHaveBeenCalledWith("change", null);
  });

  it("E2 legacy HTTP 500 JSON 错误体（Ajax 与非 Ajax 两种 JSON）：resolved 解析对象 → onRemoveFile 仍触发 → 200ms 清本地发 change(null)，不弹窗", async () => {
    for (const errJson of [
      { ok: false, msg: "e.cmd.rm : access denied", errCode: "403" },
      { error: "internal fault", code: 500 }, // 无 ok 字段的非 Ajax JSON 错误体
    ]) {
      const raw = JSON.stringify(errJson);
      h.fetchMock.mockReset();
      h.fetchMock.mockResolvedValue(setupResponse(500, raw));
      const onRemoveFile = vi.fn(async () => true);
      const u = makeHook({ onRemoveFile });

      await expect(u.api.doRemoveFile()).resolves.toBeUndefined();
      expect(onRemoveFile).toHaveBeenCalledTimes(1);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
      expect(u._obj.value).toEqual(makeWnObj("o1")); // 200ms 前未清
      vi.advanceTimersByTime(200);
      expect(u._obj.value).toBeUndefined();
      expect(u.emit).toHaveBeenCalledWith("change", null);
    }
  });

  it("E2b legacy 非 2xx resolved 下 onRemoveFile 返回 false：远端未删成功但回调 false 仍阻止本地清理", async () => {
    h.fetchMock.mockResolvedValue(
      setupResponse(500, '{"ok":false,"msg":"e.cmd.rm : access denied"}')
    );
    const u = makeHook({ onRemoveFile: async () => false });
    await u.api.doRemoveFile();
    vi.advanceTimersByTime(500);
    expect(toRaw(u._obj.value)).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
  });

  it("E3 legacy HTTP 401 rm：完成票据与 resetSession 清理后 resolved undefined → 仍触发 onRemoveFile 与本地清理 change(null)", async () => {
    h.fetchMock.mockResolvedValue(setupResponse(401, "Unauthorized HTML"));
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    await u.api.doRemoveFile();
    expect(h.resetSessionMock).toHaveBeenCalledTimes(1);
    expect(h.localMap.has("Walnut-Ticket")).toBe(false);
    expect((h.walnutRef as any)._ticket).toBeUndefined();
    expect(h.alertErrorMock).not.toHaveBeenCalled();
    expect(onRemoveFile).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(200);
    expect(u._obj.value).toBeUndefined();
    expect(u.emit).toHaveBeenCalledWith("change", null);

    // 401 resolved undefined 下回调返回 false：票据/会话仍已清理，但本地不清理不发 change
    h.fetchMock.mockReset();
    h.fetchMock.mockResolvedValue(setupResponse(401, "Unauthorized again"));
    const u2 = makeHook({ onRemoveFile: async () => false });
    await u2.api.doRemoveFile();
    expect(h.resetSessionMock).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(500);
    expect(u2._obj.value).toEqual(makeWnObj("o1"));
    expect(u2.emit).not.toHaveBeenCalled();
  });

  it("E4 legacy HTTP 500 纯文本 rm：JSON5 解析失败，AlertError 关闭后 reject 原始字符串（非 Error），不触发回调不清理", async () => {
    const rawText = "e.cmd.rm : permission denied"; // 注意 doRemoveFile 未传 as:'json'，不走 parseLogicError
    h.fetchMock.mockResolvedValue(setupResponse(500, rawText));
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    const p = u.api.doRemoveFile();
    const assertion = expect(p).rejects.toBe(rawText);
    await assertion;
    expect(h.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(h.alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
    expect(h.alertErrorMock.mock.calls[0][1]).toContain("rm 'id:o1'");
    expect(onRemoveFile).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(u._obj.value).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
  });

  it("E5 legacy 网络 fetch reject：console.error + AlertError 后 reject 原 Error，onRemoveFile 不触发、本地不清理", async () => {
    const netErr = new Error("network unreachable");
    h.fetchMock.mockRejectedValue(netErr);
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    await expect(u.api.doRemoveFile()).rejects.toBe(netErr);
    expect(h.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(onRemoveFile).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(u._obj.value).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
  });

  it("S1 strict({strict:true}) HTTP 200：正常 resolved 原文本 → onRemoveFile → 延迟清理 change(null)", async () => {
    h.fetchMock.mockResolvedValue(setupResponse(200, "ok"));
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    await expect(u.api.doRemoveFile({ strict: true })).resolves.toBeUndefined();
    expect(onRemoveFile).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(200);
    expect(u._obj.value).toBeUndefined();
    expect(u.emit).toHaveBeenCalledWith("change", null);
  });

  it("S2 strict HTTP 500 JSON：reject WnCommandHttpError（status/body/rawBody/legacyTransportResolved），不弹窗、不触发回调、不清理", async () => {
    const raw = '{"ok":false,"msg":"e.cmd.rm : access denied"}';
    h.fetchMock.mockResolvedValue(setupResponse(500, raw));
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    let caught: any;
    await u.api.doRemoveFile({ strict: true }).catch((e) => {
      caught = e;
    });
    expect(caught).toBeInstanceOf(WnCommandHttpError);
    expect(caught.status).toBe(500);
    expect(caught.rawBody).toBe(raw);
    expect(caught.body).toEqual({ ok: false, msg: "e.cmd.rm : access denied" });
    expect(caught.legacyTransportResolved).toBe(true);
    expect(h.alertErrorMock).not.toHaveBeenCalled();
    expect(onRemoveFile).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(u._obj.value).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
    expect(u.api.Progress.value).toBeLessThan(1); // 未走到 rm 后的 _progress=1
  });

  it("S3 strict HTTP 500 纯文本：先弹 Fail To Process，弹窗 settle 前 doRemoveFile 不 settle，随后 reject WnCommandHttpError(alerted=true)", async () => {
    const rawText = "e.cmd.rm : permission denied";
    h.fetchMock.mockResolvedValue(setupResponse(500, rawText));
    let closeAlert!: (err: unknown) => void;
    h.alertErrorMock.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          closeAlert = reject;
        })
    );
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    let settled = false;
    const p = u.api
      .doRemoveFile({ strict: true })
      .catch((e) => {
        settled = true;
        return e;
      });
    for (let i = 0; i < 10 && h.alertErrorMock.mock.calls.length === 0; i++) {
      await Promise.resolve();
    }
    expect(h.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false); // 弹窗未关闭，Promise 仍挂起
    expect(h.alertErrorMock).toHaveBeenCalledTimes(1);

    const alertReason = new Error("modal closed");
    closeAlert(alertReason); // 模拟真实 AlertError 关闭时 throw reason；alertErrorSafe 接住
    const err = await p;
    expect(err).toBeInstanceOf(WnCommandHttpError);
    expect(err.status).toBe(500);
    expect(err.rawBody).toBe(rawText);
    expect(err.alerted).toBe(true);
    expect(err.legacyTransportResolved).toBeUndefined(); // 纯文本 strict 非 JSON 分支不打此标
    expect(onRemoveFile).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(u._obj.value).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
  });

  it("S4 strict HTTP 401：同样清票据与 resetSession，但 reject WnCommandHttpError(status=401)，不触发回调不清理", async () => {
    h.fetchMock.mockResolvedValue(setupResponse(401, "Unauthorized"));
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    let caught: any;
    await u.api.doRemoveFile({ strict: true }).catch((e) => {
      caught = e;
    });
    expect(caught).toBeInstanceOf(WnCommandHttpError);
    expect(caught.status).toBe(401);
    expect(caught.legacyTransportResolved).toBe(true);
    expect(h.resetSessionMock).toHaveBeenCalledTimes(1);
    expect(h.localMap.has("Walnut-Ticket")).toBe(false);
    expect(h.alertErrorMock).not.toHaveBeenCalled();
    expect(onRemoveFile).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(u._obj.value).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
  });

  it("S5 strict 下远端 rm 成功后 onRemoveFile 返回 false：回调 false 语义与 legacy 完全一致（不撤销远端、不本地清理）", async () => {
    h.fetchMock.mockResolvedValue(setupResponse(200, "ok"));
    const onRemoveFile = vi.fn(async () => false);
    const u = makeHook({ onRemoveFile });
    await u.api.doRemoveFile({ strict: true });
    vi.advanceTimersByTime(1000);
    expect(onRemoveFile).toHaveBeenCalledTimes(1);
    expect(u._obj.value).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
  });

  it("S6 strict 网络 fetch reject（非 abort）：alertErrorSafe 弹窗后 reject 原 Error 引用，不触发回调不清理", async () => {
    const netErr = new Error("strict network down");
    h.fetchMock.mockRejectedValue(netErr);
    h.alertErrorMock.mockImplementationOnce(async () => {
      // 即使自定义/测试弹窗 resolve，alertErrorSafe 后仍 throw reason
    });
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    await expect(u.api.doRemoveFile({ strict: true })).rejects.toBe(netErr);
    expect(h.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(h.alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
    expect(onRemoveFile).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(u._obj.value).toEqual(makeWnObj("o1"));
    expect(u.emit).not.toHaveBeenCalled();
  });

  it("X1 取消与删除组合：abortUpload 不中止 rm 的 fetch（无 signal），rm 仍按 legacy 走完回调与清理", async () => {
    let resolveFetch!: (v: unknown) => void;
    h.fetchMock.mockImplementation(
      () => new Promise((res) => (resolveFetch = res))
    );
    const onRemoveFile = vi.fn(async () => true);
    const u = makeHook({ onRemoveFile });
    const pRm = u.api.doRemoveFile();
    // rm 进行中调用上传取消：abortUpload 只作用 lastAbort 上传控制器
    u.api.abortUpload();
    const [, init] = h.fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.signal ?? undefined).toBeUndefined(); // doRemoveFile 未给 rm 传 signal
    resolveFetch(setupResponse(200, "ok"));
    await pRm;
    expect(onRemoveFile).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(200);
    expect(u._obj.value).toBeUndefined();
    expect(u.emit).toHaveBeenCalledWith("change", null);
  });

  it("X2 取消与删除组合：旧上传在 doRemoveFile 延迟窗口前被取消 settle，不影响删除定时器，也不额外多发 change", async () => {
    h.fetchMock.mockResolvedValue(setupResponse(200, "ok"));
    vi.spyOn(h.walnutRef, "uploadFile").mockImplementation(
      (...args: unknown[]) =>
        new Promise((_resolve, reject) => {
          const opts = args[1] as { signal?: AbortSignal };
          opts.signal?.addEventListener("abort", () => {
            reject(new DOMException("The upload was aborted", "AbortError"));
          });
        })
    );
    const u = makeHook({ onRemoveFile: async () => true });
    const { api, _obj, emit } = {
      api: u.api,
      _obj: u._obj,
      emit: u.emit,
    };

    // 模拟一个在途上传（使用当前 controller signal），随后启动删除并立即取消上传
    const uploadP = api.doUpload(new File(["x"], "x.txt"));
    const rmP = api.doRemoveFile();
    api.abortUpload();
    await rmP;
    vi.advanceTimersByTime(200);
    await uploadP;
    vi.advanceTimersByTime(1000);

    // change(null) 只发一次（删除清理），取消的上传不发 fail/change
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith("change", null);
    expect(_obj.value).toBeUndefined();
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
  });
});

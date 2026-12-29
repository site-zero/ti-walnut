import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "vue";

const h = vi.hoisted(() => ({
  useSessionStore: undefined as any,
  walnutRef: undefined as any,
  localMap: new Map<string, string>(),
  bodyAttrs: new Map<string, string>(),
  envMap: {} as Record<string, any>,
  alertErrorMock: vi.fn(),
  alertMock: vi.fn(),
  reloadSpy: vi.fn(),
  setDataSpy: vi.fn(),
  setProcessingSpy: vi.fn(),
}));

vi.mock("@site0/ti-walnut", () => ({
  useSessionStore: (...args: any[]) => h.useSessionStore(...args),
  getGlobalStatus: () => ({
    setData: h.setDataSpy,
    setProcessing: h.setProcessingSpy,
  }),
  toWnRoles: (roles: any) => roles || {},
  toWnUserRace: (r: any) => r || "USER",
  isAjaxResult: (re: any) => !!re && typeof re.ok === "boolean",
  isWnObj: (o: any) => !!o && typeof o.id === "string",
  useUploadName: () => () => "nm",
}));

vi.mock("@site0/tijs", () => ({
  Alert: h.alertMock,
  AlertError: h.alertErrorMock,
  ENV_KEYS: { TIMEZONE: "TIMEZONE", TIMEZONE_OFFSET: "TIMEZONE_OFFSET" },
  getEnv: (k: string) => h.envMap[k],
  setEnv: (k: string, v: any) => {
    h.envMap[k] = v;
  },
  I18n: {
    textf: (k: string) => k,
    toLangKey: (l: string) => l,
    putAll: () => {},
  },
  installTiCoreI18n: () => {},
  openAppModal: () => {},
  Str: { isBlank: (s: any) => !s || !String(s).trim() },
  TiStore: {
    local: {
      getString: (k: string, dft?: any) =>
        h.localMap.has(k) ? h.localMap.get(k) : dft,
      set: (k: string, v: any) => {
        h.localMap.set(k, String(v));
      },
      remove: (k: string) => {
        h.localMap.delete(k);
      },
    },
  },
  updateInstalledComponentsLangs: () => {},
  useObjColumns: () => [],
  useObjFields: () => [],
  Util: {
    filterRecordNilValue: (o: any) => o,
    appendPath: (...ps: string[]) => ps.filter(Boolean).join("/"),
  },
  appendPath: (...ps: string[]) => ps.filter(Boolean).join("/"),
  Icons: {},
  Tmpl: { exec: (s: string) => s },
  toGender: (g: any) => g,
}));

vi.mock("../../core", () => ({
  get Walnut() {
    return h.walnutRef;
  },
}));

vi.mock("./support", () => ({ getTimezoneOffset: () => 0 }));
vi.mock("./wn-dict", () => ({ installWalnutDicts: vi.fn() }));
vi.mock("../i18n", () => ({ installWalnutI18n: vi.fn() }));

let WalnutServer: any;
let Walnut: any;
let useSessionStore: any;
let WnCommandHttpError: any;

function setupDocumentAndWindow() {
  const body = {
    getAttribute: (k: string) =>
      h.bodyAttrs.has(k) ? h.bodyAttrs.get(k)! : null,
    setAttribute: (k: string, v: string) => {
      h.bodyAttrs.set(k, String(v));
    },
    removeAttribute: (k: string) => {
      h.bodyAttrs.delete(k);
    },
  };
  vi.stubGlobal("document", { body });
  vi.stubGlobal("window", { location: { reload: h.reloadSpy } });
}

describe("Walnut 401 真实端到端清理与刷新不复活（W-SERVER）", () => {
  beforeAll(async () => {
    setupDocumentAndWindow();
    const wsMod = await import("./wn-server");
    WalnutServer = wsMod.WalnutServer;
    Walnut = wsMod.Walnut;
    h.walnutRef = Walnut;
    const ssMod = await import("../lib/_store/use-session.store");
    useSessionStore = ssMod.useSessionStore;
    h.useSessionStore = useSessionStore;
    const rcMod = await import("./wn-run-command");
    WnCommandHttpError = rcMod.WnCommandHttpError;
  });

  beforeEach(() => {
    setupDocumentAndWindow();
    h.localMap.clear();
    h.bodyAttrs.clear();
    for (const k of Object.keys(h.envMap)) delete h.envMap[k];
    h.reloadSpy.mockClear();
    h.setDataSpy.mockClear();
    h.setProcessingSpy.mockClear();
    h.alertMock.mockReset();
    h.alertMock.mockResolvedValue(undefined);
    h.alertErrorMock.mockReset();
    h.alertErrorMock.mockImplementation(async (_t: string, _c: any, r: any) => {
      throw r;
    });

    const session = useSessionStore();
    session.resetSession({ keepCoreTicket: true });
    session.data.parentTicket = undefined;
    session.data.childTicket = undefined;
    session.data.errCode = undefined;
    session.data.timezone = "GMT+8";
    Walnut.saveTicketToLocal(undefined);
    h.localMap.clear();
    h.bodyAttrs.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function seedOldSession() {
    h.localMap.set("Walnut-Ticket", "old-tk");
    h.localMap.set("THEME", "dark");
    h.bodyAttrs.set("session-ticket", "old-tk");
    (Walnut as any)._ticket = "old-tk";
    const session = useSessionStore();
    session.data.ticket = "old-tk";
    session.data.me = { loginName: "alice" } as any;
    session.data.loginName = "alice";
    session.data.userId = "u1";
    session.data.mainGroup = "g1";
    session.data.mainRole = "ADMIN";
    session.data.timezone = "GMT-5";
  }

  it("主验收：默认 legacy 401 清三层票据与全部 SE 身份字段，resolved undefined、不 reload、不弹窗，模拟刷新不复活且保留用户偏好", async () => {
    seedOldSession();
    const fetchMock = vi.fn().mockResolvedValue({
      status: 401,
      ok: false,
      statusText: "Unauthorized",
      text: async () => "<html>401</html>",
    });
    vi.stubGlobal("fetch", fetchMock);

    const ret = await Walnut.exec("o id:1", { as: "json" });
    expect(ret).toBeUndefined();
    expect(h.reloadSpy).not.toHaveBeenCalled();
    expect(h.alertErrorMock).not.toHaveBeenCalled();
    expect(h.alertMock).not.toHaveBeenCalled();

    expect(Walnut.hasTicket()).toBe(false);
    expect(h.localMap.has("Walnut-Ticket")).toBe(false);
    expect(h.localMap.get("THEME")).toBe("dark"); // 用户偏好未删
    expect(h.bodyAttrs.has("session-ticket")).toBe(false);

    const session = useSessionStore();
    expect(session.data.ticket).toBeUndefined();
    expect(session.data.me).toBeUndefined();
    expect(session.data.loginName).toBeUndefined();
    expect(session.data.userId).toBeUndefined();
    expect(session.data.mainGroup).toBeUndefined();
    expect(session.data.mainRole).toBeUndefined();
    expect(session.data.timezone).toBe("GMT+8");
    expect(session.hasTicket.value).toBe(false);

    // 模拟刷新：全新 WalnutServer 构造器重新读 body/local 也读不到旧票据
    const fresh = new WalnutServer();
    expect(fresh.hasTicket()).toBe(false);
    const headers = fresh.getRequestInit().headers as Record<string, string>;
    expect(
      Object.keys(headers).some((k) => k.toLowerCase() === "x-walnut-ticket")
    ).toBe(false);
    const curHeaders = Walnut.getRequestInit().headers as Record<string, string>;
    expect(
      Object.keys(curHeaders).some((k) => k.toLowerCase() === "x-walnut-ticket")
    ).toBe(false);
  });

  it("strict 401 完成同样的全清理后 reject WnCommandHttpError(status=401, legacyTransportResolved)", async () => {
    seedOldSession();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 401,
        ok: false,
        statusText: "Unauthorized",
        text: async () => "<html>401</html>",
      })
    );

    const err: any = await Walnut.exec("o id:1", {
      as: "json",
      strict: true,
    }).catch((e: any) => e);
    expect(err).toBeInstanceOf(WnCommandHttpError);
    expect(err.status).toBe(401);
    expect(err.legacyTransportResolved).toBe(true);
    expect(h.alertErrorMock).not.toHaveBeenCalled();
    expect(h.reloadSpy).not.toHaveBeenCalled();

    expect(Walnut.hasTicket()).toBe(false);
    expect(h.localMap.has("Walnut-Ticket")).toBe(false);
    expect(h.bodyAttrs.has("session-ticket")).toBe(false);
    expect(useSessionStore().data.ticket).toBeUndefined();
    expect(useSessionStore().data.me).toBeUndefined();
  });

  it("连续两个请求：第二个请求 headers 不再携带旧 X-Walnut-Ticket", async () => {
    seedOldSession();
    let secondInit: RequestInit | undefined;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(async (_url: string, init: RequestInit) => {
        // 第一个请求确实带了票据头
        expect(
          (init.headers as Record<string, string>)["X-Walnut-Ticket"]
        ).toBe("old-tk");
        return {
          status: 401,
          ok: false,
          statusText: "Unauthorized",
          text: async () => "<html>401</html>",
        };
      })
      .mockImplementationOnce(async (_url: string, init: RequestInit) => {
        secondInit = init;
        return {
          status: 200,
          ok: true,
          statusText: "OK",
          text: async () => "ok-text",
        };
      });
    vi.stubGlobal("fetch", fetchMock);

    await Walnut.exec("cmd1");
    await expect(Walnut.exec("cmd2")).resolves.toBe("ok-text");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const hdrs = (secondInit!.headers || {}) as Record<string, string>;
    expect(
      Object.keys(hdrs).some((k) => k.toLowerCase() === "x-walnut-ticket")
    ).toBe(false);
  });

  it("resetSession({ keepCoreTicket: true }) 只清 SE 与 body，保留 core/local 票据；默认 resetSession() 全清", () => {
    seedOldSession();
    const session = useSessionStore();

    const ret: void = session.resetSession({ keepCoreTicket: true });
    expect(ret).toBeUndefined();
    expect(ret).not.toBeInstanceOf(Promise);
    expect(session.data.ticket).toBeUndefined();
    expect(session.data.loginName).toBeUndefined();
    expect(h.bodyAttrs.has("session-ticket")).toBe(false);
    expect(Walnut.hasTicket()).toBe(true);
    expect(h.localMap.get("Walnut-Ticket")).toBe("old-tk");

    session.resetSession();
    expect(Walnut.hasTicket()).toBe(false);
    expect(h.localMap.has("Walnut-Ticket")).toBe(false);
  });

  it("fetchMySession !re.ok + reload 失败链：票据/local/SE 均清理且 appLoading 恢复 false", async () => {
    seedOldSession();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        statusText: "OK",
        text: async () => JSON.stringify({ ok: false, errCode: "e.se.noexists" }),
      })
    );

    const session = useSessionStore();
    await session.reload(vi.fn(async () => {}));
    expect(Walnut.hasTicket()).toBe(false);
    expect(h.localMap.has("Walnut-Ticket")).toBe(false);
    expect(session.data.ticket).toBeUndefined();
    expect(session.data.me).toBeUndefined();
    expect(session.data.loginName).toBeUndefined();
    expect(session.hasTicket.value).toBe(false);
    expect(h.setDataSpy.mock.calls).toEqual([
      [{ appLoading: true }],
      [{ appLoading: false }],
    ]);
  });
});

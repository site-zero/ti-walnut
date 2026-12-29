import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionStore } from "./use-session.store";

const h = vi.hoisted(() => ({
  walnutMock: {
    saveTicketToLocal: vi.fn(),
    signInToDomain: vi.fn(),
    fetchMySession: vi.fn(),
    signOut: vi.fn(),
    fetchAjax: vi.fn(),
  },
  glStatus: {
    setData: vi.fn(),
    setProcessing: vi.fn(),
  },
  useGlobalStatusSpy: vi.fn(),
  alertMock: vi.fn(),
  bodyAttrs: new Map<string, string>(),
}));

vi.mock("@site0/ti-walnut", () => ({
  toWnRoles: (roles: any) => roles || {},
  toWnUserRace: (r: any) => r || "USER",
  getGlobalStatus: () => h.glStatus,
  useGlobalStatus: h.useGlobalStatusSpy,
}));

vi.mock("../../core", () => ({
  Walnut: h.walnutMock,
}));

vi.mock("@site0/tijs", () => ({
  Alert: h.alertMock,
  toGender: (g: any) => g,
  appendPath: (...ps: string[]) => ps.filter(Boolean).join("/"),
  Icons: {},
  Tmpl: { exec: (s: string) => s },
}));

function stubBody() {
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
}

function fillIdentity(session: ReturnType<typeof useSessionStore>) {
  session.data.ticket = "tk";
  session.data.parentTicket = "ptk";
  session.data.childTicket = "ctk";
  session.data.me = { loginName: "u1" } as any;
  session.data.env = { PWD: "/x" };
  session.data.loginAt = new Date(123);
  session.data.expireAt = new Date(456);
  session.data.homePath = "/h";
  session.data.theme = "dark";
  session.data.lang = "en";
  session.data.loginName = "u1";
  session.data.userId = "id1";
  session.data.mainGroup = "g1";
  session.data.mainRole = "ADMIN" as any;
  session.data.errCode = "e.old";
  session.data.timezone = "GMT-5";
}

describe("useSessionStore 会话重置与全局状态契约（W-SERVER）", () => {
  beforeEach(() => {
    h.bodyAttrs.clear();
    stubBody();
    vi.stubGlobal("alert", vi.fn());
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.walnutMock.saveTicketToLocal.mockReset();
    h.walnutMock.signInToDomain.mockReset();
    h.walnutMock.fetchMySession.mockReset();
    h.walnutMock.signOut.mockReset();
    h.walnutMock.fetchAjax.mockReset();
    h.glStatus.setData.mockReset();
    h.glStatus.setProcessing.mockReset();
    h.useGlobalStatusSpy.mockReset();
    h.alertMock.mockReset();
    h.alertMock.mockResolvedValue(undefined);

    const session = useSessionStore();
    session.data.env = {};
    session.data.parentTicket = undefined;
    session.data.childTicket = undefined;
    session.data.errCode = undefined;
    session.data.timezone = "GMT+8";
    session.data.ticket = undefined;
    session.data.me = undefined;
    session.data.loginName = undefined;
    session.data.userId = undefined;
    session.data.mainGroup = undefined;
    session.data.mainRole = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("resetSession() 默认同步清空全部身份字段、timezone 复位 GMT+8、清 body 属性并清 core/local 票据", () => {
    const session = useSessionStore();
    fillIdentity(session);
    h.bodyAttrs.set("session-ticket", "tk");

    const ret: void = session.resetSession();
    expect(ret).toBeUndefined();
    expect(ret).not.toBeInstanceOf(Promise);

    expect(session.data.ticket).toBeUndefined();
    expect(session.data.parentTicket).toBeUndefined();
    expect(session.data.childTicket).toBeUndefined();
    expect(session.data.me).toBeUndefined();
    expect(session.data.env).toEqual({});
    expect(session.data.loginAt).toBeUndefined();
    expect(session.data.expireAt).toBeUndefined();
    expect(session.data.homePath).toBeUndefined();
    expect(session.data.theme).toBeUndefined();
    expect(session.data.lang).toBeUndefined();
    expect(session.data.loginName).toBeUndefined();
    expect(session.data.userId).toBeUndefined();
    expect(session.data.mainGroup).toBeUndefined();
    expect(session.data.mainRole).toBeUndefined();
    expect(session.data.errCode).toBeUndefined();
    expect(session.data.timezone).toBe("GMT+8");
    expect(h.bodyAttrs.has("session-ticket")).toBe(false);
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledTimes(1);
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledWith(undefined);
  });

  it("resetSession({ keepCoreTicket: true }) 保留 core/local 票据只清 SE 与 body；直接当事件回调传 Event-like 对象不误判", () => {
    const session = useSessionStore();
    fillIdentity(session);
    h.bodyAttrs.set("session-ticket", "tk");

    session.resetSession({ keepCoreTicket: true });
    expect(h.walnutMock.saveTicketToLocal).not.toHaveBeenCalled();
    expect(session.data.ticket).toBeUndefined();
    expect(h.bodyAttrs.has("session-ticket")).toBe(false);

    // 当作 DOM 事件回调直接传入 event 对象：keepCoreTicket 不为 true，走默认全清
    fillIdentity(session);
    session.resetSession(new Event("click") as any);
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledTimes(1);
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledWith(undefined);
  });

  it("signIn 使用 getGlobalStatus()（autoReset:false）而非 useGlobalStatus()，await afterOk 并在 finally 恢复 processing", async () => {
    const session = useSessionStore();
    session.data.errCode = "e.prev";
    h.walnutMock.signInToDomain.mockResolvedValueOnce({
      ok: true,
      data: {
        ticket: "t-new",
        me: { loginName: "bob", login: 1700000000000 },
        expi: 1800000000000,
        envs: { PWD: "/home/bob", TIMEZONE: "GMT+8" },
        grp: "dev",
      },
    });

    let releaseAfterOk!: () => void;
    const afterOkDeferred = new Promise<void>((r) => {
      releaseAfterOk = r;
    });
    const afterOk = vi.fn(() => afterOkDeferred);
    const order: string[] = [];
    h.glStatus.setProcessing.mockImplementation((v: any) => {
      order.push(`setProcessing:${String(v)}`);
    });
    afterOk.mockImplementationOnce(() => {
      order.push("afterOk:start");
      return afterOkDeferred.then(() => {
        order.push("afterOk:end");
      });
    });

    let signInSettled = false;
    const p = session.signIn({ username: "bob", password: "pw" }, afterOk).then(() => {
      signInSettled = true;
    });

    await vi.waitFor(() => {
      expect(h.glStatus.setProcessing).toHaveBeenCalledWith("正在执行登录");
      expect(afterOk).toHaveBeenCalledTimes(1);
    });
    expect(signInSettled).toBe(false);
    releaseAfterOk();
    await p;
    expect(signInSettled).toBe(true);

    expect(h.useGlobalStatusSpy).not.toHaveBeenCalled();
    expect(order).toEqual([
      "setProcessing:正在执行登录",
      "afterOk:start",
      "afterOk:end",
      "setProcessing:false",
    ]);
    expect(session.data.ticket).toBe("t-new");
    expect(session.data.errCode).toBeUndefined();
  });

  it("signIn 失败（re.ok=false）设 SE.errCode、不调 afterOk、finally 恢复 processing 且 resolved undefined", async () => {
    const session = useSessionStore();
    h.walnutMock.signInToDomain.mockResolvedValueOnce({
      ok: false,
      errCode: "e.login.bad",
    });
    const afterOk = vi.fn(async () => {});

    await expect(
      session.signIn({ username: "bob", password: "bad" }, afterOk)
    ).resolves.toBeUndefined();
    expect(session.data.errCode).toBe("e.login.bad");
    expect(afterOk).not.toHaveBeenCalled();
    expect(h.useGlobalStatusSpy).not.toHaveBeenCalled();
    expect(h.glStatus.setProcessing.mock.calls).toEqual([
      ["正在执行登录"],
      [false],
    ]);
  });

  it("reload 使用 getGlobalStatus() 不触发 autoReset，成功 afterOk、失败完整 resetSession，finally 恢复 appLoading:false", async () => {
    const session = useSessionStore();
    const afterOk = vi.fn(async () => {});
    h.walnutMock.fetchMySession.mockResolvedValueOnce({
      ok: true,
      data: {
        ticket: "t-reload",
        me: { loginName: "alice", login: 1 },
        expi: 2,
        envs: { PWD: "/" },
      },
    });

    await session.reload(afterOk);
    expect(h.useGlobalStatusSpy).not.toHaveBeenCalled();
    expect(afterOk).toHaveBeenCalledTimes(1);
    expect(h.glStatus.setData.mock.calls).toEqual([
      [{ appLoading: true }],
      [{ appLoading: false }],
    ]);
    expect(session.data.ticket).toBe("t-reload");

    // 失败：完整清理 SE 与 core/local 票据
    h.glStatus.setData.mockClear();
    h.walnutMock.saveTicketToLocal.mockClear();
    fillIdentity(session);
    h.walnutMock.fetchMySession.mockResolvedValueOnce({ ok: false });
    const afterOkFail = vi.fn(async () => {});
    await session.reload(afterOkFail);
    expect(afterOkFail).not.toHaveBeenCalled();
    expect(session.data.ticket).toBeUndefined();
    expect(session.data.loginName).toBeUndefined();
    expect(session.data.errCode).toBeUndefined();
    expect(session.data.timezone).toBe("GMT+8");
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledWith(undefined);
    expect(h.useGlobalStatusSpy).not.toHaveBeenCalled();
    expect(h.glStatus.setData.mock.calls).toEqual([
      [{ appLoading: true }],
      [{ appLoading: false }],
    ]);
  });
});

describe("signOut / switchSession 不回归冒烟（W-SERVER）", () => {
  beforeEach(() => {
    h.bodyAttrs.clear();
    stubBody();
    h.walnutMock.saveTicketToLocal.mockReset();
    h.walnutMock.signOut.mockReset();
    h.walnutMock.fetchAjax.mockReset();
    h.glStatus.setData.mockReset();
    h.glStatus.setProcessing.mockReset();
    h.useGlobalStatusSpy.mockReset();
    h.alertMock.mockReset();
    h.alertMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("switchSession 成功写 SE 并 saveTicketToLocal；!ok 弹 warn Alert 且不覆盖票据", async () => {
    const session = useSessionStore();
    h.walnutMock.fetchAjax.mockResolvedValueOnce({
      ok: true,
      data: {
        ticket: "s2",
        me: { loginName: "bob", login: 100 },
        expi: 200,
        envs: { PWD: "/b", TIMEZONE: "GMT+8" },
      },
    });
    await session.switchSession("s2", true, "s1");
    expect(h.walnutMock.fetchAjax).toHaveBeenCalledWith("/u/ajax/chse", {
      query: { seid: "s2", exit: true, old_seid: "s1" },
    });
    expect(session.data.ticket).toBe("s2");
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledTimes(1);
    expect(h.walnutMock.saveTicketToLocal.mock.calls[0][0]).toBe("s2");

    h.walnutMock.saveTicketToLocal.mockClear();
    h.walnutMock.fetchAjax.mockResolvedValueOnce({
      ok: false,
      errCode: "e.web.u.chse.self",
      msg: "self switch",
    });
    await session.switchSession("s2", false);
    expect(h.alertMock).toHaveBeenCalledTimes(1);
    expect(h.alertMock.mock.calls[0][1]).toMatchObject({ type: "warn" });
    expect(h.walnutMock.saveTicketToLocal).not.toHaveBeenCalled();
  });

  it("signOut 无父会话走完整 resetSession 清票据；有父会话恢复父会话不清空", async () => {
    const session = useSessionStore();
    session.data.ticket = "old";
    session.data.loginName = "u";
    h.walnutMock.signOut.mockResolvedValueOnce({ ok: true, data: {} });
    await session.signOut();
    expect(session.data.ticket).toBeUndefined();
    expect(session.data.loginName).toBeUndefined();
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledWith(undefined);

    h.walnutMock.saveTicketToLocal.mockClear();
    h.walnutMock.signOut.mockResolvedValueOnce({
      ok: true,
      data: { parent: { ticket: "pt", me: { loginName: "admin" }, expi: 5, envs: {} } },
    });
    await session.signOut();
    expect(session.data.ticket).toBe("pt");
    expect(h.walnutMock.saveTicketToLocal).not.toHaveBeenCalled();
  });
});

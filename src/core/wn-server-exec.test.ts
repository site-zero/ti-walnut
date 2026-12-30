import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { wnRunCommandMock, localRemoveMock } = vi.hoisted(() => ({
  wnRunCommandMock: vi.fn(),
  localRemoveMock: vi.fn(),
}));

vi.mock("./wn-run-command", () => ({
  wnRunCommand: wnRunCommandMock,
}));

vi.mock("@site0/ti-walnut", () => ({
  getGlobalStatus: () => ({ setData: vi.fn() }),
  isAjaxResult: () => false,
  isWnObj: () => false,
  useUploadName: () => "file",
}));

vi.mock("@site0/tijs", () => ({
  TiStore: {
    local: {
      getString: () => undefined,
      set: vi.fn(),
      remove: localRemoveMock,
    },
  },
  getEnv: () => ({}),
  setEnv: () => {},
  ENV_KEYS: {},
  I18n: {},
  installTiCoreI18n: () => {},
  openAppModal: () => {},
  Str: {},
}));

vi.mock("./support", () => ({
  getTimezoneOffset: () => 0,
}));

vi.mock("./wn-dict", () => ({
  installWalnutDicts: vi.fn(),
}));

function makeFakeThis() {
  return {
    _ticket: "ticket-1",
    getUrl: vi.fn((_path: string, _params?: any) => "http://localhost/a/run/wn-term"),
    getRequestInit: vi.fn(() => ({})),
  };
}

describe("WalnutServer.exec 透传契约（独立文件专测）", () => {
  beforeEach(() => {
    wnRunCommandMock.mockReset();
    localRemoveMock.mockReset();
    vi.stubGlobal("document", {
      body: { getAttribute: () => null, removeAttribute: vi.fn() },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("默认 legacy 透传：options 含 as=json 且不含 strict:true，resolved 值原样返回", async () => {
    const { WalnutServer } = await import("./wn-server");
    const result = { ok: true, data: 1 };
    wnRunCommandMock.mockResolvedValueOnce(result);

    const opts: any = { as: "json" };
    const ret = await WalnutServer.prototype.exec.call(
      makeFakeThis(),
      "sqlx pet.query",
      opts
    );

    expect(ret).toBe(result);
    expect(wnRunCommandMock).toHaveBeenCalledTimes(1);
    const arg = wnRunCommandMock.mock.calls[0][3];
    expect(arg).toMatchObject({ as: "json" });
    expect(arg).not.toHaveProperty("strict", true);
  });

  it("默认非 2xx JSON 解析结果透传快照：底层 resolved 对象原样 resolved", async () => {
    const { WalnutServer } = await import("./wn-server");
    const legacyBody = { ok: false, errCode: "e.bean.mapping.invalid" };
    wnRunCommandMock.mockResolvedValueOnce(legacyBody);

    await expect(
      WalnutServer.prototype.exec.call(makeFakeThis(), "ooml ...", {
        as: "json",
      })
    ).resolves.toBe(legacyBody);
    expect(wnRunCommandMock.mock.calls[0][3]).not.toHaveProperty("strict", true);
  });

  it("opt-in strict:true 原样透传并透传 reject 原错误引用", async () => {
    const { WalnutServer } = await import("./wn-server");
    const httpErr = Object.assign(new Error("HTTP 500 command failed"), {
      name: "WnCommandHttpError",
      status: 500,
      rawBody: '{"ok":false}',
      legacyTransportResolved: true,
    });
    wnRunCommandMock.mockRejectedValueOnce(httpErr);

    await expect(
      WalnutServer.prototype.exec.call(makeFakeThis(), "sqlx ...", {
        as: "json",
        strict: true,
      })
    ).rejects.toBe(httpErr);
    expect(wnRunCommandMock.mock.calls[0][3]).toMatchObject({
      as: "json",
      strict: true,
    });
  });

  it("alertError:false 原样透传、不修改调用方 options，仍透传 reject", async () => {
    const { WalnutServer } = await import("./wn-server");
    const serverText = "e.cmd.not_found : o abccc";
    wnRunCommandMock.mockRejectedValueOnce(serverText);

    const opts: any = { as: "text", alertError: false };
    await expect(
      WalnutServer.prototype.exec.call(makeFakeThis(), "o abccc", opts)
    ).rejects.toBe(serverText);
    expect(wnRunCommandMock.mock.calls[0][3]).toMatchObject({
      as: "text",
      alertError: false,
    });
    expect(Object.keys(opts).sort()).toEqual(["alertError", "as"]);
  });

  it("401 clearTicket 回调注入兼容：调用后清空 fakeThis._ticket", async () => {
    const { WalnutServer } = await import("./wn-server");
    wnRunCommandMock.mockImplementationOnce(async (_url, _init, _cmd, options) => {
      options?.clearTicket?.();
      return undefined;
    });

    const fakeThis = makeFakeThis();
    await expect(
      WalnutServer.prototype.exec.call(fakeThis, "o id:abc", { as: "json" })
    ).resolves.toBeUndefined();
    expect(wnRunCommandMock.mock.calls[0][3].clearTicket).toBeTypeOf("function");
    expect(fakeThis._ticket).toBeUndefined();
  });
});

describe("WalnutServer.exec clearTicket 非突变与链式包装（W-SERVER）", () => {
  beforeEach(() => {
    wnRunCommandMock.mockReset();
    localRemoveMock.mockReset();
    vi.stubGlobal("document", {
      body: { getAttribute: () => null, removeAttribute: vi.fn() },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("SE-1: 不突变调用方 options 对象，内部清理在前、用户 clearTicket 在后且不丢用户回调", async () => {
    const { WalnutServer } = await import("./wn-server");
    const userCb = vi.fn();
    const opts: any = { as: "json", clearTicket: userCb };
    const origRef = opts.clearTicket;

    wnRunCommandMock.mockImplementationOnce(async (_u, _i, _c, o) => {
      o.clearTicket();
      return "ok";
    });
    const fakeThis = makeFakeThis();
    fakeThis._ticket = "ticket-1";

    await expect(
      WalnutServer.prototype.exec.call(fakeThis, "o id:1", opts)
    ).resolves.toBe("ok");

    expect(opts.clearTicket).toBe(userCb);
    expect(opts.clearTicket).toBe(origRef);
    expect(Object.keys(opts).sort()).toEqual(["as", "clearTicket"]);

    // 上面已触发一次，先清零再独立检查顺序
    localRemoveMock.mockClear();
    userCb.mockClear();
    const order: string[] = [];
    localRemoveMock.mockImplementationOnce(() => {
      order.push("local-remove");
    });
    userCb.mockImplementationOnce(() => {
      expect(fakeThis._ticket).toBeUndefined();
      expect(localRemoveMock).toHaveBeenCalledTimes(1);
      order.push("user-cb");
    });
    const passed = wnRunCommandMock.mock.calls[0][3];
    expect(passed).not.toBe(opts);
    passed.clearTicket();
    expect(fakeThis._ticket).toBeUndefined();
    expect(localRemoveMock).toHaveBeenCalledTimes(1);
    expect(localRemoveMock).toHaveBeenCalledWith("Walnut-Ticket");
    expect(userCb).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["local-remove", "user-cb"]);
  });

  it("SE-2: 同一 options 对象复用两次 exec 不会嵌套累积 clearTicket", async () => {
    const { WalnutServer } = await import("./wn-server");
    const userCb = vi.fn();
    const opts: any = { as: "json", clearTicket: userCb };

    wnRunCommandMock.mockImplementation(async (_u, _i, _c, o) => {
      o.clearTicket();
      return "ok";
    });

    await WalnutServer.prototype.exec.call(makeFakeThis(), "o id:1", opts);
    expect(userCb).toHaveBeenCalledTimes(1);
    expect(localRemoveMock).toHaveBeenCalledTimes(1);

    await WalnutServer.prototype.exec.call(makeFakeThis(), "o id:2", opts);
    expect(userCb).toHaveBeenCalledTimes(2);
    expect(localRemoveMock).toHaveBeenCalledTimes(2);
    expect(opts.clearTicket).toBe(userCb);
  });
});

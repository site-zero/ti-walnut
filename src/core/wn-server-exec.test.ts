import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { wnRunCommandMock } = vi.hoisted(() => ({
  wnRunCommandMock: vi.fn(),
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
      remove: vi.fn(),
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
    vi.stubGlobal("document", {
      body: { getAttribute: () => null },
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

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import _forOwn from "lodash/forOwn";

const { localMap } = vi.hoisted(() => ({
  localMap: new Map<string, string>(),
}));

vi.mock("@site0/ti-walnut", () => ({
  getGlobalStatus: () => ({ setData: vi.fn() }),
  isAjaxResult: () => false,
  isWnObj: () => false,
  useUploadName: () => () => "nm",
}));

vi.mock("@site0/tijs", () => ({
  Alert: vi.fn(),
  TiStore: {
    local: {
      getString: (k: string, dft?: any) =>
        localMap.has(k) ? localMap.get(k) : dft,
      set: (k: string, v: string) => localMap.set(k, v),
      remove: (k: string) => localMap.delete(k),
    },
  },
  getEnv: () => undefined,
  setEnv: () => {},
  ENV_KEYS: {},
  I18n: { textf: (k: string) => k },
  installTiCoreI18n: () => {},
  openAppModal: () => {},
  Str: {},
  Util: { filterRecordNilValue: (o: any) => o },
}));

vi.mock("./support", () => ({ getTimezoneOffset: () => 0 }));
vi.mock("./wn-dict", () => ({ installWalnutDicts: vi.fn() }));
vi.mock("../i18n", () => ({ installWalnutI18n: vi.fn() }));
vi.mock("./wn-run-command", () => ({ wnRunCommand: vi.fn() }));

let WalnutServer: any;
let inst: any;

describe("getRequestInit headers 合并与 signal 优先级（W-SERVER）", () => {
  beforeAll(async () => {
    vi.stubGlobal("document", {
      body: { getAttribute: () => null, removeAttribute: () => {} },
    });
    ({ WalnutServer } = await import("./wn-server"));
  });

  beforeEach(() => {
    vi.stubGlobal("document", {
      body: { getAttribute: () => null, removeAttribute: () => {} },
    });
    localMap.clear();
    inst = new WalnutServer();
    inst._ticket = "tk";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("H-1: 无自定义 headers 时输出与 legacy 逐字一致（普通对象、仅 X-Walnut-Ticket），保留 method/body/signal 结构", () => {
    const sp = new URLSearchParams("a=1");
    const init = inst.getRequestInit(undefined, { method: "post", body: sp });
    expect(init.headers).toEqual({ "X-Walnut-Ticket": "tk" });
    expect(Object.keys(init.headers)).toEqual(["X-Walnut-Ticket"]);
    expect(Object.getPrototypeOf(init.headers)).toBe(Object.prototype);
    expect(typeof (init.headers as any).forEach).toBe("undefined");
    expect(init.method).toBe("post");
    expect(init.body).toBe(sp);
    expect("signal" in init).toBe(true);
    expect(init.signal).toBeUndefined();

    inst._ticket = undefined;
    expect(inst.getRequestInit().headers).toEqual({});
  });

  it("H-2: 自定义纯对象 headers 全部保留并自动补票据头", () => {
    const init = inst.getRequestInit(undefined, {
      headers: { "X-Trace": "t1", Authorization: "Bearer x" },
    });
    expect(init.headers).toEqual({
      "X-Trace": "t1",
      Authorization: "Bearer x",
      "X-Walnut-Ticket": "tk",
    });
  });

  it("H-3: 数组元组大小写变体归并：只剩 1 个键、首拼写保留、后值覆盖", () => {
    const init = inst.getRequestInit(undefined, {
      headers: [
        ["X-Trace", "1"],
        ["x-trace", "2"],
      ],
    });
    const traceKeys = Object.keys(init.headers).filter(
      (k) => k.toLowerCase() === "x-trace"
    );
    expect(traceKeys).toEqual(["X-Trace"]);
    expect((init.headers as any)["X-Trace"]).toBe("2");
  });

  it("H-4: Headers 实例正确展开，自定义任意大小写 x-walnut-ticket 优先于自动票据且不产生双变体", () => {
    const custom = new Headers({ "X-A": "a1", "X-Walnut-Ticket": "custom-tk" });
    const init = inst.getRequestInit(undefined, { headers: custom });
    const hdrs = init.headers as Record<string, string>;
    const ticketKeys = Object.keys(hdrs).filter(
      (k) => k.toLowerCase() === "x-walnut-ticket"
    );
    expect(ticketKeys).toHaveLength(1);
    expect(hdrs[ticketKeys[0]]).toBe("custom-tk");
    expect(Object.values(hdrs)).toContain("a1");

    // 纯对象小写自定义票据头同样优先
    const init2 = inst.getRequestInit(undefined, {
      headers: { "x-walnut-ticket": "lower-tk" },
    });
    expect(Object.keys(init2.headers!)).toEqual(["x-walnut-ticket"]);
    expect((init2.headers as any)["x-walnut-ticket"]).toBe("lower-tk");
  });

  it("H-5: 无服务层 _ticket 时自定义票据头保留且不自动添加", () => {
    inst._ticket = "";
    const init = inst.getRequestInit(undefined, {
      headers: { "x-walnut-ticket": "mine", "X-Other": "o" },
    });
    expect(init.headers).toEqual({
      "x-walnut-ticket": "mine",
      "X-Other": "o",
    });
    inst._ticket = undefined;
    const init3 = inst.getRequestInit();
    expect(init3.headers).toEqual({});
  });

  it("H-6: signal 优先第一参，第一参 undefined 时回退 options.signal", () => {
    const sig1 = new AbortController().signal;
    const sig2 = new AbortController().signal;
    expect(inst.getRequestInit(sig1, { signal: sig2 }).signal).toBe(sig1);
    expect(inst.getRequestInit(undefined, { signal: sig2 }).signal).toBe(sig2);
    expect(inst.getRequestInit(sig1).signal).toBe(sig1);
    expect(inst.getRequestInit().signal).toBeUndefined();
  });

  it("H-7: _.forOwn 可完整遍历返回的 headers（uploadFile setRequestHeader 不漏头）", () => {
    const init = inst.getRequestInit(undefined, {
      headers: { "X-Custom": "yes" },
    });
    const seen: Record<string, unknown> = {};
    _forOwn(init.headers, (val, key) => {
      seen[key] = val;
    });
    expect(seen).toEqual(init.headers);
    expect(seen["X-Walnut-Ticket"]).toBe("tk");
    expect(seen["X-Custom"]).toBe("yes");
  });
});

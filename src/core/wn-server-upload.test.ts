import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { localMap } = vi.hoisted(() => ({
  localMap: new Map<string, string>(),
}));

vi.mock("@site0/ti-walnut", () => ({
  getGlobalStatus: () => ({ setData: vi.fn() }),
  isAjaxResult: (re: any) => !!re && typeof re.ok === "boolean",
  isWnObj: (o: any) => !!o && typeof o.id === "string",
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

class FakeXHR {
  static instances: FakeXHR[] = [];
  static ctorCount = 0;

  readyState = 0;
  status = 0;
  responseText = "";
  method = "";
  url = "";
  headers: Record<string, string> = {};
  sent: any[] = [];
  openCalls = 0;
  sendCalls = 0;
  aborts = 0;
  upload = { addEventListener: vi.fn() };
  onreadystatechange: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXHR.ctorCount++;
    FakeXHR.instances.push(this);
  }

  open(method: string, url: string, _async: boolean) {
    this.openCalls++;
    this.method = method;
    this.url = url;
  }

  setRequestHeader(k: string, v: string) {
    this.headers[k] = String(v);
  }

  send(body: any) {
    this.sendCalls++;
    this.sent.push(body);
  }

  abort() {
    this.aborts++;
    // 模拟浏览器顺序：先 readyState=4 触发 readystatechange，再触发 onabort
    this.readyState = 4;
    this.responseText = "";
    this.onreadystatechange?.();
    this.onabort?.();
    this.readyState = 0;
  }

  respond(status: number, body: string) {
    this.status = status;
    this.responseText = body;
    this.readyState = 4;
    this.onreadystatechange?.();
  }
}

let WalnutServer: any;
let inst: any;

function makeFile(name = "note.txt", type = "text/plain"): File {
  return new File(["hello content"], name, { type });
}

describe("uploadFile XHR AbortSignal 与 Promise 契约（W-SERVER）", () => {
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
    FakeXHR.instances = [];
    FakeXHR.ctorCount = 0;
    localMap.clear();
    localMap.set("Walnut-Ticket", "upload-tk");
    vi.stubGlobal("XMLHttpRequest", FakeXHR);
    inst = new WalnutServer();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("UP-1: 不传 signal，200 + ok:true resolves 原响应对象、不 abort、带票据头与正确 URL", async () => {
    const p = inst.uploadFile(makeFile(), { target: "/home/tmp" });
    const xhr = FakeXHR.instances[0];
    expect(xhr.openCalls).toBe(1);
    expect(xhr.sendCalls).toBe(1);
    expect(xhr.method).toBe("POST");
    expect(xhr.url).toContain("/o/save/stream?");
    expect(xhr.url).toContain("str=%2Fhome%2Ftmp");
    expect(xhr.headers["X-Walnut-Ticket"]).toBe("upload-tk");

    const body = { ok: true, data: { id: "o1", nm: "note.txt" } };
    xhr.respond(200, JSON.stringify(body));
    await expect(p).resolves.toBeDefined();
    const ret = await p;
    expect(ret).toEqual(body);
    expect(xhr.aborts).toBe(0);
  });

  it("UP-2: 非 2xx 500 reject 解析后的原响应体对象而非 Error（锁 legacy reject 形状）", async () => {
    const errBody = { ok: false, errCode: "e.upload.x", msg: "bad" };
    const p = inst.uploadFile(makeFile(), { target: "/home/tmp" });
    const xhr = FakeXHR.instances[0];
    xhr.respond(500, JSON.stringify(errBody));

    const caught = await p.catch((e: any) => e);
    expect(caught).toEqual(errBody);
    expect(caught).not.toBeInstanceOf(Error);
  });

  it("UP-3: 空响应体或非 JSON 响应体 reject SyntaxError 而非永久悬挂", async () => {
    for (const badBody of ["", "<html>err</html>"]) {
      FakeXHR.instances = [];
      const p = inst.uploadFile(makeFile(), { target: "/home/tmp" });
      const xhr = FakeXHR.instances[0];
      xhr.respond(500, badBody);

      const outcome = await Promise.race([
        p.then(
          (v: any) => ({ settled: "resolve", v }),
          (e: any) => ({ settled: "reject", e })
        ),
        new Promise((r) => setTimeout(() => r({ settled: "timeout" }), 100)),
      ]);
      expect(outcome.settled).toBe("reject");
      expect((outcome as any).e?.name).toBe("SyntaxError");
    }
  });

  it("UP-4: 上传中途 controller.abort() 真实调用 XHR.abort、reject AbortError，迟到响应与二次 abort 不改结果", async () => {
    const ac = new AbortController();
    const p = inst.uploadFile(makeFile(), {
      target: "/home/tmp",
      signal: ac.signal,
    });
    const xhr = FakeXHR.instances[0];

    ac.abort();
    const err: any = await p.catch((e: any) => e);
    expect(xhr.aborts).toBe(1);
    expect(err).toBeDefined();
    expect(err.name).toBe("AbortError");

    // 迟到响应不二次落定
    let settledAgain = false;
    xhr.respond(200, '{"ok":true,"data":{"id":"late"}}');
    await p.catch((e: any) => {
      settledAgain = true;
      expect(e.name).toBe("AbortError");
    });
    expect(settledAgain).toBe(true);

    // 再次 abort 不重复调 $req.abort()
    ac.abort();
    expect(xhr.aborts).toBe(1);
  });

  it("UP-5: abort 同步触发 readyState=4(空体) 与 onabort 同发时只以 AbortError 落定一次（不被 SyntaxError 抢占）", async () => {
    const ac = new AbortController();
    const p = inst.uploadFile(makeFile(), {
      target: "/home/tmp",
      signal: ac.signal,
    });
    const xhr = FakeXHR.instances[0];

    let resolveCount = 0;
    const tracked = p.then(
      (v: any) => {
        resolveCount++;
        return v;
      },
      (e: any) => {
        return { error: e };
      }
    );
    ac.abort();
    // 额外手动再触发一次 onabort / readystatechange
    xhr.onabort?.();
    xhr.onreadystatechange?.();

    const ret: any = await tracked;
    expect(ret.error).toBeDefined();
    expect(ret.error.name).toBe("AbortError");
    expect(resolveCount).toBe(0);
  });

  it("UP-6: 传入前 signal.aborted === true 时不 open 不 send，直接 reject AbortError", async () => {
    const ac = new AbortController();
    ac.abort();
    const p = inst.uploadFile(makeFile(), {
      target: "/home/tmp",
      signal: ac.signal,
    });

    const err: any = await p.catch((e: any) => e);
    expect(err.name).toBe("AbortError");
    const xhr = FakeXHR.instances[0];
    expect(xhr.openCalls).toBe(0);
    expect(xhr.sendCalls).toBe(0);
  });

  it("UP-7: addMeta 非空且有 obj.id 时调实例 exec 回写并 resolve {ok:true,data:newObj}；exec reject 时原引用 reject", async () => {
    const newObj = { id: "o1", tags: ["x"] };
    const execSpy = vi.spyOn(inst, "exec").mockResolvedValueOnce(newObj);

    const p = inst.uploadFile(makeFile(), {
      target: "/home/tmp",
      addMeta: { tags: ["x"] },
    });
    const xhr = FakeXHR.instances[0];
    xhr.respond(200, JSON.stringify({ ok: true, data: { id: "o1" } }));

    await expect(p).resolves.toEqual({ ok: true, data: newObj });
    expect(execSpy).toHaveBeenCalledTimes(1);
    expect(execSpy.mock.calls[0][0]).toContain("o 'id:o1' @update @json -cqn");
    expect(execSpy.mock.calls[0][1]).toEqual({
      as: "json",
      input: JSON.stringify({ tags: ["x"] }),
    });
    expect(execSpy.mock.calls[0][1]).not.toHaveProperty("strict");

    // exec reject 分支
    const upErr = new Error("meta update fail");
    execSpy.mockRejectedValueOnce(upErr);
    const p2 = inst.uploadFile(makeFile(), {
      target: "/home/tmp",
      addMeta: { tags: ["y"] },
    });
    FakeXHR.instances[FakeXHR.instances.length - 1].respond(
      200,
      JSON.stringify({ ok: true, data: { id: "o2" } })
    );
    await expect(p2).rejects.toBe(upErr);
  });

  it("UP-8: requiredPrefix 未给 prefix、accept 不匹配时在构造 XHR 前 reject Error", async () => {
    await expect(
      inst.uploadFile(makeFile("a.txt"), {
        target: "/t",
        requiredPrefix: true,
      })
    ).rejects.toBeInstanceOf(Error);
    await expect(
      inst.uploadFile(makeFile("a.txt"), {
        target: "/t",
        accept: ".png",
      })
    ).rejects.toBeInstanceOf(Error);
    expect(FakeXHR.ctorCount).toBe(0);
  });

  it("UP-9: 模拟 use-wn-obj-uploader 消费块：取消走 catch 不触发误报 fail 事件分支", async () => {
    const emittedFail: any[] = [];
    const consoleErr = vi.spyOn(console, "error").mockImplementation(() => {});
    async function consumeLikeUploader(file: File, signal: AbortSignal) {
      try {
        const reo: any = await inst.uploadFile(file, { target: "/t", signal });
        const isAjax = !!reo && typeof reo.ok === "boolean";
        if (isAjax) {
          if (reo.ok) {
            // success branch
          }
        } else {
          emittedFail.push({
            ok: false,
            msg: "e.web.obj.upload.Fail",
            data: reo,
          });
        }
      } catch (e) {
        console.error("Upload Result Fail:", e);
      }
    }

    const ac = new AbortController();
    const consumerPromise = consumeLikeUploader(makeFile(), ac.signal);
    ac.abort();
    await consumerPromise;
    expect(emittedFail).toEqual([]);
    expect(FakeXHR.instances[0].aborts).toBe(1);
  });
});

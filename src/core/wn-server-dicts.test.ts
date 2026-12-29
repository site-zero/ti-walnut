import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Node 环境下加载 WalnutServer 所需的自包含 DOM / Storage 最小桩（模块求值前就绪）。
vi.hoisted(() => {
  const g = globalThis as any;
  const mkStore = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      setItem: (k: string, v: any) => {
        m.set(k, String(v));
      },
      removeItem: (k: string) => {
        m.delete(k);
      },
      clear: () => m.clear(),
      key: (i: number) => Array.from(m.keys())[i] ?? null,
      get length() {
        return m.size;
      },
    };
  };
  if (!g.localStorage) g.localStorage = mkStore();
  if (!g.sessionStorage) g.sessionStorage = mkStore();
  if (!g.location) g.location = { href: "http://localhost/", protocol: "http:", host: "localhost" };
  const fakeEl = () => ({
    style: {},
    content: { childNodes: [] },
    classList: { add() {}, remove() {} },
    setAttribute() {},
    removeAttribute() {},
    getAttribute() {
      return null;
    },
    appendChild() {},
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 }),
  });
  if (!g.document) {
    g.document = {
      location: g.location,
      documentElement: fakeEl(),
      body: {
        getAttribute: () => null,
        removeAttribute: () => {},
        setAttribute: () => {},
        style: {},
        classList: { add() {}, remove() {} },
      },
      createElement: () => fakeEl(),
      createElementNS: () => fakeEl(),
      createTextNode: (t: string) => ({ nodeValue: t }),
      createComment: (t: string) => ({ nodeValue: t }),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {},
    };
  }
  if (!g.window) g.window = g;
});

vi.mock("@site0/tijs", () =>
  vi.importActual<typeof import("@site0/tijs")>(
    "../../node_modules/@site0/tijs/dist/tijs.es.js"
  )
);

import { Dicts } from "@site0/tijs";
import type { ServerConfig } from "../_types/wn-server-config";
import { Walnut } from "./wn-server";

let seq = 0;
function uniq(prefix: string): string {
  seq += 1;
  return `wDictInit_${prefix}_${seq}`;
}

type FetchRoute = { url: string; init?: any };

let savedConf: any;
let savedTicket: any;
let savedLoginSetup: any;

beforeEach(() => {
  savedConf = (Walnut as any)._conf;
  savedTicket = (Walnut as any)._ticket;
  savedLoginSetup = (Walnut as any)._loginSetup;
});

afterEach(() => {
  (Walnut as any)._conf = savedConf;
  (Walnut as any)._ticket = savedTicket;
  (Walnut as any)._loginSetup = savedLoginSetup;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/**
 * 本地模拟 fetch（不连真实生产后端）：
 * - `/a/login_mode`：Walnut.init 末尾 loadLoginSetup 的登录方式配置请求；
 * - `/o/content?str=...`：受保护资源内容请求；
 * - 其余（含 `load://` 经 getAppStaticPath 拼接出的公共静态 URL）：按路由表返回 JSON5 文本。
 */
function stubLocalFetch(routes: Record<string, string | (() => string | Promise<string>)>) {
  const calls: FetchRoute[] = [];
  const mock = vi.fn(async (input: any, init?: any) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith("/a/login_mode")) {
      const body = { ok: true, data: { system: "PASSWD_ONLY", domain: "PASSWD_ONLY" } };
      return {
        ok: true,
        status: 200,
        json: async () => body,
        text: async () => JSON.stringify(body),
      } as any;
    }
    if (url.includes("/o/content?str=")) {
      const u = new URL(url, "http://local.test");
      const objPath = u.searchParams.get("str") || "";
      const val = routes[objPath];
      if (val === undefined) {
        return { ok: true, status: 404, text: async () => "" } as any;
      }
      const text = typeof val === "function" ? await val() : val;
      return { ok: true, status: 200, text: async () => text } as any;
    }
    const key = Object.keys(routes).find((k) => url === k || url.endsWith(k));
    if (key !== undefined) {
      const val = routes[key];
      const text = typeof val === "function" ? await val() : val;
      return { ok: true, status: 200, text: async () => text } as any;
    }
    return { ok: true, status: 404, text: async () => "" } as any;
  });
  vi.stubGlobal("fetch", mock);
  return { mock, calls };
}

function baseConf(dicts?: string | string[]): ServerConfig {
  return {
    protocal: "http",
    host: "127.0.0.1",
    port: 8080,
    ...(dicts !== undefined ? { dicts } : {}),
  };
}

describe("Walnut.init({ dicts: 资源路径 }) 资源加载链", () => {
  it("string[] 资源路径：loadPublicContents 只拉 load:// 项，JSON5 解析后安装静态字典，最后读登录配置", async () => {
    const dictA = uniq("resA");
    const dictB = uniq("resB");
    const aText = `{
      // JSON5 行注释
      ${dictA}: {
        data: [
          { value: "txt", text: "纯文本" }, // 尾逗号
          { value: "json", text: "JSON" },
        ],
        value: "value",
        text: "text",
      },
    }`;
    const bText = `{ ${dictB}: { data: [{ value: 1, text: "一号" }], value: "value", text: "text" } }`;
    const { calls } = stubLocalFetch({
      "/dicts/public-a.json5": aText,
      "/dicts/public-b.json5": bText,
    });

    const conf = baseConf([
      "load://dicts/public-a.json5",
      "load://dicts/public-b.json5",
      "~/.domain/protected-only.json5", // 非 load://：public 阶段被 loadPublicContents 过滤
      "dicts/plain-relative.json", // 非 load://：同样在 public 阶段被过滤
    ]);
    const ret = await Walnut.init(conf);

    expect(ret).toBe(conf);
    expect(Walnut.getConfig<string[]>("dicts")).toEqual(conf.dicts);

    const urls = calls.map((c) => c.url);
    expect(urls.some((u) => u.endsWith("/dicts/public-a.json5"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/dicts/public-b.json5"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/a/login_mode"))).toBe(true);
    expect(urls.some((u) => u.includes("protected-only.json5"))).toBe(false);
    expect(urls.some((u) => u.includes("plain-relative.json"))).toBe(false);
    expect(urls.some((u) => u.includes("/o/content"))).toBe(false);

    expect(Dicts.hasDict(dictA)).toBe(true);
    expect(Dicts.hasDict(dictB)).toBe(true);
    expect((await Dicts.getDict(dictA)!.getData()).map((r: any) => r.value)).toEqual(["txt", "json"]);
    expect(await Dicts.getDict(dictB)!.getText(1)).toBe("一号");
  });

  it("dicts 传单个 string 资源路径同样可用", async () => {
    const name = uniq("singleStr");
    stubLocalFetch({
      "/dicts/single.json5": `{ ${name}: { data: [{ value: "s", text: "单字符串" }], value: "value", text: "text" } }`,
    });
    await Walnut.init(baseConf("load://dicts/single.json5"));
    expect(Dicts.hasDict(name)).toBe(true);
    expect(await Dicts.getDict(name)!.getText("s")).toBe("单字符串");
  });

  it("资源内的 data 也可以是 load:// 行数据文件：getData 触发二次 JSON5 加载并受实例非空缓存复用", async () => {
    const name = uniq("rowLoad");
    const { calls } = stubLocalFetch({
      "/dicts/setup.json5": `{ ${name}: { data: "load://dicts/rows.json5", value: "id", text: "name" } }`,
      "/dicts/rows.json5": `// rows json5\n[ { id: 7, name: "七" }, ]`,
    });
    await Walnut.init(baseConf(["load://dicts/setup.json5"]));
    const d = Dicts.getDict(name)!;

    const first = await d.getData();
    expect(first).toEqual([{ id: 7, name: "七" }]);
    const rowsFetchCount1 = calls.filter((c) => c.url.endsWith("/dicts/rows.json5")).length;
    expect(rowsFetchCount1).toBe(1);

    // 非空实例缓存命中：不再发 fetch
    await d.getData();
    expect(calls.filter((c) => c.url.endsWith("/dicts/rows.json5")).length).toBe(1);

    // force=true 重新加载行数据
    await d.getData(true);
    expect(calls.filter((c) => c.url.endsWith("/dicts/rows.json5")).length).toBe(2);
  });

  it("loadDicts('protected') 加载非 load:// 受保护路径（/o/content?str=...）并跳过 load:// 路径", async () => {
    const name = uniq("prot");
    const protectedPath = "~/.domain/protected-dicts.json5";
    const { calls } = stubLocalFetch({
      [protectedPath]: `{ ${name}: { data: [{ value: "p", text: "受保护" }], value: "value", text: "text" } }`,
    });

    (Walnut as any)._conf = baseConf(["load://dicts/public-skip.json5", protectedPath]);
    (Walnut as any)._ticket = "test-ticket-123";

    await Walnut.loadDicts("protected");
    const urls = calls.map((c) => c.url);
    expect(urls.some((u) => u.includes("/o/content?str=") && u.includes(encodeURIComponent(protectedPath)))).toBe(true);
    expect(urls.some((u) => u.endsWith("/dicts/public-skip.json5"))).toBe(false);
    expect(Dicts.hasDict(name)).toBe(true);
    expect(await Dicts.getDict(name)!.getText("p")).toBe("受保护");
  });

  it("登录后 loadMyDynmicUISettings 在有票据且配置 dicts 时触发 protected 字典加载并置 isDynamicUIReady", async () => {
    const name = uniq("myDynUi");
    const protectedPath = "~/.domain/login-dicts.json5";
    stubLocalFetch({
      [protectedPath]: `{ ${name}: { data: [{ value: 9, text: "九" }], value: "value", text: "text" } }`,
    });
    (Walnut as any)._conf = baseConf(protectedPath);
    (Walnut as any)._ticket = "ticket-after-login";
    (Walnut as any)._dynamic_ui_ready = false;

    await Walnut.loadMyDynmicUISettings();
    expect(Walnut.isDynamicUIReady).toBe(true);
    expect(Dicts.hasDict(name)).toBe(true);
    expect(await Dicts.getDict(name)!.getText(9)).toBe("九");
  });

  it("重复加载含同名静态字典的资源仍保持 first-wins；dicts 为空数组时 loadDicts 不发起 fetch", async () => {
    const name = uniq("repeatLoad");
    const text1 = `{ ${name}: { data: [{ value: "a", text: "首次" }], value: "value", text: "text" } }`;
    const { calls } = stubLocalFetch({ "/dicts/repeat.json5": text1 });

    (Walnut as any)._conf = baseConf("load://dicts/repeat.json5");
    await Walnut.loadDicts("public");
    const firstInst = Dicts.getDict(name)!;

    // 修改资源内容再次 loadDicts('public')，loadContent 未启用 options.cache，仍发起网络读取，但静态实例不替换
    const afterFirstCount = calls.length;
    await Walnut.loadDicts("public");
    expect(calls.length).toBeGreaterThan(afterFirstCount);
    expect(Dicts.getDict(name)).toBe(firstInst);

    (Walnut as any)._conf = baseConf([]);
    const beforeEmpty = calls.length;
    await Walnut.loadDicts("public");
    await Walnut.loadDicts("protected");
    expect(calls.length).toBe(beforeEmpty);
  });

  it("错误传播：字典资源 JSON5 语法错误会使 loadDicts 拒绝并使 Walnut.init reject（不被静默吞掉）", async () => {
    const { mock } = stubLocalFetch({
      "/dicts/bad.json5": `{ this is : not closed`,
    });
    (Walnut as any)._conf = baseConf("load://dicts/bad.json5");
    await expect(Walnut.loadDicts("public")).rejects.toBeTruthy();

    // 全新实例上走 init（清掉 _loginSetup 缓存确保链路一致）同样 reject
    const w2: any = Object.create(Object.getPrototypeOf(Walnut));
    Object.assign(w2, Walnut);
    w2._loginSetup = undefined;
    await expect(w2.init(baseConf("load://dicts/bad.json5"))).rejects.toBeTruthy();
    expect(mock.mock.calls.some((c) => String(c[0]).endsWith("/dicts/bad.json5"))).toBe(true);
  });
});

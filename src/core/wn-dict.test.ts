import { afterEach, describe, expect, it, vi } from "vitest";

// Node 环境下加载包根入口所需的自包含 DOM / Storage 最小桩（在模块求值前就绪）。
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

// 与仓库现有测试一致：@site0/tijs 裸包 exports.import 指向声明文件/源码入口，统一锚定已构建 dist 避免双实例与循环依赖。
vi.mock("@site0/tijs", () =>
  vi.importActual<typeof import("@site0/tijs")>(
    "../../node_modules/@site0/tijs/dist/tijs.es.js"
  )
);

import * as Root from "@site0/ti-walnut";
import type { ServerConfig, WnDictSetup } from "@site0/ti-walnut";
import { Dicts, useDict, useOptions } from "@site0/tijs";
import { Walnut } from "./wn-server";
import { installWalnutDicts as directInstallWalnutDicts } from "./wn-dict";

let seq = 0;
function uniq(prefix: string): string {
  seq += 1;
  return `wDictT_${prefix}_${seq}`;
}

function callRootInstall(dicts?: Record<string, WnDictSetup>) {
  expect(typeof (Root as Record<string, unknown>).installWalnutDicts).toBe("function");
  return (Root as unknown as { installWalnutDicts: (d?: Record<string, WnDictSetup>) => void })
    .installWalnutDicts(dicts);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("installWalnutDicts 包根公共导出与类型边界", () => {
  it("包根导出 installWalnutDicts，与 src/core/wn-dict.ts 实现为同一函数引用", () => {
    expect("installWalnutDicts" in Root).toBe(true);
    expect(typeof (Root as Record<string, unknown>).installWalnutDicts).toBe("function");
    expect(Root.installWalnutDicts).toBe(directInstallWalnutDicts);
  });

  it("保持原参数签名 dicts?: Record<string, WnDictSetup> 与 void 返回；无参/undefined 不注册且不抛错", () => {
    const sigCheck: (dicts?: Record<string, WnDictSetup>) => void = Root.installWalnutDicts;
    expect(sigCheck).toBe(directInstallWalnutDicts);
    expect(Root.installWalnutDicts()).toBeUndefined();
    expect(Root.installWalnutDicts(undefined)).toBeUndefined();
    const name = uniq("empty");
    expect(callRootInstall({ [name]: { data: [{ value: "x", text: "X" }] } })).toBeUndefined();
    expect(Dicts.hasDict(name)).toBe(true);
    expect(Dicts.getDict(uniq("neverRegistered"))).toBeUndefined();
  });

  it("类型层锁定 ServerConfig.dicts 为资源路径，installWalnutDicts 入参为 setup 映射而非原始数组", () => {
    const okSingle: ServerConfig = { protocal: "http", host: "localhost", port: 8080, dicts: "load://d.json" };
    const okArr: ServerConfig = { protocal: "http", host: "localhost", port: 8080, dicts: ["load://d.json"] };
    const inlineMap: Record<string, WnDictSetup> = { d: { data: [{ value: "1", text: "一" }] } };
    // @ts-expect-error ServerConfig.dicts 只接受资源路径 string | string[]，不接受内联 setup 映射
    const badInit: ServerConfig = { protocal: "http", host: "localhost", port: 8080, dicts: inlineMap };
    // @ts-expect-error installWalnutDicts 入参是 Record<string, WnDictSetup>，不能直接传原始数据数组
    const badArg: Record<string, WnDictSetup> = [{ value: "txt", text: "纯文本" }];
    void okSingle;
    void okArr;
    void badInit;
    void badArg;
    expect(Object.keys(inlineMap)).toEqual(["d"]);
  });
});

describe("静态字典安装、input 边界与 TiJS 消费", () => {
  it("包根路径安装静态数组字典：字段映射、DictItem 转换、默认查询与 T-DICT 缓存/文本契约", async () => {
    const name = uniq("staticArr");
    const rows = [
      { code: "txt", label: "纯文本", desc: "plain", icon: "file" },
      { code: "json", label: "JSON", desc: "json-tip", icon: "brackets" },
    ];
    expect(callRootInstall({ [name]: { data: rows, value: "code", text: "label", tip: "desc" } })).toBeUndefined();
    expect(Dicts.hasDict(name)).toBe(true);
    const d = Dicts.getDict(name)!;
    expect(d).toBeTruthy();

    const got = await d.getData();
    expect(got.map((r: any) => r.code)).toEqual(["txt", "json"]);
    // T-DICT getData 返回 cloneDeep 副本，修改返回值不污染内部缓存
    got[0].label = "被外部改写";
    const again = await d.getData();
    expect(again[0].label).toBe("纯文本");

    expect(d.getItemValue(rows[0], 0)).toBe("txt");
    expect(await d.getItem("json")).toMatchObject({ code: "json", label: "JSON" });
    expect(await d.getText("json")).toBe("JSON");
    const std = await d.getStdItem("txt");
    expect(std?.value).toBe("txt");
    expect(std?.text).toBe("纯文本");
    expect(std?.tip).toBe("plain");
    // 未命中时 getText 内部走 checkItem，reject 字符串而非 Error 实例（T-DICT 定稿契约）
    await expect(d.getText("missing")).rejects.toBe("Item NoExists: missing");

    // 未配 query 时默认 isMatched 本地匹配：按 text/value 小写包含
    const matched = await d.queryData("纯");
    expect(matched.map((r: any) => r.code)).toEqual(["txt"]);

    // 控件侧消费：useDict 与 useOptions 都能按字典名拿到同一注册实例（支持 # 或 @Dict: 前缀）
    expect(useDict({ options: `#${name}` })).toBe(d);
    expect(useDict({ options: `@Dict:${name}` })).toBe(d);
    expect(useOptions({ options: `#${name}` }).dict).toBe(d);
    // 控件侧 options 直接传原始数组时新建匿名实例，不走 Walnut 的 setup 映射语义
    expect(useOptions({ options: rows, getOptionValue: "code", getOptionText: "label" }).dict).not.toBe(d);
  });

  it("WnDictSetup.icon 数组配置经 Select Arms 生成按行匹配的取图标函数", async () => {
    const name = uniq("iconArm");
    const iconArms: NonNullable<WnDictSetup["icon"]> = [["icon-danger", { value: "err" }], "icon-default"];
    directInstallWalnutDicts({
      [name]: {
        data: [
          { value: "err", text: "错误" },
          { value: "ok", text: "正常" },
        ],
        icon: iconArms,
      },
    });
    const d = Dicts.getDict(name)!;
    expect(d.getItemIcon({ value: "err", text: "错误" })).toBe("icon-danger");
    expect(d.getItemIcon({ value: "ok", text: "正常" })).toBe("icon-default");
  });

  it("锁定静态 input 不被消费：静态 data/query/item 命令 exec 的 input 恒为 undefined", async () => {
    const name = uniq("staticInput");
    const execSpy = vi.spyOn(Walnut, "exec").mockImplementation(async (cmd: string) => {
      if (cmd.startsWith("dict rows")) return [{ id: 1, label: "A" }, { id: 2, label: "B" }] as any;
      if (cmd === "dict find kw") return [{ id: 9, label: "Found" }] as any;
      if (cmd === "dict one 42") return { id: 42, label: "Item42" } as any;
      return [] as any;
    });

    directInstallWalnutDicts({
      [name]: {
        data: "dict rows --all",
        query: "dict find ${val}",
        item: "dict one ${val}",
        input: "STATIC_STDIN_SHOULD_NOT_BE_SENT",
        value: "id",
        text: "label",
      },
    });
    const d = Dicts.getDict(name)!;

    const data = await d.getData();
    expect(data).toHaveLength(2);
    expect(execSpy).toHaveBeenCalledTimes(1);
    expect(execSpy.mock.calls[0][0]).toBe("dict rows --all");
    expect(execSpy.mock.calls[0][1]?.as).toBe("json");
    expect(execSpy.mock.calls[0][1]?.input).toBeUndefined();
    expect(execSpy.mock.calls[0][1]?.input).not.toBe("STATIC_STDIN_SHOULD_NOT_BE_SENT");

    // 非空 _cache_data 命中不重发命令；force=true 强制重新加载
    await d.getData();
    expect(execSpy).toHaveBeenCalledTimes(1);
    await d.getData(true);
    expect(execSpy).toHaveBeenCalledTimes(2);

    // 查询入参渲染 query 模板（标量包装为 { val: input }），但标准输入仍不取 setup.input
    const q = await d.queryData("kw");
    expect(q).toEqual([{ id: 9, label: "Found" }]);
    const lastCall = execSpy.mock.calls[execSpy.mock.calls.length - 1];
    expect(lastCall[0]).toBe("dict find kw");
    expect(lastCall[1]?.input).toBeUndefined();

    // 非对象入参在 item 模板中也包装为 { val: input }；结果写入 _cache_item 后命中不再执行命令
    const it1 = await d.getItem(42);
    expect(it1).toMatchObject({ id: 42, label: "Item42" });
    const callsBeforeCacheHit = execSpy.mock.calls.length;
    await d.getItem(42);
    expect(execSpy.mock.calls.length).toBe(callsBeforeCacheHit);
  });

  it("静态 data 为 load:// 字符串时经 Walnut.loadJson 加载行数据", async () => {
    const name = uniq("staticLoad");
    const loadJsonSpy = vi.spyOn(Walnut, "loadJson").mockResolvedValue([{ value: "a", text: "A" }]);
    callRootInstall({
      [name]: { data: "load://dicts/rows-a.json5" },
    });
    const d = Dicts.getDict(name)!;
    expect(await d.getData()).toEqual([{ value: "a", text: "A" }]);
    expect(loadJsonSpy).toHaveBeenCalledTimes(1);
    expect(loadJsonSpy.mock.calls[0][0]).toBe("load://dicts/rows-a.json5");
  });

  it("重复安装同名静态字典为 first-wins：旧实例保留，新 setup 被忽略，不抛错也不告警", async () => {
    const name = uniq("staticRepeat");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    directInstallWalnutDicts({ [name]: { data: [{ value: "1", text: "旧值" }] } });
    const first = Dicts.getDict(name)!;
    expect((await first.getData())[0]).toMatchObject({ text: "旧值" });

    expect(directInstallWalnutDicts({ [name]: { data: [{ value: "1", text: "新值" }] } })).toBeUndefined();
    expect(Dicts.getDict(name)).toBe(first);
    expect((await first.getData())[0]).toMatchObject({ text: "旧值" });
    expect(warnSpy).not.toHaveBeenCalled();
  });
});

describe("动态字典 creator、dictVars、name.key 缓存与重复安装", () => {
  it("动态工厂经 Dicts.createDynamicDict 注册（不在静态表），完整 dictVars 首次渲染模板与 input 解释", async () => {
    const name = uniq("dynBasic");
    const execSpy = vi.spyOn(Walnut, "exec").mockImplementation(async (cmd: string) => {
      return [{ id: 1, label: `row:${cmd}` }] as any;
    });

    callRootInstall({
      [name]: {
        dynamic: true,
        data: "dyn list ${cat}",
        query: "dyn search ${cat}",
        item: "dyn one ${cat}",
        input: "=filterObj",
        value: "id",
        text: "label",
      },
    });

    // 动态字典注册的是工厂而非静态实例
    expect(Dicts.hasDict(name)).toBe(false);
    expect(Dicts.getDict(name)).toBeUndefined();

    const vars = { cat: "CN", filterObj: { role: "admin" } };
    const viaUseDict = useDict({ options: `#${name}(=cat)`, dictVars: vars });
    expect(viaUseDict).toBeTruthy();
    const viaUseOptions = useOptions({ options: `${name}(=cat)`, dictVars: vars });
    expect(viaUseOptions.dict).toBe(viaUseDict);

    await viaUseDict!.getData();
    expect(execSpy).toHaveBeenCalledTimes(1);
    expect(execSpy.mock.calls[0][0]).toBe("dyn list CN");
    expect(execSpy.mock.calls[0][1]?.as).toBe("json");
    // input 表达式 "=filterObj" 解析出对象后序列化为 JSON 字符串作为命令标准输入
    expect(execSpy.mock.calls[0][1]?.input).toBe(JSON.stringify({ role: "admin" }));

    // 动态 query 命令在 creator 阶段已用 vars 渲染一次，随后 queryData 入参再渲染第二遍（此处无二次占位）
    await viaUseDict!.queryData("ignored-hint");
    expect(execSpy.mock.calls[1][0]).toBe("dyn search CN");
    expect(execSpy.mock.calls[1][1]?.input).toBe(JSON.stringify({ role: "admin" }));

    // name.key 命中：即使其他 dictVars（filterObj）改变也复用同一实例，实例 _cache_data 仍有效
    const sameKeyOtherVars = Dicts.checkDynamicDict(name, "CN", {
      cat: "CN",
      filterObj: { role: "other" },
    });
    expect(sameKeyOtherVars).toBe(viaUseDict);
    await sameKeyOtherVars.getData();
    expect(execSpy).toHaveBeenCalledTimes(2);

    // 实例 clearCache 只清实例数据缓存、不销毁工厂实例；重载沿用首次 creator 闭包内的 input
    sameKeyOtherVars.clearCache();
    await sameKeyOtherVars.getData();
    expect(execSpy).toHaveBeenCalledTimes(3);
    expect(execSpy.mock.calls[2][1]?.input).toBe(JSON.stringify({ role: "admin" }));

    // 新 key 生成新实例并用新 key 的首次 vars
    const us = Dicts.checkDynamicDict(name, "US", { cat: "US", filterObj: { role: "guest" } });
    expect(us).not.toBe(viaUseDict);
    await us.getData();
    expect(execSpy.mock.calls[3][0]).toBe("dyn list US");
    expect(execSpy.mock.calls[3][1]?.input).toBe(JSON.stringify({ role: "guest" }));
  });

  it("动态字典从 dictVars[dictKey] 取键：falsy 键在控件构建层返回 undefined，数组键以点拼接为缓存键", async () => {
    const name = uniq("dynKey");
    const execSpy = vi.spyOn(Walnut, "exec").mockResolvedValue([] as any);
    directInstallWalnutDicts({
      [name]: { dynamic: true, data: "k list ${cat}", input: "=optObj" },
    });

    expect(useDict({ options: `#${name}(=cat)`, dictVars: { cat: "" } })).toBeUndefined();
    expect(useDict({ options: `#${name}(=cat)`, dictVars: { cat: 0 } })).toBeUndefined();
    expect(useOptions({ options: `${name}(=cat)`, dictVars: {} }).dict).toBeUndefined();
    expect(execSpy).not.toHaveBeenCalled();

    // 非字符串 input 结果：_=optObj 得到非 nil 标量/布尔时非字符串序列化为 JSON
    const dBool = Dicts.checkDynamicDict(name, "bool", { cat: "B", optObj: 123 });
    await dBool.getData();
    expect(execSpy.mock.calls[0][1]?.input).toBe("123");

    // 数组 key 与等价的点连接字符串 key 共享 name.key 缓存槽
    const dArr = Dicts.checkDynamicDict(name, ["CN", "east"], { cat: "CN.east", optObj: "x" });
    const dStr = Dicts.checkDynamicDict(name, "CN.east", { cat: "other" });
    expect(dArr).toBe(dStr);
    expect((dArr as any).__create_name).toBe(`${name}.CN.east`);
  });

  it("重复安装同名动态字典：替换后续新键用的 creator，但已缓存的 name.key 实例不被清除", async () => {
    const name = uniq("dynRepeat");
    const execSpy = vi.spyOn(Walnut, "exec").mockImplementation(async (cmd: string) => [{ cmd }] as any);

    directInstallWalnutDicts({ [name]: { dynamic: true, data: "v1 ${cat}" } });
    const instA1 = Dicts.checkDynamicDict(name, "A", { cat: "A" });
    expect((await instA1.getData())[0]).toMatchObject({ cmd: "v1 A" });

    directInstallWalnutDicts({ [name]: { dynamic: true, data: "v2 ${cat}" } });
    // 已缓存的 N.A 仍返回旧实例
    const instA2 = Dicts.checkDynamicDict(name, "A", { cat: "A" });
    expect(instA2).toBe(instA1);
    // 未缓存的新键 N.B 使用新 creator
    const instB = Dicts.checkDynamicDict(name, "B", { cat: "B" });
    expect(instB).not.toBe(instA1);
    expect((await instB.getData())[0]).toMatchObject({ cmd: "v2 B" });
    expect(execSpy.mock.calls.map((c) => c[0])).toEqual(["v1 A", "v2 B"]);
  });
});

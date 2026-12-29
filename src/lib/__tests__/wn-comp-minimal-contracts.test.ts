import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRenderer, createSSRApp, h, isRef, nextTick, reactive } from "vue";
import type { Component } from "vue";
import { renderToString } from "@vue/server-renderer";
import JSON5 from "json5";
import * as T from "@site0/tijs";
import WnSetupTheme from "../edit/setup-theme/WnSetupTheme.vue";
import WnObjTitle from "../input/obj-title/WnObjTitle.vue";
import WnObjThumb from "../tile/obj-thumb/WnObjThumb.vue";
import WnConflictView from "../view/conflict/WnConflictView.vue";
import WnCmdRunner from "../view/misc/cmd-runner/WnCmdRunner.vue";
import WnSliderEditor from "../edit/slider-editor/WnSliderEditor.vue";
import WnRdsBrowser from "../view/rds/rds-browser/WnRdsBrowser.vue";
import { useWnSliderEditorApi } from "../edit/slider-editor/use-wn-slider-editor-api";
import { useRdsBrowser } from "../view/rds/rds-browser/use-rds-browser";
import type { WnSlider } from "../edit/slider-editor/wn-slider-editor-types";

// Node 默认环境无 DOM/Storage；在任何被测模块或 TiJS 初始化前通过 vi.hoisted 提供最小内存桩，
// 不依赖外部 setup 文件。Walnut、SQL 存储与 TiJS 弹窗/EditIt 均显式 mock，不访问真实服务。
const mocks = vi.hoisted(() => {
  const makeStorage = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      setItem: (k: string, v: string) => void map.set(String(k), String(v)),
      removeItem: (k: string) => void map.delete(k),
      clear: () => map.clear(),
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      get length() {
        return map.size;
      },
    };
  };
  const local = makeStorage();
  const session = makeStorage();
  const docEl: any = { className: "" };
  const doc: any = {
    documentElement: docEl,
    body: { getAttribute: () => null, setAttribute() {}, classList: { add() {}, remove() {} }, style: {} },
    createElement: () => ({ style: {}, setAttribute() {}, classList: { add() {}, remove() {} } }),
    location: { href: "http://localhost/", protocol: "http:", host: "localhost" },
    createTextNode: (t: string) => ({ textContent: t }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  const win: any = {
    document: doc,
    localStorage: local,
    sessionStorage: session,
    addEventListener() {},
    removeEventListener() {},
    location: { href: "http://localhost/", protocol: "http:", host: "localhost", origin: "http://localhost" },
    navigator: { userAgent: "node" },
    innerWidth: 1280,
    innerHeight: 800,
  };
  Object.defineProperty(globalThis, "window", { value: win, configurable: true, writable: true });
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true, writable: true });
  Object.defineProperty(globalThis, "localStorage", { value: local, configurable: true });
  Object.defineProperty(globalThis, "sessionStorage", { value: session, configurable: true });
  (globalThis as any).MutationObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  const exec = vi.fn(async (..._args: any[]): Promise<any> => "ok");
  const uploadFile = vi.fn(async () => ({ data: { id: "up-1", nm: "u.png" } }));
  const editIt = vi.fn(async (..._args: any[]): Promise<string | null> => null);
  const alertFn = vi.fn();
  const confirmFn = vi.fn(async (..._args: any[]) => true);
  const rdsStoreFactory = vi.fn();
  return { docEl, exec, uploadFile, editIt, alert: alertFn, confirm: confirmFn, rdsStoreFactory };
});

vi.mock("../../core/wn-server", () => ({
  Walnut: { exec: mocks.exec, uploadFile: mocks.uploadFile },
}));

vi.mock("@site0/ti-walnut", () => ({
  Walnut: { exec: mocks.exec, uploadFile: mocks.uploadFile },
  getWnObjIcon: (obj?: { icon?: string }) => obj?.icon || "fas-file",
  useUploadName: () => "mock-upload-name",
  useGlobalStatus: () => undefined,
  useRdsListStore: (options: unknown) => mocks.rdsStoreFactory(options),
}));

vi.mock("@site0/tijs", async () => {
  const actual: any = await vi.importActual("../../../node_modules/@site0/tijs/dist/tijs.es.js");
  return {
    ...actual,
    Alert: (...args: unknown[]) => mocks.alert(...args),
    Confirm: (...args: unknown[]) => mocks.confirm(...args),
    Be: { ...actual.Be, EditIt: (...args: unknown[]) => mocks.editIt(...args) },
  };
});

type FakeNode = {
  tag?: string;
  props: Record<string, any>;
  children: FakeNode[];
  parent: FakeNode | null;
};

function makeFakeNode(tag?: string): FakeNode {
  return { tag, props: {}, children: [], parent: null };
}

// 自定义渲染器根包装一律用纯 TS h()/render 函数，不使用字符串 template。
// SSR 编译后的 SFC 自带 ssrRender 包装，因此行为挂载仅替换外层 render 为固定 h('div')，
// 原样执行真实 SFC setup（含 withDefaults、watch、onMounted、onUnmounted、emit）。
function mountBehavior(Comp: any, initialProps: Record<string, any> = {}) {
  const liveProps = reactive<Record<string, any>>({ ...initialProps });
  let capturedSetup: any;
  const origSetup = Comp.setup.bind(Comp);
  const Wrapped = {
    name: "BehaviorHarness",
    props: Comp.props,
    emits: Comp.emits,
    setup(props: any, ctx: any) {
      capturedSetup = origSetup(props, ctx);
      return capturedSetup;
    },
    render: () => {
      if (capturedSetup?.GUIScheme) void capturedSetup.GUIScheme.value;
      return h("div", { class: "behavior-root", ref: "text" });
    },
  };
  const root = makeFakeNode("root");
  const renderer: any = createRenderer({
    patchProp(el: FakeNode, key: string, _old: any, val: any) {
      el.props[key] = val;
    },
    insert(child: FakeNode, parent: FakeNode) {
      child.parent = parent;
      parent.children.push(child);
    },
    remove(el: FakeNode) {
      if (el.parent) {
        const i = el.parent.children.indexOf(el);
        if (i >= 0) el.parent.children.splice(i, 1);
      }
    },
    createElement: (tag: string) => makeFakeNode(tag),
    createText: () => makeFakeNode("#text"),
    createComment: () => makeFakeNode("#comment"),
    setText() {},
    setElementText() {},
    parentNode: (n: FakeNode) => n.parent,
    nextSibling: () => null,
    querySelector: () => null,
    setScopeId: () => {},
    insertStaticContent: () => {
      throw new Error("unexpected static content");
    },
  });
  const app = renderer.createApp({
    render: () => h(Wrapped, { ...liveProps }),
  });
  app.config.warnHandler = () => {};
  // 兼容 Vitest SSR 转换给 setup 注入的 useSSRContext 调用
  app.provide(Symbol.for("v-scx"), { modules: new Set() });
  app.mount(root);
  return { app, liveProps, getSetup: () => capturedSetup };
}

async function ssrHtml(comp: Component, props?: Record<string, any>, slots?: Record<string, any>) {
  const app = createSSRApp({ render: () => h(comp, props, slots) });
  app.config.warnHandler = () => {};
  return await renderToString(app);
}

function makeFakeRdsStore(overrides: Record<string, any> = {}): any {
  const store: Record<string, any> = {
    ActionStatus: { value: undefined },
    changed: { value: false },
    hasChecked: { value: true },
    hasCurrent: { value: true },
    currentId: { value: "r1" },
    checkedIds: { value: ["r1"] },
    query: { value: { filter: {}, sorter: {}, pager: { pageNumber: 1, pageSize: 50 } } },
    listData: { value: [{ id: "r1", name: "Alice" }] },
    reload: vi.fn(async () => undefined),
    saveChange: vi.fn(async () => undefined),
    dropChange: vi.fn(),
    removeChecked: vi.fn(),
    setQuery: vi.fn(),
    setPager: vi.fn(),
    updateCurrent: vi.fn(),
    onSelect: vi.fn(),
    getCurrentItem: vi.fn(() => ({ id: "r1", name: "Alice" })),
    addLocalItem: vi.fn(),
    updateSelection: vi.fn(async () => undefined),
    ...overrides,
  };
  return store;
}

beforeAll(() => {
  (T as any).init_ti_std_fields?.();
  (T as any).init_ti_std_columns?.();
});

beforeEach(() => {
  mocks.exec.mockReset();
  mocks.exec.mockResolvedValue("ok");
  mocks.uploadFile.mockClear();
  mocks.editIt.mockReset();
  mocks.editIt.mockResolvedValue(null);
  mocks.alert.mockClear();
  mocks.confirm.mockClear();
  mocks.confirm.mockResolvedValue(true);
  mocks.rdsStoreFactory.mockReset();
  mocks.rdsStoreFactory.mockImplementation(() => makeFakeRdsStore());
  mocks.docEl.className = "";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("W-COMP 最小契约：WnSetupTheme", () => {
  it("C01 最小配置默认 value=auto-color-mode 高亮，点击先发 change，autoPreview 决定是否立即换根类名且不写本地存储", async () => {
    const htmlDefault = await ssrHtml(WnSetupTheme, {});
    expect(htmlDefault).toContain('class="is-current" data-theme="auto-color-mode"');
    expect(htmlDefault).toContain('data-theme="dark"');
    expect(htmlDefault).toContain('data-theme="light"');

    const events: any[] = [];
    const m1 = mountBehavior(WnSetupTheme, {
      className: "custom-cls",
      style: { color: "red" },
      onChange: (v: string) => events.push(v),
    });
    const s1 = m1.getSetup();
    expect(s1.props.value).toBe("auto-color-mode");
    const darkItem = s1.ThemeItems.value.find((it: any) => it.value === "dark");
    s1.onClickThemeItem(darkItem);
    expect(events).toEqual(["dark"]);
    expect(mocks.docEl.className).toBe("");
    m1.app.unmount();

    const m2 = mountBehavior(WnSetupTheme, { autoPreview: true, onChange: (v: string) => events.push(v) });
    const lightItem = m2.getSetup().ThemeItems.value.find((it: any) => it.value === "light");
    m2.getSetup().onClickThemeItem(lightItem);
    expect(events).toEqual(["dark", "light"]);
    expect(mocks.docEl.className).toBe("light");
    // 仅 setTheme 改 documentElement.className；useWnGUITheme 的 saveTheme 未被调用
    expect(localStorage.getItem("Wn-GUI-Theme")).toBeNull();
    m2.app.unmount();

    const htmlUnwired = await ssrHtml(WnSetupTheme, { className: "custom-cls", style: { color: "red" } });
    expect(htmlUnwired).not.toContain("custom-cls");
    expect(htmlUnwired).not.toContain("color:red");
  });
});

describe("W-COMP 最小契约：WnObjTitle", () => {
  it("C02 CommonProps 仅类型继承未接线、HTML class 透传，标题 || 回退与 change 空值语义准确", async () => {
    const html = await ssrHtml(WnObjTitle, {
      meta: { id: "o1", title: "MetaTitle", nm: "file.md", tp: "md" },
      value: "",
      className: "cn-prop",
      style: { color: "red" },
      class: "html-cls",
    });
    expect(html).toContain("MetaTitle");
    expect(html).toContain("html-cls");
    expect(html).not.toContain("cn-prop");
    expect(html).not.toContain("color:red");

    const events: Array<string | null> = [];
    const m = mountBehavior(WnObjTitle, {
      meta: { id: "o1", title: "MetaTitle", nm: "file.md" },
      onChange: (v: string | null) => events.push(v),
    });
    const s = m.getSetup();
    expect(s.api.TitleText.value).toBe("MetaTitle");

    mocks.editIt.mockClear();
    mocks.editIt.mockResolvedValueOnce("NewName");
    await s.api.onEdit();
    expect(mocks.editIt).toHaveBeenCalledTimes(1);
    expect(events).toEqual(["NewName"]);

    mocks.editIt.mockClear();
    mocks.editIt.mockResolvedValueOnce("");
    await s.api.onEdit();
    expect(events).toEqual(["NewName", null]);

    mocks.editIt.mockClear();
    mocks.editIt.mockResolvedValueOnce(null);
    await s.api.onEdit();
    expect(events).toEqual(["NewName", null]);
    expect(mocks.editIt).toHaveBeenCalledTimes(1);
    m.app.unmount();
  });
});

describe("W-COMP 最小契约：WnObjThumb", () => {
  it("C03 默认字号/内边距、className/style/getStyle 合并、文本后缀规则、图标顺序与空值回调保护", async () => {
    const getPrefixIcons = vi.fn(() => [{ value: "fas-a" }]);
    const getSuffixIcons = vi.fn(() => [{ value: "fas-b" }]);
    const getStyle = vi.fn(() => ({ color: "rgb(1, 2, 3)" }));
    const html = await ssrHtml(WnObjThumb, {
      value: { title: "Report", nm: "r.pdf", tp: "pdf", icon: "fas-custom" },
      className: "c-thumb",
      style: { opacity: "0.8", color: "black" },
      getStyle,
      getPrefixIcons,
      getSuffixIcons,
    });
    expect(html).toContain("--box-fontsz:var(--ti-fontsz-s)");
    expect(html).toContain("--box-padding:var(--ti-box-pad-t)");
    expect(html).toContain("c-thumb");
    expect(html).toContain("opacity:0.8");
    expect(html).toContain("color:rgb(1, 2, 3)");
    expect(html).not.toContain("color:black");
    expect(html).toContain("Report.pdf");
    const posPrefix = html.indexOf("fa-a");
    const posText = html.indexOf("Report.pdf");
    const posSuffix = html.indexOf("fa-b");
    expect(posPrefix).toBeGreaterThan(-1);
    expect(posText).toBeGreaterThan(posPrefix);
    expect(posSuffix).toBeGreaterThan(posText);
    expect(getPrefixIcons).toHaveBeenCalledTimes(1);
    expect(getSuffixIcons).toHaveBeenCalledTimes(1);

    const cases: Array<[any, string]> = [
      [undefined, ""],
      [{}, ""],
      [{ nm: "only.txt" }, "only.txt"],
      [{ title: "OnlyTitle" }, ""],
      [{ title: "Same.txt", nm: "Same.txt", tp: "txt" }, "Same.txt"],
      [{ title: "NoExt", nm: "n.txt", tp: "txt" }, "NoExt.txt"],
    ];
    for (const [value, expected] of cases) {
      const out = await ssrHtml(WnObjThumb, { value });
      const m = out.match(/<div class="part-text">([^<]*)<\/div>/);
      expect(m?.[1] ?? "", JSON.stringify(value)).toBe(expected);
    }

    const cb = vi.fn(() => [{ value: "fas-x" }]);
    await ssrHtml(WnObjThumb, { value: undefined, getPrefixIcons: cb, getSuffixIcons: cb });
    expect(cb).not.toHaveBeenCalled();
  });
});

describe("W-COMP 最小契约：WnConflictView", () => {
  it("C04 两个冲突字段、Local/Remote 与差异类型、无基线列、标题回退、footer 插槽与无事件/attrs 透传", async () => {
    const value = {
      base_info: [
        {
          id: "row-1",
          text: "张三",
          myDiffType: "CHANGE" as const,
          taDiffType: "CHANGE" as const,
          myDelta: { age: 10 },
          taDelta: { age: 11 },
          fields: {
            age: { myValue: 10, taValue: 11 },
            nickname: { myValue: "小李", taValue: "老李" },
          },
        },
      ],
    };
    const html = await ssrHtml(
      WnConflictView,
      { value, className: "blocked-cls", onClick: () => undefined },
      { footer: () => h("div", { class: "foot-slot" }, "底部操作") },
    );
    expect(html).toContain("BASE INFO x1");
    expect(html).toContain(">Local<");
    expect(html).toContain(">Remote<");
    expect(html).not.toContain("基线");
    expect(html).toContain(">age<");
    expect(html).toContain(">nickname<");
    expect(html).toContain(">10<");
    expect(html).toContain(">11<");
    expect(html).toContain(">小李<");
    expect(html).toContain(">老李<");
    expect(html).toContain("底部操作");
    expect(html).not.toContain("blocked-cls");

    const mapped = await ssrHtml(WnConflictView, {
      value,
      sectionTitle: { other: "其他" },
      getItemFieldTitle: (sec: string, field: string) => `${sec}.${field}`,
    });
    expect(mapped).toContain("BASE INFO x1");
    expect(mapped).toContain("base_info.age");

    const empty = await ssrHtml(WnConflictView, { value: {} }, { footer: () => "F" });
    expect(empty).toContain("--No Items--");
    expect(empty).toContain(">F<");
  });
});

describe("W-COMP 最小契约：WnCmdRunner", () => {
  it("C05 挂载自动执行 command、input 仅作 stdin、模板渲染、默认 preface/epilog、success→finished 时序", async () => {
    mocks.exec.mockClear();
    mocks.exec.mockResolvedValueOnce("hello Peter");
    const events: any[] = [];
    const m = mountBehavior(WnCmdRunner, {
      command: "echo ${who}",
      vars: { who: "Peter" },
      input: "STDIN-BODY",
      onSuccess: (p: any) => events.push(["success", p]),
      onFail: (e: any) => events.push(["fail", e]),
      onFinished: () => events.push(["finished"]),
    });
    await vi.waitFor(() => expect(events).toEqual([["success", "hello Peter"], ["finished"]]));
    expect(mocks.exec).toHaveBeenCalledTimes(1);
    expect(mocks.exec.mock.calls[0]).toEqual(["echo Peter", { input: "STDIN-BODY" }]);
    const s = m.getSetup();
    expect(s._lines.value[0]).toBe("# It will run a command, please wait ...");
    expect(s._lines.value[1]).toBe("~:> echo Peter");
    expect(s._lines.value[2]).toBe("hello Peter");
    expect(String(s._lines.value[3]).startsWith("Command done : ")).toBe(true);
    expect(s._processing.value).toBe(false);

    // Props 后续变化不自动重跑
    mocks.exec.mockClear();
    m.liveProps.command = "echo other";
    await nextTick();
    await new Promise((r) => setTimeout(r, 10));
    expect(mocks.exec).not.toHaveBeenCalled();
    m.app.unmount();
  });

  it("C06 空 command 回退、sucessAs 原拼写 JSON5 解析失败走 fail→finished、reject 走 fail→finished", async () => {
    // 默认 sucessAs(undefined)：返回原始字符串 payload
    mocks.exec.mockClear();
    mocks.exec.mockResolvedValueOnce('raw {text}');
    const ev1: any[] = [];
    const m1 = mountBehavior(WnCmdRunner, {
      onSuccess: (p: any) => ev1.push(["success", p]),
      onFail: (e: any) => ev1.push(["fail", e]),
      onFinished: () => ev1.push(["finished"]),
    });
    await vi.waitFor(() => expect(ev1).toEqual([["success", "raw {text}"], ["finished"]]));
    expect(mocks.exec.mock.calls[0]).toEqual(["echo `-NO COMMAND-`", { input: undefined }]);
    m1.app.unmount();

    // sucessAs='json' 且返回非 JSON5 -> JSON5.parse 抛错进入 catch：fail 后 finished，无 success
    mocks.exec.mockClear();
    mocks.exec.mockResolvedValueOnce("not-json::");
    const ev2: any[] = [];
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const m2 = mountBehavior(WnCmdRunner, {
      command: "bad-json",
      sucessAs: "json",
      preface: "",
      onSuccess: (p: any) => ev2.push(["success", p]),
      onFail: (e: any) => ev2.push(["fail", e]),
      onFinished: () => ev2.push(["finished"]),
    });
    await vi.waitFor(() => expect(ev2.map((x) => x[0])).toEqual(["fail", "finished"]));
    expect(ev2[0][1]).toBeInstanceOf(Error);
    expect(m2.getSetup()._processing.value).toBe(false);
    expect(warn).toHaveBeenCalledWith("command error", ev2[0][1]);
    m2.app.unmount();

    // Walnut.exec reject：发 fail(err) 再 finished
    mocks.exec.mockClear();
    mocks.exec.mockRejectedValueOnce("BOOM");
    const ev3: any[] = [];
    const m3 = mountBehavior(WnCmdRunner, {
      command: "reject-me",
      onSuccess: (p: any) => ev3.push(["success", p]),
      onFail: (e: any) => ev3.push(["fail", e]),
      onFinished: () => ev3.push(["finished"]),
    });
    await vi.waitFor(() => expect(ev3).toEqual([["fail", "BOOM"], ["finished"]]));
    expect(ev3.some((x) => x[0] === "success")).toBe(false);
    expect(m3.getSetup()._processing.value).toBe(true);
    m3.app.unmount();
  });

  it("C07 最小配置 SSR smoke 不执行命令，初始日志区为空且保留容器根节点", async () => {
    mocks.exec.mockClear();
    const html = await ssrHtml(WnCmdRunner, { command: "echo smoke" });
    expect(html).toContain("wn-cmd-runner");
    expect(mocks.exec).not.toHaveBeenCalled();
    expect(html.startsWith('<div class="wn-cmd-runner"')).toBe(true);
    expect(html).not.toContain('class="cmd-line"');
  });
});

describe("W-COMP 最小契约：WnSliderEditor", () => {
  it("C08 必填 upload 最小例 SSR smoke；value JSON5/对象输入与 valueType/formatJsonIndent 序列化矩阵", async () => {
    const html = await ssrHtml(WnSliderEditor, {
      upload: { target: "~/slides-media" },
      value: { interval: 0, medias: [] },
      valueType: "json",
    });
    expect(html).toContain("wn-slider-editor");
    expect(html).toContain("uploading-box");

    // valueType undefined / obj 发对象；json/json5 发字符串；formatJsonIndent 运行时默认紧凑（0）
    const expectedCompact = { interval: 5, medias: [] };
    const propsUndef = reactive<any>({ upload: { target: "~/u" }, value: { interval: 0, medias: [] }, valueType: undefined });
    const emitUndef = vi.fn();
    useWnSliderEditorApi(propsUndef, emitUndef).updateSliderData({ interval: 5 });
    expect(emitUndef).toHaveBeenCalledTimes(1);
    expect(emitUndef.mock.calls[0][1]).toEqual(expectedCompact);
    expect(typeof emitUndef.mock.calls[0][1]).toBe("object");

    const propsObj = reactive<any>({ upload: { target: "~/u" }, value: { interval: 0, medias: [] }, valueType: "obj" });
    const emitObj = vi.fn();
    useWnSliderEditorApi(propsObj, emitObj).updateSliderData({ interval: 5 });
    expect(typeof emitObj.mock.calls[0][1]).toBe("object");

    const propsJson = reactive<any>({ upload: { target: "~/u" }, value: { interval: 0, medias: [] }, valueType: "json" });
    const emitJson = vi.fn();
    const apiJson = useWnSliderEditorApi(propsJson, emitJson);
    apiJson.updateSliderData({ interval: 5 });
    expect(emitJson.mock.calls[0][1]).toBe(JSON.stringify(expectedCompact));
    propsJson.formatJsonIndent = 2;
    apiJson.updateSliderData({ interval: 6 });
    expect(emitJson.mock.calls[1][1]).toBe(JSON.stringify({ interval: 6, medias: [] }, null, 2));

    const propsJson5 = reactive<any>({ upload: { target: "~/u" }, value: '{ interval: 0, medias: [] }', valueType: "json5" });
    const emitJson5 = vi.fn();
    useWnSliderEditorApi(propsJson5, emitJson5).updateSliderData({ interval: 8 });
    expect(emitJson5.mock.calls[0][1]).toBe(JSON5.stringify({ interval: 8, medias: [] }));

    // 与当前值深相等时不发 change
    emitUndef.mockClear();
    useWnSliderEditorApi(propsUndef, emitUndef).notifyChange(JSON.parse(JSON.stringify(propsUndef.value)));
    expect(emitUndef).not.toHaveBeenCalled();
  });

  it("C09 appendMedia 追加媒体并发一次 change（不改原对象），removeCheckedMedias legacy 不发 change", async () => {
    const original = { interval: 3, medias: [{ id: "m0", oid: "o0", title: "Old" }] };
    const props = reactive<any>({ upload: { target: "~/u" }, value: original });
    const emit = vi.fn();
    const api = useWnSliderEditorApi(props, emit);

    emit.mockClear();
    api.appendMedia(undefined);
    api.appendMedia([]);
    expect(emit).not.toHaveBeenCalled();

    api.appendMedia([{ id: "obj-9", nm: "pic.png", title: "封面", mime: "image/png" } as any]);
    expect(emit).toHaveBeenCalledTimes(1);
    const next: WnSlider = emit.mock.calls[0][1];
    expect(next.interval).toBe(3);
    expect(next.medias).toHaveLength(2);
    expect(next.medias![1]).toMatchObject({ oid: "obj-9", title: "封面", mime: "image/png" });
    expect(typeof next.medias![1].id).toBe("string");
    expect(next.medias![1].id.length).toBeGreaterThan(0);
    expect(original.medias).toHaveLength(1);

    // 宿主未更新 value 时 SliderData 仍是旧 props.value；更新后 legacy remove 不触发 notifyChange
    props.value = next;
    api.selection.checkedIds.set("o0", true);
    emit.mockClear();
    api.removeCheckedMedias();
    expect(emit).not.toHaveBeenCalled();
  });

  it("C10 改当前媒体 oid 时先按精确命令读取对象标题/MIME 再发 change；className/style 未接线", async () => {
    mocks.exec.mockClear();
    mocks.exec.mockResolvedValueOnce({ title: "RemoteTitle", mime: "image/webp" });
    const props = reactive<any>({
      upload: { target: "~/u" },
      value: { interval: 0, medias: [{ id: "m1", oid: "old", title: "Old" }] },
    });
    const emit = vi.fn();
    const api = useWnSliderEditorApi(props, emit);
    api.selection.currentId = "m1";
    await api.updateCurrentMedia({ oid: "new-id" });
    expect(mocks.exec).toHaveBeenCalledTimes(1);
    expect(mocks.exec.mock.calls[0]).toEqual(["o 'id:new-id' @name @json -cqn", { as: "json" }]);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0][1].medias[0]).toMatchObject({
      id: "m1",
      oid: "new-id",
      title: "RemoteTitle",
      mime: "image/webp",
    });

    const html = await ssrHtml(WnSliderEditor, { upload: { target: "~/u" }, className: "no-cls", style: { color: "red" } });
    expect(html).not.toContain("no-cls");
    expect(html).not.toContain("color:red");
  });
});

describe("W-COMP 最小契约：WnRdsBrowser", () => {
  it("C11 最小 dataStore/table/form 初始化、autoReload 默认挂载触发 1 次 reload（显式 false 为 0）与 store 合并参数", async () => {
    const store1 = makeFakeRdsStore();
    mocks.rdsStoreFactory.mockReturnValueOnce(store1);
    const onSetup = vi.fn();
    const m1 = mountBehavior(WnRdsBrowser, {
      dataStore: { query: { filter: {}, pager: { pageNumber: 1, pageSize: 20 } }, sqlQuery: "list_user" },
      table: { columns: [{ name: "id", title: "ID" }, { name: "name", title: "名称" }] },
      form: { fields: [{ name: "name", title: "名称" }] },
      onSetup,
      autoReload: undefined,
    });
    await nextTick();
    await nextTick();
    expect(mocks.rdsStoreFactory).toHaveBeenCalledTimes(1);
    expect(store1.reload).toHaveBeenCalledTimes(1);
    expect(onSetup).toHaveBeenCalledTimes(1);
    const apiRef = onSetup.mock.calls[0][0];
    expect(isRef(apiRef)).toBe(true);
    expect(apiRef.value.store).toBe(store1);
    expect(typeof apiRef.value.onActionFire).toBe("function");
    expect(typeof apiRef.value.refresh).toBe("function");
    expect(Object.keys(apiRef.value)).toHaveLength(18);
    m1.app.unmount();

    const store2 = makeFakeRdsStore();
    mocks.rdsStoreFactory.mockReturnValueOnce(store2);
    const m2 = mountBehavior(WnRdsBrowser, {
      keepName: "user-list",
      defaultKeepMode: "session",
      autoReload: false,
      dataStore: { query: { filter: {} }, sqlQuery: "list_user" },
    });
    await nextTick();
    await nextTick();
    expect(store2.reload).not.toHaveBeenCalled();
    const storeOpts = mocks.rdsStoreFactory.mock.calls[1][0];
    expect(storeOpts.keepQuery).toEqual({ keepAt: "WnRdsBrowser-user-list-Query", keepMode: "session" });
    expect(storeOpts.keepSelect).toEqual({ keepAt: "WnRdsBrowser-user-list-Selection", keepMode: "session" });
    m2.app.unmount();
  });

  it("C12 编辑/删除只走本地 store；save 才 saveChange；刷新警告保护；handleAction 只认 'handled'", async () => {
    const s = makeFakeRdsStore();
    const emit = vi.fn();
    const props = reactive<any>({
      dataStore: { query: { filter: { active: 1 } }, sqlQuery: "list_user" },
      messages: { warn_refresh: "有未保存改动", warn_drop_change: "" },
    });
    const api = useRdsBrowser(s, props, emit);

    // 本地编辑与本地删除均不直接触发 reload/saveChange
    api.onCurrentMetaChange({ id: "r1", name: "Bob" });
    expect(s.updateCurrent).toHaveBeenCalledWith({ id: "r1", name: "Bob" });
    await api.onActionFire({ name: "remove" });
    expect(s.removeChecked).toHaveBeenCalledTimes(1);
    expect(s.saveChange).not.toHaveBeenCalled();
    expect(s.reload).not.toHaveBeenCalled();

    // 有本地改动时 refresh 被 warn_refresh 拦截（Alert + 不 reload）
    s.changed.value = true;
    mocks.alert.mockClear();
    await api.refresh();
    expect(mocks.alert).toHaveBeenCalledTimes(1);
    expect(s.reload).not.toHaveBeenCalled();

    // warn_drop_change 为 '' 时 reset 直接 dropChange（不弹 Confirm）
    await api.onActionFire({ name: "reset" });
    expect(s.dropChange).toHaveBeenCalledTimes(1);
    expect(mocks.confirm).not.toHaveBeenCalled();

    // save 调 saveChange({ transLevel: 1 })
    await api.onActionFire({ name: "save" });
    expect(s.saveChange).toHaveBeenCalledWith({ transLevel: 1 });

    // handleAction 返回 true（旧注释口径）不拦截，返回 'handled' 才拦截
    const s2 = makeFakeRdsStore();
    const handleAction = vi.fn().mockResolvedValueOnce(true as any).mockResolvedValueOnce("handled" as any);
    const api2 = useRdsBrowser(s2, { ...props, handleAction }, vi.fn());
    await api2.onActionFire({ name: "remove" });
    expect(s2.removeChecked).toHaveBeenCalledTimes(1);
    await api2.onActionFire({ name: "remove" });
    expect(s2.removeChecked).toHaveBeenCalledTimes(1);
  });

  it("C13 唯一公开 emit create:item 的真实触发矩阵（true 不发、字符串才发、对象/函数本地创建）与 genNewId", async () => {
    // createNewItem: true —— 源码 _.isString(true) 为 false 且无其他分支命中：不 emit 也不 addLocalItem
    const sTrue = makeFakeRdsStore();
    const emitTrue = vi.fn();
    const apiTrue = useRdsBrowser(sTrue, { dataStore: { query: { filter: {} }, sqlQuery: "q" }, createNewItem: true } as any, emitTrue);
    emitTrue.mockClear();
    await apiTrue.onActionFire({ name: "create" });
    expect(emitTrue).not.toHaveBeenCalled();
    expect(sTrue.addLocalItem).not.toHaveBeenCalled();

    // 字符串（TS 类型外 legacy 分支）—— 发一次 create:item，payload 为 { store, newId? }；genNewId 先 exec 生成 newId
    mocks.exec.mockClear();
    mocks.exec.mockResolvedValueOnce("generated-id-1");
    const sStr = makeFakeRdsStore();
    const emitStr = vi.fn();
    const apiStr = useRdsBrowser(
      sStr,
      { dataStore: { query: { filter: {} }, sqlQuery: "q" }, createNewItem: "event-only" as any, genNewId: "snowQ::10" },
      emitStr,
    );
    emitStr.mockClear();
    mocks.exec.mockClear();
    await apiStr.onActionFire({ name: "create" });
    expect(mocks.exec).toHaveBeenCalledTimes(1);
    expect(mocks.exec).toHaveBeenCalledWith("val @gen 'snowQ::10'");
    expect(emitStr).toHaveBeenCalledTimes(1);
    expect(emitStr.mock.calls[0][0]).toBe("create:item");
    expect(emitStr.mock.calls[0][1]).toEqual({ store: sStr, newId: "generated-id-1" });
    expect(sStr.addLocalItem).not.toHaveBeenCalled();

    // 对象模板：用 ctx（含 newId/store）explain 后 addLocalItem + updateSelection，不发 create:item
    const sObj = makeFakeRdsStore();
    const emitObj = vi.fn();
    const apiObj = useRdsBrowser(sObj, { dataStore: { query: { filter: {} }, sqlQuery: "q" }, createNewItem: { id: "fixed-1", name: "New" } }, emitObj);
    emitObj.mockClear();
    await apiObj.onActionFire({ name: "create" });
    expect(emitObj).not.toHaveBeenCalled();
    expect(sObj.addLocalItem).toHaveBeenCalledWith({ id: "fixed-1", name: "New" });
    expect(sObj.updateSelection).toHaveBeenCalledWith("fixed-1");

    // 异步函数返回 falsy：不加本地项
    const sFn = makeFakeRdsStore();
    const apiFn = useRdsBrowser(sFn, { dataStore: { query: { filter: {} }, sqlQuery: "q" }, createNewItem: async () => undefined }, vi.fn());
    await apiFn.onActionFire({ name: "create" });
    expect(sFn.addLocalItem).not.toHaveBeenCalled();

    expect(emitStr.mock.calls.map((c) => c[0])).toEqual(["create:item"]);
  });
});

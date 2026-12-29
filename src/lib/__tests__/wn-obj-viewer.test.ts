import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "@vue/server-renderer";
import * as T from "@site0/tijs";

const mocks = vi.hoisted(() => ({
  exec: vi.fn(async () => []),
  fetchText: vi.fn(async () => ""),
  postFormToGetAjax: vi.fn(async () => ({ data: {} })),
}));

vi.mock("@site0/tijs", () => vi.importActual("../../../node_modules/@site0/tijs/dist/tijs.es.js"));

vi.mock("../../core/wn-server", () => ({
  Walnut: {
    exec: mocks.exec,
    fetchText: mocks.fetchText,
    postFormToGetAjax: mocks.postFormToGetAjax,
    uploadFile: vi.fn(async () => ({ data: {} })),
    getUrlForObjContent: (id: string) => `/o/content?str=${id}`,
  },
}));

import * as WN from "../index";
import { useWnObjViewer } from "../view/obj/obj-viewer/use-wn-obj-viewer";
import { useObjViewerLayout } from "../view/obj/obj-viewer/use-obj-viewer-layout";

const Viewer = (WN as any).WnObjViewer;

function blockEvent(eventName: string, data: any) {
  return { eventName, orginName: "change", data, block: { name: "meta" } } as any;
}

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  (T as any).init_ti_std_fields();
  (T as any).init_ti_std_columns();
});

describe("Viewer planned tests (h() only)", () => {
  afterEach(() => {
    (T as any).tiPutComponents({ WnObjMeta: WN.WnObjMetaInfo });
    (T as any).tiAllComponents().delete("wn-obj-spec-extra-panel");
    (T as any).tiAllComponents().delete("wn-obj-spec-noop-panel");
    vi.restoreAllMocks();
  });

  it("A1 default meta:change routes to meta-change", () => {
    const emitSpy = vi.fn();
    const api = useWnObjViewer({} as any, emitSpy);
    api.handleBlockEvent(blockEvent("meta:change", { title: "x" }));
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("meta-change", { title: "x" });
  });

  it("A2 legacy meta-change still routes once", () => {
    const emitSpy = vi.fn();
    const api = useWnObjViewer({} as any, emitSpy);
    api.handleBlockEvent(blockEvent("meta-change", { title: "x" }));
    expect(emitSpy).toHaveBeenCalledWith("meta-change", { title: "x" });
    expect(emitSpy).toHaveBeenCalledTimes(1);
  });

  it("A3 custom router key meta:change beats default alias", () => {
    const emitSpy = vi.fn();
    const api = useWnObjViewer({ blockEventRouter: { "meta:change": "content-change" } } as any, emitSpy);
    api.handleBlockEvent(blockEvent("meta:change", "plain"));
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("content-change", "plain");
  });

  it("A4 legacy workaround blockEventRouter meta:change->meta-change unchanged", () => {
    const emitSpy = vi.fn();
    const api = useWnObjViewer({ blockEventRouter: { "meta:change": "meta-change" } } as any, emitSpy);
    api.handleBlockEvent(blockEvent("meta:change", { a: 1 }));
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("meta-change", { a: 1 });
  });

  it("A5 partial custom router with other key does not block meta:change fallback", () => {
    const emitSpy = vi.fn();
    const api = useWnObjViewer({ blockEventRouter: { "extra:change": "meta-change" } } as any, emitSpy);
    api.handleBlockEvent(blockEvent("meta:change", { b: 2 }));
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("meta-change", { b: 2 });
  });

  it("A6 custom function handler receives WnObjViewerHandlerPayload and emit", () => {
    const emitSpy = vi.fn();
    let seen: any = null;
    const api = useWnObjViewer({
      meta: { id: "o1" },
      content: '{"k":1}',
      blockEventRouter: {
        "meta:change": (payload: any, emit: any) => {
          seen = payload;
          emit("meta-change", { ...payload.event.data, fromFn: true });
        },
      },
    } as any, emitSpy);
    api.handleBlockEvent(blockEvent("meta:change", { a: 3 }));
    expect(seen.event.eventName).toBe("meta:change");
    expect(seen.ContentData).toEqual({ k: 1 });
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("meta-change", { a: 3, fromFn: true });
  });

  it("A7 content-change and show-content legacy conversions", () => {
    const emit1 = vi.fn();
    const api1 = useWnObjViewer({ formatJsonIndent: 2 } as any, emit1);
    api1.handleBlockEvent(blockEvent("content-change", null));
    api1.handleBlockEvent(blockEvent("content-change", "raw"));
    api1.handleBlockEvent(blockEvent("content-change", { a: 1 }));
    expect(emit1.mock.calls.map((c) => c[1])).toEqual(["", "raw", JSON.stringify({ a: 1 }, null, 2)]);
    const emit0 = vi.fn();
    const api0 = useWnObjViewer({ formatJsonIndent: 0 } as any, emit0);
    api0.handleBlockEvent(blockEvent("content-change", { a: 1 }));
    expect(emit0).toHaveBeenLastCalledWith("content-change", '{"a":1}');
    api1.handleBlockEvent(blockEvent("show-content", 1));
    api1.handleBlockEvent(blockEvent("show-content", 0));
    expect(emit1).toHaveBeenNthCalledWith(4, "show-content", true);
    expect(emit1).toHaveBeenNthCalledWith(5, "show-content", false);
  });

  it("A8 partial change setPath default and merge/assign on existing object", () => {
    const e1 = vi.fn();
    const a1 = useWnObjViewer({ content: '{"nested":{"a":1}}', blockEventRouter: { patch: { setPath: "nested.b" } } } as any, e1);
    a1.handleBlockEvent(blockEvent("patch", { z: 9 }));
    expect(JSON.parse(e1.mock.calls[0][1])).toEqual({ nested: { a: 1, b: { z: 9 } } });

    const e2 = vi.fn();
    const a2 = useWnObjViewer({ content: '{"a":{"b":{"x":1}}}', blockEventRouter: { patch: { setPath: "a.b", setMode: "assign" } } } as any, e2);
    a2.handleBlockEvent(blockEvent("patch", { y: 2 }));
    expect(JSON.parse(e2.mock.calls[0][1])).toEqual({ a: { b: { x: 1, y: 2 } } });

    const e3 = vi.fn();
    const a3 = useWnObjViewer({ content: '{"a":{"b":{"x":{"p":1}}}}', blockEventRouter: { patch: { setPath: "a.b", setMode: "merge" } } } as any, e3);
    a3.handleBlockEvent(blockEvent("patch", { x: { q: 2 } }));
    expect(JSON.parse(e3.mock.calls[0][1])).toEqual({ a: { b: { x: { p: 1, q: 2 } } } });
  });

  it("B1 default @meta-change E2E via h() root (no router)", async () => {
    let capturedEmit: any = null;
    const ProbeMeta = defineComponent({
      name: "ProbeMetaSpec",
      emits: ["change"],
      setup(_, { emit }) {
        capturedEmit = emit;
        return () => h("div", { class: "probe-meta-spec" }, "PROBE_META_SPEC_OK");
      },
    });
    (T as any).tiPutComponents({ WnObjMeta: { ...WN.WnObjMetaInfo, com: ProbeMeta } });
    const onMeta = vi.fn();
    const Root = defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "o1", nm: "a.txt", race: "FILE", mime: "text/plain", tp: "txt" },
          content: "hello",
          onMetaChange: onMeta,
        });
      },
    });
    const html = await renderToString(createSSRApp(Root));
    expect(html).toContain("PROBE_META_SPEC_OK");
    expect(capturedEmit).toBeTruthy();
    capturedEmit("change", { title: "next" });
    expect(onMeta).toHaveBeenCalledTimes(1);
    expect(onMeta).toHaveBeenCalledWith({ title: "next" });
  });

  it("B2 h() root with kebab listener key and legacy workaround", async () => {
    let capturedEmit: any = null;
    const ProbeMeta = defineComponent({
      name: "ProbeMetaSpec2",
      emits: ["change"],
      setup(_, { emit }) {
        capturedEmit = emit;
        return () => h("div", "P2");
      },
    });
    (T as any).tiPutComponents({ WnObjMeta: { ...WN.WnObjMetaInfo, com: ProbeMeta } });
    const onMeta = vi.fn();
    const Root = defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "o1", nm: "a.txt", race: "FILE" },
          blockEventRouter: { "meta:change": "meta-change" },
          "onMeta-change": onMeta,
        } as any);
      },
    });
    await renderToString(createSSRApp(Root));
    capturedEmit("change", { title: "t2" });
    expect(onMeta).toHaveBeenCalledTimes(1);
    expect(onMeta).toHaveBeenCalledWith({ title: "t2" });
  });

  function registerExtraPanel() {
    let extraEmit: any = null;
    const Extra = defineComponent({
      name: "WnObjSpecExtraPanel",
      emits: ["change"],
      setup(_, { emit }) {
        extraEmit = emit;
        return () => h("div", "EXTRA_SPEC_OK");
      },
    });
    (T as any).tiPutComponents({
      WnObjSpecExtraPanel: {
        name: "WnObjSpecExtraPanel",
        race: (T as any).TiComRace.VIEW,
        com: Extra,
        install: (app: any) => app.component("WnObjSpecExtraPanel", Extra),
      },
    });
    return () => extraEmit;
  }

  it("B3 custom block events string + setPath two-stage chain via h()", async () => {
    const getEmit = registerExtraPanel();
    const onContent = vi.fn();
    const Root = defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "o2", nm: "c.json", race: "FILE", mime: "application/json", tp: "json" },
          content: '{"nested":{"a":1}}',
          tabs: ["extra"],
          blocks: { extra: { title: "Extra", comType: "WnObjSpecExtraPanel", comConf: {}, events: { change: "extra:change" } } },
          blockEventRouter: { "extra:change": { setPath: "nested.b" } },
          onContentChange: onContent,
        });
      },
    });
    const html = await renderToString(createSSRApp(Root));
    expect(html).toContain("EXTRA_SPEC_OK");
    getEmit()("change", { z: 9 });
    expect(onContent).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onContent.mock.calls[0][0])).toEqual({ nested: { a: 1, b: { z: 9 } } });
  });

  it("B4 blockEventRouter function handler and function events wrapper arg", async () => {
    const getEmit = registerExtraPanel();
    const fnRouter = vi.fn();
    const onContent = vi.fn();
    const Root1 = defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "o3", nm: "a.txt", race: "FILE", mime: "text/plain" },
          content: '{"n":1}',
          tabs: ["extra"],
          blocks: { extra: { title: "Extra", comType: "WnObjSpecExtraPanel", comConf: {}, events: { change: "extra:change" } } },
          blockEventRouter: { "extra:change": fnRouter },
          onContentChange: onContent,
        });
      },
    });
    await renderToString(createSSRApp(Root1));
    getEmit()("change", { k: 5 });
    expect(fnRouter).toHaveBeenCalledTimes(1);
    const [fpayload] = fnRouter.mock.calls[0];
    expect(fpayload.event.eventName).toBe("extra:change");
    expect(fpayload.event.orginName).toBe("change");
    expect(fpayload.event.data).toEqual({ k: 5 });
    expect(fpayload.ContentData).toEqual({ n: 1 });

    // function events rule: wrapper arg { eventName, orginName, data }, router not called
    const fnAdapt = vi.fn();
    const routerShouldNotRun = vi.fn();
    const Root2 = defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "o3", race: "FILE", mime: "text/plain" },
          tabs: ["extra"],
          blocks: { extra: { comType: "WnObjSpecExtraPanel", comConf: {}, events: { change: fnAdapt } } },
          blockEventRouter: { change: routerShouldNotRun, "extra:change": routerShouldNotRun },
          onContentChange: onContent,
        });
      },
    });
    const prevContentCalls = onContent.mock.calls.length;
    await renderToString(createSSRApp(Root2));
    getEmit()("change", { raw: 1 });
    expect(fnAdapt).toHaveBeenCalledTimes(1);
    expect(fnAdapt.mock.calls[0][0]).toMatchObject({ eventName: "change", orginName: "change", data: { raw: 1 } });
    expect(routerShouldNotRun).not.toHaveBeenCalled();
    expect(onContent.mock.calls.length).toBe(prevContentCalls);
  });

  it("B5 custom block requires key in tabs to render", async () => {
    registerExtraPanel();
    const htmlShown = await renderToString(createSSRApp(defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "m1", race: "FILE" },
          tabs: ["extra"],
          blocks: { extra: { title: "Extra", comType: "WnObjSpecExtraPanel", comConf: {} } },
        });
      },
    })));
    expect(htmlShown).toContain("EXTRA_SPEC_OK");

    const MetaStub = defineComponent({ name: "MetaSpecHiddenStub", render: () => h("div", "META_HIDDEN_STUB") });
    (T as any).tiPutComponents({ WnObjMeta: { ...WN.WnObjMetaInfo, com: MetaStub } });
    const htmlHidden = await renderToString(createSSRApp(defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "m1", race: "FILE" },
          tabs: ["meta"],
          blocks: { extra: { title: "Extra", comType: "WnObjSpecExtraPanel", comConf: {} } },
        });
      },
    })));
    expect(htmlHidden).not.toContain("EXTRA_SPEC_OK");
    expect(htmlHidden).toContain("META_HIDDEN_STUB");
  });

  it("C1 custom emptyRoadblock renders custom text when no meta", async () => {
    const html = await renderToString(createSSRApp(Viewer, {
      emptyRoadblock: { icon: "fas-x", text: "EMPTY_CUSTOM_SPEC" },
    }));
    expect(html).toContain("EMPTY_CUSTOM_SPEC");
  });

  it("C2 default emptyRoadblock matches hardcoded legacy default", async () => {
    const htmlDefault = await renderToString(createSSRApp(Viewer, {}));
    const legacyDefaultHtml = await renderToString(createSSRApp((T as any).TiRoadblock, {
      icon: "fas-arrow-left",
      text: "i18n:nil-detail",
    }));
    expect(htmlDefault).toBe(legacyDefaultHtml);
  });

  it("C3 panels/panelProps/upload not wired in layout output and SSR safe", async () => {
    const props = { panels: ["meta"], panelProps: { width: "50%" }, upload: { target: "~/up" } } as any;
    const layout: any = useObjViewerLayout(props, {} as any);
    expect(Object.keys(layout).sort()).toEqual([
      "blocks", "defaultTab", "keepTab", "tabItemSpace", "tabMaxWidth", "tabsAlign", "tabsAt", "wrapTabs",
    ].sort());
    const html = await renderToString(createSSRApp(Viewer, { ...props, meta: { id: "m", race: "DIR", nm: "d" }, tabs: ["preview"] }));
    expect(html.length).toBeGreaterThan(0);
  });

  it("C4 wn-hub external sample comConf/tabs and handlers compatible", async () => {
    const seen: any[] = [];
    const Root = defineComponent({
      setup() {
        return () => h(Viewer, {
          meta: { id: "o1", race: "FILE", mime: "text/plain", nm: "a.txt" },
          content: "abc",
          tabs: ["preview", "content", "meta"],
          onShowContent: (b: boolean) => seen.push(["show", b]),
          onMetaChange: (d: any) => seen.push(["meta", d]),
          onContentChange: (s: string) => seen.push(["content", s]),
        });
      },
    });
    const html = await renderToString(createSSRApp(Root));
    expect(html.length).toBeGreaterThan(0);
    const api = useWnObjViewer({ tabs: ["preview", "content", "meta"], contentTab: "content" } as any, ((...args: any[]) => seen.push(args)) as any);
    api.onTabChange({ to: { value: "content" } } as any);
    api.onTabChange({ to: { value: "preview" } } as any);
    expect(seen).toContainEqual(["show-content", true]);
    expect(seen).toContainEqual(["show-content", false]);
  });
});

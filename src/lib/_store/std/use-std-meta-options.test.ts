import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const h = vi.hoisted(() => ({
  objApi: {
    fetch: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    removeById: vi.fn(),
  },
  patchSpy: vi.fn(),
  alertMock: vi.fn().mockResolvedValue(undefined),
  diffResult: {} as Record<string, any>,
}));

vi.mock("@site0/ti-walnut", () => ({
  isWnObj: (v: any) => typeof v === "object" && v !== null && "id" in v,
  useWnObj: () => h.objApi,
  useLocalMetaEdit: (remote: any) => {
    const localMeta = ref<any>();
    return {
      localMeta,
      reset: vi.fn(() => {
        localMeta.value = undefined;
      }),
      isChanged: () => localMeta.value !== undefined,
      getDiffMeta: vi.fn(() => h.diffResult ?? {}),
      updateMeta: vi.fn((m: any) => {
        localMeta.value = { ...(localMeta.value ?? remote.value), ...m };
      }),
    };
  },
}));

vi.mock("../use-obj-content.store", () => ({
  useObjContentStore: () => ({
    changed: ref(false),
    ContentText: ref(""),
    ContentLenght: ref(0),
    ContentSha1: ref(undefined),
    loadContent: vi.fn().mockResolvedValue("body"),
    setContent: vi.fn(),
    saveChange: vi.fn(),
    getChange: vi.fn(() => []),
    dropLocalChange: vi.fn(),
    reset: vi.fn(),
    isSameFinger: vi.fn(() => false),
  }),
}));

vi.mock("../../../core", () => ({
  getObjContentFinger: (m: any) =>
    m?.id
      ? {
          id: m.id,
          sha1: m.sha1 ?? "",
          len: m.len ?? 0,
          mime: m.mime ?? "",
          tp: m.tp ?? "",
        }
      : undefined,
}));

vi.mock("@site0/tijs", async () => {
  const real = await vi.importActual<any>(
    "../../../../node_modules/@site0/tijs/dist/tijs.es.js"
  );
  return {
    Util: real.Util,
    Alert: h.alertMock,
    apply_conflict: vi.fn(),
    buildConflict: vi.fn(),
    buildDifferentItem: vi.fn(),
  };
});

import { Util } from "@site0/tijs";
import { useStdMetaStore } from "./use-std-meta.store";

describe("useStdMetaStore 未接线配置与保存草稿契约", () => {
  beforeEach(() => {
    h.objApi.fetch.mockReset();
    h.objApi.update.mockReset();
    h.patchSpy.mockReset();
    h.diffResult = {};
  });

  it("patchRemote 在 string 与 WnObj 两种 objPath 下均未接线", async () => {
    h.objApi.fetch.mockResolvedValue({ id: "o1", title: "raw" });
    const store = useStdMetaStore({
      objPath: "~/a.md",
      patchRemote: h.patchSpy,
    });
    await store.init();
    await store.refresh({ reset: true });
    expect(h.patchSpy).not.toHaveBeenCalled();
    expect(store._remote.value).toEqual({ id: "o1", title: "raw" });
    expect(h.objApi.fetch).toHaveBeenLastCalledWith("~/a.md");

    const store2 = useStdMetaStore({
      objPath: { id: "o2", title: "obj" } as any,
      patchRemote: h.patchSpy,
    });
    await store2.refresh({ reset: true });
    expect(h.objApi.fetch).toHaveBeenLastCalledWith("id:o2");
    expect(h.patchSpy).not.toHaveBeenCalled();
  });

  it("refreshWhenSave 未接线且 saveMeta 不 reset _local", async () => {
    const store = useStdMetaStore({
      objPath: "~/a.md",
      refreshWhenSave: true,
      patchRemote: h.patchSpy,
    });
    h.objApi.fetch.mockResolvedValue({ id: "o1", title: "old" });
    await store.init();
    h.objApi.fetch.mockClear();
    vi.mocked(store._local.reset).mockClear();

    h.diffResult = { title: "new" };
    h.objApi.update.mockResolvedValue({ id: "o1", title: "new", sha1: "s2" });
    await store.saveMeta();

    expect(h.objApi.update).toHaveBeenCalledTimes(1);
    expect(h.objApi.update.mock.calls[0][0]).toMatchObject({
      title: "new",
      id: "o1",
    });
    expect(store._remote.value).toEqual({
      id: "o1",
      title: "new",
      sha1: "s2",
    });
    expect(h.objApi.fetch).not.toHaveBeenCalled();
    expect(store._local.reset).not.toHaveBeenCalled();
    expect(h.patchSpy).not.toHaveBeenCalled();
    expect(store.MetaData.value.title).toBe("new");
  });

  it("saveMeta 空 diff 早退且不设置 saving 状态", async () => {
    h.objApi.fetch.mockResolvedValue({ id: "o1", title: "old" });
    const store = useStdMetaStore({ objPath: "~/a.md" });
    await store.init();
    h.objApi.update.mockClear();
    h.diffResult = {};
    await store.saveMeta();
    expect(h.objApi.update).not.toHaveBeenCalled();
    expect(store.ActionStatus.value).toBeUndefined();
  });

  it("dropChange 与 resetLocalChange 对内容草稿清理范围不同", () => {
    const store = useStdMetaStore({ objPath: "~/a.md" });
    vi.mocked(store._local.reset).mockClear();
    vi.mocked(store._content.dropLocalChange).mockClear();
    vi.mocked(store._content.reset).mockClear();

    store.dropChange();
    expect(store._local.reset).toHaveBeenCalledTimes(1);
    expect(store._content.dropLocalChange).toHaveBeenCalledTimes(1);
    expect(store._content.reset).not.toHaveBeenCalled();

    vi.mocked(store._local.reset).mockClear();
    vi.mocked(store._content.dropLocalChange).mockClear();
    vi.mocked(store._content.reset).mockClear();
    store.resetLocalChange();
    expect(store._local.reset).toHaveBeenCalledTimes(1);
    expect(store._content.reset).toHaveBeenCalledTimes(1);
    expect(store._content.dropLocalChange).not.toHaveBeenCalled();
  });

  it("refresh 对 WnObj 对象本地克隆分支与远端刷新分支", async () => {
    const obj = { id: "o1", title: "cfg" };
    h.objApi.fetch.mockResolvedValue({ id: "o1", title: "srv" });
    const store = useStdMetaStore({ objPath: obj as any });
    await store.refresh();
    expect(h.objApi.fetch).not.toHaveBeenCalled();
    expect(store._remote.value).toEqual(obj);
    expect(store._remote.value).not.toBe(obj);

    h.objApi.fetch.mockClear();
    await store.refresh({ reset: true });
    expect(h.objApi.fetch).toHaveBeenCalledTimes(1);
    expect(h.objApi.fetch).toHaveBeenCalledWith("id:o1");
  });

  it("Util.jsonClone 是 cloneDeep：保留函数引用与 undefined 键", () => {
    const fn = () => 1;
    const raw: any = { fn, u: undefined, nested: { a: 1 } };
    const clone: any = Util.jsonClone(raw);
    expect(clone.fn).toBe(fn);
    expect("u" in clone).toBe(true);
    expect(clone.u).toBeUndefined();
    expect(clone.nested).not.toBe(raw.nested);
  });

  it("setOptions 不更新构造期确定的 _auto_load_content ref", async () => {
    const store = useStdMetaStore({ objPath: "~/a.md", autoLoadContent: false });
    store.setOptions({ objPath: "~/a.md", autoLoadContent: true });
    expect(store._auto_load_content.value).toBe(false);
    await store.setAutoLoadContent(true);
    expect(store._auto_load_content.value).toBe(true);
  });
});

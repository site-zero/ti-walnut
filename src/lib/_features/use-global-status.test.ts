import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@site0/tijs", async () => {
  const real = await vi.importActual<any>(
    "../../../node_modules/@site0/tijs/dist/tijs.es.js"
  );
  return { Util: real.Util };
});

import { getGlobalStatus, useGlobalStatus } from "./use-global-status";

describe("useGlobalStatus / getGlobalStatus", () => {
  beforeEach(() => {
    const st = getGlobalStatus();
    st.resetData();
    st.setData({
      appName: undefined,
      appTitle: undefined,
      serverBase: "/",
      configName: "server.config.json",
      appBase: undefined,
      selectedRows: undefined,
      currentObj: undefined,
    });
  });

  it("单例共享与 autoReset 默认行为", () => {
    const a = useGlobalStatus({ autoReset: false });
    a.setData({ appLoading: true, loading: true });
    useGlobalStatus({ autoReset: false });
    getGlobalStatus();
    expect(a.Data.value.appLoading).toBe(true);
    const b = useGlobalStatus();
    expect(a.Data.value.appLoading).toBe(false);
    expect(a.Data.value.loading).toBe(false);
    expect(a).toBe(b);
  });

  it("Data 与 _data 指向同一状态对象且字段为 boolean | string", () => {
    const st = getGlobalStatus();
    expect(st.Data.value).toBe(st._data.value);
    st.setData({ appTitle: "T", appLoading: true });
    expect(st.Data.value.appTitle).toBe("T");
    if (st.Data.value.appLoading) {
      expect(true).toBe(true);
    }
    const raw: boolean | string = st.Data.value.appLoading;
    expect(raw).toBe(true);
    st._data.value.loading = "busy";
    expect(st.Data.value.loading).toBe("busy");
  });

  it("resetData 精确重置 8 个运行字段并保留其他字段", () => {
    const st = getGlobalStatus();
    st.setData({
      appLoading: true,
      loading: "x",
      saving: true,
      removing: true,
      changed: true,
      exposeHidden: true,
      processing: "job",
      process: { title: "p" } as any,
      appName: "Keep",
      appTitle: "KeepTitle",
      serverBase: "/custom/",
      configName: "custom.json",
      appBase: "/a/b/",
      selectedRows: 3,
      currentObj: { id: "o1" },
    });
    st.resetData();
    expect(st.Data.value.appLoading).toBe(false);
    expect(st.Data.value.loading).toBe(false);
    expect(st.Data.value.saving).toBe(false);
    expect(st.Data.value.removing).toBe(false);
    expect(st.Data.value.changed).toBe(false);
    expect(st.Data.value.exposeHidden).toBe(false);
    expect(st.Data.value.processing).toBe(false);
    expect(st.Data.value.process).toBeUndefined();

    expect(st.Data.value.appName).toBe("Keep");
    expect(st.Data.value.appTitle).toBe("KeepTitle");
    expect(st.Data.value.serverBase).toBe("/custom/");
    expect(st.Data.value.configName).toBe("custom.json");
    expect(st.Data.value.appBase).toBe("/a/b/");
    expect(st.Data.value.selectedRows).toBe(3);
    expect(st.Data.value.currentObj).toEqual({ id: "o1" });
  });

  it("process 未设置时可选进度动作静默不生效", () => {
    const st = getGlobalStatus();
    st.setData({ process: undefined });
    expect(() => {
      st.updateProcess({});
      st.setProcessProgress(10);
      st.pushProcessLog("x");
      st.setProcessAbort(undefined);
    }).not.toThrow();
  });
});

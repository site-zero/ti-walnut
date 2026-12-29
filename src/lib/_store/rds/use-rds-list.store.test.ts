import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { wnRunCommand } from "../../../core/wn-run-command";
import * as realSqlxModule from "../../_features/use-sqlx";
import {
  useRdsListStore as createRealRdsListStore,
  type RdsListStoreOptions,
} from "./use-rds-list.store";

type LocalEditMockState = {
  localList: ReturnType<typeof ref<any[] | undefined>>;
  dirty: ReturnType<typeof ref<boolean>>;
  reset: ReturnType<typeof vi.fn>;
  isChanged: () => boolean;
  makeChanges: ReturnType<typeof vi.fn>;
  setDraft: (items: any[]) => void;
};

const rdsMocks = vi.hoisted(() => ({
  useSqlxImpl: undefined as undefined | ((dao?: string) => any),
  sqlxExecMock: undefined as any,
  sqlxQueryMock: undefined as any,
  sqlxCountMock: undefined as any,
  alertErrorMock: undefined as any,
  mcre: undefined as any,
  localEdits: [] as LocalEditMockState[],
  sqlxMod: undefined as any,
  wnRunCommand: undefined as any,
  vueRef: undefined as any,
}));

// 同步工厂避免 await import 循环依赖死锁；getter 在 SUT 调用时返回模块体已填充的真实引用
vi.mock("@site0/ti-walnut", () => {
  return {
    get JoinChange() {
      return rdsMocks.sqlxMod.JoinChange;
    },
    get joinSqlChanges() {
      return rdsMocks.sqlxMod.joinSqlChanges;
    },
    useSqlx: (dao?: string) => rdsMocks.useSqlxImpl!(dao),
    useLocalListEdit: (_remote: any, options: any): LocalEditMockState => {
      const vueRef = rdsMocks.vueRef;
      const localList = vueRef(
        options?.__localDraft
          ? options.__localDraft.map((x: any) => ({ ...x }))
          : undefined
      );
      const dirty = vueRef(!!options?.__localDraft);
      const reset = vi.fn(() => {
        localList.value = undefined;
        dirty.value = false;
      });
      const state: LocalEditMockState = {
        localList: localList as any,
        dirty: dirty as any,
        reset,
        isChanged: () => dirty.value,
        makeChanges: vi.fn(() => rdsMocks.mcre ?? { changes: [] }),
        setDraft: (items: any[]) => {
          localList.value = items;
          dirty.value = true;
        },
      };
      rdsMocks.localEdits.push(state);
      return state;
    },
    updatePager: vi.fn((pager: any, update: any) => Object.assign(pager, update)),
    updatePagerTotal: (pager: any, total: number) => {
      pager.totalCount = total;
    },
    Walnut: {
      exec: (cmdText: string, options: any) =>
        rdsMocks.wnRunCommand(
          "http://localhost/a/run/wn-term",
          {},
          cmdText,
          options
        ),
    },
    useSessionStore: () => ({
      data: { env: { PWD: "/home/demo" }, mainGroup: "g" },
    }),
  };
});

rdsMocks.sqlxMod = realSqlxModule;
rdsMocks.wnRunCommand = wnRunCommand;
rdsMocks.vueRef = ref;

vi.mock("@site0/tijs", async () => {
  const { default: _ } = await import("lodash");
  return {
    AlertError: (...args: any[]) => rdsMocks.alertErrorMock(...args),
    useKeep: () => ({
      loadObj: () => undefined,
      save: vi.fn(),
      remove: vi.fn(),
    }),
    Util: {
      jsonClone: (v: any) => _.cloneDeep(v),
      filterRecordNilValue: (v: any) => v ?? {},
      filterRecordNilValueDeeply: (v: any) => v ?? {},
      buildDifferentItem: (local: any) => local,
      explainObj: (_ctx: any, v: any) => v,
    },
    Match: { parse: () => ({ test: () => true }) },
    apply_conflict_list: vi.fn(),
    buildConflictList: vi.fn(),
    buildDifferentListItems: vi.fn(),
  };
});

function createStore(options: Record<string, any> = {}) {
  const opts: RdsListStoreOptions = {
    daoName: "test_dao",
    query: { filter: {}, sorter: {}, pager: { pageNumber: 1, pageSize: 50 } },
    sqlQuery: "pet.query",
    sqlCount: "pet.count",
    makeChange: {} as any,
    ...options,
  } as RdsListStoreOptions;
  return createRealRdsListStore(opts);
}

function mockResponse(status: number, body: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      status,
      ok: status >= 200 && status < 300,
      statusText: String(status),
      text: async () => body,
    })
  );
}

/** 切换为真实 useSqlx（内部走 Walnut.exec -> 真实 wnRunCommand -> fetch stub） */
function useRealSqlxWithQueryMock() {
  const sqlxMod = rdsMocks.sqlxMod;
  rdsMocks.useSqlxImpl = () => ({
    ...sqlxMod.defineSqlx("test_dao_real"),
    query: rdsMocks.sqlxQueryMock,
    count: rdsMocks.sqlxCountMock,
  });
}

describe("useRdsListStore.saveChange 逐路径默认兼容与 strict", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    rdsMocks.localEdits.length = 0;
    rdsMocks.mcre = { changes: [{ sql: "pet.save", vars: { id: "1" } }] };
    rdsMocks.sqlxExecMock = vi.fn().mockResolvedValue({ updateCount: 1 });
    rdsMocks.sqlxQueryMock = vi.fn().mockResolvedValue([{ id: "1", nm: "ok" }]);
    rdsMocks.sqlxCountMock = vi.fn().mockResolvedValue(1);
    rdsMocks.alertErrorMock = vi
      .fn()
      .mockImplementation(async (_t: string, _c: any, reason: any) => {
        throw reason;
      });
    rdsMocks.useSqlxImpl = () => ({
      exec: rdsMocks.sqlxExecMock,
      query: rdsMocks.sqlxQueryMock,
      count: rdsMocks.sqlxCountMock,
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    unhandled.length = 0;
    process.on("unhandledRejection", onUnhandled);
  });

  afterEach(async () => {
    await new Promise((r) => setTimeout(r, 25));
    process.off("unhandledRejection", onUnhandled);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    expect(unhandled).toEqual([]);
  });

  it("U-RDS-0: barrel 提供同一引用 JoinChange 与 joinSqlChanges，枚举比较分支确实生效", async () => {
    const sqlxMod = rdsMocks.sqlxMod;
    const res = sqlxMod.joinSqlChanges(
      [],
      { errors: [{ errMsg: "x" }], changes: [] },
      { quiet: true }
    );
    expect(res).toBe(sqlxMod.JoinChange.WithError);
    expect(typeof sqlxMod.JoinChange.WithError).toBe("number");

    // SUT 校验失败分支被走到：sqlxExecMock 未被调用、AlertError 弹 1 次
    rdsMocks.mcre = { errors: [{ errMsg: "校验失败" }], changes: [] };
    const rds = createStore({ __localDraft: [{ id: "1" }] });
    await expect(rds.saveChange()).resolves.toBeUndefined();
    expect(rdsMocks.sqlxExecMock).not.toHaveBeenCalled();
    expect(rdsMocks.alertErrorMock).toHaveBeenCalledTimes(1);
  });

  it("U-RDS-1: 校验失败默认 resolved 且安全弹 1 次；strict reject kind=validation；均保留草稿", async () => {
    rdsMocks.mcre = {
      errors: [{ errMsg: "字段不合法" }, { errMsg: "长度超限" }],
      changes: [],
    };
    // AlertError 延迟 20ms 后 reject 也应被安全接住
    rdsMocks.alertErrorMock.mockImplementation(
      () =>
        new Promise((_resolve, reject) =>
          setTimeout(() => reject(new Error("modal closed")), 20)
        )
    );

    const rdsDef = createStore({ __localDraft: [{ id: "1", nm: "draft" }] });
    const resetSpy = rdsMocks.localEdits[0].reset;

    await expect(rdsDef.saveChange()).resolves.toBeUndefined();
    expect(rdsMocks.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(rdsMocks.alertErrorMock.mock.calls[0][0]).toBe("Fail to joinChanges");
    expect(rdsMocks.sqlxExecMock).not.toHaveBeenCalled();
    expect(resetSpy).not.toHaveBeenCalled();
    expect(rdsDef.changed.value).toBe(true);
    expect(rdsDef.listData.value).toEqual([{ id: "1", nm: "draft" }]);

    rdsMocks.alertErrorMock.mockClear();
    const err: any = await rdsDef
      .saveChange({ transLevel: 1, strict: true })
      .catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("RdsSaveChangeError");
    expect(err.kind).toBe("validation");
    expect(rdsMocks.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(rdsMocks.sqlxExecMock).not.toHaveBeenCalled();
    expect(resetSpy).not.toHaveBeenCalled();
    expect(rdsDef.changed.value).toBe(true);
  });

  it("U-RDS-2: 无变更默认与 strict 均 resolved undefined，不调 SQL、不 reset", async () => {
    rdsMocks.mcre = { changes: [] };
    const rds = createStore();
    const resetSpy = rdsMocks.localEdits[0].reset;

    await expect(rds.saveChange()).resolves.toBeUndefined();
    await expect(rds.saveChange({ strict: true })).resolves.toBeUndefined();
    expect(rdsMocks.sqlxExecMock).not.toHaveBeenCalled();
    expect(resetSpy).not.toHaveBeenCalled();
    expect(rdsMocks.alertErrorMock).not.toHaveBeenCalled();
  });

  it("U-RDS-3: 真实链路非 2xx 普通 JSON 默认 resolved 且不内部 reset（含 refreshWhenSave:true）；strict reject", async () => {
    const raw = '{"ok":false,"errCode":"e.bean.mapping.invalid"}';
    useRealSqlxWithQueryMock();

    // 1) refreshWhenSave 默认 false
    mockResponse(500, raw);
    const rds1 = createStore({ __localDraft: [{ id: "1" }] });
    const reset1 = rdsMocks.localEdits[0].reset;
    await expect(rds1.saveChange()).resolves.toBeUndefined();
    expect(reset1).not.toHaveBeenCalled();
    expect(rds1.changed.value).toBe(true);
    expect(rdsMocks.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(rdsMocks.alertErrorMock.mock.calls[0][0]).toBe("Save Failed");
    expect(rdsMocks.sqlxQueryMock).not.toHaveBeenCalled();

    // 2) refreshWhenSave: true 也不应进入内部刷新/重置
    rdsMocks.alertErrorMock.mockClear();
    mockResponse(500, raw);
    const rds2 = createStore({
      refreshWhenSave: true,
      __localDraft: [{ id: "1" }],
    });
    const reset2 = rdsMocks.localEdits[1].reset;
    await expect(rds2.saveChange()).resolves.toBeUndefined();
    expect(reset2).not.toHaveBeenCalled();
    expect(rdsMocks.sqlxQueryMock).not.toHaveBeenCalled();
    expect(rds2.changed.value).toBe(true);

    // 3) strict reject 且携带 status/rawBody
    mockResponse(500, raw);
    const rds3 = createStore({
      refreshWhenSave: true,
      __localDraft: [{ id: "1" }],
    });
    const err: any = await rds3.saveChange({ strict: true }).catch((e) => e);
    expect(err).toBeDefined();
    expect(err.status).toBe(500);
    expect(err.rawBody).toBe(raw);
    expect(rdsMocks.localEdits[2].reset).not.toHaveBeenCalled();
    expect(rds3.changed.value).toBe(true);
  });

  it("U-RDS-4: HTTP 401 默认 resolved undefined、不弹窗、不 reset（clearTicket 副作用保留）；strict reject", async () => {
    useRealSqlxWithQueryMock();

    mockResponse(401, "unauthorized");
    const rds = createStore({ __localDraft: [{ id: "1" }] });
    await expect(rds.saveChange()).resolves.toBeUndefined();
    expect(rdsMocks.alertErrorMock).not.toHaveBeenCalled();
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
    expect(rds.changed.value).toBe(true);

    mockResponse(401, "unauthorized");
    const err: any = await rds.saveChange({ strict: true }).catch((e) => e);
    expect(err?.status).toBe(401);
    expect(err?.legacyTransportResolved).toBe(true);
    expect(rdsMocks.alertErrorMock).not.toHaveBeenCalled();
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
  });

  it("U-RDS-5: 默认 bearAbort abort 默认 resolved undefined 且不弹窗不 reset；strict reject", async () => {
    useRealSqlxWithQueryMock();
    const makeAbort = () => {
      const e = new Error("The user aborted a request");
      e.name = "AbortError";
      return e;
    };

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(makeAbort()));
    const rds = createStore({ __localDraft: [{ id: "1" }] });
    await expect(rds.saveChange()).resolves.toBeUndefined();
    expect(rdsMocks.alertErrorMock).not.toHaveBeenCalled();
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
    expect(rds.changed.value).toBe(true);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(makeAbort()));
    const err: any = await rds.saveChange({ strict: true }).catch((e) => e);
    expect(err).toBeDefined();
    expect(err.name).toBe("AbortError");
    expect(rdsMocks.alertErrorMock).not.toHaveBeenCalled();
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
  });

  it.each([
    ["SQL 失败", () => new Error("SQL fail")],
    [
      "非 2xx e.xxx named Error",
      () => Object.assign(new Error("dvcheck fail"), { name: "e.cmd.sqlx_dvcheck.fail" }),
    ],
    ["网络异常 Error", () => new Error("ECONNRESET")],
  ])("U-RDS-6: sqlx.exec reject（%s）默认与 strict 均 reject 原错误引用、草稿保留、0 游离 rejection", async (_label, makeErr) => {
    const err = makeErr();
    rdsMocks.sqlxExecMock.mockRejectedValueOnce(err).mockRejectedValueOnce(err);
    // 模拟 AlertError 延迟 20ms reject，确保 alertErrorSafe await 并接住后才 throw 原 e
    rdsMocks.alertErrorMock.mockImplementation(
      () =>
        new Promise((_resolve, reject) =>
          setTimeout(() => reject(new Error("dialog dismissed")), 20)
        )
    );

    const rds = createStore({ __localDraft: [{ id: "1" }] });
    await expect(rds.saveChange()).rejects.toBe(err);
    expect(rdsMocks.alertErrorMock).toHaveBeenCalledTimes(1);
    expect(rdsMocks.alertErrorMock.mock.calls[0][0]).toBe("Save Failed");
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
    expect(rds.ActionStatus.value).toBeUndefined();
    expect(rds.changed.value).toBe(true);

    rdsMocks.alertErrorMock.mockClear();
    await expect(rds.saveChange({ strict: true })).rejects.toBe(err);
    expect(rds.ActionStatus.value).toBeUndefined();
    expect(rds.changed.value).toBe(true);
  });

  it("U-RDS-7: refreshWhenSave:true SQL 成功但 queryRemoteList reject：默认/strict 均 reject 原刷新错误且 _local.reset 未执行", async () => {
    const refreshErr = new Error("refresh query failed");
    rdsMocks.sqlxQueryMock.mockRejectedValue(refreshErr);

    const rds = createStore({
      refreshWhenSave: true,
      __localDraft: [{ id: "1" }],
    });
    const resetSpy = rdsMocks.localEdits[0].reset;

    await expect(rds.saveChange()).rejects.toBe(refreshErr);
    expect(resetSpy).not.toHaveBeenCalled();
    expect(rds.changed.value).toBe(true);
    expect(rds.ActionStatus.value).toBeUndefined();

    await expect(rds.saveChange({ strict: true })).rejects.toBe(refreshErr);
    expect(resetSpy).not.toHaveBeenCalled();
  });

  it("U-RDS-8: 冻结错误对象 Object.freeze(err) reject 时默认与 strict 仍 reject 同一引用", async () => {
    const frozenErr = Object.freeze(new Error("frozen SQL error"));
    rdsMocks.sqlxExecMock.mockRejectedValue(frozenErr);

    const rds = createStore({ __localDraft: [{ id: "1" }] });
    await expect(rds.saveChange()).rejects.toBe(frozenErr);
    await expect(rds.saveChange({ strict: true })).rejects.toBe(frozenErr);
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
    expect(rds.ActionStatus.value).toBeUndefined();
  });

  it("U-RDS-9: 全部成功 resolved undefined，内部调 sqlx.exec 带 {transLevel, strict:true}，refreshWhenSave:true 刷新后 reset", async () => {
    const rds1 = createStore({ transLevel: undefined } as any);
    await expect(rds1.saveChange()).resolves.toBeUndefined();
    expect(rdsMocks.sqlxExecMock).toHaveBeenCalledWith(
      [{ sql: "pet.save", vars: { id: "1" } }],
      { transLevel: 1, strict: true }
    );
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();

    const rds2 = createStore({
      refreshWhenSave: true,
      __localDraft: [{ id: "1" }],
    });
    const resetSpy = rdsMocks.localEdits[1].reset;
    await expect(
      rds2.saveChange({ transLevel: 2, strict: true })
    ).resolves.toBeUndefined();
    expect(rdsMocks.sqlxExecMock).toHaveBeenLastCalledWith(
      [{ sql: "pet.save", vars: { id: "1" } }],
      { transLevel: 2, strict: true }
    );
    expect(rdsMocks.sqlxQueryMock).toHaveBeenCalledTimes(1);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(rds2.changed.value).toBe(false);
  });
});

describe("wn-hub caller pattern compatibility", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    rdsMocks.localEdits.length = 0;
    rdsMocks.mcre = { changes: [{ sql: "pet.save", vars: { id: "1" } }] };
    rdsMocks.sqlxExecMock = vi.fn();
    rdsMocks.sqlxQueryMock = vi.fn().mockResolvedValue([{ id: "1", nm: "remote" }]);
    rdsMocks.sqlxCountMock = vi.fn().mockResolvedValue(1);
    rdsMocks.alertErrorMock = vi
      .fn()
      .mockImplementation(async (_t: string, _c: any, reason: any) => {
        throw reason;
      });
    rdsMocks.useSqlxImpl = () => ({
      exec: rdsMocks.sqlxExecMock,
      query: rdsMocks.sqlxQueryMock,
      count: rdsMocks.sqlxCountMock,
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    unhandled.length = 0;
    process.on("unhandledRejection", onUnhandled);
  });

  afterEach(async () => {
    await new Promise((r) => setTimeout(r, 25));
    process.off("unhandledRejection", onUnhandled);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    expect(unhandled).toEqual([]);
  });

  it("变体 1：try { await saveChange(); await refresh(); } catch 在 SQL reject 时跳过 refresh、草稿保留、catch 原 e", async () => {
    const sqlErr = new Error("duplicate key");
    rdsMocks.sqlxExecMock.mockRejectedValueOnce(sqlErr);

    const rds = createStore({
      __localDraft: [{ id: "1", nm: "draft-value" }],
    });
    const resetSpy = rdsMocks.localEdits[0].reset;

    async function externalSaveChange() {
      await rds.saveChange();
    }
    async function externalRefresh() {
      await rds.refresh({ reset: true });
    }

    const refreshSpy = vi.spyOn(rds, "refresh");
    let caught: unknown;
    try {
      await externalSaveChange();
      await externalRefresh();
    } catch (e) {
      caught = e;
    }

    expect(caught).toBe(sqlErr);
    expect(refreshSpy).not.toHaveBeenCalled();
    expect(rdsMocks.sqlxQueryMock).not.toHaveBeenCalled();
    expect(resetSpy).not.toHaveBeenCalled();
    expect(rds.changed.value).toBe(true);
    expect(rds.listData.value).toEqual([{ id: "1", nm: "draft-value" }]);
  });

  it("变体 2：仅 saveChange 外包 try/catch 独立语句：catch 仍捕获原 sqlErr，草稿保留", async () => {
    const sqlErr = new Error("SQL constraint failed");
    rdsMocks.sqlxExecMock.mockRejectedValueOnce(sqlErr);

    const rds = createStore({ __localDraft: [{ id: "1", nm: "draft" }] });
    async function externalSaveChange() {
      await rds.saveChange();
    }

    let lastErr: unknown;
    try {
      await externalSaveChange();
    } catch (e) {
      lastErr = e;
    }

    expect(lastErr).toBe(sqlErr);
    expect(rdsMocks.sqlxQueryMock).not.toHaveBeenCalled();
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
    expect(rds.changed.value).toBe(true);
  });

  it("变体 3：传参 saveChange({transLevel:1}) 与 e.xxx named Error reject：后续 refresh 不执行", async () => {
    const namedErr = Object.assign(new Error("dvcheck failed"), {
      name: "e.cmd.sqlx_dvcheck.fail",
    });
    rdsMocks.sqlxExecMock.mockRejectedValueOnce(namedErr);

    const rds = createStore({ __localDraft: [{ id: "1", nm: "draft" }] });
    let caught: unknown;
    try {
      await rds.saveChange({ transLevel: 1 });
      await rds.refresh({ reset: true });
    } catch (e) {
      caught = e;
    }

    expect(caught).toBe(namedErr);
    expect(rdsMocks.sqlxQueryMock).not.toHaveBeenCalled();
    expect(rdsMocks.localEdits[0].reset).not.toHaveBeenCalled();
    expect(rds.changed.value).toBe(true);
  });

  it("对照：非 2xx 普通 JSON 默认 resolved 后外部自行 refresh({reset:true}) 仍会清草稿（如实锁定残余边界）", async () => {
    useRealSqlxWithQueryMock();
    mockResponse(500, '{"ok":false,"errCode":"e.bean.mapping.invalid"}');

    const rds = createStore({
      refreshWhenSave: true,
      __localDraft: [{ id: "1", nm: "draft" }],
    });
    await expect(rds.saveChange()).resolves.toBeUndefined();
    // 组内不 reset；但外部若在 resolved 后主动调用 refresh({reset:true})，第二句仍会执行并清草稿
    expect(rds.changed.value).toBe(true);
    await rds.refresh({ reset: true });
    expect(rds.changed.value).toBe(false);
  });
});

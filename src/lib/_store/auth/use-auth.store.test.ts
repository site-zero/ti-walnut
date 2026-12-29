import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, ref } from "vue";
import {
  AuthSaveChangeError,
  useAuthStore,
  type AuthStoreOptions,
} from "./use-auth.store";
import { useRdsListStore as createRealRdsListStore } from "../rds/use-rds-list.store";
import * as realSqlxModule from "../../_features/use-sqlx";
import { wnRunCommand } from "../../../core/wn-run-command";

const authMocks = vi.hoisted(() => ({
  createGroup: undefined as any,
  alertErrorMock: undefined as any,
  realLocalEdits: [] as any[],
  sqlxMod: undefined as any,
  wnRunCommand: undefined as any,
  vueRef: undefined as any,
}));

vi.mock("./use-auth-reset-passwd", () => ({
  useAuthResetPasswd: () => vi.fn(),
}));

vi.mock("@site0/ti-walnut", () => {
  return {
    useStdListStore: (options: any) => authMocks.createGroup("std", options),
    useRdsListStore: (options: any) => authMocks.createGroup("rds", options),
    useSessionStore: () => ({
      data: { env: { PWD: "/home/demo" }, mainGroup: "grp" },
    }),
    useGlobalStatus: () => ({ setData: vi.fn() }),
    // 同步 getter 在 SUT 运行时返回真实模块引用，避免 await import 循环死锁
    get JoinChange() {
      return authMocks.sqlxMod.JoinChange;
    },
    get joinSqlChanges() {
      return authMocks.sqlxMod.joinSqlChanges;
    },
    useSqlx: (dao?: string) => authMocks.sqlxMod.defineSqlx(dao ?? "default_dao"),
    useLocalListEdit: (_remote: any, options: any) => {
      const vueRef = authMocks.vueRef;
      const localList = vueRef(
        options?.__localDraft
          ? options.__localDraft.map((x: any) => ({ ...x }))
          : [{ id: "default-draft" }]
      );
      const dirty = vueRef(true);
      const reset = vi.fn(() => {
        localList.value = undefined;
        dirty.value = false;
      });
      const state = {
        localList,
        dirty,
        reset,
        isChanged: () => dirty.value,
        makeChanges: vi.fn(
          () => options?.__mcre ?? { changes: [{ sql: "t.save", vars: {} }] }
        ),
        makeDifferents: () => [],
      };
      authMocks.realLocalEdits.push(state);
      return state;
    },
    updatePager: vi.fn((pager: any, update: any) => Object.assign(pager, update)),
    updatePagerTotal: (pager: any, total: number) => {
      pager.totalCount = total;
    },
    Walnut: {
      exec: (cmdText: string, options: any) =>
        authMocks.wnRunCommand(
          "http://localhost/a/run/wn-term",
          {},
          cmdText,
          options
        ),
    },
  };
});

authMocks.sqlxMod = realSqlxModule;
authMocks.wnRunCommand = wnRunCommand;
authMocks.vueRef = ref;

vi.mock("@site0/tijs", async () => {
  const { default: _ } = await import("lodash");
  return {
    AlertError: (...args: any[]) => authMocks.alertErrorMock(...args),
    jsonClone: (v: any) => _.cloneDeep(v),
    Str: {
      splitIgnoreBlank: (s: string) => (s || "").split(/[\s,]+/).filter(Boolean),
    },
    Alg: {},
    Util: {
      jsonClone: (v: any) => _.cloneDeep(v),
      filterRecordNilValue: (v: any) => v ?? {},
      filterRecordNilValueDeeply: (v: any) => v ?? {},
    },
    Match: { parse: () => ({ test: () => true }) },
    useKeep: () => ({ loadObj: () => undefined, save: vi.fn(), remove: vi.fn() }),
    apply_conflict_list: vi.fn(),
    buildConflictList: vi.fn(),
    buildDifferentListItems: vi.fn(),
  };
});

type GroupFailureSpec = {
  fail?: unknown;
  delayMs?: number;
  alreadyAlerted?: boolean;
  onSettle?: () => void;
};

function makeFakeGroup(spec: GroupFailureSpec = {}) {
  const draft = ref([{ id: "draft-item" }]);
  const changed = computed(() => draft.value.length > 0);
  const dropChange = vi.fn(() => {
    draft.value = [];
  });
  const saveChange = vi.fn(
    async (setup?: { force?: boolean; strict?: boolean }) => {
      if (spec.delayMs) {
        await new Promise((r) => setTimeout(r, spec.delayMs));
      }
      if (spec.fail !== undefined) {
        try {
          spec.onSettle?.();
        } catch {}
        if (setup?.strict) {
          if (spec.alreadyAlerted && spec.fail && typeof spec.fail === "object") {
            try {
              (spec.fail as any).alerted = true;
            } catch {}
          }
          throw spec.fail;
        }
        // 模拟组 legacy 非 strict 下本可能 resolved 的行为，反向验证 AuthStore 必须传 strict:true
        return;
      }
      spec.onSettle?.();
    }
  );

  return {
    draft,
    changed,
    dropChange,
    saveChange,
    listData: ref([] as any[]),
    ActionBarVars: ref({}),
    ActionStatus: ref(undefined),
    CurrentItem: ref({}),
    currentId: ref("u1"),
  };
}

const GROUP_KEYS = ["users", "roles", "userRoleMappings"] as const;

function createAuth(groupSpecs: GroupFailureSpec[], kinds?: Array<"rds" | "std">) {
  const groupMocks = groupSpecs.map((s) => makeFakeGroup(s));
  let idx = 0;
  authMocks.createGroup = () => {
    const g = groupMocks[idx++];
    return g;
  };
  const options: AuthStoreOptions = {
    mainObjType: "user",
    userStoreType: kinds?.[0] ?? "rds",
    roleStoreType: kinds?.[1] ?? "rds",
    userRoleMappingStoreType: kinds?.[2] ?? "rds",
  };
  const auth = useAuthStore(options);
  return { auth, groupMocks };
}

describe("AuthStore.saveChange 组合器契约", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    authMocks.realLocalEdits.length = 0;
    authMocks.alertErrorMock = vi
      .fn()
      .mockImplementation(async (_t: string, _c: any, reason: any) => {
        throw reason;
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

  it("公开 legacy 快照与全成功：默认、{force:true}、{strict:true} 均 resolved undefined，三组草稿清空且不弹窗", async () => {
    // 纯 rds 默认无参
    let { auth, groupMocks } = createAuth([{}, {}, {}]);
    await expect(auth.saveChange()).resolves.toBeUndefined();
    groupMocks.forEach((g) => {
      expect(g.dropChange).toHaveBeenCalledTimes(1);
      expect(g.saveChange).toHaveBeenCalledWith({ force: false, strict: true });
      expect(g.draft.value).toEqual([]);
      expect(g.changed.value).toBe(false);
    });

    // 混合 rds + std，{force:true}
    ({ auth, groupMocks } = createAuth(
      [{}, {}, {}],
      ["rds", "std", "rds"]
    ));
    await expect(auth.saveChange({ force: true })).resolves.toBeUndefined();
    groupMocks.forEach((g) => {
      expect(g.saveChange).toHaveBeenCalledWith({ force: true, strict: true });
      expect(g.dropChange).toHaveBeenCalledTimes(1);
    });

    // opt-in strict 全成功仍 resolved undefined
    ({ auth, groupMocks } = createAuth([{}, {}, {}]));
    await expect(auth.saveChange({ strict: true })).resolves.toBeUndefined();
    groupMocks.forEach((g) => expect(g.dropChange).toHaveBeenCalledTimes(1));
    expect(authMocks.alertErrorMock).not.toHaveBeenCalled();
  });

  const partialCases: Array<{ failedIdx: number[]; label: string }> = [
    { failedIdx: [0], label: "仅 users 失败" },
    { failedIdx: [1], label: "仅 roles 失败" },
    { failedIdx: [2], label: "仅 userRoleMappings 失败" },
    { failedIdx: [0, 1], label: "users+roles 失败" },
    { failedIdx: [0, 2], label: "users+mappings 失败" },
    { failedIdx: [1, 2], label: "roles+mappings 失败" },
  ];

  it.each(partialCases)(
    "部分成功（$label）：默认 resolved undefined 只清成功组；strict reject AuthSaveChangeError 且 failures 正确",
    async ({ failedIdx }) => {
      const specs: GroupFailureSpec[] = GROUP_KEYS.map((k, i) =>
        failedIdx.includes(i) ? { fail: new Error(`fail-${k}`) } : {}
      );
      let { auth, groupMocks } = createAuth(specs);

      // 默认调用：绝不 reject，只清成功组草稿
      await expect(auth.saveChange()).resolves.toBeUndefined();
      groupMocks.forEach((g, i) => {
        // 所有组都被内部以 strict:true 调用（mock 仅在 strict:true 下 reject）
        expect(g.saveChange).toHaveBeenCalledWith({
          force: false,
          strict: true,
        });
        if (failedIdx.includes(i)) {
          expect(g.dropChange).not.toHaveBeenCalled();
          expect(g.changed.value).toBe(true);
        } else {
          expect(g.dropChange).toHaveBeenCalledTimes(1);
          expect(g.changed.value).toBe(false);
        }
      });

      // 显式 opt-in strict：reject AuthSaveChangeError
      ({ auth, groupMocks } = createAuth(specs));
      const err = await auth.saveChange({ strict: true }).catch((e) => e);
      expect(err).toBeInstanceOf(AuthSaveChangeError);
      expect(err.name).toBe("AuthSaveChangeError");
      expect(err.failures.map((f: any) => f.group)).toEqual(
        GROUP_KEYS.filter((_, i) => failedIdx.includes(i))
      );
      err.failures.forEach((f: any) => {
        expect(f.reason).toBeInstanceOf(Error);
        expect(f.reason.message).toBe(`fail-${f.group}`);
      });
      groupMocks.forEach((g, i) => {
        if (failedIdx.includes(i)) {
          expect(g.changed.value).toBe(true);
        } else {
          expect(g.changed.value).toBe(false);
        }
      });
    }
  );

  it("三组全失败（5ms/15ms/30ms 不同速度）：默认等全部组 settle 后 resolved undefined 且草稿全保留；strict 汇总 3 组", async () => {
    const completed: string[] = [];
    const delays = [5, 30, 15];
    const specs: GroupFailureSpec[] = GROUP_KEYS.map((k, i) => ({
      fail: new Error(`fail-${k}`),
      delayMs: delays[i],
      onSettle: () => {
        completed.push(k);
      },
    }));
    const { auth, groupMocks } = createAuth(specs);

    await expect(auth.saveChange()).resolves.toBeUndefined();
    expect(completed).toHaveLength(3);
    expect(completed.sort()).toEqual([...GROUP_KEYS].sort());
    groupMocks.forEach((g) => {
      expect(g.dropChange).not.toHaveBeenCalled();
      expect(g.changed.value).toBe(true);
    });
    // 未弹过窗的失败原因由 AuthStore 安全弹窗并接住 rejection
    expect(authMocks.alertErrorMock).toHaveBeenCalledTimes(3);
    expect(authMocks.alertErrorMock.mock.calls[0][0]).toBe("Fail to SaveChange");

    const err = await auth.saveChange({ strict: true }).catch((e) => e);
    expect(err).toBeInstanceOf(AuthSaveChangeError);
    expect(err.failures).toHaveLength(3);
    groupMocks.forEach((g) => expect(g.changed.value).toBe(true));
  });

  it("冻结错误原因 Object.freeze(err)：默认仍 resolved undefined，strict reject 且 failures 保留原冻结引用", async () => {
    const frozenErr = Object.freeze(new Error("frozen failure"));
    const { auth, groupMocks } = createAuth([
      { fail: frozenErr },
      {},
      { fail: new Error("other fail") },
    ]);

    await expect(auth.saveChange()).resolves.toBeUndefined();
    expect(groupMocks[0].changed.value).toBe(true);
    expect(groupMocks[1].changed.value).toBe(false);
    expect(groupMocks[2].changed.value).toBe(true);

    const err = await auth.saveChange({ strict: true }).catch((e) => e);
    expect(err).toBeInstanceOf(AuthSaveChangeError);
    expect(err.failures[0].reason).toBe(frozenErr);
  });

  it("组错误已标记 alerted:true 时 AuthStore 不重复弹窗，默认仍 resolved undefined", async () => {
    const err = Object.assign(new Error("already alerted"), { alerted: true });
    const { auth } = createAuth([{ fail: err, alreadyAlerted: true }, {}, {}]);
    await expect(auth.saveChange()).resolves.toBeUndefined();
    expect(authMocks.alertErrorMock).not.toHaveBeenCalled();
  });
});

describe("AuthStore.saveChange 真实 RDS 组端到端（真实 useSqlx + wnRunCommand + fetch stub）", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    authMocks.realLocalEdits.length = 0;
    authMocks.alertErrorMock = vi
      .fn()
      .mockImplementation(async (_t: string, _c: any, reason: any) => {
        throw reason;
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

  function setupRealGroups(mode: "json" | "exxx") {
    const fetchMock = vi.fn(async (_url: any, init: any) => {
      const cmd = String(init?.body?.get?.("cmd") ?? "");
      if (cmd.includes("users.sql")) {
        if (mode === "json") {
          return {
            status: 500,
            ok: false,
            statusText: "Internal Server Error",
            text: async () => '{"ok":false,"errCode":"e.bean.mapping.invalid"}',
          };
        }
        return {
          status: 500,
          ok: false,
          statusText: "Internal Server Error",
          text: async () => "e.cmd.sqlx.fail : sql failed detail\n",
        };
      }
      return {
        status: 200,
        ok: true,
        statusText: "OK",
        text: async () => '{"updateCount":1}',
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    // useAuthStore 按 users / roles / userRoleMappings 顺序调用 useRdsListStore
    const groupOptions = [
      {
        daoName: "dao_users_e2e",
        sql: "users.sql",
        mcre: { changes: [{ sql: "users.sql", vars: { id: "u1" } }] },
      },
      {
        daoName: "dao_roles_e2e",
        sql: "roles.sql",
        mcre: { errors: [{ errMsg: "角色校验失败" }], changes: [] },
      },
      {
        daoName: "dao_map_e2e",
        sql: "map.sql",
        mcre: { changes: [{ sql: "map.sql", vars: { id: "m1" } }] },
      },
    ];
    let call = 0;
    authMocks.createGroup = () => {
      const cfg = groupOptions[call++];
      return createRealRdsListStore({
        daoName: cfg.daoName,
        query: { filter: {}, sorter: {} },
        sqlQuery: "pet.query",
        makeChange: {} as any,
        __mcre: cfg.mcre,
        __localDraft: [{ id: `${cfg.daoName}-draft` }],
      } as any);
    };

    const auth = useAuthStore({
      mainObjType: "user",
      userStoreType: "rds",
      roleStoreType: "rds",
      userRoleMappingStoreType: "rds",
    } as AuthStoreOptions);
    return { auth };
  }

  it.each(["json", "exxx"] as const)(
    "E2E（%s）：组1失败、组2校验失败、组3成功 → 默认 resolved undefined 且只清组3；strict reject AuthSaveChangeError",
    async (mode) => {
      const { auth } = setupRealGroups(mode);
      const resets = authMocks.realLocalEdits.map((s) => s.reset);

      await expect(auth.saveChange()).resolves.toBeUndefined();
      // users 组与 roles 组草稿保留，map 组草稿清除
      expect(auth.users.changed.value).toBe(true);
      expect(auth.roles.changed.value).toBe(true);
      expect(auth.userRoleMappings.changed.value).toBe(false);
      expect(resets[0]).not.toHaveBeenCalled();
      expect(resets[1]).not.toHaveBeenCalled();
      expect(resets[2]).toHaveBeenCalledTimes(1);

      // 第二轮显式 opt-in strict：失败组为 users 和 roles
      const err = await auth.saveChange({ strict: true }).catch((e) => e);
      expect(err).toBeInstanceOf(AuthSaveChangeError);
      expect(err.failures.map((f: any) => f.group)).toEqual(["users", "roles"]);
      expect(auth.users.changed.value).toBe(true);
      expect(auth.roles.changed.value).toBe(true);
    }
  );
});

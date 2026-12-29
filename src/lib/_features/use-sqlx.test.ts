import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { execMock, alertErrorMock } = vi.hoisted(() => ({
  execMock: vi.fn(),
  alertErrorMock: vi.fn(),
}));

vi.mock("@site0/ti-walnut", () => ({
  Walnut: { exec: execMock },
  getQueryLimit: () => ({}),
}));

vi.mock("@site0/tijs", () => ({
  AlertError: alertErrorMock,
}));

import { joinSqlChanges, JoinChange, tryAlertJoinChangeError, useSqlx } from "./use-sqlx";

describe("useSqlx.exec", () => {
  beforeEach(() => {
    execMock.mockReset();
  });

  it("uses as=json and passes a named Error through", async () => {
    const err: any = new Error("dvcheck failed");
    err.name = "e.cmd.sqlx_dvcheck.fail";
    execMock.mockRejectedValueOnce(err);

    const sqlx = useSqlx("__test_exec_json_error__");
    await expect(
      sqlx.exec({ sql: "consol.dvcheck", vars: { id: "x" } })
    ).rejects.toBe(err);

    expect(execMock).toHaveBeenCalledTimes(1);
    expect(execMock.mock.calls[0][1]).toMatchObject({ as: "json" });
  });

  it("returns a parsed object result", async () => {
    const result = { updateCount: 1 };
    execMock.mockResolvedValueOnce(result);

    const sqlx = useSqlx("__test_exec_json_result__");
    await expect(
      sqlx.exec({ sql: "consol.dvcheck", vars: { id: "x" } })
    ).resolves.toEqual(result);
  });
});

describe("useSqlx legacy snapshots, strict option and join helpers", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    execMock.mockReset();
    alertErrorMock.mockReset();
    alertErrorMock.mockImplementation(async (_t: string, _c: any, r: any) => {
      throw r;
    });
    unhandled.length = 0;
    process.on("unhandledRejection", onUnhandled);
  });

  afterEach(async () => {
    await new Promise((r) => setTimeout(r, 25));
    process.off("unhandledRejection", onUnhandled);
    vi.restoreAllMocks();
    expect(unhandled).toEqual([]);
  });

  it("U1: legacy exec passes exact { input, as: 'json' } (no strict key) and resolves result as-is", async () => {
    const result = { ok: false, msg: "x" };
    execMock.mockResolvedValueOnce(result);

    const sqlx = useSqlx("__test_u1_legacy_params__");
    const ret = await sqlx.exec({ sql: "pet.save", vars: { id: "x" } });
    expect(ret).toBe(result);
    expect(execMock.mock.calls[0][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });
    expect(execMock.mock.calls[0][1]).not.toHaveProperty("strict");

    // 显式 strict:false 同样不带 strict 键
    execMock.mockResolvedValueOnce(result);
    await sqlx.exec({ sql: "pet.save", vars: {} }, { strict: false });
    expect(execMock.mock.calls[1][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });
  });

  it("U2: legacy exec rejects with original error and logError:false silences console.error", async () => {
    const err = new Error("SQL fail");
    const consoleErr = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    execMock.mockRejectedValueOnce(err);

    const sqlx = useSqlx("__test_u2_legacy_reject__");
    await expect(
      sqlx.exec({ sql: "pet.save", vars: {} }, { logError: false })
    ).rejects.toBe(err);
    expect(consoleErr).not.toHaveBeenCalled();
  });

  it("U3: opt-in strict forwards strict:true and preserves rejection identity/metadata", async () => {
    const sqlx = useSqlx("__test_u3_strict__");
    const httpErr = Object.assign(new Error("HTTP 500"), {
      status: 500,
      legacyTransportResolved: true,
    });
    execMock.mockRejectedValueOnce(httpErr);

    await expect(
      sqlx.exec({ sql: "pet.save", vars: {} }, { strict: true, logError: false })
    ).rejects.toBe(httpErr);
    expect(execMock.mock.calls[0][1]).toEqual({
      input: expect.any(String),
      as: "json",
      strict: true,
    });
    expect((execMock.mock.results[0] as any)).toBeDefined();

    const logicErr = Object.assign(new Error("bad dvcheck"), {
      name: "e.cmd.sqlx_dvcheck.fail",
    });
    execMock.mockRejectedValueOnce(logicErr);
    await expect(
      sqlx.exec({ sql: "pet.save", vars: {} }, { strict: true, logError: false })
    ).rejects.toBe(logicErr);
  });

  it("U4: tryAlertJoinChangeError is sync, alerts once and leaves 0 unhandled rejection on async reject or sync throw", async () => {
    const errors = [{ errMsg: "字段不能为空" }] as any;

    // 异步 reject（含延迟 20ms 后 reject）
    alertErrorMock.mockImplementationOnce(
      () => new Promise((_res, rej) => setTimeout(() => rej(new Error("close")), 20))
    );
    const ret = tryAlertJoinChangeError(errors);
    expect(ret).toBe(true);
    expect(ret).not.toBeInstanceOf(Promise);
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
    expect(alertErrorMock.mock.calls[0]).toEqual([
      "Fail to joinChanges",
      null,
      ["字段不能为空"],
    ]);

    // 同步 throw 防御
    alertErrorMock.mockImplementationOnce(() => {
      throw new Error("sync modal error");
    });
    expect(tryAlertJoinChangeError(errors)).toBe(true);
    expect(alertErrorMock).toHaveBeenCalledTimes(2);

    // 空数组与 undefined 不弹窗
    expect(tryAlertJoinChangeError([])).toBe(false);
    expect(tryAlertJoinChangeError(undefined)).toBe(false);
    expect(alertErrorMock).toHaveBeenCalledTimes(2);
  });

  it("U5: joinSqlChanges stays sync enum return and supports quiet mode", async () => {
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const changes: any[] = [];
    const ok = joinSqlChanges(
      changes,
      { changes: [{ sql: "a", vars: {} }] } as any
    );
    expect(ok).toBe(JoinChange.NoError);
    expect(ok).not.toBeInstanceOf(Promise);
    expect(changes).toHaveLength(1);
    expect(alertErrorMock).not.toHaveBeenCalled();

    const mcre = {
      changes: [{ sql: "b" }],
      errors: [{ errMsg: "bad" }],
    } as any;
    const quietChanges: any[] = [];
    const withErr = joinSqlChanges(quietChanges, mcre, { quiet: true });
    expect(withErr).toBe(JoinChange.WithError);
    expect(quietChanges).toHaveLength(0);
    expect(alertErrorMock).not.toHaveBeenCalled();
    expect(consoleWarn).toHaveBeenCalled();

    // 非 quiet 返回 WithError 且触发安全 AlertError，无游离 rejection
    expect(joinSqlChanges([], mcre)).toBe(JoinChange.WithError);
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
  });
});

describe("useSqlx 查询族 strict 可选尾参透传（W-SERVER）", () => {
  beforeEach(() => {
    execMock.mockReset();
    execMock.mockResolvedValue([]);
    alertErrorMock.mockReset();
    alertErrorMock.mockImplementation(async (_t: string, _c: any, r: any) => {
      throw r;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("query/select/fetch 默认与 strict:false 传精确 { input, as:'json' }（无 strict 键），strict:true 才透传", async () => {
    const sqlx = useSqlx("__test_query_strict_forward__");

    await sqlx.query("t.q", { filter: {} } as any);
    await sqlx.query("t.q", { filter: {} } as any, { strict: false });
    expect(execMock.mock.calls[0][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });
    expect(execMock.mock.calls[1][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });

    await sqlx.query("t.q", { filter: {} } as any, { strict: true });
    expect(execMock.mock.calls[2][1]).toEqual({
      input: expect.any(String),
      as: "json",
      strict: true,
    });

    await sqlx.select("t.q", {});
    await sqlx.select("t.q", {}, { strict: true });
    expect(execMock.mock.calls[3][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });
    expect(execMock.mock.calls[4][1]).toEqual({
      input: expect.any(String),
      as: "json",
      strict: true,
    });

    await sqlx.fetch("t.q", {} as any);
    await sqlx.fetch("t.q", {} as any, { strict: true });
    expect(execMock.mock.calls[5][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });
    expect(execMock.mock.calls[6][1]).toEqual({
      input: expect.any(String),
      as: "json",
      strict: true,
    });
  });

  it("count 第 4 参 strict 独立透传：默认/countKey 位置兼容且无 strict 键，strict:true 透传并 reject 非数组", async () => {
    const sqlx = useSqlx("__test_count_strict_forward__");

    await sqlx.count("t.c", {} as any);
    await sqlx.count("t.c", {} as any, "cnt");
    await sqlx.count("t.c", {} as any, "cnt", { strict: false });
    expect(execMock.mock.calls[0][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });
    expect(execMock.mock.calls[1][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });
    expect(execMock.mock.calls[2][1]).toEqual({
      input: expect.any(String),
      as: "json",
    });

    // strict 透传 + 非数组 strict 保护
    execMock.mockReset();
    execMock.mockResolvedValueOnce([{ cnt: 3 }]);
    await expect(
      sqlx.count("t.c", {} as any, "cnt", { strict: true })
    ).resolves.toBe(3);
    expect(execMock.mock.calls[0][1]).toEqual({
      input: expect.any(String),
      as: "json",
      strict: true,
    });

    vi.spyOn(console, "warn").mockImplementation(() => {});
    execMock.mockResolvedValueOnce({ ok: false });
    await expect(
      sqlx.count("t.c", {} as any, "total", { strict: true })
    ).rejects.toBeInstanceOf(Error);

    vi.spyOn(console, "error").mockImplementation(() => {});
    execMock.mockResolvedValueOnce({ ok: false });
    await expect(
      sqlx.query("t.q", { filter: {} }, { strict: true })
    ).rejects.toBeInstanceOf(Error);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wnRunCommand, isLegacyTransportResolved, WnCommandHttpError } from "../../core/wn-run-command";
import { getQueryLimit } from "../_support/rds-util";
import type { Vars } from "@site0/tijs";
import {
  compactSqlChanges,
  getSqlStr,
  joinSqlChanges,
  joinSqlChangesAndErrors,
  JoinChange,
  tryAlertJoinChangeError,
  useSqlx,
} from "./use-sqlx";

const h = vi.hoisted(() => ({
  walnutExecSpy: vi.fn(),
  alertErrorMock: vi.fn(),
  alertSpy: vi.fn(),
  resetSessionMock: vi.fn(),
  switchSessionMock: vi.fn(),
  sessionData: { env: { PWD: "/home/work" } as Record<string, any> },
  getQueryLimit: undefined as any,
  wnRunCommand: undefined as any,
}));

h.getQueryLimit = getQueryLimit;
h.wnRunCommand = wnRunCommand;

vi.mock("@site0/ti-walnut", () => ({
  Walnut: {
    exec: (cmd: string, opts: any) => h.walnutExecSpy(cmd, opts),
  },
  getQueryLimit: (q: any) => h.getQueryLimit(q),
  useSessionStore: () => ({
    data: h.sessionData,
    resetSession: h.resetSessionMock,
    switchSession: h.switchSessionMock,
  }),
}));

vi.mock("@site0/tijs", () => ({
  AlertError: h.alertErrorMock,
}));

function mockHttp(status: number, body: string) {
  const fetchMock = vi.fn().mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    statusText: status === 200 ? "OK" : "Error",
    text: async () => body,
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function lastRequestContextAndCmd(fetchMock: any, callIndex = 0) {
  const init = fetchMock.mock.calls[callIndex][1];
  const sp = init.body as URLSearchParams;
  const cmd = sp.get("cmd")!;
  const rawIn = sp.get("in");
  return { cmd, context: rawIn === null ? undefined : JSON.parse(rawIn) };
}

describe("SQLX 全链路（真实 wnRunCommand + fetch + getQueryLimit）契约矩阵", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    h.walnutExecSpy.mockReset();
    h.walnutExecSpy.mockImplementation((cmd: string, opts: any) =>
      h.wnRunCommand("http://localhost:8080/a/run/wn-term", {}, cmd, opts)
    );
    h.alertSpy.mockReset();
    h.resetSessionMock.mockReset();
    h.switchSessionMock.mockReset();
    h.alertErrorMock.mockReset();
    h.alertErrorMock.mockImplementation(async (_t: string, _c: any, r: any) => {
      throw r;
    });
    vi.stubGlobal("alert", h.alertSpy);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    unhandled.length = 0;
    process.on("unhandledRejection", onUnhandled);
  });

  afterEach(async () => {
    await new Promise((r) => setTimeout(r, 20));
    process.removeListener("unhandledRejection", onUnhandled);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    expect(unhandled).toEqual([]);
  });

  describe("G1 分页、上下文构造与 count 规则", () => {
    it("query 默认 limit:10 skip:0；limit > pager > 默认优先级与 skip 截断规则", async () => {
      mockHttp(200, "[]");
      const sqlx = useSqlx("__m_g1_default__");
      await sqlx.query("t.q", { filter: { a: 1 } });
      let { cmd, context } = lastRequestContextAndCmd(
        (fetch as any)
      );
      expect(cmd).toContain("@query t.q -p");
      expect(cmd).toContain("-cqn @vars");
      expect(context).toEqual({ filter: { a: 1 }, limit: 10, skip: 0 });
      expect(h.walnutExecSpy.mock.calls[0][1]).toEqual({
        input: expect.any(String),
        as: "json",
      });
      expect(h.walnutExecSpy.mock.calls[0][1]).not.toHaveProperty("strict");

      mockHttp(200, "[]");
      await sqlx.query("t.q", {
        filter: {},
        limit: 50,
        skip: 7,
        pager: { pageNumber: 3, pageSize: 20 },
      });
      expect(lastRequestContextAndCmd(fetch as any).context).toMatchObject({
        limit: 50,
        skip: 7,
      });

      mockHttp(200, "[]");
      await sqlx.query("t.q", {
        filter: {},
        limit: 0,
        skip: 99,
        pager: { pageNumber: 3, pageSize: 20 },
      });
      expect(lastRequestContextAndCmd(fetch as any).context).toMatchObject({
        limit: 20,
        skip: 40,
      });

      mockHttp(200, "[]");
      await sqlx.query("t.q", {
        filter: {},
        pager: { pageNumber: 0, pageSize: 20 },
      });
      expect(lastRequestContextAndCmd(fetch as any).context).toMatchObject({
        limit: 20,
        skip: 0,
      });

      mockHttp(200, "[]");
      await sqlx.query("t.q", { filter: {}, limit: 5, skip: -3 });
      expect(lastRequestContextAndCmd(fetch as any).context).toMatchObject({
        limit: 5,
        skip: -3,
      });
    });

    it("vars defaults 不覆盖已存在 limit 键、columns 逗号拼接；select 不注入默认分页", async () => {
      mockHttp(200, "[]");
      const sqlx = useSqlx("__m_g1_ctx__");
      await sqlx.query("t.q", {
        filter: { a: 1 },
        vars: { extra: 9, limit: 999 },
        columns: ["id", "nm"],
      } as any);
      const { context } = lastRequestContextAndCmd(fetch as any);
      expect(context.limit).toBe(10);
      expect(context.extra).toBe(9);
      expect(context.columns).toBe("id,nm");

      mockHttp(200, "[]");
      await sqlx.select("t.q", { limit: 2, custom: true });
      expect(lastRequestContextAndCmd(fetch as any).context).toEqual({
        limit: 2,
        custom: true,
      });

      // select 三种 sql 形式运行时求值
      mockHttp(200, "[]");
      await sqlx.select("t.str", {});
      expect(lastRequestContextAndCmd(fetch as any).cmd).toContain(
        "@query t.str -p"
      );
      mockHttp(200, "[]");
      await sqlx.select(() => "t.zero", {});
      expect(lastRequestContextAndCmd(fetch as any).cmd).toContain(
        "@query t.zero -p"
      );
      mockHttp(200, "[]");
      await sqlx.select((q) => (q.k ? "t.yes" : "t.no"), { k: 1 });
      expect(lastRequestContextAndCmd(fetch as any).cmd).toContain(
        "@query t.yes -p"
      );
    });

    it("count 正常数组、空数组、自定义 countKey、缺键规则", async () => {
      const sqlx = useSqlx("__m_g1_count__");
      mockHttp(200, "[{total:7}]");
      await expect(sqlx.count("c", {})).resolves.toBe(7);
      mockHttp(200, "[]");
      await expect(sqlx.count("c", {})).resolves.toBe(0);
      mockHttp(200, "[{cnt:3}]");
      await expect(sqlx.count("c", {}, "cnt")).resolves.toBe(3);
      mockHttp(200, "[{}]");
      await expect(sqlx.count("c", {})).resolves.toBe(0);
    });
  });

  describe("G2 fetch 多结果 alert 与返回值", () => {
    it("200 多条触发浏览器原生 alert 1 次并返回 undefined（console.warn 0 次）；1 条与 0 条正常；strict 下多结果行为一致", async () => {
      mockHttp(200, "[{id:1},{id:2}]");
      const sqlx = useSqlx("__m_g2__");
      await expect(sqlx.fetch("f.q", {})).resolves.toBeUndefined();
      expect(h.alertSpy).toHaveBeenCalledTimes(1);
      expect(String(h.alertSpy.mock.calls[0][0])).toContain(
        "SQLX: Multiple result when fetch:"
      );
      expect(console.warn).not.toHaveBeenCalled();
      expect(h.alertErrorMock).not.toHaveBeenCalled();

      mockHttp(200, "[{id:9}]");
      await expect(sqlx.fetch("f.q", {})).resolves.toEqual({ id: 9 });
      expect(h.alertSpy).toHaveBeenCalledTimes(1);

      mockHttp(200, "[]");
      await expect(sqlx.fetch("f.q", {})).resolves.toBeUndefined();
      expect(h.alertSpy).toHaveBeenCalledTimes(1);

      mockHttp(200, "[1,2]");
      await expect(sqlx.fetch("f.q", {}, { strict: true })).resolves.toBeUndefined();
      expect(h.alertSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe("G3 传输层 × SQLX 层完整 legacy / strict 矩阵", () => {
    it("200 JSON 数组：query/select/fetch/count 正常解析；strict 透传 strict:true 且精确匹配 options 键", async () => {
      const sqlx = useSqlx("__m_g3_200arr__");
      mockHttp(200, '[{"id":1}]');
      await expect(sqlx.query("q", { filter: {} })).resolves.toEqual([{ id: 1 }]);
      expect(h.walnutExecSpy.mock.calls[0][1]).toEqual({
        input: expect.any(String),
        as: "json",
      });

      mockHttp(200, '[{"id":1}]');
      await expect(sqlx.select("q", {}, { strict: true })).resolves.toEqual([
        { id: 1 },
      ]);
      expect(h.walnutExecSpy.mock.calls[1][1]).toEqual({
        input: expect.any(String),
        as: "json",
        strict: true,
      });

      mockHttp(200, '[{"total":5}]');
      await expect(sqlx.count("c", {}, "total", { strict: true })).resolves.toBe(5);
      expect(h.walnutExecSpy.mock.calls[2][1]).toEqual({
        input: expect.any(String),
        as: "json",
        strict: true,
      });
    });

    it("200 {updateCount:1} 对象：exec legacy 与 strict 均 resolved 原对象", async () => {
      const sqlx = useSqlx("__m_g3_200obj__");
      const body = '{"updateCount":1}';
      mockHttp(200, body);
      await expect(sqlx.exec({ sql: "u", vars: {} })).resolves.toEqual({
        updateCount: 1,
      });
      mockHttp(200, body);
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { strict: true, logError: false })
      ).resolves.toEqual({ updateCount: 1 });
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });

    it("200 e.cmd.sqlx.exec.fail 文本：exec/query legacy 与 strict 均弹 Fail To Parse JSON 后 reject SyntaxError（deferred 弹窗时序）", async () => {
      for (const strict of [false, true]) {
        let closeModal!: () => void;
        h.alertErrorMock.mockImplementationOnce(
          (_t: string, _c: any, reason: any) =>
            new Promise((_res, rej) => {
              closeModal = () => rej(reason);
            })
        );
        mockHttp(200, "e.cmd.sqlx.exec.fail : bad");
        const sqlx = useSqlx("__m_g3_200e_" + strict + "__");

        let settled = false;
        const p = sqlx
          .exec({ sql: "u", vars: {} }, { strict, logError: false })
          .then(
            (v) => {
              settled = true;
              return { ok: true as const, v };
            },
            (e) => {
              settled = true;
              return { ok: false as const, e };
            }
          );

        await vi.waitFor(() => expect(h.alertErrorMock).toHaveBeenCalledTimes(1));
        expect(h.alertErrorMock.mock.calls[0][0]).toBe("Fail To Parse JSON");
        await new Promise((r) => setTimeout(r, 10));
        expect(settled).toBe(false); // 弹窗未关闭前 pending
        closeModal();
        const ret = await p;
        expect(ret.ok).toBe(false);
        expect((ret as any).e).toBeInstanceOf(SyntaxError);
        expect((ret as any).e.name).toBe("SyntaxError");
      }

      // 查询族 query 同样（strict 尾参不改变 2xx 解析失败路径）
      for (const opts of [undefined, { strict: true }]) {
        h.alertErrorMock.mockClear();
        mockHttp(200, "not-json");
        const sqlx = useSqlx("__m_g3_200notjson__");
        await expect(sqlx.query("q", { filter: {} }, opts)).rejects.toBeInstanceOf(
          SyntaxError
        );
        expect(h.alertErrorMock).toHaveBeenCalledTimes(1);
        expect(h.alertErrorMock.mock.calls[0][0]).toBe("Fail To Parse JSON");
      }
    });

    it("200 非数组 JSON {a:1}：query legacy resolved []、count legacy -1；查询 strict reject Error 不当成功空集", async () => {
      const sqlx = useSqlx("__m_g3_nonarr__");
      mockHttp(200, '{"a":1}');
      await expect(sqlx.query("q", { filter: {} })).resolves.toEqual([]);
      mockHttp(200, '{"a":1}');
      await expect(sqlx.count("c", {})).resolves.toBe(-1);
      mockHttp(200, '{"a":1}');
      await expect(sqlx.fetch("f", {})).resolves.toBeUndefined();

      mockHttp(200, '{"a":1}');
      await expect(sqlx.query("q", { filter: {} }, { strict: true })).rejects.toBeInstanceOf(
        Error
      );
      mockHttp(200, '{"a":1}');
      await expect(
        sqlx.select("q", {}, { strict: true })
      ).rejects.toBeInstanceOf(Error);
      mockHttp(200, '{"a":1}');
      await expect(
        sqlx.count("c", {}, "total", { strict: true })
      ).rejects.toBeInstanceOf(Error);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });

    it("500 JSON 普通错误对象：exec legacy resolved 对象、查询 legacy []/undefined/-1；strict 全部 reject WnCommandHttpError", async () => {
      const raw = '{"ok":false,"errCode":"e.x","msg":"bad"}';
      const sqlx = useSqlx("__m_g3_500json__");

      mockHttp(500, raw);
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { logError: false })
      ).resolves.toEqual({ ok: false, errCode: "e.x", msg: "bad" });

      mockHttp(500, raw);
      await expect(sqlx.query("q", { filter: {} })).resolves.toEqual([]);
      mockHttp(500, raw);
      await expect(sqlx.select("q", {})).resolves.toEqual([]);
      mockHttp(500, raw);
      await expect(sqlx.fetch("f", {})).resolves.toBeUndefined();
      mockHttp(500, raw);
      await expect(sqlx.count("c", {})).resolves.toBe(-1);
      expect(h.alertErrorMock).not.toHaveBeenCalled();

      // strict：绝不把普通错误对象当成功 resolve
      mockHttp(500, raw);
      const execErr: any = await sqlx
        .exec({ sql: "u", vars: {} }, { strict: true, logError: false })
        .catch((e) => e);
      expect(execErr).toBeInstanceOf(WnCommandHttpError);
      expect(execErr.status).toBe(500);
      expect(execErr.rawBody).toBe(raw);
      expect(execErr.body).toEqual({ ok: false, errCode: "e.x", msg: "bad" });
      expect(execErr.legacyTransportResolved).toBe(true);

      mockHttp(500, raw);
      await expect(sqlx.query("q", { filter: {} }, { strict: true })).rejects.toBeInstanceOf(
        WnCommandHttpError
      );
      mockHttp(500, raw);
      await expect(
        sqlx.select("q", {}, { strict: true })
      ).rejects.toBeInstanceOf(WnCommandHttpError);
      mockHttp(500, raw);
      await expect(sqlx.fetch("f", {}, { strict: true })).rejects.toBeInstanceOf(
        WnCommandHttpError
      );
      mockHttp(500, raw);
      await expect(
        sqlx.count("c", {}, "total", { strict: true })
      ).rejects.toBeInstanceOf(WnCommandHttpError);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });

    it("500 JSON5 单引号 {ok:false, errCode:'e.x'}：legacy exec resolved 解析对象 / query []，strict 均 reject WnCommandHttpError", async () => {
      const raw = "{ok:false, errCode:'e.x'}";
      const sqlx = useSqlx("__m_g3_json5__");
      mockHttp(500, raw);
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { logError: false })
      ).resolves.toEqual({ ok: false, errCode: "e.x" });
      mockHttp(500, raw);
      await expect(sqlx.query("q", { filter: {} })).resolves.toEqual([]);

      mockHttp(500, raw);
      const e1: any = await sqlx
        .exec({ sql: "u", vars: {} }, { strict: true, logError: false })
        .catch((e) => e);
      expect(e1).toBeInstanceOf(WnCommandHttpError);
      expect(e1.body).toEqual({ ok: false, errCode: "e.x" });
      mockHttp(500, raw);
      const e2: any = await sqlx.query("q", { filter: {} }, { strict: true }).catch((e) => e);
      expect(e2).toBeInstanceOf(WnCommandHttpError);
      expect(e2.body.errCode).toBe("e.x");
    });

    it("500 `e.cmd.sqlx_dvcheck.fail : dvfail\\n` 纯文本：legacy 与 strict 均弹 Fail To Process 并在弹窗关闭后 reject 具名 Error（deferred 时序）", async () => {
      const raw = "e.cmd.sqlx_dvcheck.fail : dvfail\n";
      for (const strict of [false, true]) {
        h.alertErrorMock.mockClear();
        let closeModal!: () => void;
        h.alertErrorMock.mockImplementationOnce(
          () =>
            new Promise((_res, rej) => {
              closeModal = () => rej(new Error("modal closed"));
            })
        );
        mockHttp(500, raw);
        const sqlx = useSqlx("__m_g3_e_txt_" + strict + "__");

        let settled = false;
        const p = sqlx
          .exec({ sql: "u", vars: {} }, { strict, logError: false })
          .then(
            (v) => {
              settled = true;
              return { ok: true as const, v };
            },
            (e) => {
              settled = true;
              return { ok: false as const, e };
            }
          );
        await vi.waitFor(() =>
          expect(h.alertErrorMock).toHaveBeenCalledTimes(1)
        );
        expect(h.alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
        await new Promise((r) => setTimeout(r, 10));
        expect(settled).toBe(false);
        closeModal();
        const ret = await p;
        expect(ret.ok).toBe(false);
        const err: any = (ret as any).e;
        expect(err).toBeInstanceOf(Error);
        expect(err.name).toBe("e.cmd.sqlx_dvcheck.fail");
        expect(err.code).toBe("e.cmd.sqlx_dvcheck.fail");
        expect(err.message).toBe("dvfail");
        if (strict) {
          expect(err.status).toBe(500);
          expect(err.alerted).toBe(true);
          expect(isLegacyTransportResolved(err)).toBe(false);
        }
      }

      // query 与 count 在 strict/legacy 下同样 reject 具名 Error（500 非 JSON 不会吞成 []）
      for (const mode of ["legacy", "strict"] as const) {
        mockHttp(500, raw);
        const sqlx = useSqlx("__m_g3_e_q_" + mode + "__");
        const err: any = await sqlx
          .query("q", { filter: {} }, mode === "strict" ? { strict: true } : undefined)
          .catch((e) => e);
        expect(err.name).toBe("e.cmd.sqlx_dvcheck.fail");
        mockHttp(500, raw);
        const cerr: any = await sqlx
          .count(
            "c",
            {},
            "total",
            mode === "strict" ? { strict: true } : undefined
          )
          .catch((e) => e);
        expect(cerr.name).toBe("e.cmd.sqlx_dvcheck.fail");
      }
    });

    it("500 普通非 JSON 纯文本 `boom`：legacy reject 原串 'boom'，strict reject WnCommandHttpError(message='boom', alerted:true)", async () => {
      const sqlx = useSqlx("__m_g3_boom__");
      mockHttp(500, "boom");
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { logError: false })
      ).rejects.toBe("boom");
      expect(h.alertErrorMock).toHaveBeenCalledTimes(1);

      h.alertErrorMock.mockClear();
      mockHttp(500, "boom");
      const err: any = await sqlx.query("q", { filter: {} }, { strict: true }).catch((e) => e);
      expect(err).toBeInstanceOf(WnCommandHttpError);
      expect(err.message).toBe("boom");
      expect(err.status).toBe(500);
      expect(err.alerted).toBe(true);
      expect(isLegacyTransportResolved(err)).toBe(false);
      expect(h.alertErrorMock).toHaveBeenCalledTimes(1);

      // exec as:json 非 2xx 其他纯文本 legacy 同样 reject 原串
      mockHttp(500, "boom");
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { logError: false })
      ).rejects.toBe("boom");
    });

    it("500 带 Nutz 类名前缀文本（未核实前缀兼容形态）：按普通纯文本分支处理，不夸大为具名 e.x", async () => {
      const raw = "org.nutz.web.WebException: e.x : y";
      const sqlx = useSqlx("__m_g3_prefix__");
      mockHttp(500, raw);
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { logError: false })
      ).rejects.toBe(raw);

      h.alertErrorMock.mockClear();
      mockHttp(500, raw);
      const err: any = await sqlx.query("q", { filter: {} }, { strict: true }).catch((e) => e);
      expect(err).toBeInstanceOf(WnCommandHttpError);
      expect(err.name).toBe("WnCommandHttpError");
      expect(err.message).toBe(raw);
    });

    it("401 HTML 错误页：legacy 完成清理后 exec undefined / query [] / count -1 / fetch undefined；strict 清理后 reject WnCommandHttpError(401)", async () => {
      const sqlx = useSqlx("__m_g3_401__");
      mockHttp(401, "<html>401</html>");
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { logError: false })
      ).resolves.toBeUndefined();
      mockHttp(401, "<html>401</html>");
      await expect(sqlx.query("q", { filter: {} })).resolves.toEqual([]);
      mockHttp(401, "<html>401</html>");
      await expect(sqlx.count("c", {})).resolves.toBe(-1);
      mockHttp(401, "<html>401</html>");
      await expect(sqlx.fetch("f", {})).resolves.toBeUndefined();
      expect(h.resetSessionMock).toHaveBeenCalledTimes(4);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
      expect(h.alertSpy).not.toHaveBeenCalled();

      h.resetSessionMock.mockClear();
      mockHttp(401, "<html>401</html>");
      const err: any = await sqlx.query("q", { filter: {} }, { strict: true }).catch((e) => e);
      expect(err).toBeInstanceOf(WnCommandHttpError);
      expect(err.status).toBe(401);
      expect(err.legacyTransportResolved).toBe(true);
      expect(h.resetSessionMock).toHaveBeenCalledTimes(1);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });

    it("默认 bearAbort:true fetch AbortError：legacy exec undefined / query [] / count -1；strict reject name=AbortError, isAbort, legacyTransportResolved 且无弹窗", async () => {
      const abortErr = new Error("The operation was aborted");
      abortErr.name = "AbortError";
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortErr));
      const sqlx = useSqlx("__m_g3_abort__");

      await expect(sqlx.exec({ sql: "u", vars: {} })).resolves.toBeUndefined();
      await expect(sqlx.query("q", { filter: {} })).resolves.toEqual([]);
      await expect(sqlx.count("c", {})).resolves.toBe(-1);
      expect(h.alertErrorMock).not.toHaveBeenCalled();

      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortErr));
      const e1: any = await sqlx
        .exec({ sql: "u", vars: {} }, { strict: true, logError: false })
        .catch((e) => e);
      expect(e1.name).toBe("AbortError");
      expect(e1.isAbort).toBe(true);
      expect(e1.legacyTransportResolved).toBe(true);

      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortErr));
      const e2: any = await sqlx.query("q", { filter: {} }, { strict: true }).catch((e) => e);
      expect(e2.name).toBe("AbortError");
      expect(e2.isAbort).toBe(true);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });

    it("网络错误 socket down：legacy 与 strict 均弹 Fail To Process 后 reject 原错误引用且无 legacyTransportResolved", async () => {
      const netErr = new Error("socket down");
      const sqlx = useSqlx("__m_g3_net__");
      for (const strict of [false, true]) {
        h.alertErrorMock.mockClear();
        h.alertErrorMock.mockImplementationOnce(async () => {});
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(netErr));
        const err: any = await sqlx
          .exec({ sql: "u", vars: {} }, { strict, logError: false })
          .catch((e) => e);
        expect(err).toBe(netErr);
        expect(isLegacyTransportResolved(err)).toBe(false);
        expect(h.alertErrorMock).toHaveBeenCalledTimes(1);
        expect(h.alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
      }
    });

    it("HTTP 200 Ajax 信封 {ok:false, errCode:'e.app.noexists'}：exec strict 也按 2xx JSON 对象 resolved（边界如实锁定）", async () => {
      const body = '{"ok":false,"errCode":"e.app.noexists","msg":"app x"}';
      mockHttp(200, body);
      const sqlx = useSqlx("__m_g3_200env__");
      await expect(
        sqlx.exec({ sql: "u", vars: {} }, { strict: true, logError: false })
      ).resolves.toEqual({
        ok: false,
        errCode: "e.app.noexists",
        msg: "app x",
      });
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });
  });

  describe("G4 独立导出与变更合并辅助函数行为锁定", () => {
    it("getSqlStr 是模块导出而非实例方法；支持字符串、函数与 undefined", () => {
      expect(getSqlStr("a.b", { x: 1 })).toBe("a.b");
      expect(getSqlStr((q) => "t." + q.k, { k: "v" })).toBe("t.v");
      expect(getSqlStr(undefined, {})).toBeUndefined();
      const api = useSqlx("__g4_instance__");
      expect(!("getSqlStr" in api)).toBe(true);
    });

    it("joinSqlChanges：无错 push 返回 0；有错非 quiet 返回 1 不 push 并安全弹 AlertError；quiet 不弹窗", async () => {
      const changes: any[] = [];
      expect(
        joinSqlChanges(changes, {
          changes: [{ sql: "a", vars: {} }],
        } as any)
      ).toBe(JoinChange.NoError);
      expect(changes).toHaveLength(1);

      h.alertErrorMock.mockClear();
      const mcre = {
        changes: [{ sql: "b", vars: {} }],
        errors: [{ errMsg: "bad1" }],
      } as any;
      const c2: any[] = [];
      expect(joinSqlChanges(c2, mcre)).toBe(JoinChange.WithError);
      expect(c2).toHaveLength(0);
      expect(h.alertErrorMock).toHaveBeenCalledTimes(1);
      expect(h.alertErrorMock.mock.calls[0][0]).toBe("Fail to joinChanges");

      h.alertErrorMock.mockClear();
      const c3: any[] = [];
      expect(joinSqlChanges(c3, mcre, { quiet: true })).toBe(
        JoinChange.WithError
      );
      expect(c3).toHaveLength(0);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });

    it("tryAlertJoinChangeError：同步 boolean；空/undefined false；非空 true 且同步 throw AlertError 也安全", () => {
      expect(tryAlertJoinChangeError(undefined)).toBe(false);
      expect(tryAlertJoinChangeError([])).toBe(false);
      h.alertErrorMock.mockImplementationOnce(() => {
        throw new Error("sync throw");
      });
      const ret = tryAlertJoinChangeError([{ errMsg: "e" }] as any);
      expect(ret).toBe(true);
      expect(ret).not.toBeInstanceOf(Promise);
    });

    it("joinSqlChangesAndErrors：有 errors 返回 1 且仍把 mcre.changes push 进目标数组、不弹窗", () => {
      const changes: any[] = [];
      const errors: any[] = [];
      h.alertErrorMock.mockClear();
      const ret = joinSqlChangesAndErrors(changes, errors, {
        changes: [{ sql: "c1" }],
        errors: [{ errMsg: "err1" }],
      } as any);
      expect(ret).toBe(JoinChange.WithError);
      expect(changes).toEqual([{ sql: "c1" }]);
      expect(errors).toEqual([{ errMsg: "err1" }]);
      expect(h.alertErrorMock).not.toHaveBeenCalled();
    });

    it("compactSqlChanges：跳过空 vars；同 key 合并 vars 并原地改写首项引用；不同配置分开保留且返回新数组", () => {
      const c0 = { sql: "skip.me", vars: {} } as any;
      const c1 = { sql: "t.upd", vars: { id: "1" }, sets: [] } as any;
      const c2 = { sql: "t.upd", vars: { id: "2" }, sets: [] } as any;
      const c3 = { sql: "t.upd", vars: { id: "3" }, sets: [{ name: "x", value: "1" }] } as any;
      const input = [c0, c1, c2, c3];
      const out = compactSqlChanges(input);
      expect(Array.isArray(out)).toBe(true);
      expect(out).not.toBe(input);
      expect(out).toHaveLength(2);
      expect(out[0]).toBe(c1); // 首项引用被保留且 vars 原地改写
      expect(Array.isArray(c1.vars)).toBe(true);
      expect(c1.vars).toEqual([{ id: "1" }, { id: "2" }]);
      expect(out[1]).toBe(c3);
    });
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("@site0/ti-walnut", () => ({
  Walnut: { exec: vi.fn(async () => []) },
  getQueryLimit: () => ({ limit: 10, skip: 0 }),
}));
vi.mock("@site0/tijs", () => ({
  AlertError: vi.fn(async (_t: string, _c: any, r: any) => {
    throw r;
  }),
}));
import ts from "typescript";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { Vars } from "@site0/tijs";
import type { useSqlx } from "./use-sqlx";
import type { SqlQuery, SqlResult } from "../../_types/sql-types";

type SqlxApi = ReturnType<typeof useSqlx>;
type SelectSqlParam = Parameters<SqlxApi["select"]>[0];

// 编译期类型矩阵：若类型退化回 string | (() => string)，下面赋值会报 TS2322/TS2345
const pStr: SelectSqlParam = "user.query";
const pZeroArg: SelectSqlParam = () => "user.query";
const pWithArg: SelectSqlParam = (q) =>
  q.detail ? "user.detail" : "user.summary";
const pExplicit: SelectSqlParam = (q: Vars) => String(q.id);
const fnWithParam: (q: Vars) => string = (_q) => "x";
const pAssigned: SelectSqlParam = fnWithParam;

// @ts-expect-error 非字符串/函数不合法
const badType: SelectSqlParam = 123;
// @ts-expect-error 返回 number 的函数不合法
const badRet: SelectSqlParam = (_q: Vars) => 123;

// 查询族可选尾参类型编译断言（旧参数位置不变）
const _qLegacy: ReturnType<SqlxApi["query"]> = Promise.resolve([] as SqlResult[]);
const _pQuery: Parameters<SqlxApi["query"]>[2] = { strict: true };
const _pQueryLegacy: Parameters<SqlxApi["query"]>[2] = undefined;
const _pFetch: Parameters<SqlxApi["fetch"]>[2] = { strict: true };
const _pSelect: Parameters<SqlxApi["select"]>[2] = { strict: true };
const _pCount: Parameters<SqlxApi["count"]>[3] = { strict: true };
type QFn2 = (s: string, q: SqlQuery) => Promise<SqlResult[]>;

void [
  pStr,
  pZeroArg,
  pWithArg,
  pExplicit,
  pAssigned,
  badType,
  badRet,
  _qLegacy,
  _pQuery,
  _pQueryLegacy,
  _pFetch,
  _pSelect,
  _pCount,
];

describe("SQLX select 与查询族 strict TS 类型契约（W-SERVER）", () => {
  it("select 支持字符串、零参函数、(q: Vars) 函数，旧函数引用签名仍可赋值", async () => {
    expect(typeof pStr).toBe("string");
    expect(pZeroArg({})).toBe("user.query");
    expect(pWithArg({ detail: true })).toBe("user.detail");
    expect(pExplicit({ id: 42 })).toBe("42");

    const { useSqlx: realUseSqlx } = await import("./use-sqlx");
    const api = realUseSqlx("__compile_type_check_only__");
    const qFn: QFn2 = api.query;
    expect(typeof qFn).toBe("function");
  });

  it("文档 select((q) => ..., vars) 原样片段经 ts.createProgram strict 编译 0 诊断，非法片段有诊断", () => {
    const virtualDir = path.dirname(fileURLToPath(import.meta.url));
    const virtualFile = path.join(virtualDir, "__sqlx_doc_snippet_virtual__.ts");
    const badFile = path.join(virtualDir, "__sqlx_doc_bad_virtual__.ts");

    const docSnippet = `import type { useSqlx } from "./use-sqlx";
declare const sqlx: ReturnType<typeof useSqlx>;
export async function runDocExample() {
  const rows = await sqlx.select(
    (q) => (q.detail ? "user.detail" : "user.summary"),
    { detail: true }
  );
  return rows;
}
`;
    const badSnippet = `import type { useSqlx } from "./use-sqlx";
declare const sqlx: ReturnType<typeof useSqlx>;
export async function runBadExample() {
  const rows = await sqlx.select((q) => 123, {});
  return rows;
}
`;

    const options: ts.CompilerOptions = {
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      module: ts.ModuleKind.ESNext,
      esModuleInterop: true,
    };
    const host = ts.createCompilerHost(options);
    const origGetSourceFile = host.getSourceFile.bind(host);
    const origFileExists = host.fileExists.bind(host);
    const origReadFile = host.readFile.bind(host);
    const virtualMap = new Map([
      [virtualFile, docSnippet],
      [badFile, badSnippet],
    ]);

    host.fileExists = (fileName: string) =>
      virtualMap.has(path.normalize(fileName)) ||
      virtualMap.has(fileName) ||
      origFileExists(fileName);
    host.readFile = (fileName: string) =>
      virtualMap.get(path.normalize(fileName)) ??
      virtualMap.get(fileName) ??
      origReadFile(fileName);
    host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) => {
      const text =
        virtualMap.get(path.normalize(fileName)) ?? virtualMap.get(fileName);
      if (text !== undefined) {
        return ts.createSourceFile(fileName, text, languageVersion, true);
      }
      return origGetSourceFile(
        fileName,
        languageVersion,
        onError,
        shouldCreate
      );
    };

    const program = ts.createProgram(
      [virtualFile, badFile],
      options,
      host
    );

    const docSf = program.getSourceFile(virtualFile)!;
    expect(docSf).toBeDefined();
    const docDiags = ts
      .getPreEmitDiagnostics(program, docSf)
      .filter((d) => !d.file || path.resolve(d.file.fileName) === path.resolve(virtualFile));

    const badSf = program.getSourceFile(badFile)!;
    const badDiags = ts
      .getPreEmitDiagnostics(program, badSf)
      .filter((d) => !d.file || path.resolve(d.file.fileName) === path.resolve(badFile));

    expect(
      docDiags.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))
    ).toEqual([]);
    expect(badDiags.length).toBeGreaterThan(0);
  }, 120000);
});

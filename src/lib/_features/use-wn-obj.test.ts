import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ exec: vi.fn() }));

vi.mock("@site0/ti-walnut", () => ({
  Walnut: { exec: h.exec },
  isWnObj: (v: unknown) => typeof v === "object" && v !== null && "id" in v,
  genWnPath: (base: string, p: string) =>
    p.startsWith("/") || p.startsWith("id:") || p.startsWith("~")
      ? p
      : `${base}/${p}`,
  getQueryLimit: (q: any) => ({
    limit: q?.limit ?? q?.pager?.pageSize ?? 10,
    skip: q?.skip ?? 0,
  }),
  safeCmdArg: (s: string) => s.replaceAll(/['";]/g, ""),
  safeObjForCmdArg: (v: any) => v,
}));
vi.mock("../../..", () => ({
  Walnut: { exec: h.exec },
  isWnObj: (v: unknown) => typeof v === "object" && v !== null && "id" in v,
  genWnPath: (base: string, p: string) =>
    p.startsWith("/") || p.startsWith("id:") || p.startsWith("~")
      ? p
      : `${base}/${p}`,
  getQueryLimit: (q: any) => ({
    limit: q?.limit ?? q?.pager?.pageSize ?? 10,
    skip: q?.skip ?? 0,
  }),
  safeCmdArg: (s: string) => s.replaceAll(/['";]/g, ""),
  safeObjForCmdArg: (v: any) => v,
}));
vi.mock("@site0/tijs", async () => {
  const real = await vi.importActual<any>(
    "../../../node_modules/@site0/tijs/dist/tijs.es.js"
  );
  return { Util: real.Util };
});

import { useWnObj } from "./use-wn-obj";

describe("useWnObj 查询、get 与祖先键名", () => {
  const qpage = { pageNumber: 1, pageSize: 10, pageCount: 0, totalCount: 0 };

  beforeEach(() => {
    h.exec.mockReset();
  });

  it("queryChildren 默认带 -mine、-pager、-limit 10，不带 -hidden/-quiet/-path", async () => {
    h.exec.mockResolvedValueOnce({ list: [], pager: { ...qpage } });
    const objs = useWnObj("~/docs");
    const [list, page] = await objs.queryChildren({
      filter: {},
      sorter: { ct: -1 },
      pager: { pageNumber: 1, pageSize: 10 },
    });
    const cmd = h.exec.mock.calls[0][0] as string;
    expect(cmd.startsWith("o @query")).toBe(true);
    expect(cmd).toContain("-mine");
    expect(cmd).toContain("-pager");
    expect(cmd).toContain("-limit 10");
    expect(cmd).not.toContain("-hidden");
    expect(cmd).not.toContain("-quiet");
    expect(/(^|\s)-path(\s|$)/.test(cmd)).toBe(false);
    expect(page.count).toBe(list.length);
    expect(h.exec.mock.calls[0][1].as).toBe("json");
  });

  it("queryChildren 四键显式组合与无 pager 时不拼 -pager", async () => {
    h.exec.mockResolvedValueOnce({ list: [], pager: { ...qpage } });
    const objs = useWnObj("~/docs");
    await objs.queryChildren(
      { filter: {} },
      { mine: false, hidden: true, quiet: true, loadPath: true }
    );
    const cmd = h.exec.mock.calls[0][0] as string;
    expect(cmd).not.toContain("-mine");
    expect(cmd).toContain("-hidden");
    expect(cmd).toContain("-quiet");
    expect(cmd).toContain("-path");
    expect(cmd).not.toContain("-pager");
  });

  it("get 的 strict/loadPath 方向与 null 转 undefined", async () => {
    h.exec
      .mockResolvedValueOnce({ id: "id1" })
      .mockResolvedValueOnce({ id: "id1" })
      .mockResolvedValueOnce(null);
    const objs = useWnObj("~/docs");
    await objs.get("id1");
    await objs.get("id1", { strict: true, loadPath: true });
    await expect(objs.get("id1")).resolves.toBeUndefined();
    expect(h.exec.mock.calls[0][0]).toBe("o @get -ignore 'id1' @json -cqn");
    expect(h.exec.mock.calls[1][0]).toBe("o @get 'id1' @path @json -cqn");
    expect(h.exec.mock.calls[2][0]).toBe("o @get -ignore 'id1' @json -cqn");
  });

  it("getAncestors 四键、includeSelft 拼写与原始 homePath 经 safeCmdArg", async () => {
    for (let i = 0; i < 5; i++) h.exec.mockResolvedValueOnce([]);
    const objs = useWnObj("~/docs");
    await objs.getAncestors({
      until: "~",
      untilMatch: { a: 1 },
      includeSelft: true,
      excludeTop: true,
    });
    await objs.getAncestors({ includeSelf: true } as any);
    await objs.getAncestors({ untilMatch: {} });
    await objs.getAncestors({}, "~/docs/sub");
    await useWnObj('~/do\'cs;"x"').getAncestors();

    expect(h.exec.mock.calls[0][0]).toBe(
      "o '~/docs' @ancestors -until '~' -um '{\"a\":1}' -self -notop @json -l"
    );
    expect(h.exec.mock.calls[0][1]).toEqual({ as: "json" });
    expect(h.exec.mock.calls[1][0]).toBe("o '~/docs' @ancestors @json -l");
    expect(h.exec.mock.calls[2][0]).toBe("o '~/docs' @ancestors @json -l");
    expect(h.exec.mock.calls[3][0]).toBe("o '~/docs/sub' @ancestors @json -l");
    expect(h.exec.mock.calls[4][0]).toBe("o '~/docsx' @ancestors @json -l");
  });

  it("批量空输入不请求且 getChild 空结果返回 null 并带固定查询标志", async () => {
    const objs = useWnObj("~/docs");
    expect(await objs.fetchBy()).toEqual([]);
    expect(await objs.getBy()).toEqual([]);
    expect(h.exec).not.toHaveBeenCalled();

    h.exec.mockResolvedValueOnce({ list: [], pager: { ...qpage } });
    await expect(objs.getChild("none")).resolves.toBeNull();
    const cmd = h.exec.mock.calls[0][0] as string;
    expect(cmd).toContain("-hidden");
    expect(cmd).toContain("-quiet");
    expect(cmd).toContain("-path");
  });
});

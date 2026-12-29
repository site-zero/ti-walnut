import { beforeAll, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const h = vi.hoisted(() => ({ mk: undefined as any }));

vi.mock("@site0/ti-walnut", () => ({
  get getSqlStr() {
    return h.mk.getSqlStr;
  },
  get patchMetaBy() {
    return h.mk.patchMetaBy;
  },
  get useMakeMetaChange() {
    return h.mk.useMakeMetaChange;
  },
}));

vi.mock("@site0/tijs", async () => {
  const real = await vi.importActual<any>(
    "../../../../node_modules/@site0/tijs/dist/tijs.es.js"
  );
  return { Util: real.Util };
});

import { useLocalListEdit } from "./use-local-list-edit";
import { useLocalMetaEdit } from "./use-local-meta-edit";

beforeAll(async () => {
  const m = await import("./use-make-meta-change");
  h.mk = {
    getSqlStr: (s: any, q: any) => (typeof s === "function" ? s(q) : s),
    useMakeMetaChange: m.useMakeMetaChange,
    patchMetaBy: m.patchMetaBy,
  };
});

describe("useLocalListEdit 插入与 makeChanges 契约", () => {
  it("insertItemsBefore 越界或等于 length 时底层追加到末尾", () => {
    const mk = () => useLocalListEdit(ref([{ id: "1" }, { id: "2" }]), { getId: "id" });
    const a = mk();
    a.insertItemsBefore([{ id: "a" }], -1);
    expect(a.localList.value?.map((x) => x.id)).toEqual(["1", "2", "a"]);

    const b = mk();
    b.insertItemsBefore([{ id: "b" }], 2);
    expect(b.localList.value?.map((x) => x.id)).toEqual(["1", "2", "b"]);

    const c = mk();
    c.insertItemsBefore([{ id: "c" }], 5);
    expect(c.localList.value?.map((x) => x.id)).toEqual(["1", "2", "c"]);

    const z = mk();
    z.insertItemsBefore([{ id: "z" }], 0);
    expect(z.localList.value?.map((x) => x.id)).toEqual(["z", "1", "2"]);
  });

  it("insertItemsAfter 规则与空 items 不建立草稿", () => {
    const mk = () => useLocalListEdit(ref([{ id: "1" }, { id: "2" }]), { getId: "id" });
    const a = mk();
    a.insertItemsAfter([{ id: "x" }], 0);
    expect(a.localList.value?.map((x) => x.id)).toEqual(["1", "x", "2"]);

    const b = mk();
    b.insertItemsAfter([{ id: "y" }], -1);
    expect(b.localList.value?.map((x) => x.id)).toEqual(["1", "2", "y"]);

    const c = mk();
    c.insertItemsAfter([{ id: "y" }], 5);
    expect(c.localList.value?.map((x) => x.id)).toEqual(["1", "2", "y"]);

    const empty = mk();
    empty.insertItemsBefore([], 0);
    empty.insertItemsAfter([], 0);
    expect(empty.hasLocalList()).toBe(false);
  });

  it("makeChanges delete 在前、单批 insert、逐行 update 及无 deleteSql 边界", () => {
    const editor = useLocalListEdit(
      ref([
        { id: "1", nm: "a" },
        { id: "2", nm: "b" },
      ]),
      { getId: "id" }
    );
    editor.updateItem({ nm: "B2" }, { id: "2" });
    editor.removeLocalItems("1");
    editor.appendItems([
      { id: "3", nm: "N1" },
      { id: "4", nm: "N2" },
    ]);
    const res = editor.makeChanges({
      insertSql: "t.ins",
      updateSql: "t.upd",
      deleteSql: "t.del",
      noresult: true,
      insertPut: () => "pid:1",
      updatePut: (q) => `id:${String(q.id)}`,
    });
    expect(res.errors).toEqual([]);
    expect(res.changes[0].sql).toBe("t.del");
    expect(res.changes[0].vars).toMatchObject({ id: "1" });
    const ins = res.changes.filter((c) => c.sql === "t.ins");
    expect(ins.length).toBe(1);
    expect(Array.isArray(ins[0].vars)).toBe(true);
    expect((ins[0].vars as any[]).length).toBe(2);
    expect(ins[0].noresult).toBe(true);
    expect(ins[0].put).toBe("pid:1");
    const upd = res.changes.filter((c) => c.sql === "t.upd");
    expect(upd.length).toBe(1);
    expect(upd[0].vars).toMatchObject({ nm: "B2", id: "2" });
    expect(upd[0].put).toBe("id:2");

    const delOnly = useLocalListEdit(ref([{ id: "1", nm: "a" }]), { getId: "id" });
    delOnly.removeLocalItems("1");
    expect(delOnly.makeChanges({ updateSql: "t.upd" }).changes).toEqual([]);

    const untouched = useLocalListEdit(ref([{ id: "1", nm: "a" }]), {
      getId: "id",
    });
    expect(untouched.makeChanges({ updateSql: "t.upd" })).toEqual({
      changes: [],
      errors: [],
    });
  });

  it("patchMetaUpdate 三态与 getId 自定义键回退", () => {
    const def = useLocalListEdit(ref([{ code: "c1", nm: "a" }]), {
      getId: "code",
    });
    expect(def.getRowId({ code: "c1" }, 0)).toBe("c1");
    expect(def.getRowId({}, 2)).toBe("row-2");
    def.updateItem({ nm: "b" }, { id: "c1" });
    expect((def.makeChanges({ updateSql: "t.upd" }).changes[0].vars as any).id).toBe("c1");

    const nil = useLocalListEdit(ref([{ code: "c1", nm: "a" }]), {
      getId: "code",
      patchMetaUpdate: null,
    });
    nil.updateItem({ nm: "b" }, { id: "c1" });
    const nilVars = nil.makeChanges({ updateSql: "t.upd" }).changes[0].vars as any;
    expect(Object.prototype.hasOwnProperty.call(nilVars, "id")).toBe(false);

    const custom = useLocalListEdit(ref([{ code: "c1", nm: "a" }]), {
      getId: "code",
      patchMetaUpdate: (d, id) => {
        d["rid"] = id;
      },
    });
    custom.updateItem({ nm: "b" }, { id: "c1" });
    expect(
      (custom.makeChanges({ updateSql: "t.upd" }).changes[0].vars as any).rid
    ).toBe("c1");
  });

  it('校验返回 "skip" 跳过，返回错误字符串仍把报错行放入 changes', () => {
    const skip = useLocalListEdit(ref([{ id: "2", title: "old" }]), { getId: "id" });
    skip.updateItem({ title: "" }, { id: "2" });
    const skipRes = skip.makeChanges({
      updateSql: "t.upd",
      getErrMessageForUpdate: () => "skip",
    });
    expect(skipRes.changes).toEqual([]);
    expect(skipRes.errors).toEqual([]);

    const err = useLocalListEdit(ref([{ id: "2", title: "old" }]), { getId: "id" });
    err.updateItem({ title: "" }, { id: "2" });
    const errRes = err.makeChanges({
      updateSql: "t.upd",
      getErrMessageForUpdate: () => "title 必填",
    });
    expect(errRes.errors).toEqual([
      { index: expect.any(Number), rowId: "2", errMsg: "title 必填" },
    ]);
    expect(errRes.changes.some((c) => c.sql === "t.upd")).toBe(true);
  });

  it("fetchBack 只在 Meta makeChange 消费，且 Meta 早退形状无 errors 键", () => {
    const le = useLocalListEdit(ref([{ id: "r1", nm: "old" }]), { getId: "id" });
    le.updateItem({ nm: "x" }, { id: "r1" });
    const lRes = le.makeChanges({
      updateSql: "t.upd",
      fetchBack: () => ({ by: "q.get", vars: { id: "=id" } }),
    });
    expect(lRes.changes[0]).not.toHaveProperty("fetchBack");

    const meta = useLocalMetaEdit(ref({ id: "r1", nm: "old" }), { getId: "id" });
    const empty = meta.makeChange({ updateSql: "t.upd" });
    expect(empty).toEqual({ changes: [] });
    expect("errors" in empty).toBe(false);

    meta.updateMeta({ nm: "x" });
    const mRes = meta.makeChange({
      updateSql: "t.upd",
      fetchBack: (l) => ({ by: "q.get", vars: { id: l.id } }),
    });
    expect(mRes.changes.length).toBe(1);
    expect(mRes.changes[0].fetchBack).toEqual({
      by: "q.get",
      vars: { id: "r1" },
    });
    expect(mRes.errors).toEqual([]);
  });
});

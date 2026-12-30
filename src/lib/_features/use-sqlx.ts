import {
  getQueryLimit,
  QueryFilter,
  SqlExecAction,
  SqlExecOptions,
  SqlExecPreError,
  SqlExecResult,
  SqlMakeChangeResult,
  SqlQuery,
  SqlResult,
  Walnut,
} from "@site0/ti-walnut";
import { AlertError, Vars } from "@site0/tijs";
import _concat from "lodash/concat";
import _defaults from "lodash/defaults";
import _isArray from "lodash/isArray";
import _isEmpty from "lodash/isEmpty";
import _isFunction from "lodash/isFunction";
import _isNil from "lodash/isNil";
import _isPlainObject from "lodash/isPlainObject";
import _map from "lodash/map";
import _omit from "lodash/omit";
import _values from "lodash/values";

const debug = false;

export type SqlXApi = ReturnType<typeof defineSqlx>;

/**
 * SQLX 查询族（query/select/fetch/count）的可选 strict 选项（默认 false 保持 legacy）。
 * `strict: true` 时透传给底层 `Walnut.exec`，非 2xx/401/默认中止向上 reject，
 * 且 HTTP 200 返回非数组结果时由查询层 reject Error 而非当作空集/`-1` 返回。
 */
export type SqlQueryStrictOptions = {
  strict?: boolean;
};

const _SQLX = new Map<string, SqlXApi>();

/**
 * 获取一个 SQLX 的 API
 *
 * @param daoName DAO 的名称
 * @returns SQLX 的 API
 */
export function useSqlx(daoName?: string): SqlXApi {
  let xkey = daoName ?? "__sqlx_default__";
  let api = _SQLX.get(xkey);
  if (!api) {
    api = defineSqlx(daoName);
    _SQLX.set(xkey, api);
  }
  return api;
}

/**
 * 定义 SQLX 操作的封装函数
 *
 * @param daoName 可选的 DAO 名称
 * @returns 包含 select、fetch、count 和 exec 等方法的接口对象
 */
export function defineSqlx(daoName?: string) {
  /**
   * 封装 SQL 的查询
   *
   * @param sql SQL 模板名称
   * @param query 查询条件
   */
  async function fetch(
    sql: string,
    filter: QueryFilter,
    options?: SqlQueryStrictOptions
  ): Promise<SqlResult | undefined> {
    // 执行查询
    let list = await __query(sql, filter, options);

    // 处理结果
    if (_isArray(list)) {
      if (list.length == 1) {
        return list[0] as SqlResult;
      } else if (list.length > 1) {
        let errMsg =
          `SQLX: Multiple result when fetch: ` +
          JSON.stringify({ sql, filter, list }, null, 4);
        if (debug) {
          console.warn(errMsg, { sql, filter, list });
        }
        alert(errMsg);
      }
    }
  }
  async function __query(
    sql: string | ((q: Vars) => string),
    q: Vars,
    options?: SqlQueryStrictOptions
  ): Promise<SqlResult[]> {
    try {
      // zozoh@20260520 原来设计的是所有 null 值需要显示的声明 '<null>'
      // 但是现在我觉得这样太违反直觉了，应该在 use-rds-list.store 那边做掉
      //let qobj = Util.filterRecordNilValueDeeply(q);
      let qstr = JSON.stringify(q);

      // 准备命令
      let cmds = [`sqlx`];
      if (daoName) {
        cmds.push(daoName);
      }
      cmds.push("-cqn @vars");
      cmds.push(`@query ${getSqlStr(sql, q)} -p`);
      let cmdText = cmds.join(" ");
      if (debug) console.log(cmdText, q);

      // 执行查询（默认精确传 { input, as: "json" }，不带 strict 键）
      let list = await Walnut.exec(
        cmdText,
        options?.strict
          ? { input: qstr, as: "json", strict: true }
          : { input: qstr, as: "json" }
      );

      // 错误
      if (!_isArray(list)) {
        if (options?.strict) {
          const err = new Error("SQLX: expected array result in strict mode");
          (err as any).result = list;
          throw err;
        }
        return [];
      }

      // 处理结果
      return list as SqlResult[];
    } catch (err) {
      console.error(`Invalid [${sql}]`, q);
      console.error(err);
      throw err;
    }
  }

  /**
   * 封装 SQL 的查询
   *
   * @param sql SQL 模板名称
   * @param query 查询条件
   * @returns 查询结果
   */
  async function query(
    sql: string | ((q: Vars) => string),
    query: SqlQuery,
    options?: SqlQueryStrictOptions
  ): Promise<SqlResult[]> {
    // 准备查询上下文
    let q = {
      filter: query.filter,
      sorter: query.sorter,
      ...getQueryLimit(query),
    } as Vars;
    // 补充上下文变量
    if (query.vars) {
      _defaults(q, query.vars);
    }
    if (query.columns) {
      q.columns = _concat(query.columns).join(",");
    }

    return await __query(sql, q, options);
  }

  /**
   * 封装 SQL 的查询
   *
   * @param sql SQL 模板名称
   * @param query 查询条件
   * @returns 查询结果
   */
  async function select(
    sql: string | ((q: Vars) => string),
    q: Vars,
    options?: SqlQueryStrictOptions
  ): Promise<SqlResult[]> {
    // 准备查询上下文
    return await __query(sql, q, options);
  }

  /**
   * 获取符合查询条件的记录数量
   *
   * @param sql SQL 模板名称
   * @param query 查询条件
   * @param countKey 查询结果中哪个键是用来获取统计结果的，默认`total`
   * @returns 符合查询条件的记录数量
   */
  async function count(
    sql: string | ((q: Vars) => string),
    filter: QueryFilter,
    countKey: string = "total",
    options?: SqlQueryStrictOptions
  ): Promise<number> {
    try {
      // zozoh@20260520 原来设计的是所有 null 值需要显示的声明 '<null>'
      // 但是现在我觉得这样太违反直觉了，应该在 use-rds-list.store 那边做掉
      //let qobj = Util.filterRecordNilValueDeeply(filter);
      let qstr = JSON.stringify(filter);

      // 准备命令
      let cmds = [`sqlx`];
      if (daoName) {
        cmds.push(daoName);
      }
      cmds.push("-cqn @vars");
      cmds.push(`@query ${getSqlStr(sql, filter)} -p`);
      let cmdText = cmds.join(" ");
      if (debug) console.log(cmdText, filter);

      // 执行查询（默认精确传 { input, as: "json" }，不带 strict 键）
      let list = await Walnut.exec(
        cmdText,
        options?.strict
          ? { input: qstr, as: "json", strict: true }
          : { input: qstr, as: "json" }
      );

      // 错误
      if (!_isArray(list)) {
        if (options?.strict) {
          const err = new Error(
            "SQLX: expected array result in strict mode for count"
          );
          (err as any).result = list;
          throw err;
        }
        return -1;
      }

      // 处理结果
      if (list.length == 0) {
        return 0;
      }

      return list[0][countKey] ?? 0;
    } catch (err) {
      console.warn(`Invalid [${sql}]`, filter);
      throw err;
    }
  }

  /**
   * 封装 SQL 的执行
   * @param infos  执行的具体细节
   * @returns 执行结果
   */
  async function exec(
    infos: SqlExecAction | SqlExecAction[],
    options: SqlExecOptions = {}
  ): Promise<SqlExecResult | undefined> {
    let inputs = {} as Vars;
    let opts = _concat(infos);
    // 准备命令
    let cmds = [`sqlx`];
    if (daoName) {
      cmds.push(daoName);
    }
    cmds.push("-cqn");

    // 开启事务
    let transLevel = options?.transLevel ?? 1;
    if (transLevel > 0) {
      cmds.push("@trans");
      // 快速判断给定的事物级别是否是1248其中的一个
      if ((transLevel & 15) === transLevel) {
        cmds.push(`-level ${transLevel}`);
      }
    }

    // 管线上下文
    if (options.pipeContext) {
      cmds.push(`@pipe '${JSON.stringify(options.pipeContext)}'`);
    }

    // 处理数据校验
    let {
      versionUpdateVars: verVars,
      versionCheckBy: verCheckBy,
      versionKey: verKey,
      versionCurrent: ver0,
      versionAfter: ver1,
    } = options;
    if (verCheckBy) {
      // 检查数据完整性
      if (_isEmpty(verVars) || !verKey || _isNil(ver0) || _isNil(ver0)) {
        let err_msg = `use-sqlx: versionCheck lack params: ${JSON.stringify(
          { verVars, verCheckBy, verKey, ver0, ver1 },
          null,
          4
        )}`;
        alert(err_msg);
        throw err_msg;
      }
      // 拼装子命令
      cmds.push(`@vars '${JSON.stringify(verVars)}' -as map`);
      cmds.push(`@dvcheck ${verCheckBy} ${verKey} '${ver0}:${ver1}'`);
    }

    // 逐个处理执行对象
    for (let i = 0; i < opts.length; i++) {
      let opt = opts[i];
      // 准备输入
      inputs[`I${i}`] = opt.vars;

      //............. @vars
      cmds.push(`@vars '=I${i}'`);
      if (opt.reset || _isNil(opt.reset)) {
        cmds.push("-reset");
      }
      if (false !== opt.explain) {
        cmds.push("-explain");
      }
      if (_isArray(opt.vars)) {
        cmds.push("-as list");
      } else {
        cmds.push("-as map");
      }
      if (opt.put) {
        cmds.push(`-put '${opt.put}'`);
      }
      if (opt.omit) {
        cmds.push(`-omit '${opt.omit}'`);
      }
      if (opt.pick) {
        cmds.push(`-pick '${opt.pick}'`);
      }
      //............. @set
      if (opt.sets) {
        for (let se of opt.sets) {
          cmds.push(`@set ${se.name} '${se.value}'`);
          if (_isArray(opt.vars)) {
            cmds.push("-to list");
          } else {
            cmds.push("-to map");
          }
          if (se.savepipe) {
            cmds.push(`-savepipe '${se.savepipe}'`);
          }
          if (se.alias) {
            cmds.push(`-alias '${se.alias}'`);
          }
          if (se.when) {
            cmds.push(`-when '${JSON.stringify(se.when).replace("'", "")}'`);
          }
        }
      }
      //............. @exec
      cmds.push(`@exec ${getSqlStr(opt.sql, opt.vars)}`);
      if (opt.noresult) {
        cmds.push("-noresult");
      }
      // 如果需要输出结果，则看看是否需要回查
      else if (opt.fetchBack && opt.fetchBack.by) {
        let { by, vars, save } = opt.fetchBack;
        cmds.push(`-fetch_by ${by}`);
        if (vars && !_isEmpty(vars)) {
          cmds.push(`-fetch_vars '${JSON.stringify(vars)}'`);
        }
        if (save) {
          cmds.push(`-fetch_save '${save}'`);
        }
      }
    }

    // 准备发送命令
    let cmdText = cmds.join(" ");
    if (debug) console.log(cmdText);

    // 执行查询
    let input = JSON.stringify(inputs);
    try {
      let result = await Walnut.exec(
        cmdText,
        options.strict ? { input, as: "json", strict: true } : { input, as: "json" }
      );

      // 错误
      if (!_isPlainObject(result) && !_isArray(result)) {
        return;
      }

      // 处理结果
      if (result) {
        return result as SqlExecResult;
      }
    } catch (e) {
      let { logError = true } = options;
      if (logError) {
        console.error(`use-sqlx: ${cmdText}`, e, inputs);
      }
      throw e;
    }
  }

  //-------------< Output Feature >------------------
  return { query, fetch, select, count, exec };
}

export function getSqlStr(
  sql: undefined | string | ((q: Vars) => string),
  q: Vars
) {
  if (_isFunction(sql)) {
    return sql(q);
  }
  return sql;
}

export type JoinSqlChangesSetup = {
  quiet?: boolean;
};

export function joinSqlChanges(
  changes: SqlExecAction[],
  mcre: SqlMakeChangeResult,
  setup: JoinSqlChangesSetup = {}
): JoinChange {
  let { quiet } = setup;
  if (quiet) {
    if (mcre.errors && mcre.errors.length > 0) {
      console.warn("joinSqlChanges errors:", mcre);
      return JoinChange.WithError;
    }
  }
  if (tryAlertJoinChangeError(mcre.errors)) {
    return JoinChange.WithError;
  }

  for (let change of mcre.changes) {
    changes.push(change);
  }
  return JoinChange.NoError;
}

export function tryAlertJoinChangeError(
  errors: SqlExecPreError[] | undefined
): boolean {
  if (errors && errors.length > 0) {
    console.warn("joinSqlChanges errors:", errors);
    const errMsgs = _map(errors, (err) => err.errMsg);
    try {
      void Promise.resolve(
        AlertError("Fail to joinChanges", null, errMsgs)
      ).catch(() => {});
    } catch {
      // 防御同步 throw 的 AlertError 测试桩
    }
    return true;
  }
  return false;
}

export function joinSqlChangesAndErrors(
  changes: SqlExecAction[],
  errors: SqlExecPreError[],
  mcre: SqlMakeChangeResult
): JoinChange {
  let re: JoinChange = JoinChange.NoError;
  if (mcre.errors && mcre.errors.length > 0) {
    errors.push(...mcre.errors);
    re = JoinChange.WithError;
  }

  if (mcre.changes && mcre.changes.length > 0) {
    changes.push(...mcre.changes);
  }
  return re;
}

export enum JoinChange {
  WithError = 1,
  NoError = 0,
}

export function compactSqlChanges(changes: SqlExecAction[]): SqlExecAction[] {
  // 准备一个生成唯一键的方法，需要不止考虑到一个 SqlExecAction 的 sql
  // 还需要考虑到其他设置信息
  const __gen_sea_key = (change: SqlExecAction) => {
    let sql = getSqlStr(change.sql, change.vars);
    if (!sql) return null;
    return [sql, JSON.stringify(_omit(change, "vars"))].join("::");
  };

  // 采用 Record 以便尽量保持原本的执行顺序
  let map: Record<string, SqlExecAction> = {};
  for (let change of changes) {
    // 防空
    if (_isEmpty(change.vars)) continue;
    let seaKey = __gen_sea_key(change);
    // 再次防空
    if (!seaKey) continue;

    // 看看有没有必要融合
    let ea = map[seaKey];
    if (!ea) {
      map[seaKey] = change;
      continue;
    }

    // 融合
    ea.vars = _concat([], ea.vars, change.vars);
  }

  // 搞定
  return _values(map);
}

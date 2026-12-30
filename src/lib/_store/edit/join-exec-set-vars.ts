import { SqlExecSetVar } from "@site0/ti-walnut";
import _isArray from "lodash/isArray";
import _isFunction from "lodash/isFunction";

export type SqlInsertSet =
  | SqlExecSetVar
  | SqlExecSetVar[]
  | (() => SqlExecSetVar[] | SqlExecSetVar | undefined);

export function join_exec_set_vars(
  sets: SqlExecSetVar[],
  insertSet?: SqlInsertSet
) {
  // 防空
  if (!insertSet) {
    return;
  }
  let tidiedSet: SqlExecSetVar[] | SqlExecSetVar | undefined = undefined;
  // 定制函数
  if (_isFunction(insertSet)) {
    tidiedSet = insertSet();
  }
  // 直接指定的数值
  else {
    tidiedSet = insertSet;
  }

  // 数组
  if (_isArray(tidiedSet)) {
    sets.push(...tidiedSet);
  }
  // 只有一个对象
  else if (tidiedSet) {
    sets.push(tidiedSet);
  }
}

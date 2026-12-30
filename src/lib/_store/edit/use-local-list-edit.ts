import {
  getSqlStr,
  LocalMetaMakeChangeOptions,
  LocalMetaMakeDiffOptions,
  PatchMeta,
  patchMetaBy,
  SqlExecAction,
  SqlExecPreError,
  SqlExecSetVar,
  SqlMakeChangeResult,
  SqlResult,
  useMakeMetaChange,
} from "@site0/ti-walnut";
import {
  applyFieldChangeDiff,
  DiffItem,
  Match,
  TableRowChanagePayload,
  TableRowID,
  Util,
  Vars,
} from "@site0/tijs";
import _assign from "lodash/assign";
import _concat from "lodash/concat";
import _defaults from "lodash/defaults";
import _first from "lodash/first";
import _forEach from "lodash/forEach";
import _get from "lodash/get";
import _isArray from "lodash/isArray";
import _isEmpty from "lodash/isEmpty";
import _isNil from "lodash/isNil";
import _isNumber from "lodash/isNumber";
import _isString from "lodash/isString";
import { computed, Ref, ref } from "vue";
import { join_exec_set_vars } from "./join-exec-set-vars";

/**
 * 列表项更新选项
 */
export type LocalListUpdateItemOptions = {
  /**
   * 采用下标更新（优先）
   */
  index?: number;
  /**
   * 采用 ID 更新
   */
  id?: TableRowID;

  /**
   * 指定一组默认值
   */
  defaultMeta?: Vars;
};

/**
 * 本地列表编辑选项
 */
export type LocalListEditSetup = {
  /**
   * 从指定对象获取 ID 的方法。
   *
   * - `string` : 表示一个数据键，将通过 `_.get` 获取值，这个值必须是 `T` 或者可以被 `anyConvertor` 转换的值
   * - `Function` : 一个获取 ID 的函数
   *
   * @param it - SQL 结果
   * @param index - 索引
   * @returns 表行 ID
   */
  getId?: string | ((it: SqlResult, index: number) => TableRowID);

  /**
   * @see {@link PatchMeta}
   */
  patchMetaUpdate?: null | PatchMeta;

  /**
   * 当 `updateItem` 时，是否清除值为 `null` 的字段。
   */
  autoRemoveItemNilValue?: boolean;
};
//---------------------------------------------
export type LocalListMakeDiffOptions = LocalMetaMakeDiffOptions;
//---------------------------------------------
export type LocalListMakeChangeOptions = LocalMetaMakeChangeOptions & {
  deleteSql?: string | (() => string);
};
//---------------------------------------------
export type LocalListEdit = ReturnType<typeof useLocalListEdit>;
//---------------------------------------------
/**
 * useLocalListEdit 是一个用于管理本地列表编辑的钩子函数。
 * 它提供了一系列方法来操作本地列表，并根据本地列表和远程列表的差异生成相应的 SQL 执行信息。
 *
 * @param remoteList - 远程列表的引用。
 * @param setup - 本地列表编辑选项。
 * @returns 包含本地列表和一系列操作方法的对象。
 *
 */
export function useLocalListEdit(
  remoteList: Ref<SqlResult[] | undefined>,
  setup: LocalListEditSetup = {}
) {
  //console.log('useLocalListEdit', remoteList, options);
  //---------------------------------------------
  // 分析参数
  //---------------------------------------------
  const { getId = "id" } = setup;
  //---------------------------------------------
  const patchMetaWhenUpdate = function (
    meta: Vars,
    id: TableRowID,
    remote: SqlResult
  ) {
    patchMetaBy(meta, id, remote, setup.patchMetaUpdate);
  };
  //---------------------------------------------
  // 数据模型
  //---------------------------------------------
  const _local_list = ref<SqlResult[] | undefined>();
  //---------------------------------------------
  // 计算属性
  //---------------------------------------------
  const _id_index_map = computed(() => {
    let list = _local_list.value || remoteList.value || [];
    let re = new Map<TableRowID, number>();
    for (let i = 0; i < list.length; i++) {
      let li = list[i];
      let id = getRowId(li, i);
      re.set(id, i);
    }
    return re;
  });

  /**
   * 对远程列表编制索引
   */
  const _remote_map = computed(() => {
    return Util.buildMapFromList(getRowId, remoteList.value ?? []);
  });
  //---------------------------------------------
  // 计算属性方法
  //---------------------------------------------
  function isChanged() {
    if (_local_list.value) {
      const getId = (it: Vars) => getRowId(it, -1);
      let diffs = Util.buildDifferentListItems(
        _local_list.value,
        remoteList.value,
        {
          remoteMap: _remote_map.value,
          getId,
          patchMetaUpdate: patchMetaWhenUpdate,
          findOneQuiet: true,
        }
      );
      return diffs.length > 0;
    }
    return false;
  }
  //---------------------------------------------
  function hasLocalList() {
    return _local_list.value ? true : false;
  }
  //---------------------------------------------
  function existsInRemote(id: TableRowID): boolean {
    return _remote_map.value.has(id);
  }
  //---------------------------------------------
  /**
   * 获取数据的 ID
   */
  function getRowId(it: SqlResult, index: number): TableRowID {
    if (_isString(getId)) {
      return _get(it, getId) ?? `row-${index}`;
    }
    return getId(it, index) ?? `row-${index}`;
  }
  /**
   * 获取数据的下标
   */
  function getRowIndex(id: TableRowID): number {
    return _id_index_map.value?.get(id) ?? -1;
  }
  //---------------------------------------------
  function getNextRowId(checkedIds: TableRowID[]): TableRowID | undefined {
    // 待选列表
    let list = _local_list.value || remoteList.value || [];
    return Util.getNextId(list, checkedIds, getRowId);
  }

  // /**
  //  * 补充数据（仅当更新时）
  //  */
  // let patchMetaUpdate:
  //   | null
  //   | ((diff: Vars, id: TableRowID, remote: SqlResult) => void) = null;
  // // 默认行为
  // if (_.isUndefined(setup.patchMetaUpdate)) {
  //   patchMetaUpdate = (diff: Vars, id: TableRowID, _remote: SqlResult) => {
  //     diff["id"] = id;
  //   };
  // }
  // // 用户已指定
  // else if (setup.patchMetaUpdate) {
  //   patchMetaUpdate = setup.patchMetaUpdate;
  // }
  //---------------------------------------------
  function initLocalList() {
    if (!_local_list.value) {
      _local_list.value = Util.jsonClone(remoteList.value || []);
      return true;
    }
    return false;
  }
  //---------------------------------------------
  function setRemoteItem(
    meta: Vars,
    updateOptions: LocalListUpdateItemOptions
  ): SqlResult | undefined {
    let { index, id, defaultMeta } = updateOptions;
    if (id) {
      index = getRowIndex(id);
    }
    let len = remoteList.value?.length || 0;
    if (_isNumber(index) && index >= 0 && index < len) {
      if (defaultMeta) {
        _defaults(meta, defaultMeta);
      }
      remoteList.value![index] = meta;
      return meta;
    }
  }
  //---------------------------------------------
  function updateItem(
    delta: Vars,
    updateOptions: LocalListUpdateItemOptions
  ): SqlResult | undefined {
    let { index, id, defaultMeta } = updateOptions;
    let i = -1;
    if (!_isNil(index)) {
      i = index;
    } else if (!_isNil(id)) {
      i = getRowIndex(id);
    }
    // 采用 index 下标
    if (i >= 0) {
      initLocalList();
      if (_local_list.value && i < _local_list.value.length) {
        let re = _local_list.value[i];
        _assign(re, delta);
        if (defaultMeta) {
          _defaults(re, defaultMeta);
        }
        if (setup.autoRemoveItemNilValue) {
          clearItemNilValue({ index: i });
        }
        return re;
      }
    }
  }
  //---------------------------------------------
  function insertItemsBefore(items: SqlResult[], atIndex: number) {
    if (!items || _isEmpty(items)) {
      return;
    }
    initLocalList();
    if (atIndex < 0 || atIndex >= _local_list.value!.length) {
      appendItems(items);
    } else {
      _local_list.value?.splice(atIndex, 0, ...items);
    }
  }
  //---------------------------------------------
  function insertItemsAfter(items: SqlResult[], atIndex: number) {
    if (!items || _isEmpty(items)) {
      return;
    }
    initLocalList();
    if (atIndex < 0 || atIndex >= _local_list.value!.length) {
      appendItems(items);
    } else {
      _local_list.value?.splice(atIndex + 1, 0, ...items);
    }
  }
  //---------------------------------------------
  function clearItemNilValue(
    options: LocalListUpdateItemOptions
  ): SqlResult | undefined {
    let { index, id, defaultMeta } = options;
    let i = -1;
    if (!_isNil(index)) {
      i = index;
    } else if (!_isNil(id)) {
      i = getRowIndex(id);
    }
    // 采用 index 下标
    if (i >= 0) {
      initLocalList();
      if (_local_list.value && i < _local_list.value.length) {
        let li = _local_list.value[i];
        let delKeys = [] as string[];
        _forEach(li, (v, k) => {
          if (_isNil(v)) {
            delKeys.push(k);
          }
        });
        for (let k of delKeys) {
          delete li[k];
        }
        return li;
      }
    }
  }
  //---------------------------------------------
  function updateListField(
    payload: TableRowChanagePayload
  ): SqlResult | undefined {
    // 自动生成 localList
    if (!_local_list.value) {
      _local_list.value = Util.jsonClone(remoteList.value || []);
    }

    // 确定要修改的行和字段
    let { rowIndex, changed } = payload;
    let row = _local_list.value[rowIndex];

    // 应用修改修改详情列表
    applyFieldChangeDiff(changed, row);

    return row;
  }
  //---------------------------------------------
  function appendToList(newItem: SqlResult) {
    // 自动生成 localList
    if (!_local_list.value) {
      _local_list.value = Util.jsonClone(remoteList.value || []);
    }

    _local_list.value.push(newItem);
  }
  //---------------------------------------------
  function append(...newItems: SqlResult[]) {
    if (!newItems || _isEmpty(newItems)) {
      return;
    }
    // 自动生成 localList
    if (!_local_list.value) {
      _local_list.value = Util.jsonClone(remoteList.value || []);
    }

    _local_list.value.push(...newItems);
  }
  //---------------------------------------------
  function appendItems(items: SqlResult[]) {
    if (!items || _isEmpty(items)) {
      return;
    }
    initLocalList();
    let N = _local_list.value!.length || 0;
    _local_list.value!.splice(N, 0, ...items);
  }
  //---------------------------------------------
  function prependToList(newItem: SqlResult) {
    // 自动生成 localList
    if (!_local_list.value) {
      _local_list.value = Util.jsonClone(remoteList.value || []);
    }

    _local_list.value.unshift(newItem);
  }
  //---------------------------------------------
  function prepend(...newItems: SqlResult[]) {
    if (!newItems || _isEmpty(newItems)) {
      return;
    }
    // 自动生成 localList
    if (!_local_list.value) {
      _local_list.value = Util.jsonClone(remoteList.value || []);
    }

    _local_list.value.unshift(...newItems);
  }
  //---------------------------------------------
  function prependItems(items: SqlResult[]) {
    if (!items || _isEmpty(items)) {
      return;
    }
    initLocalList();
    _local_list.value!.splice(0, 0, ...items);
  }
  //---------------------------------------------
  function batchUpdate(
    meta: Vars,
    forIds?: TableRowID | TableRowID[]
  ): SqlResult[] {
    // 自动生成 localList
    if (!_local_list.value) {
      _local_list.value = Util.jsonClone(remoteList.value || []);
    }
    //console.log('batchUpdate', forIds, meta);

    // 全部记录
    if (_isNil(forIds)) {
      for (let i = 0; i < _local_list.value.length; i++) {
        let local = _local_list.value[i];
        _assign(local, meta);
      }
      return _local_list.value;
    }

    let re: SqlResult[] = [];
    // 某条指定记录
    if (_isString(forIds) || _isNumber(forIds)) {
      let reItem = updateItem(meta, { id: forIds });
      if (reItem) {
        re.push(reItem);
      }
    }
    // 一批记录
    else if (_isArray(forIds)) {
      if (forIds.length > 0) {
        let ids = Util.arrayToMap(forIds);
        for (let i = 0; i < _local_list.value.length; i++) {
          let item = _local_list.value[i];
          let id = getRowId(item, i);
          if (ids.get(id)) {
            _assign(item, meta);
            re.push(item);
          }
        }
      }
    }

    return re;
  }
  //---------------------------------------------
  function batchUpdateBy(meta: Vars, match: any): SqlResult[] {
    let am = Match.parse(match, false);
    initLocalList();
    let re: SqlResult[] = [];
    if (_local_list.value) {
      for (let it of _local_list.value) {
        if (am.test(it)) {
          _assign(it, meta);
          re.push(it);
        }
      }
    }
    return re;
  }
  //---------------------------------------------
  function findAndUpdate(
    update: (it: SqlResult) => SqlResult | undefined
  ): SqlResult[] {
    let re: SqlResult[] = [];
    let list: SqlResult[] = [];
    initLocalList();
    if (_local_list.value) {
      for (let it of _local_list.value) {
        // 尝试更新数据
        let updatedShipmentMeta = update(it);
        if (updatedShipmentMeta) {
          list.push(updatedShipmentMeta);
          re.push(updatedShipmentMeta);
        }
        // 维持原样
        else {
          list.push(it);
        }
      }
      _local_list.value = list;
    }
    return re;
  }
  //---------------------------------------------
  // function removeLocalItems(forIds?: TableRowID[]): SqlResult[] {
  //   // Guard
  //   if (!forIds || _.isEmpty(forIds)) {
  //     return [];
  //   }

  //   // 自动生成 localList
  //   if (!_local_list.value) {
  //     if (!remoteList.value) {
  //       _local_list.value = [];
  //     } else {
  //       let json = JSON.stringify(remoteList.value);
  //       _local_list.value = JSON.parse(json) as SqlResult[];
  //     }
  //   }

  //   // Remove Local list
  //   let ids = Util.arrayToMap(forIds);
  //   let list = [] as SqlResult[];
  //   let removes = [] as SqlResult[];
  //   if (_local_list.value) {
  //     for (let i = 0; i < _local_list.value.length; i++) {
  //       let item = _local_list.value[i];
  //       let id = getRowId(item, i);
  //       // 需要删除的 ID
  //       if (ids.has(id)) {
  //         removes.push(item);
  //       }
  //       // 需要保留的 ID
  //       else {
  //         list.push(item);
  //       }
  //     }
  //   }
  //   _local_list.value = list;

  //   // 返回删除的对象列表
  //   return removes;
  // }
  function removeLocalItems(forIds?: TableRowID | TableRowID[]): SqlResult[] {
    // 防空：1
    if (!forIds) return [];
    let _for_ids = _concat([], forIds);

    // 防空：2
    if (_isEmpty(_for_ids)) {
      return [];
    }

    // Remove Local list
    let ids = Util.arrayToMap(_for_ids);
    return removeLocalItemsBy((item, index) => {
      let itId = getRowId(item, index);
      return ids.has(itId);
    });
  }
  //---------------------------------------------
  function removeLocalItemsBy(
    predicate: (item: SqlResult, index: number) => boolean
  ): SqlResult[] {
    // Guard
    if (!predicate) {
      return [];
    }

    // 自动生成 localList
    if (!_local_list.value) {
      if (!remoteList.value) {
        _local_list.value = [];
      } else {
        let json = JSON.stringify(remoteList.value);
        _local_list.value = JSON.parse(json) as SqlResult[];
      }
    }

    // Remove Local list
    let { list, removed } = Util.removeListBy(
      _local_list.value ?? [],
      predicate
    );

    // 更新列表
    _local_list.value = list;

    // 返回删除的对象列表
    return removed;
  }
  //---------------------------------------------
  function removeRemoteItems(forIds?: TableRowID | TableRowID[]): SqlResult[] {
    // 防空：1
    if (!forIds) return [];
    let _for_ids = _concat([], forIds);

    // 防空：2
    if (_isEmpty(_for_ids)) {
      return [];
    }

    // Remove Local list
    let ids = Util.arrayToMap(_for_ids);
    return removeRemoteItemsBy((item, index) => {
      let itId = getRowId(item, index);
      return ids.has(itId);
    });
  }
  //---------------------------------------------
  function removeRemoteItemsBy(
    predicate: (item: SqlResult, index: number) => boolean
  ): SqlResult[] {
    let { list, removed } = Util.removeListBy(
      remoteList.value ?? [],
      predicate
    );
    remoteList.value = list;
    return removed;
  }
  //---------------------------------------------
  function setItems(items: SqlResult[]) {
    _local_list.value = items;
  }
  //---------------------------------------------
  function clearItems() {
    _local_list.value = [];
  }
  //---------------------------------------------
  /**
   * 进行本地列表的变更处理，并生成相应的 SQL 执行信息。
   *
   * @param options - 变更选项配置。
   * @returns SQL 执行的配置信息，即 useSqlx.exec 的输入参数。
   *
   * @remarks
   * 该方法会根据本地列表和远程列表的差异，生成插入、更新和删除的 SQL 执行信息。
   * 1. 如果本地列表为空，则直接返回空的变更数组。
   * 2. 对远程列表进行索引编制。
   * 3. 准备插入和更新的列表。
   * 4. 循环本地列表，生成本地列表的 ID 索引，并根据差异生成更新或插入的记录。
   * 5. 如果配置了删除 SQL，则处理删除操作。
   * 6. 生成插入和更新的 SQL 执行信息，并返回变更数组。
   *
   * @example
   * ```typescript
   * const changes = makeChanges({
   *   insertSql: 'pet.insert',
   *   updateSql: 'pet.update',
   *   deleteSql: 'pet.delete',
   *   defaultMeta: (local, remote) => ({ createdAt: new Date() }),
   *   updateMeta: (local, remote) => ({ updatedAt: new Date() }),
   *   insertMeta: (local, remote) => ({ createdBy: 'user' }),
   *   insertSet: () => [{ key: 'value' }],
   *   noresult: false,
   *   insertPut: true,
   *   updatePut: true,
   * });
   * ```
   */
  function makeChanges(
    options: LocalListMakeChangeOptions
  ): SqlMakeChangeResult {
    // 准备返回值
    let changes = [] as SqlExecAction[];
    let errors = [] as SqlExecPreError[];

    // 如果没有做过任何修改 ...
    if (!_local_list.value) {
      return { changes, errors };
    }

    // 准备两个列表
    let insertList = [] as Vars[];
    let updateList = [] as Vars[];
    const _maker = useMakeMetaChange({
      ...options,
      getErrMessageForInsert: options.getErrMessageForInsert,
      getErrMessageForUpdate: options.getErrMessageForUpdate,
      patchMetaWhenUpdate,
      addMetaForInsert: (meta) => {
        insertList.push(meta);
      },
      addMetaForUpdate: (meta) => {
        updateList.push(meta);
      },
      addError: (err) => {
        errors.push(err);
      },
    });

    // 对远程列表编制索引
    let remoteMap = _remote_map.value;

    // 循环本地列表，顺便编制一个本地列表的ID 索引
    let localMap = new Map<TableRowID, SqlResult>();
    if (_local_list.value) {
      for (let i = 0; i < _local_list.value.length; i++) {
        let local = _local_list.value[i];
        let id = getRowId(local, i);
        localMap.set(id, local);
        let remote = remoteMap.get(id);
        //......................................
        // 已经存在，必然是要更新记录
        //......................................
        if (remote) {
          _maker.joinChangeForUpdate({ index: i, id, local, remote });
        }
        //......................................
        // 必然是新记录，需要插入
        //......................................
        else {
          _maker.joinChangeForInsert({ index: i, id, local });
        }
      }
    }
    // 可以支持删除，删除放在前面以便尽量避免更新时的主键冲突
    //  A,B,C
    // rm B + C update to B 是可以的
    // C update to B + rm B 会抛错，因为 B 已经存在
    if (options.deleteSql && remoteList.value) {
      for (let i = 0; i < remoteList.value.length; i++) {
        let remote = remoteList.value[i];
        let id = getRowId(remote, i);
        let local = localMap.get(id);
        if (!local) {
          changes.push({
            sql: options.deleteSql,
            vars: remote,
            explain: false,
            reset: true,
            noresult: false,
          });
        }
      }
    }

    // 对插入，生成配置
    if (!_isEmpty(insertList) && options.insertSql) {
      // 额外声明的服务生成变量
      let sets = [] as SqlExecSetVar[];
      join_exec_set_vars(sets, options.insertSet);

      // 改动的记录
      changes.push({
        sql: options.insertSql,
        vars: insertList,
        explain: true,
        reset: true,
        noresult: options.noresult,
        put: getSqlStr(options.insertPut, _first(insertList) || {}),
        sets,
      });
    }

    // 对更新，生成配置
    if (options.updateSql) {
      for (let vars of updateList) {
        changes.push({
          sql: options.updateSql,
          vars: vars,
          explain: true,
          reset: true,
          noresult: options.noresult,
          put: getSqlStr(options.updatePut, vars),
        });
      }
    }

    return { changes, errors };
  }
  //---------------------------------------------
  function makeDifferents(options: LocalListMakeDiffOptions = {}): DiffItem[] {
    const getId = (it: Vars) => getRowId(it, -1);
    return Util.buildDifferentListItems(_local_list.value, remoteList.value, {
      ...options,
      remoteMap: _remote_map.value,
      getId,
      patchMetaUpdate: patchMetaWhenUpdate,
    });
  }
  //---------------------------------------------
  // 输出特性
  //---------------------------------------------
  return {
    localList: _local_list,
    //.....................
    existsInRemote,
    getRowId,
    getRowIndex,
    getNextRowId,
    //.....................
    reset() {
      _local_list.value = undefined;
    },
    //.....................
    initLocalList,
    //.....................
    isChanged,
    hasLocalList,
    //.....................
    updateListField,
    appendToList,
    append,
    appendItems,
    prependToList,
    prepend,
    prependItems,
    setRemoteItem,
    updateItem,
    insertItemsBefore,
    insertItemsAfter,
    clearItemNilValue,
    batchUpdate,
    batchUpdateBy,
    findAndUpdate,
    removeLocalItems,
    removeLocalItemsBy,
    removeRemoteItems,
    removeRemoteItemsBy,
    setItems,
    clearItems,
    //.....................
    makeChanges,
    makeDifferents,
    //.....................
  };
}

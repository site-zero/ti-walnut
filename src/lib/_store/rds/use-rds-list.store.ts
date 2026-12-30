import {
  DataStoreActionStatus,
  DataStoreLoadStatus,
  GlobalStatusApi,
  JoinChange,
  joinSqlChanges,
  ListStoreConflicts,
  LocalListEditSetup,
  LocalListMakeChangeOptions,
  LocalListUpdateItemOptions,
  QueryFilter,
  QuerySorter,
  RefreshOptions,
  SqlExecAction,
  SqlExecPreError,
  SqlMakeChangeResult,
  SqlPagerInput,
  SqlQuery,
  SqlResult,
  updatePager,
  updatePagerTotal,
  useLocalListEdit,
  useSqlx,
  Walnut,
} from "@site0/ti-walnut";
import {
  AlertError,
  apply_conflict_list,
  buildConflictList,
  BuildConflictListOptions,
  buildDifferentListItems,
  ComboFilterValue,
  KeepInfo,
  Match,
  TableRowID,
  TableSelectEmitInfo,
  TiMatch,
  useKeep,
  Util,
  Vars,
} from "@site0/tijs";
import _assign from "lodash/assign";
import _concat from "lodash/concat";
import _defaults from "lodash/defaults";
import _find from "lodash/find";
import _get from "lodash/get";
import _isArray from "lodash/isArray";
import _isEmpty from "lodash/isEmpty";
import _isFunction from "lodash/isFunction";
import _isNil from "lodash/isNil";
import _isUndefined from "lodash/isUndefined";
import _map from "lodash/map";
import _mapKeys from "lodash/mapKeys";
import _merge from "lodash/merge";
import _trim from "lodash/trim";
import { computed, ref } from "vue";
import {
  alertErrorSafe,
  isErrorAlerted,
  isLegacyTransportResolved,
  markErrorMeta,
} from "../../../core/wn-run-command";

const debug = false;

/**
 * 如果服务器的 SQL 是联合查询，通常查询的字段条件会有前缀
 * 而这个前缀在客户端设置会很讨厌，这里封装一个逻辑，根据不同的字段
 * 为其增加对应的前缀。
 *
 * 你当然可以通过一个函数自己判断，但是为了便利性也可以通过下面的映射对象
 * 来配置映射规则:
 *
 * ```js
 * {
 *    queryprefix : {
 *       "M." : "^(id|name|age)$",
 *    }
 * }
 *
 *  {"前缀" : <AutoMatch 对象>}
 * ```
 */
export type RedQueryPrefixSetup = Record<string, any> | RdsQueryPrefixAppender;
export type RdsQueryPrefixAppender = (key: string) => string;
export type RdsFixedMatch =
  | QueryFilter
  | QueryFilter[]
  | (() => QueryFilter | QueryFilter[]);

export type RdsListStoreApi = ReturnType<typeof defineRdsListStore>;

export type RdsListStoreOptions = LocalListEditSetup & {
  daoName?: string;
  keepQuery?: KeepInfo;
  keepSelect?: KeepInfo;
  fixedMatch?: RdsFixedMatch;
  defaultFilter?: QueryFilter | (() => QueryFilter);
  /**
   * 如果指定了这个选项，将会生成一个 AutoMatch
   * 如果匹配了查询条件才可查询。
   * 如果不声明这个选项，则什么条件都会查询
   *
   * 它的上下文输入为整个 SqlQuery 对象
   */
  filterReady?: any;
  query: SqlQuery | (() => SqlQuery);
  /**
   * 对处理好的 Query 数据做进一步修改
   *
   * @param q 即将发送查询的数据
   */
  patchQuery?: (q: SqlQuery) => void;
  sqlQuery: string | ((q: Vars) => string);
  sqlCount?: string | ((q: Vars) => string);
  queryPrefix?: RedQueryPrefixSetup;
  countPrefix?: RedQueryPrefixSetup;
  makeChange?: LocalListMakeChangeOptions;
  refreshWhenSave?: boolean;
  patchRemote?: (remote: SqlResult, index: number) => SqlResult;
  /**
   * 当执行 createNewItem 时，会调用这个函数来生成上下文变量
   * 并交给 newItem 对象模板渲染
   *
   * 格式为 `{key: '<command>'}`
   */
  newItemVars?: Record<string, string>;
  newItem?: Vars;
  /**
   * 可选全局状态接口，如果指定，则在 Select 等时机会自动更新状态
   */
  globalStatus?: GlobalStatusApi;
  globalDefaultObj?: () => Vars | undefined | null;
};

function defineRdsListStore(options: RdsListStoreOptions) {
  //-----------------------------------------------------
  // 数据模型
  //-----------------------------------------------------
  // 准备数据访问模型
  let sqlx = useSqlx(options.daoName);

  //                 建立数据模型
  const _remote = ref<SqlResult[]>();

  const _action_status = ref<DataStoreActionStatus>();

  // 初始化查询和选区前，先准备本地持久化适配器。
  let _keep_query = computed(() => useKeep(options.keepQuery));

  let _keep_select = computed(() => useKeep(options.keepSelect));

  const _query = ref(__create_data_query());

  const _current_id = ref<string>();

  const _checked_ids = ref<string[]>([]);

  //                 组合其他特性
  const _local = useLocalListEdit(_remote, options);

  let selection = _keep_select.value.loadObj() ?? {};

  _current_id.value = selection.currentId;

  _checked_ids.value = selection.checkedIds || [];

  //-----------------------------------------------------
  // 计算属性
  //-----------------------------------------------------
  const query = computed(() => _query.value);

  const remoteList = computed(() => _remote.value);

  const _query_prefix_append = computed(() =>
    __make_prefix_appender(options.queryPrefix)
  );

  const _count_prefix_append = computed(() =>
    __make_prefix_appender(options.countPrefix ?? options.queryPrefix)
  );

  const changed = computed(() => _local.isChanged());

  const isEmpty = computed(() => _isEmpty(listData.value));

  const isRemoteEmpty = computed(() => _isEmpty(_remote.value));

  const isLocalEmpty = computed(() => _isEmpty(_local?.localList?.value));

  const ActionStatus = computed(() => _action_status.value);

  const ActionBarVars = computed(() => {
    return {
      loading: _action_status.value == "loading",
      saving: _action_status.value == "saving",
      deleting: _action_status.value == "deleting",
      changed: changed.value,
      empty: isEmpty.value,
      hasCurrent: hasCurrent.value,
      hasChecked: hasChecked.value,
      currentItem: CurrentItem.value,
    } as Vars;
  });

  const LoadStatus = computed((): DataStoreLoadStatus => {
    if (_isUndefined(_remote.value)) {
      return "unloaded";
    }
    if (_remote.value.length == _query.value.pager?.totalCount) {
      return "full";
    }
    return "partial";
  });

  const Pager = computed(() => _query.value.pager);

  const Filter = computed(() => _query.value.filter);

  const Sorter = computed(() => _query.value.sorter);

  const listData = computed(() => {
    return _local.localList.value || _remote.value || [];
  });

  const hasCurrent = computed(() => !_isNil(_current_id.value));

  const hasChecked = computed(
    () => _checked_ids.value && _checked_ids.value.length > 0
  );

  const CurrentItem = computed(() => getCurrentItem());

  //-----------------------------------------------------
  // 数据读取
  //-----------------------------------------------------
  function existsInRemote(id: string): boolean {
    return _local.existsInRemote(id);
  }

  /**
   * 获取远程数据
   */
  function getRemoteItemById(id?: string): SqlResult | undefined {
    if (_isNil(id)) {
      return undefined;
    }
    for (let it of _remote.value ?? []) {
      let itId = getItemId(it);
      if (itId == id) {
        return it;
      }
    }
  }

  function getRemoteItemByIndex(index: number): SqlResult | undefined {
    let list = _remote.value || [];
    if (index < 0 || index >= list.length) {
      return undefined;
    }
    return list[index];
  }

  /**
   * 获取数据的 ID
   */
  function getItemId(it: SqlResult, index: number = -1): string {
    return _local.getRowId(it, index) as string;
  }

  function getItemById(id?: string) {
    if (_isNil(id)) {
      return;
    }
    let index = _local.getRowIndex(id);
    if (index >= 0) {
      return listData.value[index];
    }
  }

  function getItemIndex(id: TableRowID | null | undefined) {
    if (_isNil(id)) {
      return -1;
    }
    return _local.getRowIndex(id);
  }

  function getItemByIndex(index: number) {
    if (index >= 0 && index < listData.value.length) {
      return listData.value[index];
    }
  }

  function getItemByMatch(match: any): SqlResult | undefined {
    let am = Match.parse(match, false);
    for (let i = 0; i < listData.value.length; i++) {
      let it = listData.value[i];
      if (am.test(it)) {
        return it;
      }
    }
  }

  function getItemBy(predicate: (it: SqlResult, index: number) => boolean) {
    return _find(listData.value, predicate);
  }

  function getCurrentItem(): SqlResult | undefined {
    return getItemById(_current_id.value);
  }

  function getCheckedItems(): SqlResult[] {
    return findItemsById(_checked_ids.value);
  }

  function findItemsById(ids: string[]): SqlResult[] {
    let indexs = ids.map((id) => _local.getRowIndex(id));
    let re: SqlResult[] = [];
    for (let i of indexs) {
      if (i >= 0) {
        let it = listData.value[i];
        re.push(it);
      }
    }
    return re;
  }

  function findItemsByMatch(match: any): SqlResult[] {
    let re: SqlResult[] = [];
    let am = Match.parse(match, false);
    for (let i = 0; i < listData.value.length; i++) {
      let it = listData.value[i];
      if (am.test(it)) {
        re.push(it);
      }
    }
    return re;
  }

  function findItemsBy(
    predicate: (it: SqlResult, index: number) => boolean
  ): SqlResult[] {
    let re: SqlResult[] = [];
    for (let i = 0; i < listData.value.length; i++) {
      let it = listData.value[i];
      if (predicate(it, i)) {
        re.push(it);
      }
    }
    return re;
  }

  function getNextId(): string | undefined {
    return _local.getNextRowId(_checked_ids.value) as string;
  }

  function getNextItemId(...ids: string[]): string | undefined {
    return _local.getNextRowId(ids) as string | undefined;
  }

  //-----------------------------------------------------
  // 对象选择
  //-----------------------------------------------------
  function updateGlobalStatus() {
    if (options.globalStatus) {
      let dftObj = options.globalDefaultObj?.();
      // 有选择
      if (hasChecked.value) {
        options.globalStatus.setData({
          selectedRows: _checked_ids.value.length,
          currentObj: CurrentItem.value,
        });
      }
      // 显示默认选项
      else if (dftObj) {
        options.globalStatus.setData({
          selectedRows: 0,
          currentObj: dftObj,
        });
      }
      // 清除选项
      else {
        options.globalStatus.setData({
          selectedRows: 0,
          currentObj: undefined,
        });
      }
    }
  }

  function removeChecked(): SqlResult[] {
    if (hasChecked.value) {
      // 首先查找一下可能是否需要高亮下一个的 ID
      let nextId = _local.getNextRowId(_checked_ids.value) as string;

      _action_status.value = "deleting";
      let re = _local.removeLocalItems(_checked_ids.value);
      _action_status.value = undefined;

      // 选择下一个对象
      if (nextId) {
        selectItem(nextId);
      }
      // 没有后续可选的 id
      else {
        _current_id.value = undefined;
        _checked_ids.value = [];
      }

      return re;
    }
    return [];
  }

  async function selectItem(id?: string | null) {
    if (_isNil(id)) {
      cancelSelection();
    } else {
      let currentId = id;
      let checkedIds = id ? [id] : [];
      await updateSelection(currentId, checkedIds);
    }
    __save_local_select();
  }

  async function updateSelection(
    currentId?: string | null,
    checkedIds?: string[]
  ) {
    if (_isEmpty(checkedIds) && !_isNil(currentId)) {
      checkedIds = [currentId];
    }
    _current_id.value = currentId ?? undefined;
    _checked_ids.value = checkedIds ?? [];

    // 更新全局状态
    updateGlobalStatus();
  }

  function cancelSelection() {
    _current_id.value = undefined;
    _checked_ids.value = [];
    __reset_local_select();
  }

  //-----------------------------------------------------
  // 事件响应
  //-----------------------------------------------------
  // 选择方法
  async function onSelect(payload: TableSelectEmitInfo) {
    let currentId = (payload.currentId as string) ?? undefined;
    let checkedIds = Util.anyToTruthyKeys(payload.checkedIds);
    await updateSelection(currentId, checkedIds);
    __save_local_select();
  }

  //-----------------------------------------------------
  // 数据校验
  //-----------------------------------------------------
  /**
   * 根据配置生成数据变更对象数组
   *
   * 如果未配置 `makeChange` 选项，则返回空数组。
   * 否则调用 `_local.makeChanges` 方法生成变更对象数组。
   *
   * @returns 返回数据变更对象数组，未配置变更选项时返回空数组
   */
  function makeChanges(): SqlMakeChangeResult {
    // 保护一下
    if (!options.makeChange) {
      return { changes: [] };
    }
    return _local.makeChanges(options.makeChange);
  }

  function joinChanges(changes: SqlExecAction[]): SqlExecPreError[] {
    let mcr = makeChanges();
    if (mcr.errors && mcr.errors.length > 0) {
      return mcr.errors;
    }
    if (mcr.changes && mcr.changes.length > 0) {
      changes.push(...mcr.changes);
    }
    return [];
  }

  function joinChangesAndErrors(
    changes: SqlExecAction[],
    errors: SqlExecPreError[]
  ) {
    let mcr = makeChanges();
    if (mcr.errors && mcr.errors.length > 0) {
      errors.push(...mcr.errors);
    }
    if (mcr.changes && mcr.changes.length > 0) {
      changes.push(...mcr.changes);
    }
  }

  /**
   * 生成数据差异对象数组
   *
   * 该函数调用 `_local.makeDifferents()` 方法获取差异数据，
   * 然后从每个差异对象中提取 `delta` 属性，最终返回这些 `delta` 组成的数组。
   *
   * @returns 返回包含数据差异对象的数组
   */
  function makeDifferents(): Vars[] {
    let re: Vars[] = [];
    let diffs = _local.makeDifferents();
    for (let diff of diffs) {
      re.push(diff.delta);
    }
    return re;
  }

  /**
   * 生成当前选中项的数据差异对象
   *
   * 该函数会获取当前选中项的本地版本和远程版本数据，
   * 然后对比这两个版本，生成差异对象。
   * 如果当前没有选中项，或者找不到对应的本地或远程数据，
   * 则返回 undefined。
   *
   * @returns 返回当前选中项的数据差异对象，如果没有差异或无选中项则返回 undefined
   */
  function makeCurrentDifferent(): Vars | undefined {
    let currentId = _current_id.value;
    if (_isNil(currentId)) {
      return undefined;
    }
    // 获取本地和远程两个版本
    let local = _local.localList.value?.find(
      (it, index) => getItemId(it, index) == currentId
    );
    if (!local) {
      return undefined;
    }
    let remote = _remote.value?.find(
      (it, index) => getItemId(it, index) == currentId
    );
    if (!remote) {
      return undefined;
    }

    let diff = Util.buildDifferentItem(local, remote, {
      getId: getItemId,
    });
    return diff?.delta;
  }

  // 冲突
  /**
   * 异步计算数据冲突项
   *
   * 该方法会从服务器拉取最新数据，然后与本地数据和当前远程数据进行比对，
   * 计算出存在冲突的数据项。
   *
   * @returns 冲突详情
   */
  async function makeConflict(
    options: BuildConflictListOptions
  ): Promise<ListStoreConflicts | undefined> {
    // 首先从服务器拉取数据，然后我们就有了三个数据版本
    let server = await loadRemoteList();
    let local = _local.localList.value;
    let remote = _remote.value;

    // 比对差异
    let myDiff = buildDifferentListItems(local, remote);
    let taDiff = buildDifferentListItems(server, remote);

    // 计算冲突
    let conflicts = buildConflictList(myDiff, taDiff, {
      getId: getItemId,
      ...options,
    });
    return {
      server,
      local,
      remote,
      localDiff: myDiff,
      remoteDiff: taDiff,
      conflicts,
    };
  }

  /**
   * 解决冲突，首先将 server 数据覆盖 remote
   * 然后除了冲突的字段， local 的字段全部用 server 字段替换
   */
  function applyConflicts(cf: ListStoreConflicts) {
    // 用来保持原来的数据顺序
    let id_list = _map(listData.value, (it) => getItemId(it) as TableRowID);

    // 处理数据冲突
    let { server, localDiff } = cf;
    _remote.value = server;
    apply_conflict_list(
      server,
      localDiff,
      (list) => {
        _local.localList.value = list;
      },
      id_list
    );
  }

  //-----------------------------------------------------
  // 本地状态
  //-----------------------------------------------------
  function __save_local_query() {
    _keep_query.value.save({
      filter: _query.value.filter,
      sorter: _query.value.sorter,
      pager: {
        pageSize: _query.value.pager?.pageSize,
      },
    });
  }

  function __reset_local_query() {
    _keep_query.value.remove();
    _query.value = __create_data_query();
  }

  function __save_local_select() {
    _keep_select.value.save({
      currentId: _current_id.value,
      checkedIds: _checked_ids.value,
    });
  }

  function __reset_local_select() {
    _keep_select.value.remove();
  }

  //-----------------------------------------------------
  // 查询排序
  //-----------------------------------------------------
  //              检查查询条件是否就绪
  function _is_filter_ready(q: SqlQuery): boolean {
    if (!q || _isEmpty(q)) return false;
    if (_isNil(options.filterReady)) return true;
    const am = Match.parse(options.filterReady);
    return am.test(q);
  }

  //              固定查询条件
  function __create_fixed_match(): QueryFilter | QueryFilter[] {
    if (_isFunction(options.fixedMatch)) {
      return options.fixedMatch();
    }
    if (options.fixedMatch) {
      return Util.jsonClone(options.fixedMatch);
    }
    return {};
  }

  function __create_default_filter(): QueryFilter {
    if (_isFunction(options.defaultFilter)) {
      return options.defaultFilter();
    }
    if (options.defaultFilter) {
      return Util.jsonClone(options.defaultFilter);
    }
    return {};
  }

  //              默认查询条件
  function __create_data_query(): SqlQuery {
    let re: SqlQuery = {
      filter: {},
      sorter: {},
      pager: { pageNumber: 1, pageSize: 50 },
    };
    if (_isFunction(options.query)) {
      let q = options.query();
      _assign(re, q);
    } else {
      _assign(re, options.query);
    }
    // 最后处理一下本地数据
    let local = _keep_query.value.loadObj();
    if (local?.filter) {
      re.filter = local?.filter;
    }
    if (!_isEmpty(local?.sorter)) {
      re.sorter = local?.sorter;
    }
    if (local?.pager) {
      _merge(re.pager, local.pager);
    }

    // 搞定
    return re;
  }

  //              编制自动前缀
  function __make_prefix_appender(
    prefix?: RedQueryPrefixSetup
  ): RdsQueryPrefixAppender {
    // 没有前缀
    if (!prefix) {
      return (key) => key;
    }
    // 完全自定义
    if (_isFunction(prefix)) {
      return prefix;
    }
    // 采用定制规则
    let append_rules: [string, TiMatch][] = [];
    for (let [key, val] of Object.entries(prefix)) {
      append_rules.push([key, Match.parse(val)]);
    }
    return (key) => {
      for (let rule of append_rules) {
        let [pfx, am] = rule;
        if (am.test(key)) {
          return pfx + key;
        }
      }
      return key;
    };
  }

  function apply_query_prefix(
    query: SqlQuery,
    appender: RdsQueryPrefixAppender
  ) {
    const use_appender = (_v: any, k: string) => {
      let not = false;
      if (k.startsWith("!")) {
        not = true;
        k = k.substring(1).trim();
      }
      let newKey = appender(k);
      if (not) {
        return "!" + newKey;
      }
      return newKey;
    };
    if (query.filter) {
      // 数组的话，逐个处理
      if (_isArray(query.filter)) {
        let new_flt = [];
        for (let flt of query.filter) {
          let flt2 = _mapKeys(flt, use_appender);
          new_flt.push(flt2);
        }
        query.filter = new_flt;
      }
      // 直接处理
      else {
        query.filter = _mapKeys(query.filter, use_appender);
      }
    }
    if (query.sorter) {
      query.sorter = _mapKeys(query.sorter, use_appender);
    }
  }

  function getFilterField(key: string, dft?: any) {
    return _get(_query.value.filter, key) ?? dft;
  }

  function setQuery(q: ComboFilterValue) {
    _assign(_query.value, q);
    __save_local_query();
  }

  function setFilter(filter: QueryFilter) {
    let flt = Util.filterRecordNilValue(filter);
    _query.value.filter = Util.jsonClone(flt);
    __save_local_query();
  }

  function setSorter(sorter: QuerySorter) {
    _query.value.sorter = Util.jsonClone(sorter);
    __save_local_query();
  }

  function setPager(page: Partial<SqlPagerInput>) {
    if (!_query.value.pager) {
      _query.value.pager = {
        pageNumber: 1,
        pageSize: 20,
      };
    }
    updatePager(_query.value.pager, page);
    __save_local_query();
  }

  async function applyPager(pg: Partial<SqlPagerInput>) {
    setPager(pg);
    await refresh();
  }

  async function applySorter(sorter: QuerySorter) {
    setSorter(sorter);
    await refresh();
  }

  async function applyFilter(flt: Vars) {
    setFilter(flt);
    await refresh();
  }

  function __gen_query(): SqlQuery {
    let q = Util.jsonClone(_query.value);
    q.filter = q.filter ?? {};
    q.filter = Util.filterRecordNilValueDeeply(q.filter, {
      ignoreKey: () => false,
    });

    // 融合两个条件
    let fixed = __create_fixed_match();
    let filter_is_array = _isArray(q.filter);
    let fixed_is_array = _isArray(fixed);

    // 都是数组，那么就联合 OR
    if (filter_is_array && fixed_is_array) {
      q.filter = _concat(q.filter, fixed);
    }
    // 只有 q.filter 是数组，那么就逐个加入 fixed
    else if (filter_is_array) {
      for (let flt of q.filter as Vars[]) {
        _assign(flt, fixed as Vars);
      }
    }
    // 只有 fixed 是数组，那么就逐个加入 q.filter 为默认值
    else if (fixed_is_array) {
      let filter = [];
      for (let fx of fixed as Vars[]) {
        filter.push(_defaults(fx, q.filter as Vars));
      }
      q.filter = filter;
    }
    // 否则直接合并
    else {
      _assign(q.filter, fixed as Vars);
    }

    //
    if (_isEmpty(q.filter)) {
      q.filter = __create_default_filter();
    }
    if (options.patchQuery) {
      options.patchQuery(q);
    }
    return q;
  }

  /**
   * 异步加载远程列表数据
   *
   * 该方法会将操作状态设置为加载中，准备查询条件并应用查询前缀，
   * 然后调用 SQL 执行查询操作。如果配置了数据修补函数，会对查询结果进行修补，
   * 最后返回查询到的远程列表数据。
   *
   * @returns {Promise<SqlResult[]>} 包含远程列表数据的 Promise
   */
  async function loadRemoteList(): Promise<SqlResult[]> {
    try {
      // 准备查询条件
      let q = __gen_query();
      apply_query_prefix(q, _query_prefix_append.value);
      // console.log("queryRemoteList", q);
      // 没有过滤条件，就不查询数据
      if (!_is_filter_ready(q)) {
        return [];
      }
      // 真正去查询
      _action_status.value = "loading";
      let list = await sqlx.query(options.sqlQuery, q);
      if (options.patchRemote) {
        let list2 = [] as SqlResult[];
        for (let i = 0; i < list.length; i++) {
          let li = list[i];
          let li2 = options.patchRemote(li, i);
          if (li2) {
            list2.push(li2);
          }
        }
        list = list2;
      }
      return list;
    } finally {
      _action_status.value = undefined;
    }
  }

  /**
   * 异步查询远程列表数据
   *
   * 该方法会将操作状态设置为加载中，准备查询条件并应用查询前缀，
   * 然后调用 SQL 执行查询操作。如果配置了数据修补函数，会对查询结果进行修补，
   * 最后将查询结果赋值给远程数据引用，并将操作状态重置。
   *
   * @returns {Promise<void>} 无返回值
   */
  async function queryRemoteList(): Promise<void> {
    try {
      _remote.value = await loadRemoteList();
      updateGlobalStatus();
    } catch (err) {
      console.error("Error happened when queryRemoteList:", err);
      throw err;
    }
  }

  async function countRemoteList() {
    // 防空
    if (!options.sqlCount) {
      return;
    }

    let q = __gen_query();
    if (!_is_filter_ready(q)) {
      return;
    }
    apply_query_prefix(q, _count_prefix_append.value);
    _action_status.value = "loading";
    try {
      let total = await countRemote(q.filter);
      if (_query.value.pager) {
        updatePagerTotal(_query.value.pager, total);
      }
    } finally {
      _action_status.value = undefined;
    }
  }

  async function countRemote(filter: Vars | Vars[]): Promise<number> {
    if (!options.sqlCount) {
      return 0;
    }
    // 没有过滤条件，就不查询数据
    if (!_is_filter_ready({ filter })) {
      return 0;
    }
    let total = await sqlx.count(options.sqlCount, filter);
    return total;
  }

  //-----------------------------------------------------
  // 数据改动
  //-----------------------------------------------------
  // 基础本地方法
  function dropChange() {
    _local.reset();
  }

  function clearRemoteList() {
    _remote.value = undefined;
    if (_query.value.pager) {
      updatePagerTotal(_query.value.pager, 0);
    }
  }

  function setRemoteList(list: SqlResult[]) {
    _remote.value = list;
  }

  function setLocalList(list: SqlResult[]) {
    _local.setItems(list);
  }

  function resetLocalAndRemote() {
    dropChange();
    clearRemoteList();
  }

  function prependItem(item: SqlResult) {
    // 如果存在就更新
    let id = getItemId(item);
    let index = getItemIndex(id);
    if (index >= 0) {
      updateItemBy(item, { index });
    }
    // 直接添加到开头
    else {
      _local.prependToList(item);
    }
  }

  function appendItem(item: SqlResult) {
    // 如果存在就更新
    let id = getItemId(item);
    let index = getItemIndex(id);
    if (index >= 0) {
      updateItemBy(item, { index });
    }
    // 直接添加到结尾
    else {
      _local.appendToList(item);
    }
  }

  function prependItems(items: SqlResult[] = []) {
    if (!items) {
      return;
    }
    for (let item of items.reverse()) {
      prependItem(item);
    }
  }

  function appendItems(items: SqlResult[] = []) {
    if (!items) {
      return;
    }
    for (let item of items) {
      appendItem(item);
    }
  }

  function insertItemsBefore(items: SqlResult[], atIndex: number) {
    _local.insertItemsBefore(items, atIndex);
  }

  function insertItemsAfter(items: SqlResult[], atIndex: number) {
    _local.insertItemsAfter(items, atIndex);
  }

  function insertItemsBeforeId(
    items: SqlResult[],
    itemId: TableRowID | undefined | null
  ) {
    let index = getItemIndex(itemId);
    _local.insertItemsBefore(items, index);
  }

  function insertItemsAfterId(
    items: SqlResult[],
    itemId: TableRowID | undefined | null
  ) {
    let index = getItemIndex(itemId);
    _local.insertItemsAfter(items, index);
  }

  function updateCurrent(meta: SqlResult): SqlResult | undefined {
    if (hasCurrent.value) {
      let uf = { id: _current_id.value };
      return _local.updateItem(meta, uf);
    }
  }

  /**
   * 更新项目列表
   *
   * 根据提供的元数据项获取其唯一 ID，并通过本地存储更新相应项目。
   *
   * @param meta - SQL 查询结果元数据数组
   * @returns 返回成功更新的项目数组，如果输入为空则返回空数组
   */
  function updateItem(meta: SqlResult) {
    if (_isEmpty(meta)) {
      return undefined;
    }
    let id = getItemId(meta);
    if (_isNil(id)) {
      return undefined;
    }
    return _local.updateItem(meta, { id });
  }

  /**
   * 更新项目列表
   *
   * 根据提供的元数据项获取其唯一 ID，并通过本地存储更新相应项目。
   *
   * @param meta - SQL 查询结果元数据数组
   * @returns 返回成功更新的项目数组，如果输入为空则返回空数组
   */
  function updateItems(meta: SqlResult[]) {
    if (_isEmpty(meta)) {
      return [];
    }
    let re: SqlResult[] = [];
    for (let m of meta) {
      let id = getItemId(m);
      let item = _local.updateItem(m, { id });
      if (item) {
        re.push(item);
      }
    }
    return re;
  }

  function setRemoteItemBy(meta: Vars, options: LocalListUpdateItemOptions) {
    _local.setRemoteItem(meta, options);
  }

  function updateItemBy(
    meta: Vars,
    options: LocalListUpdateItemOptions
  ): SqlResult | undefined {
    return _local.updateItem(meta, options);
  }

  function updateItemsById(
    meta: SqlResult,
    forIds?: string | string[]
  ): SqlResult[] {
    return _local.batchUpdate(meta, forIds);
  }

  function updateItemsBy(
    delta: SqlResult,
    predicate: (it: SqlResult) => boolean
  ) {
    return _local.batchUpdateBy(delta, predicate);
  }

  function updateChecked(meta: SqlResult): SqlResult[] {
    return _local.batchUpdate(meta, _checked_ids.value);
  }

  function setItems(items: SqlResult[]) {
    _local.setItems(items);
  }

  function clear() {
    _local.clearItems();
  }

  function removeItems(forIds?: string | string[]): SqlResult[] {
    if (!_isNil(forIds)) {
      let ids = _concat([], forIds);
      return _local.removeLocalItems(ids);
    }

    return [];
  }

  function removeItemsBy(
    filter: (item: SqlResult, index: number) => boolean
  ): SqlResult[] {
    return _local.removeLocalItemsBy(filter);
  }

  function removeRemoteItems(forIds?: string | string[]): SqlResult[] {
    return _local.removeRemoteItems(forIds as string[]);
  }

  function removeRemoteItemsBy(
    filter: (item: SqlResult, index: number) => boolean
  ): SqlResult[] {
    return _local.removeRemoteItemsBy(filter);
  }

  function setActionStatus(st?: DataStoreActionStatus | null) {
    _action_status.value = st || undefined;
  }

  function addLocalItem(meta: SqlResult) {
    _local.appendToList(meta);
  }

  //-----------------------------------------------------
  // 远程操作
  //-----------------------------------------------------
  //               远程方法
  async function createNewItem() {
    // 准备上下文
    let ctx = {} as Vars;
    if (options.newItemVars) {
      for (let [key, cmd] of Object.entries(options.newItemVars)) {
        ctx[key] = _trim(await Walnut.exec(cmd));
      }
    }

    // 得到新对象
    let newItem = Util.explainObj(ctx, options.newItem ?? {});

    // 记入本地
    _local.prependToList(newItem);
  }

  async function reload() {
    dropChange();
    //remoteList.value = undefined;
    await Promise.all([queryRemoteList(), countRemoteList()]);
  }

  /**
   * 刷新函数，根据提供的选项执行刷新操作。
   */
  async function refresh(options: RefreshOptions = {}) {
    if (options.reset) {
      dropChange();
    }
    await Promise.all([queryRemoteList(), countRemoteList()]);
  }

  //               远程更新方法
  async function saveChange(setup: Vars = {}) {
    const { transLevel = 1, strict = false } = setup;
    // 获取改动信息
    let mcre = makeChanges();
    if (debug) console.log("saveChange", mcre);

    // 有错误的话，不要执行：内部 quiet 合并，由本层安全弹一次窗并按 strict/legacy 决定 Promise
    let changes: SqlExecAction[] = [];
    if (JoinChange.WithError == joinSqlChanges(changes, mcre, { quiet: true })) {
      const errMsgs = _map(mcre.errors ?? [], (err: any) => err.errMsg);
      await alertErrorSafe("Fail to joinChanges", null, errMsgs);
      if (strict) {
        const reason = new Error("Save failed: change validation failed") as any;
        reason.name = "RdsSaveChangeError";
        reason.kind = "validation";
        reason.cause = mcre.errors;
        markErrorMeta(reason, { alerted: true });
        throw reason;
      }
      return;
    }

    // 根据改动列表，执行对应的 SQL
    // 保护一下
    if (changes.length == 0) {
      return;
    }
    //console.log('changes', changes);
    // 执行更新：组内统一走 strict 以识别非 2xx JSON/401/abort，再按 legacyTransportResolved 还原组默认 Promise
    _action_status.value = "saving";
    try {
      await sqlx.exec(changes, {
        transLevel,
        strict: true,
      });
      // 更新远程结果
      if (options.refreshWhenSave) {
        await queryRemoteList();
        //强制取消本地改动
        _local.reset();
      }
      return;
    } catch (e: any) {
      const legacyResolved = isLegacyTransportResolved(e);
      const aborted = !!e?.isAbort || e?.name === "AbortError";

      // 401 与 abort 不弹错误窗（同 HEAD）；其余非已弹窗错误安全补一次组级 "Save Failed"
      if (!aborted && !(legacyResolved && e?.status === 401)) {
        if (!(legacyResolved && isErrorAlerted(e))) {
          await alertErrorSafe("Save Failed", null, e);
          markErrorMeta(e, { alerted: true });
        }
      }

      // strict 全部抛出；默认仅 HEAD 传输层本会 resolved 的失败返回 resolved，其余保持 reject 原错误引用
      if (strict || !legacyResolved) {
        throw e;
      }
      return;
    } finally {
      // 清理状态
      _action_status.value = undefined;
    }
  }

  //-----------------------------------------------------
  // 返回接口
  //-----------------------------------------------------
  return {
    // 数据模型
    _local,
    _remote,
    currentId: _current_id,
    checkedIds: _checked_ids,

    // 计算属性
    _keep_query,
    _keep_select,
    query,
    remoteList,
    ActionStatus,
    ActionBarVars,
    LoadStatus,
    listData,
    hasCurrent,
    hasChecked,
    changed,
    isEmpty,
    isRemoteEmpty,
    isLocalEmpty,
    CurrentItem,
    Pager,
    Filter,
    Sorter,

    // 数据读取
    existsInRemote,
    getRemoteItemById,
    getRemoteItemByIndex,
    getItemId,
    getItemIndex,
    getItemById,
    getItemByIndex,
    getItemByMatch,
    getItemBy,
    getCurrentItem,
    getCheckedItems,
    findItemsById,
    findItemsByMatch,
    findItemsBy,
    getNextId,
    getNextItemId,

    // 对象选择
    updateSelection,
    cancelSelection,
    selectItem,
    removeChecked,

    // 事件响应
    onSelect,

    // 数据校验
    makeChanges,
    joinChanges,
    joinChangesAndErrors,
    makeDifferents,
    makeCurrentDifferent,
    makeConflict,
    applyConflicts,

    // 本地状态
    saveLocalQuery: __save_local_query,
    resetLocalQuery: __reset_local_query,
    saveLocalSelect: __save_local_select,
    resetLocalSelect: __reset_local_select,

    // 查询排序
    getFilterField,
    setQuery,
    setFilter,
    setSorter,
    setPager,
    applyPager,
    applyFilter,
    applySorter,
    queryRemoteList,
    countRemoteList,
    countRemote,

    // 数据改动
    resetLocalAndRemote,
    dropChange,
    clearRemoteList,
    setRemoteList,
    setLocalList,
    setActionStatus,
    addLocalItem,
    appendItem,
    prependItem,
    appendItems,
    prependItems,
    setRemoteItemBy,
    insertItemsBefore,
    insertItemsAfter,
    insertItemsBeforeId,
    insertItemsAfterId,
    updateCurrent,
    updateItem,
    updateItems,
    updateItemBy,
    updateItemsById,
    updateItemsBy,
    updateChecked,
    removeItems,
    removeItemsBy,
    removeRemoteItems,
    removeRemoteItemsBy,
    setItems,
    clear,

    // 远程操作
    createNewItem,
    saveChange,
    reload,
    refresh,
  };
}

/**
 * 维持全局单例
 */
//const _stores = new Map<string, DataListStoreFeature>();

export function useRdsListStore(options: RdsListStoreOptions): RdsListStoreApi {
  return defineRdsListStore(options);
}

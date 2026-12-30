import {
  IDSelection,
  KeepFeature,
  Pager,
  TableSelectEmitInfo,
  Util,
} from "@site0/tijs";
import _assign from "lodash/assign";
import _filter from "lodash/filter";
import _find from "lodash/find";
import _isString from "lodash/isString";
import _last from "lodash/last";
import { computed, ComputedRef, ref } from "vue";
import { GalleryMode, useWnObj } from "../../..";
import { WnObj } from "@site0/ti-walnut";
import { WnUploadFileOptions } from "../../../../core";
import {
  WnObjBrowserEmitter,
  WnObjBrowserLoadMode,
  WnObjBrowserProps,
} from "./wn-obj-browser-types";

type WnObjBrowserLocalConfig = {
  galleryMode: GalleryMode;
  showDetail: boolean;
};

export type WnObjBrowserApi = ReturnType<typeof useWnObjBrowserApi>;

export function useWnObjBrowserApi(
  props: WnObjBrowserProps,
  _emit: WnObjBrowserEmitter,
  _keep: ComputedRef<KeepFeature>
) {
  //-----------------------------------------------------
  // 数据模型
  //-----------------------------------------------------
  const _loading = ref(false);
  const _obj_list = ref<WnObj[]>([]);
  const _obj_pager = ref<Pager>({});
  const _obj_path = ref<WnObj[]>([]);
  const _current_dir_id = ref<string>();
  const _sel_obj = ref<IDSelection<string>>({});
  const _gallery_mode = ref<GalleryMode>("wall");
  const _show_detail = ref(false);
  //-----------------------------------------------------
  // 计算属性
  //-----------------------------------------------------
  const LoadMode = computed((): WnObjBrowserLoadMode => {
    if ("worker" == props.loadMode || "puppet" == props.loadMode) {
      return props.loadMode;
    }
    if (_isString(props.homePath)) {
      return "worker";
    }
    return "puppet";
  });
  //-----------------------------------------------------
  const MenuVars = computed(() => {
    return {
      loading: _loading.value,
      showDetail: _show_detail.value,
      galleryMode: _gallery_mode.value,
    };
  });
  //-----------------------------------------------------
  const ObjList = computed(() => _obj_list.value);
  const ObjPath = computed(() => _obj_path.value);
  const Pager = computed(() => _obj_pager.value);
  const loading = computed(() => _loading.value);
  const CurrentDirId = computed(() => _current_dir_id.value);
  const ViewGalleryMode = computed(() => _gallery_mode.value);
  const ShowDetail = computed(() => _show_detail.value);
  //-----------------------------------------------------
  const CurrentObj = computed(() => {
    return _find(ObjList.value, { id: _sel_obj.value.currentId });
  });
  //-----------------------------------------------------
  const CheckedObjs = computed(() => {
    let ids = Util.arrayToMap(_sel_obj.value.checkedIds);
    return _filter(ObjList.value, (obj) => ids.get(obj.id));
  });
  //-----------------------------------------------------
  const UploadConfig = computed((): WnUploadFileOptions | undefined => {
    if (!props.homePath) {
      return;
    }
    return {
      target: props.homePath,
      mode: "a",
    };
  });
  //-----------------------------------------------------
  // 保存/恢复 GalleryMode 本地状态
  //-----------------------------------------------------
  function restoreLocalSetting() {
    let conf: WnObjBrowserLocalConfig = {
      galleryMode: "wall",
      showDetail: false,
    };
    _assign(conf, _keep.value.loadObj() || {});

    _gallery_mode.value = conf.galleryMode || "wall";
    _show_detail.value = conf.showDetail ?? false;
  }
  function saveLocalSetting() {
    _keep.value.save({
      galleryMode: _gallery_mode.value,
      showDetail: _show_detail.value,
    });
  }
  //-----------------------------------------------------
  // 状态修改函数
  //-----------------------------------------------------
  function onSelect(payload: TableSelectEmitInfo) {
    _sel_obj.value = {
      currentId: payload.currentId as string,
      checkedIds: payload.checkedIds as string[],
    };
  }
  //-----------------------------------------------------
  function setGalleryMode(mode: GalleryMode) {
    _gallery_mode.value = mode;
    saveLocalSetting();
  }
  //-----------------------------------------------------
  function setShowDetail(show: boolean) {
    console.log("setShowDetail", show);
    _show_detail.value = show;
    saveLocalSetting();
  }
  //-----------------------------------------------------
  // 远程加载函数
  //-----------------------------------------------------
  async function _load_obj_list(objApi: ReturnType<typeof useWnObj>) {
    const [list, pager] = await objApi.queryChildren(
      {
        filter: {},
        sorter: { nm: 1 },
        pager: { pageNumber: 1, pageSize: 100 },
      },
      {
        mine: true,
        hidden: true,
        loadPath: false,
      }
    );
    _obj_list.value = list;
    _obj_pager.value = pager;
  }
  //-----------------------------------------------------
  async function _load_obj_path(objApi: ReturnType<typeof useWnObj>) {
    _obj_path.value = await objApi.getAncestors({
      includeSelft: true,
      until: "~",
    });
  }
  //-----------------------------------------------------
  async function reload() {
    // 外部指定了数据
    if (LoadMode.value == "puppet") {
      _obj_list.value = props.objList ?? [];
      _obj_path.value = props.objPath ?? [];
      _current_dir_id.value = props.currentDirId;
    }
    // 自行加载数据
    else {
      _loading.value = true;
      // 每次重载按当前 homePath 创建同一实例，供子对象与祖先查询共用
      const objApi = useWnObj(props.homePath || "~");
      await Promise.all([_load_obj_list(objApi), _load_obj_path(objApi)]);
      let obj = _last(_obj_path.value);
      if (obj) {
        _current_dir_id.value = obj.id;
      } else {
        _current_dir_id.value = undefined;
      }
      _loading.value = false;
    }
  }
  //-----------------------------------------------------
  // 返回接口
  //-----------------------------------------------------
  return {
    _obj_list,
    _obj_path,
    _current_dir_id,
    // 计算属性
    LoadMode,
    MenuVars,
    ObjList,
    ObjPath,
    Pager,
    loading,
    CurrentDirId,
    CurrentObj,
    CheckedObjs,
    CurrentObjId: computed(() => _sel_obj.value.currentId),
    CheckedObjIds: computed(() => _sel_obj.value.checkedIds),
    ViewGalleryMode,
    ShowDetail,
    UploadConfig,
    // 保存/恢复 GalleryMode 本地状态，
    restoreLocalSetting,
    saveLocalSetting,
    // 状态修改函数
    onSelect,
    setGalleryMode,
    setShowDetail,
    // 远程加载函数
    reload,
  };
}

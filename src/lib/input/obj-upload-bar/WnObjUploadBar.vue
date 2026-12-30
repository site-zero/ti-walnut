<script lang="ts" setup>
  import { WnObj } from "@site0/ti-walnut";
  import { Alert, ImageProps, TiUploadBar, UploadBarProps } from "@site0/tijs";
  import _assign from "lodash/assign";
  import _omit from "lodash/omit";
  import { computed, ref, watch } from "vue";
  import { useWnObjUploader, WnObjUploaderEmitter } from "../../_features";
  import { WnObjUploadBarProps } from "./wn-obj-upload-bar-types";
  //-----------------------------------------------------
  const emit = defineEmits<WnObjUploaderEmitter>();
  //-----------------------------------------------------
  const props = withDefaults(defineProps<WnObjUploadBarProps>(), {
    valueType: "idPath",
    uploadButton: true,
    clearButton: false,
  });
  //-----------------------------------------------------
  const _obj = ref<WnObj>();
  const _base64_data = ref<string>();
  const Uploader = computed(() =>
    useWnObjUploader(props, emit, _obj, _base64_data)
  );
  //-----------------------------------------------------
  const BarConfig = computed(() => {
    let re: UploadBarProps = {
      ..._omit(props, ["value", "valueType", "onChooseFile"]),
    };
    // 如果出错，显示一个错误类型
    if (Uploader.value.isInvalid.value) {
      re.type = "danger";
      re.tip = Uploader.value.FailMessage.value;
    }
    // 这里拼装上对象显示
    re.preview = _assign(
      {
        objectFit: "cover",
      } as ImageProps,
      props.preview,
      Uploader.value.Preview.value
    );

    // 文字显示
    re.text = Uploader.value.Text.value;

    // 上传限制
    re.multi = false;
    re.accept = props.upload.accept;

    // 没有值就不显示删除按钮
    if (!Uploader.value.hasValue.value) {
      re.clearButton = false;
      re.prefixForClean = "no";
      re.nilValue = true;
    }

    // 再拼装上上传进度
    if (Uploader.value.isUploading.value && Uploader.value.Progress.value > 0) {
      re.progress = _assign({}, props.progress);
      re.progress.value = Uploader.value.Progress.value;
    }
    return re;
  });
  //-----------------------------------------------------
  function onUploadFile(file: File) {
    if (_obj.value && !props.canReplace) {
      Alert("i18n:wn-obj-upload-bar-can-not-replace", { type: "warn" });
      return;
    }
    Uploader.value.doUpload(file);
  }
  //-----------------------------------------------------
  watch(
    () => props.value,
    (val) => {
      Uploader.value.loadObj(val);
    },
    {
      immediate: true,
    }
  );
  //-----------------------------------------------------
</script>
<template>
  <TiUploadBar
    v-bind="BarConfig"
    @upload="onUploadFile"
    @clear="Uploader.doRemoveFile()"
    @choose-file="Uploader.doChooseFile()" />
</template>

<script lang="ts" setup>
  import { TiWall, WallProps } from "@site0/tijs";
  import _assign from "lodash/assign";
  import _omit from "lodash/omit";
  import { computed } from "vue";
  import { useObjWallApi } from "./use-obj-wall-api";
  import { WnObjWallEmitter, WnObjWallProps } from "./wn-obj-wall-types";
  //-----------------------------------------------------
  const emit = defineEmits<WnObjWallEmitter>();
  const props = withDefaults(defineProps<WnObjWallProps>(), {
    canSelect: true,
    showChecker: true,
    multi: true,
    layoutHint: "<120>",
    thumbFontSize: "m",
  });
  //-----------------------------------------------------
  const api = useObjWallApi(props, emit);
  //-----------------------------------------------------
  const WallConfig = computed((): Partial<WallProps> => {
    return _assign({}, _omit(props, "data"), {
      wallItem: api.getWallItem,
    });
  });
  //-----------------------------------------------------
</script>
<template>
  <TiWall
    v-bind="WallConfig"
    :data="props.data"
    @select="api.onSelect"
    @open="api.onOpen" />
</template>

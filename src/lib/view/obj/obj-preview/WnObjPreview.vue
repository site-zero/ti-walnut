<script lang="ts" setup>
  import { CssUtils, Dom, I18n, Icons, TiIcon, TiRoadblock } from "@site0/tijs";
  import "highlight.js/styles/default.css";
  import _isEmpty from "lodash/isEmpty";
  import {
    computed,
    nextTick,
    onBeforeUnmount,
    ref,
    useTemplateRef,
    watch,
  } from "vue";
  import { renderMarkdown } from "./use-markdown";
  import {
    getObjCodeType,
    getObjPreviewInfo,
    loadTextPreviewContent,
  } from "./use-obj-preview";
  import { WnObjPreviewProps } from "./wn-obj-preview-types";
  //-----------------------------------------------------
  const props = withDefaults(defineProps<WnObjPreviewProps>(), {
    showTopMenu: true,
    emptyRoadblock: () => ({
      icon: "fas-arrow-left",
      text: "i18n:nil-detail",
    }),
  });
  //-----------------------------------------------------
  const _text = ref("");
  const _info = computed(() => getObjPreviewInfo(props));
  //-----------------------------------------------------
  const ObjMeta = computed(() => props.value ?? {});
  //-----------------------------------------------------
  const ObjIcon = computed(() =>
    Icons.toIconObj(ObjMeta.value, "@file")
  );
  //-----------------------------------------------------
  const ObjText = computed(() => {
    let { title, nm, id } = ObjMeta.value;
    if (title) {
      return I18n.text(title);
    }
    return nm ?? id;
  });
  //-----------------------------------------------------
  const ObjContentAsMarkdown = computed(() =>
    renderMarkdown(_info.value, _text.value)
  );
  //-----------------------------------------------------
  const ObjCodeType = computed(() => getObjCodeType(ObjMeta.value));
  //-----------------------------------------------------
  const MainClass = computed(() => {
    return CssUtils.mergeClassName(`is-${_info.value.type}`, {
      "has-text": !_isEmpty(_text.value),
    });
  });
  //-----------------------------------------------------
  const $main = useTemplateRef("main");
  // highlight.js 全量语言包体积很大，按需异步加载并共享同一个 Promise（不裁剪任何语言）
  let _hljsLoader: Promise<any> | null = null;
  function loadHljs() {
    if (!_hljsLoader) {
      _hljsLoader = import("highlight.js").then((m) => (m as any).default || m);
    }
    return _hljsLoader;
  }
  let _highlightSeq = 0;
  let _unmounted = false;
  onBeforeUnmount(() => {
    _unmounted = true;
    _highlightSeq++;
  });
  async function highlightCode() {
    if (!$main.value || _unmounted) {
      return;
    }
    const seq = ++_highlightSeq;
    const $target = $main.value;
    const hljs = await loadHljs();
    // 等待期间组件已卸载、内容已再次刷新或 DOM 已替换时不再写入旧节点
    if (_unmounted || seq !== _highlightSeq || $main.value !== $target) {
      return;
    }
    let $code = Dom.find(":scope > pre > code", $main.value);
    if ($code) {
      hljs.highlightElement($code);
    }
  }
  //-----------------------------------------------------
  watch(
    () => _info.value,
    async (info) => {
      await loadTextPreviewContent(info, _text);
      nextTick(() => {
        void highlightCode();
      });
    },
    { immediate: true }
  );
  //-----------------------------------------------------
</script>
<template>
  <div class="wn-obj-preview fit-parent">
    <div class="top-menu" v-if="props.showTopMenu && _info.showTopMenu">
      <a
        :href="_info.downloadLink"
        target="_blank"
        download
        data-tip="i18n:download">
        <i class="zmdi zmdi-cloud-download"></i>
      </a>
    </div>
    <main :class="MainClass" ref="main">
      <!-- folder: 就显示一个文件夹的图标-->
      <template v-if="'folder' == _info.type">
        <TiRoadblock :text="ObjText" :icon="ObjIcon" />
      </template>
      <!-- text: 显示一个 <pre> 包裹文本-->
      <template v-else-if="'text' == _info.type || 'json' == _info.type">
        <pre><code :class="ObjCodeType">{{ _text }}</code></pre>
      </template>
      <!-- markdown: 执行渲染结果-->
      <template v-else-if="'markdown' == _info.type">
        <article class="as-markdown" v-html="ObjContentAsMarkdown"></article>
      </template>
      <!-- html: 用 iframe 引入 html-->
      <template v-else-if="'html' == _info.type">
        <iframe :src="_info.src"></iframe>
      </template>
      <!-- pdf: 用 iframe 引入 html-->
      <template v-else-if="'pdf' == _info.type">
        <iframe :src="_info.src"></iframe>
      </template>
      <!-- image: 采用 <img> 加载内容-->
      <template v-else-if="'image' == _info.type">
        <img :src="_info.src" />
      </template>
      <!-- audio: 采用 <audio> 加载内容-->
      <template v-else-if="'audio' == _info.type">
        <audio :src="_info.src" controls></audio>
      </template>
      <!-- video: 采用 <video> 加载内容-->
      <template v-else-if="'video' == _info.type">
        <video :src="_info.src" controls></video>
      </template>
      <!-- binary: 显示摘要以及下载链接-->
      <template v-else-if="'binary' == _info.type">
        <header>
          <TiIcon
            :value="ObjIcon"
            :font-size="64"
            width="unset"
            height="unset" />
          <h1>{{ ObjText }}</h1>
        </header>
        <main>
          <table>
            <tbody>
              <tr>
                <th>{{ I18n.get("wn-obj-nm") }}</th>
                <td>{{ ObjMeta.nm }}</td>
              </tr>
              <tr>
                <th>{{ I18n.get("wn-obj-title") }}</th>
                <td>{{ ObjMeta.title }}</td>
              </tr>
              <tr>
                <th>{{ I18n.get("wn-obj-tp") }}</th>
                <td>{{ ObjMeta.tp }}</td>
              </tr>
              <tr>
                <th>{{ I18n.get("wn-obj-mime") }}</th>
                <td>{{ ObjMeta.mime }}</td>
              </tr>
              <tr>
                <th>{{ I18n.get("wn-obj-len") }}</th>
                <td>{{ ObjMeta.len }}</td>
              </tr>
              <tr>
                <th>{{ I18n.get("wn-obj-sha1") }}</th>
                <td>{{ ObjMeta.sha1 }}</td>
              </tr>
            </tbody>
          </table>
        </main>
        <footer>
          <a :href="_info.downloadLink" target="_blank" download>
            <i class="zmdi zmdi-cloud-download"></i>
            <span>{{ I18n.text("i18n:download-to-local") }}</span></a
          >
        </footer>
      </template>
      <!-- none: 默认就是空-->
      <TiRoadblock v-else v-bind="props.emptyRoadblock" />
    </main>
  </div>
</template>
<style lang="scss">
  @use "./wn-obj-preview.scss";
  @use "./use-markdown-article.scss";
</style>

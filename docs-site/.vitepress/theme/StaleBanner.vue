<!-- SPDX-License-Identifier: EPL-2.0 -->
<script setup lang="ts">
/** Above a translated page whose English page has changed since: says so, and links to it. */
import { computed } from 'vue';
import { useData, withBase } from 'vitepress';
import { STALE_PAGES } from './stale-pages.ts';
import { useTexts } from './use-texts.ts';

const { page } = useData();
const t = useTexts();
const englishUrl = computed(() => STALE_PAGES[page.value.relativePath]);
</script>

<template>
  <div v-if="englishUrl" class="stale-banner" role="note">
    {{ t.staleNotice }}
    <a :href="withBase(englishUrl)">{{ t.staleLink }}</a>
  </div>
</template>

<style scoped>
.stale-banner {
  margin: 0 0 20px;
  padding: 10px 14px;
  border: 1px solid var(--vp-c-warning-1);
  border-radius: 8px;
  background: var(--vp-c-warning-soft);
  font-size: 14px;
}
</style>

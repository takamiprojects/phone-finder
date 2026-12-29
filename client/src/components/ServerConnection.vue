<template>
  <button
    class="client-server-status"
    type="button"
    :data-status="serverStore.status"
    :aria-label="t(`server.${serverStore.status}`)"
    :title="t(`server.${serverStore.status}`)"
    @click="serverStore.check"
  >
    <span class="client-server-status-dot" aria-hidden="true"></span>
    <span class="client-server-status-label">{{ t(`server.${serverStore.status}`) }}</span>
  </button>
</template>

<script setup>
import { useI18n } from 'vue-i18n';
import { useServerStore } from '../stores/server.store';

const serverStore = useServerStore();
const { t } = useI18n();
</script>

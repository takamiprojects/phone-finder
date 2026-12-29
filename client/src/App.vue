<template>
  <MobileExperience v-if="isMobile" />
  <DesktopExperience v-else />
  <p v-if="legacyError" class="client-load-error card p-4" role="alert">{{ legacyError }}</p>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { observeLegacyTranslations } from './utils/legacyTranslation';
import { useLocaleStore } from './stores/locale.store';
import { useServerStore } from './stores/server.store';
import DesktopExperience from './views/DesktopExperience.vue';
import MobileExperience from './views/MobileExperience.vue';

const isMobile = (() => {
  const mobilePath = /^\/mobile(?:\.html)?\/?$/.test(window.location.pathname);
  const requestedView = new URLSearchParams(window.location.search).get('view');
  const smallScreen = window.matchMedia('(max-width: 767px)').matches;
  const phoneDevice = /iPhone|iPod|Android.*Mobile|Mobile.*Android|IEMobile|Windows Phone/i.test(navigator.userAgent || '');
  try {
    const savedView = window.sessionStorage.getItem('pf_view');
    if (mobilePath) return true;
    if (requestedView === 'desktop' || savedView === 'desktop') return false;
    return savedView === 'mobile' || smallScreen || phoneDevice;
  } catch {
    return mobilePath || (requestedView !== 'desktop' && (smallScreen || phoneDevice));
  }
})();
const legacyError = ref('');
const localeStore = useLocaleStore();
const serverStore = useServerStore();
const { t } = useI18n();
let translationObserver;

onMounted(() => {
  document.body.classList.toggle('mobile-version', isMobile);
  localeStore.applyLocale();
  translationObserver = observeLegacyTranslations(
    document.getElementById('app'),
    () => localeStore.locale
  );
  serverStore.check();

  const script = document.createElement('script');
  script.src = '/app.js';
  script.onload = () => script.remove();
  script.onerror = () => {
    legacyError.value = t('app.loadError');
    console.error('Failed to load the existing client behavior module at /app.js');
  };
  document.body.appendChild(script);
});

onBeforeUnmount(() => translationObserver?.disconnect());
</script>

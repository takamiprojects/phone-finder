<template>
  <button
    class="btn btn-ghost btn-sm language-toggle"
    type="button"
    :aria-label="t(localeStore.locale === 'ar' ? 'language.switchToEnglish' : 'language.switchToArabic')"
    @click="localeStore.toggleLocale"
  >
    {{ t(localeStore.locale === 'ar' ? 'language.switchToEnglish' : 'language.switchToArabic') }}
  </button>
</template>

<script setup>
import { useI18n } from 'vue-i18n';
import { useLocaleStore } from '../stores/locale.store';

const localeStore = useLocaleStore();
const { t } = useI18n();
</script>

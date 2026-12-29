import { createApp } from 'vue';
import { createPinia } from 'pinia';
import axios from 'axios';
import App from './App.vue';
import { i18n } from './locales';
import { useLocaleStore } from './stores/locale.store';

if (typeof window.API_URL !== 'string') {
  window.API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
}
window.CURRENCIES = window.CURRENCIES || {};
window.axios = axios;

const pinia = createPinia();
const app = createApp(App);
app.use(pinia);
app.use(i18n);
useLocaleStore(pinia).applyLocale();
app.mount('#app');

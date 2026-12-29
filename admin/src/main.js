import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { useAdminShellStore } from './stores/admin-shell.store';

const pinia = createPinia();
const app = createApp(App);

app.use(pinia);
app.mount('#vue-admin-root');

useAdminShellStore(pinia).initialize();

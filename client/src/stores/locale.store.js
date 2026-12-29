import { defineStore } from 'pinia';
import { i18n } from '../locales';
import { translateLegacyPage } from '../utils/legacyTranslation';

let localeTransitionTimer;

function readSavedLocale() {
  try {
    return window.localStorage.getItem('pf_locale') === 'en' ? 'en' : 'ar';
  } catch (error) {
    console.warn('Could not read the saved language preference:', error);
    return 'ar';
  }
}

export const useLocaleStore = defineStore('locale', {
  state: () => ({ locale: readSavedLocale() }),
  actions: {
    applyLocale() {
      i18n.global.locale.value = this.locale;
      document.documentElement.lang = this.locale;
      document.documentElement.dir = this.locale === 'ar' ? 'rtl' : 'ltr';
      if (!/^\/phone\/[a-f0-9]{24}$/i.test(window.location.pathname)) {
        document.title = this.locale === 'en'
          ? 'Phone Finder · Find the right phone for your budget'
          : 'هاتفك على مقاسك · اختر الهاتف الأنسب لميزانيتك';
      }
      translateLegacyPage(document.getElementById('app'), this.locale);
    },
    setLocale(locale) {
      if (locale !== 'ar' && locale !== 'en') {
        throw new TypeError(`Unsupported locale: ${locale}`);
      }

      const changed = locale !== this.locale;
      if (changed) {
        const documentRoot = document.documentElement;
        window.clearTimeout(localeTransitionTimer);
        documentRoot.classList.remove('locale-transition');
        void documentRoot.offsetWidth;
        documentRoot.classList.add('locale-transition');
      }

      this.locale = locale;
      try {
        window.localStorage.setItem('pf_locale', locale);
      } catch (error) {
        console.warn('Could not save the language preference:', error);
      }
      this.applyLocale();

      if (changed) {
        localeTransitionTimer = window.setTimeout(() => {
          document.documentElement.classList.remove('locale-transition');
          localeTransitionTimer = undefined;
        }, 260);
      }
    },
    toggleLocale() {
      this.setLocale(this.locale === 'ar' ? 'en' : 'ar');
    }
  }
});

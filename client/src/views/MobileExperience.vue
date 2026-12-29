<template>
<header class="topbar mobile-topbar">
  <div class="wrap !py-3 flex flex-wrap items-center justify-between">
    <div class="font-bold text-lg mobile-wordmark"><span class="mobile-brand-mark">ه</span> هاتفك على مقاسك</div>
    <div class="flex gap-1 sm:gap-2 mobile-tools">
      <LanguageToggle />
      <ServerConnection />
      <button class="ib relative" data-notifications aria-label="الإشعارات" title="الإشعارات">
        <i class="fa-solid fa-bell" aria-hidden="true"></i>
        <span data-notification-count class="hidden mobile-notification-count">0</span>
      </button>
      <button class="ib" data-settings aria-label="الإعدادات" title="الإعدادات">
        <i class="fa-solid fa-gear" aria-hidden="true"></i>
      </button>
      <button class="ib relative" data-account aria-label="الحساب" title="الحساب">
        <i class="fa-solid fa-user" aria-hidden="true"></i>
        <span data-supporter-badge class="supporter-mark hidden" aria-hidden="true">★</span>
      </button>
      <button class="btn btn-ghost btn-sm mobile-donate" data-donate aria-label="التبرع ودعم الموقع">تبرع</button>
      <button class="btn btn-ghost btn-sm mobile-icon-button" data-theme-toggle aria-label="تبديل الوضع الداكن" title="تبديل الوضع الداكن">
        <i class="fa-solid fa-sun" aria-hidden="true"></i>
        <span data-theme-label class="hidden">الوضع الداكن</span>
      </button>
      <button class="btn btn-ghost btn-sm mobile-suggest" data-suggest aria-label="اقترح هاتفاً">
        <i class="fa-solid fa-circle-plus" aria-hidden="true"></i>
        <span data-suggest-label class="hidden"></span>
      </button>
    </div>
  </div>
</header>

<main class="wrap mobile-main">
  <section class="mobile-intro">
    <p class="mobile-kicker">اختيار أذكى، بخطوات أبسط</p>
    <h1 class="text-3xl font-bold leading-tight">اعثر على هاتفك القادم</h1>
    <p class="mute mt-2">أخبرنا بميزانيتك وما يهمّك، وسنساعدك على الاختيار.</p>
    <div class="flex flex-wrap gap-2 mt-4">
      <button class="btn btn-ghost btn-sm" data-feedback="idea">اقترح فكرة</button>
      <button class="btn btn-ghost btn-sm" data-feedback="problem">أبلغ عن مشكلة</button>
    </div>
  </section>

  <div class="seg mobile-mode-switch" role="group" aria-label="طريقة الاختيار">
    <button data-mode="prio" aria-pressed="true">اختر حسب اهتماماتك</button>
    <button data-mode="rate" aria-pressed="false">الأكثر تأييداً</button>
    <button data-mode="browse" aria-pressed="false">تصفّح الهواتف</button>
  </div>

  <div class="grid gap-5 lg:grid-cols-[380px_1fr] items-start mobile-workspace">
    <aside class="space-y-5 mobile-filters">
      <section id="budgetCard" class="card p-5 mobile-budget-card">
        <div class="flex items-center justify-between gap-3">
          <label for="budget" class="h2 block">ميزانيتك</label>
          <select id="cur" class="chip hidden" aria-label="العملة"></select>
        </div>
        <p class="hint mb-3" id="curHint">بالدولار الأمريكي</p>
        <div class="relative">
          <span id="curSym" class="absolute top-1/2 -translate-y-1/2 mute font-bold" style="inset-inline-start:14px">$</span>
          <input id="budget" class="field text-xl font-bold" style="padding-inline-start:34px" type="number" inputmode="numeric" min="0" step="1" value="500" dir="ltr">
        </div>
        <div id="chips" class="flex flex-wrap gap-2 mt-3"></div>
        <label class="flex items-start gap-3 mt-4 cursor-pointer">
          <input id="verified" type="checkbox" class="mt-1.5" style="width:18px;height:18px;accent-color:var(--acc)">
          <span><span class="font-medium">أظهر الهواتف ذات البيانات الموثّقة فقط</span><span class="hint block">نستبعد أي هاتف لا مصدر موثّق لمواصفات أولوياتك.</span></span>
        </label>
        <details class="mt-4 mobile-filter-details">
          <summary class="cursor-pointer font-medium">تصفية حسب النظام والشركة</summary>
          <div class="seg mt-3" role="group" aria-label="نظام التشغيل">
            <button data-os="" aria-pressed="true">الكل</button><button data-os="android" aria-pressed="false">أندرويد</button><button data-os="ios" aria-pressed="false">آيفون</button>
          </div>
          <div id="brands" class="flex flex-wrap gap-2 mt-3"></div>
        </details>
      </section>

      <details id="prio" class="card p-5 mobile-priority-card" open>
        <summary class="h2">ما الذي يهمّك في الهاتف؟</summary>
        <p class="hint mb-4">رتّب أولوياتك واختر مستوى أهمية كل واحدة.</p>
        <p class="hint mb-2">ابدأ بملف جاهز</p>
        <div id="profiles" class="flex flex-wrap gap-2 mb-4"></div>
        <div id="stack" class="space-y-2"></div>
        <div id="availWrap" class="mt-4">
          <p class="hint mb-2">أضف أولوية أخرى</p>
          <div id="avail" class="flex flex-wrap gap-2"></div>
        </div>
      </details>

      <section id="browse" class="card p-5 space-y-4" style="display:none">
        <div>
          <label for="q" class="h2 block mb-2">ابحث عن هاتف</label>
          <input id="q" type="search" class="field" placeholder="اسم الهاتف أو الشركة، مثل Galaxy S25" autocomplete="off">
        </div>
        <div><p class="hint mb-2">الشركة</p><div id="bBrands" class="flex flex-wrap gap-2"></div></div>
        <div class="seg" role="group" aria-label="نظام التشغيل">
          <button data-os="" aria-pressed="true">الكل</button><button data-os="android" aria-pressed="false">أندرويد</button><button data-os="ios" aria-pressed="false">آيفون</button>
        </div>
        <div><label class="lb" for="sort">ترتيب النتائج</label><select id="sort" class="field"></select></div>
        <details open>
          <summary class="cursor-pointer font-medium">تصفية بالمواصفات</summary>
          <div id="specs" class="grid grid-cols-2 gap-3 mt-3"></div>
        </details>
        <button class="btn btn-ghost btn-sm" data-browse-reset>مسح الفلاتر</button>
      </section>
    </aside>
    <section id="results" class="space-y-3 mobile-results" aria-live="polite"></section>
  </div>

  <p class="hint text-center mt-8 leading-7 mobile-disclaimer"><a href="/about" class="underline">كيف نحسب؟ ومن نحن</a> · <a href="/privacy" class="underline">الخصوصية</a> · <button class="underline" data-analytics-settings>إعدادات الإحصاءات</button><br>الأسعار تقريبية وتتغير حسب البلد. درجات الأداء تقديرية ما لم يظهر مصدر موثّق.</p>
  <section class="card mobile-ad-unavailable p-4">
    <div><h2 class="h2">إعلانات الدعم</h2><p class="hint">غير متاحة حاليًا.</p></div>
    <button class="btn btn-ghost btn-sm" type="button" data-ad-support>التفاصيل</button>
  </section>
  <div class="mobile-web-version"><a href="/?view=desktop">استخدم نسخة الويب المكتبية</a></div>
</main>

<nav class="mobile-bottom-nav" aria-label="التنقل">
  <button data-mode="prio" aria-pressed="true"><i class="fa-solid fa-sliders" aria-hidden="true"></i><span>اختيار</span></button>
  <button data-mode="browse" aria-pressed="false"><i class="fa-solid fa-table-cells-large" aria-hidden="true"></i><span>تصفّح</span></button>
  <button data-cmp-open><i class="fa-solid fa-code-compare" aria-hidden="true"></i><span>مقارنة</span></button>
  <button data-account><i class="fa-solid fa-user" aria-hidden="true"></i><span>حساب</span></button>
</nav>

<div id="cmpbar" class="card cmpbar hidden"></div>
<section id="analyticsConsent" class="analytics-consent card hidden" role="dialog" aria-label="اختيار الإحصاءات">
  <div class="analytics-copy"><b>إحصاءات اختيارية</b><p class="hint">نجمع أعداداً مجمّعة لتحسين الترشيحات بعد موافقتك. لا نرسل نص البحث ولا نربطها بحسابك أو جهازك. <a href="/privacy" class="underline">التفاصيل</a></p></div>
  <div class="flex gap-2"><button class="btn btn-ghost btn-sm" data-analytics-deny>رفض</button><button class="btn btn-sm" data-analytics-allow>موافقة</button></div>
</section>
<div id="toast" class="toast hidden" role="status"></div>
<div id="sheet" class="fixed inset-0 z-50 hidden" role="dialog" aria-modal="true" aria-label="تفاصيل">
  <div class="absolute inset-0" style="background:rgba(11,18,32,.5)" data-close></div>
  <div id="sb" class="panel up"></div>
</div>
</template>

<script setup>
import LanguageToggle from '../components/LanguageToggle.vue';
import ServerConnection from '../components/ServerConnection.vue';
</script>

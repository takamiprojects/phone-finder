<template>
<header class="topbar">
  <div class="wrap !py-3 flex flex-wrap items-center justify-between">
    <div class="font-bold text-lg">هاتفك على مقاسك</div>
    <div class="flex gap-1 sm:gap-2">
      <LanguageToggle />
      <ServerConnection />
      <button class="ib relative" data-notifications aria-label="الإشعارات" title="الإشعارات">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
        <span data-notification-count class="hidden" style="position:absolute;inset-block-start:-4px;inset-inline-end:-4px;min-width:16px;height:16px;padding:0 3px;border-radius:99px;background:var(--bad);color:#fff;font-size:10px;line-height:16px">0</span>
      </button>
      <button class="ib" data-settings aria-label="الإعدادات" title="الإعدادات">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.9Z"/></svg>
      </button>
      <button class="ib relative" data-account aria-label="تسجيل الدخول أو إنشاء حساب" title="تسجيل الدخول أو إنشاء حساب">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>
        <span data-supporter-badge class="supporter-mark hidden" aria-hidden="true">★</span>
      </button>
      <div id="desktopCmpActions" class="hidden flex gap-1" aria-live="polite">
        <button class="btn btn-ghost btn-sm" data-cmp-clear>مسح المقارنة</button>
        <button class="btn btn-sm" data-cmp-open disabled>قارن (0)</button>
      </div>
      <button class="btn btn-ghost btn-sm" data-donate aria-label="التبرع ودعم الموقع" title="تبرع ودعم الموقع">تبرع</button>
      <button class="btn btn-ghost btn-sm w-9 px-0 sm:w-auto sm:px-3" data-theme-toggle aria-label="تبديل الوضع الداكن" title="تبديل الوضع الداكن">
        <svg class="sm:hidden" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
        <span data-theme-label class="hidden sm:inline">الوضع الداكن</span>
      </button>
      <button class="btn btn-ghost btn-sm w-9 px-0 sm:w-auto sm:px-3" data-suggest>
        <svg class="sm:hidden" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14m-7-7h14"/><circle cx="12" cy="12" r="9"/></svg>
        <span data-suggest-label class="hidden sm:inline">اقترح هاتفاً</span>
      </button>
    </div>
  </div>
</header>

<main class="wrap">
  
  <div class="mb-5">
    <h1 class="text-3xl font-bold leading-tight">اعثر على الهاتف الأنسب لك</h1>
    <p class="mute mt-2">اكتب ميزانيتك ورتّب ما يهمّك، ونعرض لك الأنسب لا الأغلى.</p>
    <div class="flex flex-wrap gap-2 mt-4">
      <button class="btn btn-ghost btn-sm" data-feedback="idea">مساهمة بفكرة</button>
      <button class="btn btn-ghost btn-sm" data-feedback="problem">تبليغ عن مشكلة</button>
    </div>
  </div>

  <div class="seg mb-5 max-w-md" role="group" aria-label="طريقة الاختيار">
    <button data-mode="prio" aria-pressed="true">حسب أولوياتي</button>
    <button data-mode="rate" aria-pressed="false">الأكثر تأييداً</button>
    <button data-mode="browse" aria-pressed="false">تصفّح الهواتف</button>
  </div>

  <div class="grid gap-5 lg:grid-cols-[380px_1fr] items-start">
    <aside class="space-y-5 lg:sticky lg:top-20">
      <section id="budgetCard" class="card p-5">
        <div class="flex items-center justify-between gap-3">
          <label for="budget" class="h2 block">الميزانية</label>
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
          <span><span class="font-medium">الهواتف الموثّقة فقط</span><span class="hint block">نستبعد أي هاتف لا مصدر موثّق لبيانات أولوياتك.</span></span>
        </label>
        <details class="mt-4">
          <summary class="cursor-pointer font-medium">تصفية حسب النظام والشركة</summary>
          <div class="seg mt-3" role="group" aria-label="نظام التشغيل">
            <button data-os="" aria-pressed="true">الكل</button><button data-os="android" aria-pressed="false">أندرويد</button><button data-os="ios" aria-pressed="false">آيفون</button>
          </div>
          <div id="brands" class="flex flex-wrap gap-2 mt-3"></div>
        </details>
      </section>

      <section id="prio" class="card p-5">
        <h2 class="h2">أولوياتك بالترتيب</h2>
        <p class="hint mb-4">اختر ما يهمّك وحدّد أهمية كل أولوية من 1 إلى 5.</p>
        <p class="hint mb-2">ملفات جاهزة</p>
        <div id="profiles" class="flex flex-wrap gap-2 mb-4"></div>
        <div id="stack" class="space-y-2"></div>
        <div id="availWrap" class="mt-4">
          <p class="hint mb-2">أضف أولوية</p>
          <div id="avail" class="flex flex-wrap gap-2"></div>
        </div>
      </section>

      <section id="browse" class="card p-5 space-y-4" style="display:none">
        <div>
          <label for="q" class="h2 block mb-2">ابحث عن هاتف</label>
          <input id="q" type="search" class="field" placeholder="اسم الهاتف أو الشركة، مثل: Galaxy S25" autocomplete="off">
        </div>
        <div>
          <p class="hint mb-2">الشركة (اختر واحدة أو أكثر)</p>
          <div id="bBrands" class="flex flex-wrap gap-2"></div>
        </div>
        <div class="seg" role="group" aria-label="نظام التشغيل">
          <button data-os="" aria-pressed="true">الكل</button><button data-os="android" aria-pressed="false">أندرويد</button><button data-os="ios" aria-pressed="false">آيفون</button>
        </div>
        <div><label class="lb" for="sort">الترتيب</label><select id="sort" class="field"></select></div>
        <details open>
          <summary class="cursor-pointer font-medium">مواصفات محددة</summary>
          <div id="specs" class="grid grid-cols-2 gap-3 mt-3"></div>
        </details>
        <button class="btn btn-ghost btn-sm" data-browse-reset>مسح كل الفلاتر</button>
      </section>
    </aside>

    <div class="space-y-5">
      <section id="results" class="space-y-3" aria-live="polite"></section>
      <aside class="card desktop-ad-slot" aria-label="إعلان">
        <span class="tag">إعلان</span>
        <ins class="adsbygoogle"
          style="display:block"
          data-ad-client="ca-pub-7944125968631680"
          data-ad-slot="6220434465"
          data-ad-format="auto"
          data-full-width-responsive="true"></ins>
      </aside>
    </div>
  </div>

  <p class="hint text-center mt-10 leading-7"><a href="/about" class="underline">كيف نحسب؟ ومن نحن</a> · <a href="/privacy" class="underline">الخصوصية والإفصاح</a> · <button class="underline" data-analytics-settings>إعدادات الإحصاءات</button><br>الأسعار تقريبية وتختلف حسب البلد. تقييم الكاميرا والشاشة وأداء المعالج والتقييم الأولي تقديرات للمقارنة فقط.</p>
</main>

<button id="adSupportFab" class="btn ad-support-fab" type="button" data-ad-support aria-label="إعلانات الدعم غير متاحة حاليًا">
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="13" height="16" rx="2"/><path d="m8 9 5 3-5 3zM20 6v4m-2-2h4"/></svg>
  <span>إعلانات الدعم</span>
</button>
<section id="analyticsConsent" class="analytics-consent card hidden" role="dialog" aria-label="اختيار الإحصاءات">
  <div class="analytics-copy"><b>إحصاءات اختيارية</b><p class="hint">ساعدنا على تحسين الترشيحات: نجمع أعداداً مجمّعة للبحث ومشاهدة الهواتف والأولويات ونطاقات الميزانية والفلاتر والمقارنات. لا نرسل نص البحث إلى نظام الإحصاءات ولا نربطها بحسابك أو جهازك، وتحذف بعد 365 يوماً. <a href="/privacy" class="underline">التفاصيل</a></p></div>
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

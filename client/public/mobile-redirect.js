(function () {
  const params = new URLSearchParams(location.search);
  const requestedView = params.get('view');
  let savedView = '';
  try {
    if (requestedView === 'desktop' || requestedView === 'mobile') {
      sessionStorage.setItem('pf_view', requestedView);
    }
    savedView = sessionStorage.getItem('pf_view') || '';
  } catch (error) {
    savedView = '';
  }

  const isMobilePage = /^\/mobile(?:\.html)?\/?$/.test(location.pathname);
  if (isMobilePage) return;
  const smallScreen = window.matchMedia && window.matchMedia('(max-width: 767px)').matches;
  const phoneDevice = /iPhone|iPod|Android.*Mobile|Mobile.*Android|IEMobile|Windows Phone/i.test(navigator.userAgent || '');
  if (requestedView === 'desktop' || savedView === 'desktop' || (requestedView !== 'mobile' && !smallScreen && !phoneDevice)) return;

  const target = new URL('/mobile.html', location.origin);
  const phone = location.pathname.match(/^\/phone\/([a-f0-9]{24})$/i);
  if (phone) target.searchParams.set('phone', phone[1]);
  params.forEach((value, key) => {
    if (key !== 'view' && key !== 'phone') target.searchParams.set(key, value);
  });
  target.hash = location.hash;
  location.replace(target.href);
})();

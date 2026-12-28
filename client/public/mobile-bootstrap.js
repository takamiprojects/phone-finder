(function () {
  const params = new URLSearchParams(location.search);
  const phone = params.get('phone');
  if (phone && /^[a-f0-9]{24}$/i.test(phone)) {
    params.delete('phone');
    params.delete('view');
    const query = params.toString();
    history.replaceState(null, '', `/phone/${phone}${query ? `?${query}` : ''}${location.hash}`);
  }

  document.addEventListener('click', event => {
    const mode = event.target.closest('[data-mode]');
    const priorities = document.getElementById('prio');
    if (!mode || !priorities) return;
    priorities.open = mode.dataset.mode !== 'browse';
  });
})();

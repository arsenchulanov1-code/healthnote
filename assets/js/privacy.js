/* privacy.html: показывает политику на языке сайта (тот же выбор, что и на главной) */
(function () {
  'use strict';
  const titles = { ru: 'HealthNote. Политика конфиденциальности', kk: 'HealthNote. Құпиялылық саясаты', en: 'HealthNote. Privacy policy' };
  const show = l => {
    if (!titles[l]) l = 'ru';
    document.documentElement.lang = l; document.title = titles[l];
    document.querySelectorAll('article[data-lang]').forEach(a => { a.hidden = a.dataset.lang !== l; });
    document.querySelectorAll('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === l)));
  };
  let saved = null; try { saved = JSON.parse(localStorage.getItem('hn_lang')); } catch (e) {}
  show(saved);
  document.querySelector('.lang').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    show(b.dataset.lang); try { localStorage.setItem('hn_lang', JSON.stringify(b.dataset.lang)); } catch (err) {}
  });
})();

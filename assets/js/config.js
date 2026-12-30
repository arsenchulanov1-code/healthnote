/* Сервер для аккаунтов и постоянного QR-кода (Supabase). Как его подключить, написано в README.md.
   url: адрес проекта, например "https://abcdefgh.supabase.co"; key: публичный ключ (Publishable key или anon key).
   Если оставить пустым, аккаунт хранится только в этом браузере, а данные записаны в самом QR-коде.
   Если меняете адрес, поменяйте его и в строке Content-Security-Policy в начале index.html (там он записан дважды). */
window.HN_CLOUD = { url: "https://vwgnvammuwclzewzvsiz.supabase.co", key: "sb_publishable_D_WvvMReDDeTQEcAVyhg1A_mI6HXP3J" };
/* нужный экран виден сразу, без мигания главной страницы */
document.documentElement.dataset.view = /^#c(ard)?-/.test(location.hash) ? "card" : location.hash === "#account" ? "account" : "landing";

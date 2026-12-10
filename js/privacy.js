/* privacy.html: shows the policy in the site's language (the same choice as on the main page) */
(function(){
  var saved=null; try{ saved=JSON.parse(localStorage.getItem('hn_lang')); }catch(e){}
  var q=(location.search.match(/[?&]lang=(kk|ru|en)/)||[])[1];
  var titles={ru:'HealthNote — политика конфиденциальности',kk:'HealthNote — құпиялылық саясаты',en:'HealthNote — privacy policy'};
  function show(l){
    if(!titles[l]) l='ru';
    document.documentElement.lang=l; document.title=titles[l];
    document.querySelectorAll('article[data-lang]').forEach(function(a){ a.hidden=a.dataset.lang!==l; });
    document.querySelectorAll('.pv-lang button').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.lang===l)); });
  }
  show(q||saved||'ru');
  document.querySelector('.pv-lang').addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return;
    show(b.dataset.lang); try{ localStorage.setItem('hn_lang',JSON.stringify(b.dataset.lang)); }catch(err){}
  });
})();

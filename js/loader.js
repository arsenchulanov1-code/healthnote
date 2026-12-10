/* Libraries are stored in this repository (vendor/), so the site does not depend on outside CDNs.
   Each file is checked against its SHA-384 hash (Subresource Integrity): a changed file is not run.
   Hashes are written by `npm run sri`; tests/static.test.mjs fails if they no longer match.
   An emergency card link (#card-… or #c-…) loads none of them, so the card opens at once. */
(function(){
  var SRI={/*SRI-START*/
    "qrcode":"vendor/qrcode.min.js sha384-tblcJItLaayxFppiC6w2FeZAJxWv20BTvC9XmfT3+9LF4bSpGGUUTOGRdaYGI2lr",
    "gsap":"vendor/gsap.min.js sha384-3vCAhD+a3BOliP3QqjQINn6ZWiZxoqu0WFxX5ZQZgqekDZuSb1mJBrrLMmu94H8f",
    "scroll":"vendor/ScrollTrigger.min.js sha384-H2WL1iy/jKQQ7MTHU2hskZKNHTYWWD/KgKE1vCNnaWY8An2ESTh23KN/fTp8XS3j",
    "lenis":"vendor/lenis.min.js sha384-rWVUxv3aP++P6xUnE8hIpmifnxQHwtgTqapgDDLwUlpgleAm601UOOQNYzgeR+Xz",
    "supabase":"vendor/supabase.min.js sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV",
    "three":"vendor/three.min.js sha384-LeSw/qZkvUc0HueIOz+dxsl4b3TfCBDAS9md9br8TgM7bEqH38jeLvvGyr9VmoIV"
  /*SRI-END*/};
  var cache={};
  function load(name){
    if(cache[name]) return cache[name];
    var parts=SRI[name].split(' ');
    return cache[name]=new Promise(function(done){
      var s=document.createElement('script');
      s.src=parts[0]; s.integrity=parts[1]; s.async=false;
      s.onload=s.onerror=function(){ done(); };
      document.head.appendChild(s);
    });
  }
  window.HN_lib=load;
  if(/^#c(ard)?-/.test(location.hash)){ window.__libs=Promise.resolve(); return; }
  window.__libsLoaded=true;
  var C=window.HN_CLOUD;
  // the page starts as soon as the small libraries are here; three.js (3D) and Supabase (accounts) keep downloading meanwhile
  window.__libs=Promise.all(['qrcode','gsap','scroll','lenis'].map(load));
  load('three');
  if(C&&C.url&&C.key) load('supabase');
})();

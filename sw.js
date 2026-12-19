var V='mk-v10';
var CORE=['./','index.html','config.js','manifest.json','favicon.svg','logo.svg','logo-branco.svg','icon-192.png','icon-512.png','comparacao.jpg','curriculo-angola.html','salario-liquido-angola.html','foto-tipo-passe.html','capa-trabalho-escolar.html','requerimento-angola.html','recibo-orcamento-angola.html','parcerias.html','dono.html','privacidade.html','sitemap.xml','robots.txt'];
var PDFJS='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
self.addEventListener('install',function(e){
 e.waitUntil(caches.open(V).then(function(c){return c.addAll(CORE).catch(function(){return Promise.all(CORE.map(function(u){return c.add(u).catch(function(){})}))}).then(function(){return fetch(PDFJS,{mode:'no-cors'}).then(function(r){return c.put(PDFJS,r)}).catch(function(){})})}).then(function(){return self.skipWaiting()}));
});
self.addEventListener('activate',function(e){
 e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==V}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}));
});
self.addEventListener('fetch',function(e){
 var r=e.request;if(r.method!=='GET')return;var u=new URL(r.url);
 if(u.origin===location.origin){
  e.respondWith(fetch(r).then(function(res){if(res&&res.ok){var cp=res.clone();caches.open(V).then(function(c){c.put(r,cp)});}return res;}).catch(function(){return caches.match(r).then(function(m){return m|| (u.pathname.endsWith('/')?caches.match('index.html'):undefined)})}));
 }else if(/jspdf/.test(u.href)){
  e.respondWith(caches.match(r).then(function(m){return m||fetch(r).then(function(res){var cp=res.clone();caches.open(V).then(function(c){c.put(r,cp)});return res})}));
 }
});

/**
 * Mukanda — registo de pedidos, visitas de parceiros e comissões.
 * Cada pedido começa PENDENTE. A comissão só conta após confirmação manual.
 */
var COLUNAS_PEDIDOS=['Recebido em (hora do servidor)','Ticket','Estado','Nome de quem pagou','Serviço','Tipo','Valor declarado (Kz)','Preço esperado (Kz)','Data declarada','Referência da transação','Referência Mukanda','SHA-256 do ficheiro','Parceiro','Origem declarada','Confirmado em','Hora declarada','Telefone de contacto'];
function setup(){
 var props=PropertiesService.getScriptProperties(),id=props.getProperty('MUKANDA_SHEET_ID'),ss;
 if(id)ss=SpreadsheetApp.openById(id);else{ss=SpreadsheetApp.create('Mukanda — Registo de pagamentos e parceiros');props.setProperty('MUKANDA_SHEET_ID',ss.getId());}
 var sh=ss.getSheetByName('Pedidos')||ss.getSheets()[0];sh.setName('Pedidos');
 if(sh.getLastRow()===0)sh.appendRow(COLUNAS_PEDIDOS);else COLUNAS_PEDIDOS.forEach(function(c,i){if(sh.getRange(1,i+1).getValue()!==c)sh.getRange(1,i+1).setValue(c);});
 sh.setFrozenRows(1);sh.getRange(1,1,1,COLUNAS_PEDIDOS.length).setFontWeight('bold');
 var visits=ss.getSheetByName('Visitas')||ss.insertSheet('Visitas');if(visits.getLastRow()===0)visits.appendRow(['Recebido em','Parceiro','Referência Mukanda','Página']);visits.setFrozenRows(1);
 ss.getSheetByName('Comissões')||ss.insertSheet('Comissões');instalarGatilhoComissoes_();atualizarComissoes_();Logger.log('Folha criada/actualizada: '+ss.getUrl());return ss.getUrl();
}
function doGet(e){
 var p=(e&&e.parameter)||{},cb=String(p.callback||''),acao=String(p.acao||'pagamento');
 if(acao==='gestao')return paginaGestao_();
 if(acao==='parceiro')return paginaParceiro_(p);
 var valid=acao==='visita'?/^mkvisit_[A-Za-z0-9_]+$/.test(cb):/^mkpay_[A-Za-z0-9_]+$/.test(cb);
 if(!valid)return ContentService.createTextOutput('/* pedido inválido */');
 var out;try{out=acao==='visita'?registarVisita_(p):registar_(p);}catch(err){out={ok:false,status:'error'};}
 return ContentService.createTextOutput(cb+'('+JSON.stringify(out)+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
}
function registarVisita_(p){
 var partner=slug_(p.parceiro);if(!partner||!parceiroAprovado_(partner))return {ok:false,status:'invalid_partner'};
 var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return {ok:false,status:'not_setup'};
 var ss=SpreadsheetApp.openById(id),sh=ss.getSheetByName('Visitas'),lock=LockService.getScriptLock();lock.waitLock(15000);
 try{var ref=limpar_(p.referencia,30),last=sh.getLastRow();if(last>1){var old=sh.getRange(2,1,last-1,4).getValues();for(var i=0;i<old.length;i++){if(String(old[i][1])===partner&&String(old[i][2])===ref)return {ok:true,status:'already_logged'};}}sh.appendRow([new Date(),partner,ref,limpar_(p.pagina,100)]);return {ok:true,status:'logged'};}finally{lock.releaseLock();}
}
function registar_(p){
 var nome=limpar_(p.nome,80),telefone=limpar_(p.telefone,30),ref=limpar_(p.referencia,80).toUpperCase().replace(/\s+/g,''),data=limpar_(p.data,10),hora=limpar_(p.hora,5),valor=String(p.valor||''),preco=String(p.preco||''),hash=String(p.hash||'').toLowerCase();
 var servico=limpar_(p.servico,30),tipo=limpar_(p.tipo,30),refMukanda=limpar_(p.refMukanda,30),partner=slug_(p.parceiro),origem=limpar_(p.origem,40);if(!parceiroAprovado_(partner)||!temVisitaValida_(partner,refMukanda))partner='';
 if(!nome||!ref||!/^\d{4}-\d{2}-\d{2}$/.test(data)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)||!/^\d+$/.test(valor)||valor!==preco||! /^[a-f0-9]{64}$/.test(hash))return {ok:false,status:'invalid'};
 var partes=data.split('-'),hm=hora.split(':'),teste=new Date(Date.UTC(+partes[0],+partes[1]-1,+partes[2],+hm[0],+hm[1]));if(teste.getUTCFullYear()!=+partes[0]||teste.getUTCMonth()!=+partes[1]-1||teste.getUTCDate()!=+partes[2])return {ok:false,status:'invalid_date'};var agoraAO=Utilities.formatDate(new Date(),'Africa/Luanda','yyyy-MM-dd HH:mm');if(data+' '+hora>agoraAO)return {ok:false,status:'future_datetime'};
 var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return {ok:false,status:'not_setup'};
 var lock=LockService.getScriptLock();lock.waitLock(15000);
 try{
  var sh=SpreadsheetApp.openById(id).getSheetByName('Pedidos'),last=sh.getLastRow();
  if(last>=2){var rows=sh.getRange(2,1,last-1,COLUNAS_PEDIDOS.length).getValues();for(var i=0;i<rows.length;i++){var oldRef=String(rows[i][9]||'').toUpperCase().replace(/\s+/g,''),oldHash=String(rows[i][11]||'').toLowerCase();if(oldRef===ref||oldHash===hash)return {ok:true,status:'duplicate'};}}
  var ticket='MKP-'+Utilities.getUuid().replace(/-/g,'').slice(0,10).toUpperCase();
  sh.appendRow([new Date(),ticket,'PENDENTE — não confirmado',nome,servico,tipo,valor,preco,data,ref,refMukanda,hash,partner,origem,'',hora,telefone]);return {ok:true,status:'pending',ticket:ticket};
 }finally{lock.releaseLock();}
}
function slug_(v){var s=String(v||'').toLowerCase().trim();return /^[a-z0-9][a-z0-9-]{1,39}$/.test(s)?s:'';}
// Lista de slugs autorizados. Executar após cada parceria aprovada.
function definirParceirosAprovados(lista){var arr=String(lista||'').split(',').map(function(x){return slug_(x.trim())}).filter(function(x){return !!x});PropertiesService.getScriptProperties().setProperty('MUKANDA_PARCEIROS',JSON.stringify(arr));return 'Parceiros autorizados: '+arr.join(', ');}
function parceiroAprovado_(slug){if(!slug)return false;var raw=PropertiesService.getScriptProperties().getProperty('MUKANDA_PARCEIROS')||'[]';try{return JSON.parse(raw).indexOf(slug)>-1}catch(e){return false;}}
function temVisitaValida_(partner,ref){if(!partner||!ref)return false;var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return false;var sh=SpreadsheetApp.openById(id).getSheetByName('Visitas');if(!sh||sh.getLastRow()<2)return false;var rows=sh.getRange(2,1,sh.getLastRow()-1,4).getValues();for(var i=0;i<rows.length;i++){if(String(rows[i][1])===partner&&String(rows[i][2])===ref)return true;}return false;}
function limpar_(v,max){var s=String(v||'').replace(/[<>\u0000-\u001F]/g,'').trim().slice(0,max);if(/^[=+@\-]/.test(s))s="'"+s;return s;}
function taxaComissao_(partner){partner=slug_(partner);if(!partner)return 0;if(partner==='ango-emprego'||partner==='angoemprego'||partner==='ango_emprego')return 0.30;return 0.20;}
function atualizarComissoes_(){
 var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return;
 var ss=SpreadsheetApp.openById(id),ped=ss.getSheetByName('Pedidos'),out=ss.getSheetByName('Comissões')||ss.insertSheet('Comissões');
 var data=ped.getLastRow()>1?ped.getRange(2,1,ped.getLastRow()-1,COLUNAS_PEDIDOS.length).getValues():[],mapa={};
 data.forEach(function(r){var partner=slug_(r[12]);if(!partner)return;if(!mapa[partner])mapa[partner]={confirmed:0,pending:0,orders:0,pendingOrders:0};var amount=Number(r[6])||0,state=String(r[2]||'').trim().toUpperCase();if(state==='CONFIRMADO'){mapa[partner].confirmed+=amount;mapa[partner].orders++;}else if(state.indexOf('PENDENTE')===0){mapa[partner].pending+=amount;mapa[partner].pendingOrders++;}});
 out.clearContents();out.appendRow(['Parceiro','Vendas confirmadas (Kz)','Comissão aplicável (Kz)','Receita Mukanda (Kz)','Pedidos confirmados','Valor pendente (Kz)','Pedidos pendentes','Actualizado em']);
 Object.keys(mapa).sort().forEach(function(k){var x=mapa[k];out.appendRow([k,x.confirmed,Math.round(x.confirmed*taxaComissao_(k)),x.confirmed-Math.round(x.confirmed*taxaComissao_(k)),x.orders,x.pending,x.pendingOrders,new Date()]);});out.setFrozenRows(1);out.getRange(1,1,1,8).setFontWeight('bold');
}
function instalarGatilhoComissoes_(){
 var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return;
 var ss=SpreadsheetApp.openById(id);
 ScriptApp.getProjectTriggers().forEach(function(t){if(t.getHandlerFunction()==='onEdit')ScriptApp.deleteTrigger(t);});
 ScriptApp.newTrigger('onEdit').forSpreadsheet(ss).onEdit().create();
}
function onEdit(e){if(!e||!e.range)return;var sh=e.range.getSheet();if(sh.getName()==='Pedidos'&&e.range.getColumn()===3&&e.range.getRow()>1){var row=e.range.getRow(),state=String(e.range.getValue()||'').trim().toUpperCase(),stamp=sh.getRange(row,15);if(state==='CONFIRMADO'&&!stamp.getValue())stamp.setValue(new Date());atualizarComissoes_();}}

// Define o email Google do responsável. Executar manualmente uma vez no editor.
function definirEmailDono(email){email=String(email||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Indica um email válido.');PropertiesService.getScriptProperties().setProperty('MUKANDA_ADMIN_EMAIL',email);return 'Email do responsável configurado.';}

function adminAutorizado_(){var email=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase(),permitido=String(PropertiesService.getScriptProperties().getProperty('MUKANDA_ADMIN_EMAIL')||'').trim().toLowerCase();return !!email&&!!permitido&&email===permitido;}
function paginaGestao_(){
 if(!adminAutorizado_())return HtmlService.createHtmlOutput('<main style="font:16px system-ui;max-width:620px;margin:10vh auto;padding:24px"><h2>Acesso reservado</h2><p>Esta área é privada. Entra com a conta Google autorizada pelo responsável do Mukanda.</p></main>').setTitle('Mukanda — acesso reservado');
 var t=HtmlService.createTemplateFromFile('Gestao');t.dados=JSON.stringify(dadosGestao_());t.email=Session.getActiveUser().getEmail();return t.evaluate().setTitle('Mukanda — painel do responsável').addMetaTag('viewport','width=device-width, initial-scale=1');
}

// O acesso do parceiro funciona como uma chave privada individual (link secreto).
function definirUrlPublica(url){if(!adminAutorizado_())throw new Error('Acesso reservado.');url=String(url||'').trim();if(!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url))throw new Error('Cola o URL /exec da implementação pública.');PropertiesService.getScriptProperties().setProperty('MUKANDA_PUBLIC_WEBAPP_URL',url);return 'URL pública guardado.';}
function gerarAcessoParceiro(slug){if(!adminAutorizado_())throw new Error('Acesso reservado.');slug=slug_(slug);if(!slug||!parceiroAprovado_(slug))throw new Error('Este parceiro não está na lista de parceiros aprovados.');var props=PropertiesService.getScriptProperties(),all={};try{all=JSON.parse(props.getProperty('MUKANDA_PARTNER_TOKENS')||'{}')}catch(e){}var token=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'').slice(0,12);all[slug]=token;props.setProperty('MUKANDA_PARTNER_TOKENS',JSON.stringify(all));var base=props.getProperty('MUKANDA_PUBLIC_WEBAPP_URL')||'';return {slug:slug,token:token,url:base?base+'?acao=parceiro&parceiro='+encodeURIComponent(slug)+'&token='+encodeURIComponent(token):''};}
function revogarAcessoParceiro(slug){if(!adminAutorizado_())throw new Error('Acesso reservado.');slug=slug_(slug);var props=PropertiesService.getScriptProperties(),all={};try{all=JSON.parse(props.getProperty('MUKANDA_PARTNER_TOKENS')||'{}')}catch(e){}delete all[slug];props.setProperty('MUKANDA_PARTNER_TOKENS',JSON.stringify(all));return 'Acesso revogado para '+slug+'.';}
function paginaParceiro_(p){var slug=slug_(p.parceiro),token=String(p.token||''),all={};try{all=JSON.parse(PropertiesService.getScriptProperties().getProperty('MUKANDA_PARTNER_TOKENS')||'{}')}catch(e){}if(!slug||!token||!all[slug]||all[slug]!==token)return HtmlService.createHtmlOutput('<main style="font:16px system-ui;max-width:620px;margin:10vh auto;padding:24px"><h2>Link inválido ou revogado</h2><p>Solicita à equipa Mukanda um novo acesso.</p></main>').setTitle('Mukanda — acesso do parceiro');var t=HtmlService.createTemplateFromFile('Parceiro');t.dados=JSON.stringify(dadosParceiro_(slug));return t.evaluate().setTitle('Mukanda — relatório do parceiro').addMetaTag('viewport','width=device-width, initial-scale=1');}
function dadosParceiro_(slug){var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)throw new Error('Registo ainda não configurado.');var ss=SpreadsheetApp.openById(id),sh=ss.getSheetByName('Pedidos'),rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,COLUNAS_PEDIDOS.length).getValues():[],out={partner:slug,rate:taxaComissao_(slug),confirmed:0,commission:0,orders:0,pendingAmount:0,pendingOrders:0,customers:[]};rows.forEach(function(r){if(slug_(r[12])!==slug)return;var amount=Number(r[6])||0,state=String(r[2]||'').trim().toUpperCase();if(state==='CONFIRMADO'){out.confirmed+=amount;out.orders++;out.commission+=Math.round(amount*taxaComissao_(slug));out.customers.push({name:String(r[3]||'Cliente'),service:String(r[4]||''),amount:amount,confirmed:r[14] instanceof Date?Utilities.formatDate(r[14],'Africa/Luanda','dd/MM/yyyy HH:mm'):'Confirmado'});}else if(state.indexOf('PENDENTE')===0){out.pendingAmount+=amount;out.pendingOrders++;}});out.customers.reverse();out.generated=new Date().toISOString();return out;}
function confirmarPedido(ticket){if(!adminAutorizado_())throw new Error('Acesso reservado.');ticket=String(ticket||'').trim();var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)throw new Error('Registo não configurado.');var sh=SpreadsheetApp.openById(id).getSheetByName('Pedidos'),last=sh.getLastRow();if(last<2)throw new Error('Não existem pedidos.');var vals=sh.getRange(2,1,last-1,COLUNAS_PEDIDOS.length).getValues();for(var i=0;i<vals.length;i++){if(String(vals[i][1])===ticket){var row=i+2,state=String(vals[i][2]||'').trim().toUpperCase();if(state==='CONFIRMADO')return 'Este pedido já estava confirmado.';if(state.indexOf('PENDENTE')!==0)throw new Error('O estado actual não permite confirmar este pedido.');sh.getRange(row,3).setValue('CONFIRMADO');sh.getRange(row,15).setValue(new Date());atualizarComissoes_();return 'Pagamento marcado como CONFIRMADO. Confirma que o dinheiro entrou na conta antes de usar esta acção.';}}throw new Error('Ticket não encontrado.');}


function dadosGestao_(){
 var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)throw new Error('Executa setup() primeiro.');
 var ss=SpreadsheetApp.openById(id),ped=ss.getSheetByName('Pedidos'),vis=ss.getSheetByName('Visitas');
 var rows=ped.getLastRow()>1?ped.getRange(2,1,ped.getLastRow()-1,COLUNAS_PEDIDOS.length).getValues():[],visRows=vis&&vis.getLastRow()>1?vis.getRange(2,1,vis.getLastRow()-1,4).getValues():[];
 var partners={},days={},orders=[],tot={confirmed:0,commission:0,net:0,pending:0,orders:0,pendingOrders:0,visits:visRows.length};
 visRows.forEach(function(r){var k=slug_(r[1]);if(!k)return;if(!partners[k])partners[k]={name:k,visits:0,sales:0,commission:0,net:0,orders:0,pending:0,pendingOrders:0};partners[k].visits++;});
 rows.forEach(function(r){var k=slug_(r[12]),amount=Number(r[6])||0,state=String(r[2]||'').trim().toUpperCase();if(k&&!partners[k])partners[k]={name:k,visits:0,sales:0,commission:0,net:0,orders:0,pending:0,pendingOrders:0};var x=k?partners[k]:null;orders.push({received:r[0] instanceof Date?Utilities.formatDate(r[0],'Africa/Luanda','dd/MM/yyyy HH:mm'):'',ticket:String(r[1]||''),state:String(r[2]||''),name:String(r[3]||''),service:String(r[4]||''),amount:amount,date:String(r[8]||''),time:String(r[15]||''),reference:String(r[9]||''),partner:k||'Cliente próprio',origin:String(r[13]||''),phone:String(r[16]||'')});if(state==='CONFIRMADO'){var com=k?Math.round(amount*taxaComissao_(k)):0,net=amount-com;if(x){x.sales+=amount;x.commission+=com;x.net+=net;x.orders++;}tot.confirmed+=amount;tot.commission+=com;tot.net+=net;tot.orders++;var dt=r[14]||r[0],key=dt instanceof Date?Utilities.formatDate(dt,Session.getScriptTimeZone(),'yyyy-MM-dd'):'Sem data';if(!days[key])days[key]={day:key,sales:0,commission:0,net:0,orders:0};days[key].sales+=amount;days[key].commission+=com;days[key].net+=net;days[key].orders++;}else if(state.indexOf('PENDENTE')===0){if(x){x.pending+=amount;x.pendingOrders++;}tot.pending+=amount;tot.pendingOrders++;}});
 var partnerList=Object.keys(partners).sort().map(function(k){return partners[k]});var dayList=Object.keys(days).sort().reverse().map(function(k){return days[k]});orders.sort(function(a,b){return b.received.localeCompare(a.received)});return {total:tot,partners:partnerList,days:dayList,orders:orders,generated:new Date().toISOString()};
}

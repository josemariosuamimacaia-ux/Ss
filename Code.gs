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
 ss.getSheetByName('Comissões')||ss.insertSheet('Comissões');var ranking=ss.getSheetByName('Ranking')||ss.insertSheet('Ranking');if(ranking.getLastRow()===0)ranking.appendRow(['Nome do parceiro','Clientes adquiridos no mês','Comissão do mês (Kz)']);ranking.setFrozenRows(1);instalarGatilhoComissoes_();atualizarComissoes_();Logger.log('Folha criada/actualizada: '+ss.getUrl());return ss.getUrl();
}
function doGet(e){
 var p=(e&&e.parameter)||{},cb=String(p.callback||''),acao=String(p.acao||'pagamento');
 if(acao==='gestao')return paginaGestao_();
 if(acao==='ranking'){var rank=rankingPublico_();if(!/^mkrank_[A-Za-z0-9_]+$/.test(cb))return ContentService.createTextOutput('/* pedido inválido */');return ContentService.createTextOutput(cb+'('+JSON.stringify({ok:true,parceiros:rank})+');').setMimeType(ContentService.MimeType.JAVASCRIPT);}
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

function paginaGestao_(){
 var email=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
 var permitido=String(PropertiesService.getScriptProperties().getProperty('MUKANDA_ADMIN_EMAIL')||'').trim().toLowerCase();
 if(!email||!permitido||email!==permitido)return HtmlService.createHtmlOutput('<main style="font:16px system-ui;max-width:620px;margin:10vh auto;padding:24px"><h2>Acesso reservado</h2><p>Esta área é privada. Entra com a conta Google autorizada pelo responsável do Mukanda.</p></main>').setTitle('Mukanda — acesso reservado');
 var t=HtmlService.createTemplateFromFile('Gestao');t.dados=JSON.stringify(dadosGestao_());t.email=email;return t.evaluate().setTitle('Mukanda — painel do responsável').addMetaTag('viewport','width=device-width, initial-scale=1');
}

function dadosGestao_(){
 var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)throw new Error('Executa setup() primeiro.');
 var ss=SpreadsheetApp.openById(id),ped=ss.getSheetByName('Pedidos'),vis=ss.getSheetByName('Visitas');
 var rows=ped.getLastRow()>1?ped.getRange(2,1,ped.getLastRow()-1,COLUNAS_PEDIDOS.length).getValues():[],visRows=vis&&vis.getLastRow()>1?vis.getRange(2,1,vis.getLastRow()-1,4).getValues():[];
 var partners={},days={},orders=[],tot={confirmed:0,commission:0,net:0,pending:0,orders:0,pendingOrders:0,visits:visRows.length};
 visRows.forEach(function(r){var k=slug_(r[1]);if(!k)return;if(!partners[k])partners[k]={name:k,visits:0,sales:0,commission:0,net:0,orders:0,pending:0,pendingOrders:0};partners[k].visits++;});
 rows.forEach(function(r){var k=slug_(r[12]),amount=Number(r[6])||0,state=String(r[2]||'').trim().toUpperCase();if(k&&!partners[k])partners[k]={name:k,visits:0,sales:0,commission:0,net:0,orders:0,pending:0,pendingOrders:0};var x=k?partners[k]:null;orders.push({received:r[0] instanceof Date?Utilities.formatDate(r[0],'Africa/Luanda','dd/MM/yyyy HH:mm'):'',ticket:String(r[1]||''),state:String(r[2]||''),name:String(r[3]||''),service:String(r[4]||''),amount:amount,date:String(r[8]||''),time:String(r[15]||''),reference:String(r[9]||''),partner:k||'Cliente próprio',origin:String(r[13]||''),phone:String(r[16]||'')});if(state==='CONFIRMADO'){var com=k?Math.round(amount*taxaComissao_(k)):0,net=amount-com;if(x){x.sales+=amount;x.commission+=com;x.net+=net;x.orders++;}tot.confirmed+=amount;tot.commission+=com;tot.net+=net;tot.orders++;var dt=r[14]||r[0],key=dt instanceof Date?Utilities.formatDate(dt,Session.getScriptTimeZone(),'yyyy-MM-dd'):'Sem data';if(!days[key])days[key]={day:key,sales:0,commission:0,net:0,orders:0};days[key].sales+=amount;days[key].commission+=com;days[key].net+=net;days[key].orders++;}else if(state.indexOf('PENDENTE')===0){if(x){x.pending+=amount;x.pendingOrders++;}tot.pending+=amount;tot.pendingOrders++;}});
 var partnerList=Object.keys(partners).sort().map(function(k){return partners[k]});var dayList=Object.keys(days).sort().reverse().map(function(k){return days[k]});orders.sort(function(a,b){return b.received.localeCompare(a.received)});return {total:tot,partners:partnerList,days:dayList,orders:orders,generated:new Date().toISOString()};
}


// A tabela pública lê apenas os três campos autorizados da folha Ranking.
function rankingPublico_(){var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return [];var sh=SpreadsheetApp.openById(id).getSheetByName('Ranking');if(!sh||sh.getLastRow()<2)return [];return sh.getRange(2,1,sh.getLastRow()-1,3).getValues().filter(function(r){return String(r[0]||'').trim();}).map(function(r){return {nome:String(r[0]).slice(0,80),clientes:Math.max(0,Number(r[1])||0),comissao:Math.max(0,Number(r[2])||0)};});}

/**
 * Mukanda — registo de pedidos, visitas de parceiros e comissões.
 * Cada pedido começa PENDENTE. A comissão só conta após confirmação manual (folha ou botões do painel).
 * Desde 19-12-2026: créditos de descarregamento controlados no servidor + comprovativo guardado no Drive.
 */
var CREDITOS_POR_PAGAMENTO=2; // documentos por pagamento confirmado (igual ao texto do site)
var COLUNAS_PEDIDOS=['Recebido em (hora do servidor)','Ticket','Estado','Nome de quem pagou','Serviço','Tipo','Valor declarado (Kz)','Preço esperado (Kz)','Data declarada','Referência da transação','Referência Mukanda','SHA-256 do ficheiro','Parceiro','Origem declarada','Confirmado em','Hora declarada','Telefone de contacto','Alertas automáticos','Comprovativo guardado','Créditos usados'];
function setup(){
 var props=PropertiesService.getScriptProperties(),id=props.getProperty('MUKANDA_SHEET_ID'),ss;
 if(id)ss=SpreadsheetApp.openById(id);else{ss=SpreadsheetApp.create('Mukanda — Registo de pagamentos e parceiros');props.setProperty('MUKANDA_SHEET_ID',ss.getId());}
 var sh=ss.getSheetByName('Pedidos')||ss.getSheets()[0];sh.setName('Pedidos');
 if(sh.getLastRow()===0)sh.appendRow(COLUNAS_PEDIDOS);else COLUNAS_PEDIDOS.forEach(function(c,i){if(sh.getRange(1,i+1).getValue()!==c)sh.getRange(1,i+1).setValue(c);});
 sh.setFrozenRows(1);sh.getRange(1,1,1,COLUNAS_PEDIDOS.length).setFontWeight('bold');
 segredo_();try{pasta_();}catch(err){Logger.log('Pasta de comprovativos não criada (autoriza o Drive e executa setup() outra vez): '+err);}
 var visits=ss.getSheetByName('Visitas')||ss.insertSheet('Visitas');if(visits.getLastRow()===0)visits.appendRow(['Recebido em','Parceiro','Referência Mukanda','Página']);visits.setFrozenRows(1);
 ss.getSheetByName('Comissões')||ss.insertSheet('Comissões');instalarGatilhoComissoes_();atualizarComissoes_();Logger.log('Folha criada/actualizada: '+ss.getUrl());return ss.getUrl();
}
function doGet(e){
 var p=(e&&e.parameter)||{},cb=String(p.callback||''),acao=String(p.acao||'pagamento');
 if(acao==='gestao')return paginaGestao_();
 var valid=acao==='visita'?/^mkvisit_[A-Za-z0-9_]+$/.test(cb):/^mkpay_[A-Za-z0-9_]+$/.test(cb);
 if(!valid)return ContentService.createTextOutput('/* pedido inválido */');
 var out;try{out=acao==='visita'?registarVisita_(p):acao==='estado'?estado_(p):acao==='usar'?usar_(p):registar_(p);}catch(err){out={ok:false,status:'error'};}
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
 var servico=limpar_(p.servico,30),tipo=limpar_(p.tipo,30),refMukanda=limpar_(p.refMukanda,30),partner=slug_(p.parceiro),origem=limpar_(p.origem,40);var pedidoParceiro=partner;if(!parceiroAprovado_(partner)||!temVisitaValida_(partner,refMukanda))partner='';
 if(!nome||!ref||!/^\d{4}-\d{2}-\d{2}$/.test(data)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)||!/^\d+$/.test(valor)||valor!==preco||! /^[a-f0-9]{64}$/.test(hash))return {ok:false,status:'invalid'};
 var partes=data.split('-'),hm=hora.split(':'),teste=new Date(Date.UTC(+partes[0],+partes[1]-1,+partes[2],+hm[0],+hm[1]));if(teste.getUTCFullYear()!=+partes[0]||teste.getUTCMonth()!=+partes[1]-1||teste.getUTCDate()!=+partes[2])return {ok:false,status:'invalid_date'};var agoraAO=Utilities.formatDate(new Date(),'Africa/Luanda','yyyy-MM-dd HH:mm');if(data+' '+hora>agoraAO)return {ok:false,status:'future_datetime'};
 var alertas=[],ap=agoraAO.split(/[- :]/),horasAtras=(Date.UTC(+ap[0],+ap[1]-1,+ap[2],+ap[3],+ap[4])-teste.getTime())/36e5;
 if(horasAtras>72)alertas.push('Comprovativo com mais de 3 dias');if(!telefone.replace(/\D/g,''))alertas.push('Sem telefone de contacto');if(ref.length<6)alertas.push('Referência muito curta');if(nome.indexOf(' ')<0)alertas.push('Nome sem apelido');if(pedidoParceiro&&!partner)alertas.push('Link de parceiro sem visita registada ou parceiro não aprovado: a comissão não conta');
 var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return {ok:false,status:'not_setup'};
 var lock=LockService.getScriptLock();lock.waitLock(15000);
 try{
  var sh=SpreadsheetApp.openById(id).getSheetByName('Pedidos'),last=sh.getLastRow(),n24=0;
  if(last>=2){var rows=sh.getRange(2,1,last-1,COLUNAS_PEDIDOS.length).getValues();for(var i=0;i<rows.length;i++){var oldRef=String(rows[i][9]||'').toUpperCase().replace(/\s+/g,''),oldHash=String(rows[i][11]||'').toLowerCase();if(oldRef===ref||oldHash===hash)return {ok:true,status:'duplicate'};var tel0=telefone.replace(/\D/g,''),rc=rows[i][0];if(tel0&&String(rows[i][16]||'').replace(/\D/g,'')===tel0&&rc instanceof Date&&Date.now()-rc.getTime()<864e5)n24++;}if(n24>=6)return {ok:false,status:'rate_limited'};if(n24>=2)alertas.push('Mesmo telefone com '+(n24+1)+' pedidos em 24 h');}
  var ticket='MKP-'+Utilities.getUuid().replace(/-/g,'').slice(0,10).toUpperCase();
  sh.appendRow([new Date(),ticket,'PENDENTE — não confirmado',nome,servico,tipo,valor,preco,data,ref,refMukanda,hash,partner,origem,'',hora,telefone,alertas.join(' | '),'',0]);return {ok:true,status:'pending',ticket:ticket,seg:seg_(ticket)};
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
 rows.forEach(function(r){var k=slug_(r[12]),amount=Number(r[6])||0,state=String(r[2]||'').trim().toUpperCase();if(k&&!partners[k])partners[k]={name:k,visits:0,sales:0,commission:0,net:0,orders:0,pending:0,pendingOrders:0};var x=k?partners[k]:null;orders.push({received:r[0] instanceof Date?Utilities.formatDate(r[0],'Africa/Luanda','dd/MM/yyyy HH:mm'):'',ticket:String(r[1]||''),state:String(r[2]||''),name:String(r[3]||''),service:String(r[4]||''),amount:amount,date:String(r[8]||''),time:String(r[15]||''),reference:String(r[9]||''),partner:k||'Cliente próprio',origin:String(r[13]||''),phone:String(r[16]||''),alerts:String(r[17]||''),proof:String(r[18]||''),used:Number(r[19])||0});if(state==='CONFIRMADO'){var com=k?Math.round(amount*taxaComissao_(k)):0,net=amount-com;if(x){x.sales+=amount;x.commission+=com;x.net+=net;x.orders++;}tot.confirmed+=amount;tot.commission+=com;tot.net+=net;tot.orders++;var dt=r[14]||r[0],key=dt instanceof Date?Utilities.formatDate(dt,Session.getScriptTimeZone(),'yyyy-MM-dd'):'Sem data';if(!days[key])days[key]={day:key,sales:0,commission:0,net:0,orders:0};days[key].sales+=amount;days[key].commission+=com;days[key].net+=net;days[key].orders++;}else if(state.indexOf('PENDENTE')===0){if(x){x.pending+=amount;x.pendingOrders++;}tot.pending+=amount;tot.pendingOrders++;}});
 var partnerList=Object.keys(partners).sort().map(function(k){return partners[k]});var dayList=Object.keys(days).sort().reverse().map(function(k){return days[k]});orders.sort(function(a,b){return b.received.localeCompare(a.received)});return {total:tot,partners:partnerList,days:dayList,orders:orders,generated:new Date().toISOString()};
}

// ======================= VERIFICAÇÃO NO SERVIDOR (19-12-2026) =======================
// O site já não depende de códigos entregues à mão: quando confirmas o pedido, o servidor liberta os créditos
// e conta cada descarregamento. Nada disto precisa de variáveis novas: o segredo e a pasta criam-se sozinhos no setup().
function segredo_(){var props=PropertiesService.getScriptProperties(),k=props.getProperty('MUKANDA_SEGREDO');if(!k){k=Utilities.getUuid()+Utilities.getUuid();props.setProperty('MUKANDA_SEGREDO',k);}return k;}
function hex_(bytes){return bytes.map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join('');}
function seg_(ticket){return hex_(Utilities.computeHmacSha256Signature(String(ticket),segredo_())).slice(0,24);}
function segOk_(ticket,seg){return String(seg||'')===seg_(ticket);}
function ticketOk_(t){return /^MKP-[A-F0-9]{10}$/.test(t);}
function estadoCurto_(s){s=String(s||'').trim().toUpperCase();if(s==='CONFIRMADO')return 'CONFIRMADO';if(s.indexOf('PENDENTE')===0)return 'PENDENTE';return 'REJEITADO';}
function acharLinha_(sh,ticket){var last=sh.getLastRow();if(last<2)return 0;var col=sh.getRange(2,2,last-1,1).getValues();for(var i=0;i<col.length;i++){if(String(col[i][0])===ticket)return i+2;}return 0;}
function folhaPedidos_(){var id=PropertiesService.getScriptProperties().getProperty('MUKANDA_SHEET_ID');if(!id)return null;return SpreadsheetApp.openById(id).getSheetByName('Pedidos');}
function pasta_(){var props=PropertiesService.getScriptProperties(),id=props.getProperty('MUKANDA_PASTA_ID');if(id){try{return DriveApp.getFolderById(id);}catch(e){}}var f=DriveApp.createFolder('Mukanda — Comprovativos');props.setProperty('MUKANDA_PASTA_ID',f.getId());return f;}
function tipoFicheiro_(b){if(!b||b.length<8)return null;if(b[0]===-1&&b[1]===-40&&b[2]===-1)return {mime:'image/jpeg',ext:'.jpg'};if(b[0]===-119&&b[1]===80&&b[2]===78&&b[3]===71)return {mime:'image/png',ext:'.png'};if(b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70)return {mime:'application/pdf',ext:'.pdf'};return null;}
// O cliente pergunta o estado do seu pedido (só quem tem o ticket e o selo gerado no registo consegue).
function estado_(p){
 var ticket=String(p.ticket||'').toUpperCase();if(!ticketOk_(ticket)||!segOk_(ticket,p.seg))return {ok:false,status:'invalid'};
 var sh=folhaPedidos_();if(!sh)return {ok:false,status:'not_setup'};var row=acharLinha_(sh,ticket);if(!row)return {ok:false,status:'not_found'};
 var r=sh.getRange(row,1,1,COLUNAS_PEDIDOS.length).getValues()[0],st=estadoCurto_(r[2]),usados=Number(r[19])||0;
 return {ok:true,status:'ok',estado:st,creditos:st==='CONFIRMADO'?Math.max(0,CREDITOS_POR_PAGAMENTO-usados):0,servico:String(r[4]||''),comprovativo:!!r[18]};
}
// Cada descarregamento gasta 1 crédito no servidor. Sem pagamento CONFIRMADO ou sem créditos, não há autorização.
function usar_(p){
 var ticket=String(p.ticket||'').toUpperCase();if(!ticketOk_(ticket)||!segOk_(ticket,p.seg))return {ok:false,status:'invalid'};
 var sh=folhaPedidos_();if(!sh)return {ok:false,status:'not_setup'};var lock=LockService.getScriptLock();lock.waitLock(15000);
 try{var row=acharLinha_(sh,ticket);if(!row)return {ok:false,status:'not_found'};
  var st=estadoCurto_(sh.getRange(row,3).getValue());if(st!=='CONFIRMADO')return {ok:false,status:'not_confirmed',estado:st};
  var cell=sh.getRange(row,20),usados=Number(cell.getValue())||0;if(usados>=CREDITOS_POR_PAGAMENTO)return {ok:true,status:'no_credit',creditos:0};
  cell.setValue(usados+1);return {ok:true,status:'used',creditos:CREDITOS_POR_PAGAMENTO-usados-1};
 }finally{lock.releaseLock();}
}
// Recebe a foto/PDF do comprovativo (POST do site), confere o tipo real do ficheiro e guarda na pasta privada do Drive.
function doPost(e){
 var out;try{var b=JSON.parse((e&&e.postData&&e.postData.contents)||'{}');out=b.acao==='comprovativo'?guardarComprovativo_(b):{ok:false,status:'invalid'};}catch(err){out={ok:false,status:'error'};}
 return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function guardarComprovativo_(b){
 var ticket=String(b.ticket||'').toUpperCase();if(!ticketOk_(ticket)||!segOk_(ticket,b.seg))return {ok:false,status:'invalid'};
 var dados=String(b.dados||'');if(dados.length<2000||dados.length>800000||!/^[A-Za-z0-9+\/=]+$/.test(dados))return {ok:false,status:'invalid_file'};
 var bytes=Utilities.base64Decode(dados),tipo=tipoFicheiro_(bytes);if(!tipo)return {ok:false,status:'invalid_file'};
 var sh=folhaPedidos_();if(!sh)return {ok:false,status:'not_setup'};var lock=LockService.getScriptLock();lock.waitLock(15000);
 try{var row=acharLinha_(sh,ticket);if(!row)return {ok:false,status:'not_found'};
  if(estadoCurto_(sh.getRange(row,3).getValue())!=='PENDENTE')return {ok:false,status:'not_pending'};
  if(sh.getRange(row,19).getValue())return {ok:true,status:'already_saved'};
  var f=pasta_().createFile(Utilities.newBlob(bytes,tipo.mime,ticket+tipo.ext));sh.getRange(row,19).setValue(f.getUrl());return {ok:true,status:'saved'};
 }finally{lock.releaseLock();}
}
// ---- Acções do painel (só o email do responsável) ----
function exigirDono_(){var email=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase(),perm=String(PropertiesService.getScriptProperties().getProperty('MUKANDA_ADMIN_EMAIL')||'').trim().toLowerCase();if(!email||!perm||email!==perm)throw new Error('Acesso reservado.');}
function dadosGestaoPrivado(){exigirDono_();return dadosGestao_();}
function decidirPedido(ticket,decisao){
 exigirDono_();ticket=String(ticket||'').toUpperCase();var novo=decisao==='CONFIRMADO'?'CONFIRMADO':(decisao==='REJEITADO'?'REJEITADO — não pago':'');
 if(!ticketOk_(ticket)||!novo)throw new Error('Pedido inválido.');
 var sh=folhaPedidos_();if(!sh)throw new Error('Executa setup() primeiro.');var lock=LockService.getScriptLock();lock.waitLock(15000);
 try{var row=acharLinha_(sh,ticket);if(!row)throw new Error('Pedido não encontrado.');sh.getRange(row,3).setValue(novo);if(novo==='CONFIRMADO'&&!sh.getRange(row,15).getValue())sh.getRange(row,15).setValue(new Date());}finally{lock.releaseLock();}
 atualizarComissoes_();return dadosGestao_();
}

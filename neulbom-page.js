'use strict';
const $=id=>document.getElementById(id),A=NeulbomAuth,C=Neulbom,viewer=document.body.dataset.mode==='viewer';
const money=n=>n==null?'—':Number(n).toLocaleString('ko-KR'),escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data=null,settings={},stock={revision:0},stockDirty=false,editing=null,entryKey=crypto.randomUUID(),accountData={},loading=false,epoch=0;
let manualBusy=false,manualRequestKey=crypto.randomUUID();
let connectionBusy=false;
const sourceOrigin='https://bless-reshuffle-vest.ngrok-free.dev';
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
function clearData(){epoch++;entryMessage('');$('connectionResult').textContent='';$('connectionResult').hidden=true;data=null;settings={};stock={revision:0};stockDirty=false;manualPreview=null;$('manualForm').reset();$('manualDay').value=C.today();$('manualCommit').disabled=true;$('stockForm').reset();accountData={};$('content').hidden=true;for(const id of ['daily','europlusDaily','entries','manualEntries','sum','accounts'])$(id).replaceChildren();for(const id of ['plusCardQty','plusCardQuality','remaining','todayBoxes','todayTotal','monthTotal','europlusRemaining','europlusReceived','europlusOutbound','europlusPeriod'])$(id).textContent='—';$('accountResult').textContent='';$('accountPassword').value='';$('accountResult').hidden=true;}
async function run(fn){try{await fn();}catch(e){status(e.message||'처리에 실패했습니다.',true);}}
function amountCell(v){return '<td>'+money(v)+'</td>';}
function entryMessage(message,error=false){$('entryResult').textContent=message;$('entryResult').classList.toggle('error',error);}
function updateEntryProduct(){
 const mixed=$('entryProduct').value==='mixed';
 if($('entryPlus')){
  $('entryPlusField').hidden=$('entryPlus').disabled=!mixed;
  $('entryGoods').min=mixed?'1':'0';
  $('entryPalletLabel').textContent=mixed?'차량 전체 파렛트 수':'파렛트 수';
  if(mixed)$('entryKind').value='outbound';
  if(mixed){
   $('entryGoodsLabel').textContent='유록스 박스';
   $('entryHoseField').hidden=$('entryHose').disabled=false;
   $('entryProductHelp').textContent='차량 1대 · 화물출고비 5,000원 1회 (부가세 별도) · 총 '+money(Number($('entryGoods').value)+Number($('entryPlus').value))+'박스. 호스는 별도 출고분만 입력하세요.';
   return;
  }
 }
 const ethanol=$('entryProduct').value==='ethanol',plus=$('entryProduct').value!=='eurox';$('entryGoodsLabel').textContent=ethanol?'에탄올 박스':plus?'유로플러스 박스':'유록스 박스';$('entryHoseField').hidden=plus;$('entryHose').disabled=plus;if(plus)$('entryHose').value=0;$('entryProductHelp').textContent=ethanol?'12병을 1박스로 입력하세요. 택배 출고는 자동 차감됩니다.':plus?'유로플러스는 호스 포함 제품입니다. 별도 입출고는 유로플러스 재고만 반영합니다. 택배 출고·택배비는 위 피킹리스트 업로드로 반영하세요.':'유록스와 호스 입고·출고를 기록합니다. 호스는 25개입 박스 수로 입력하세요. 99박스는 2,475개입니다. 유록스 택배 출고 시 호스 1개 자동 차감은 유지됩니다.';}
function resetEntry(){editing=null;entryKey=crypto.randomUUID();$('entryForm').reset();$('entryDay').value=C.today();$('entrySave').textContent='기록 추가';entryMessage('');updateEntryProduct();}
function allStockEntries(){return [...data.entries.map(e=>({...e,product:'eurox'})),...data.europlus_entries.map(e=>({...e,product:'europlus'})),...Object.values(data.ethanol_entries||{}).map(e=>({...e,product:'ethanol'}))];}
function render(){
 if(!data)return;const today=C.today(),r=C.calculate(data,$('from').value,$('to').value,today),m=C.calculate(data,today.slice(0,7)+'-01',today,today);
 const current=C.inventory(data,stock,today);
 const alcohol=C.ethanol(data,today);
 $('ethanolCard').textContent=alcohol.remaining==null?'미등록':money(alcohol.remaining)+' 박스';
 $('ethanolInfo').textContent='누적 입고 '+money(alcohol.received)+' / 출고 '+money(alcohol.outbound)+'박스';
 const ep=C.europlus(data,$('from').value,$('to').value,today,stock.europlus);
 $('europlusRemaining').textContent=ep.remaining==null?'미등록':money(ep.remaining)+' 박스';$('europlusQuality').textContent='양품 '+money(ep.good)+' / 불량 '+money(ep.bad)+'박스';
 $('europlusReceived').textContent=money(ep.received)+' 박스';$('europlusOutbound').textContent=money(ep.outbound)+' 박스';
 $('europlusPeriod').textContent=$('from').value+' ~ '+$('to').value+' · 현재 재고는 오늘 기준';
 $('europlusDaily').innerHTML=ep.daily.map(b=>'<tr><td>'+b.date+'</td>'+[b.received,b.outbound,b.remaining].map(amountCell).join('')+'</tr>').join('')||'<tr><td colspan="4">조회 기간에 유로플러스 입출고 기록이 없습니다.</td></tr>';
 $('plusCardQty').textContent=$('europlusRemaining').textContent;
 $('plusCardQuality').textContent=$('europlusQuality').textContent;
 $('remaining').textContent=money(current.goods)+' 개';$('remainingQuality').textContent='양품 '+money(current.good)+' / 불량 '+money(current.bad)+'박스';
 $('stockUpdated').textContent=current.updated_at?'재고 실사 저장 '+new Date(current.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'입출고 기록 기준 · 재고 실사 미입력';
 if(!stockDirty){$('stockGoods').value='';$('stockHose').value='';$('stockThroughDay').checked=!!stock.goods?.through_day;}
 $('stockGoods').placeholder=current.goods==null?'미입력':String(current.goods);$('stockHose').placeholder=current.hose==null?'미입력':String(current.hose);
 $('todayBoxes').textContent=money(r.today_parcels)+' 박스';$('todayTotal').textContent=money(C.calculate(data,today,today,today).total)+' 원';$('monthTotal').textContent=money(m.total)+' 원';
 $('palletEstimate').textContent=settings.boxesPerPallet&&current.goods!=null?'약 '+money(Math.ceil(Math.max(0,current.goods)/settings.boxesPerPallet))+' 파렛트 · '+money(settings.boxesPerPallet)+'개/PLT 환산':'파렛트 환산 기준 미설정';
 $('syncTime').textContent='자료 갱신 '+new Date(data.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 const stale=Date.now()-Date.parse(data.updated_at)>15*60*1000;
 const warnings=[...r.warnings];if(stale)warnings.push('자동 동기화가 지연됐습니다. 마지막 갱신 시점의 자료입니다.');if(current.goods<0||current.hose<0)warnings.push('재고가 음수입니다. 입출고 기록을 확인해 주세요.');
 if(ep.remaining<0)warnings.push('유로플러스 재고가 음수입니다. 유로플러스 입출고 기록을 확인하세요.');
 $('warnings').textContent=warnings.join('\n');$('warnings').hidden=!warnings.length;
 const ethanolIn=new Map();
 for(const e of Object.values(data.ethanol_entries||{})){
  if(!e.voided&&e.kind==='receipt')ethanolIn.set(e.day,(ethanolIn.get(e.day)||0)+e.goods_boxes);
 }
 const ethanolReceived=r.daily.reduce((sum,b)=>sum+(ethanolIn.get(b.date)||0),0);
 $('daily').innerHTML=[...r.daily].reverse().map(b=>'<tr><td>'+b.date+'</td>'+[b.received,ethanolIn.get(b.date)||0,b.parcel_boxes,b.eurox_parcel_boxes,b.europlus_parcel_boxes,b.ethanol_parcel_boxes,b.jeju_boxes,b.jeju_amount,b.return_invoices,b.return_boxes,b.other_boxes,b.cargo_count,b.cargo_supply,b.hose_boxes*25+b.eurox_parcel_boxes,b.remaining,b.supply,b.vat,b.total].map(amountCell).join('')+'</tr>').join('');
 $('sum').innerHTML='<tr><td>기간 합계</td>'+[r.received,ethanolReceived,r.parcel_boxes,r.eurox_parcel_boxes,r.europlus_parcel_boxes,r.ethanol_parcel_boxes,r.jeju_boxes,r.jeju_amount,r.return_invoices,r.return_boxes,r.other_boxes,r.cargo_count,r.cargo_supply,r.hose_boxes*25+r.eurox_parcel_boxes,r.closing,r.subtotal,r.vat,r.total].map(amountCell).join('')+'</tr>';
 $('period').textContent=$('from').value+' ~ '+$('to').value+' · 택배 '+money(r.parcel_boxes)+'박스 (유록스 '+money(r.eurox_parcel_boxes)+' / 유로플러스 '+money(r.europlus_parcel_boxes)+' / 에탄올 '+money(r.ethanol_parcel_boxes)+') · 제주 추가 '+money(r.jeju_boxes)+'건 / '+money(r.jeju_amount)+'원 · 반품 '+money(r.return_invoices)+'건 / '+money(r.return_invoices*2500)+'원 (부가세 포함) · 화물출고 '+money(r.cargo_count)+'건 / '+money(r.cargo_total)+'원 (부가세 포함) · 합계 '+money(r.total)+'원';
 $('entries').innerHTML=allStockEntries().filter(e=>e.day>=$('from').value&&e.day<=$('to').value).sort((a,b)=>b.day.localeCompare(a.day)||b.id-a.id).map(e=>'<tr class="'+(e.voided?'void':'')+'"><td>'+e.day+'</td><td>'+(e.kind==='receipt'?'입고':'화물출고')+(e.voided?' (취소)':'')+'</td><td>'+escapeHTML(e.party)+'</td><td><strong>'+(e.product==='ethanol'?'에탄올':e.product==='europlus'?'유로플러스':'유록스')+'</strong><br>'+money(e.goods_boxes)+'박스'+(C.mixedBoxes(e)?'<br><strong>유로플러스</strong><br>'+money(C.mixedBoxes(e))+'박스':'')+'</td>'+amountCell(e.pallets)+'<td>'+(e.product==='ethanol'?'해당 없음':e.product==='europlus'?'제품에 포함':money(e.hose_boxes))+'</td><td class="note">'+escapeHTML(C.mixedBoxes(e)?e.note.slice(C.mixedNote(C.mixedBoxes(e),'').length).trim():e.note)+'</td>'+(!viewer?'<td><button data-edit="'+e.id+'">수정</button> <button data-void="'+e.id+'">'+(e.voided?'복원':'취소')+'</button></td>':'')+'</tr>').join('')||'<tr><td colspan="8">해당 기간의 기록이 없습니다.</td></tr>';
 $('palletSize').value=settings.boxesPerPallet||'';
 const manualRows=data.manual_dispatches.filter(e=>e.day>=$('from').value&&e.day<=$('to').value);
 const toggle=$('toggleManualVoids');
 if(toggle)toggle.hidden=!manualRows.some(e=>e.voided);
 const visibleRows=toggle && toggle.getAttribute('aria-expanded')!=='true' ? manualRows.filter(e=>!e.voided) : manualRows;
 $('manualEntries').innerHTML=visibleRows.sort((a,b)=>b.day.localeCompare(a.day)||b.id-a.id).map(e=>'<tr class="'+(e.voided?'void':'')+'"><td>'+e.day+'</td><td>'+escapeHTML(e.party||'수동 택배')+'</td><td>'+money(e.listed_boxes)+'</td><td>'+money(e.boxes)+'</td><td>'+money(e.eurox_boxes)+'</td><td>'+money(e.europlus_boxes)+'</td><td>'+money(e.ethanol_boxes||0)+'</td><td>'+money(e.hose_pieces)+'</td><td>'+money(e.boxes*2400+(e.ethanol_boxes||0)*400+(e.jeju_amount||0))+'</td><td>'+escapeHTML(e.note)+'</td>'+(!viewer?'<td>'+(e.voided?'':'<button data-manual-edit="'+e.id+'">수정</button> ')+'<button data-manual="'+e.id+'">'+(e.voided?'복원':'취소')+'</button></td>':'')+'</tr>').join('')||'<tr><td colspan="11">수동 택배 출고 기록이 없습니다.</td></tr>';
}
async function load(){
 if(loading||!A.auth.currentUser)return;loading=true;const stamp=epoch;
 try{
  const [raw,cfg,inventory]=await Promise.all([A.read('neulbom_data/source'),A.read('neulbom_data/settings'),A.read('neulbom_data/inventory')]);
  if(stamp!==epoch)return;settings=cfg||{};if(!stockDirty)stock=C.normalizeInventory(inventory);
  if(!raw){data=null;$('content').hidden=false;status('첫 정산 자료 연결이 필요합니다. 관리자 화면에서 주문수집 서버 연결 → 자동 정산 연결을 눌러 주세요.',true);return;}
  data=C.normalize(raw);render();$('content').hidden=false;if(!manualBusy)status(viewer?'늘봄 조회 · 반품 접수 가능 · 반품완료 및 재고 수정은 관리자에게 요청하세요.':'늘봄 정산 자료를 불러왔습니다.');
 }catch(e){if(stamp===epoch){clearData();status(e.message,true);}}
 finally{loading=false;}
}
async function loadAccounts(){
 if(viewer||!A.owner(A.auth.currentUser))return;const stamp=epoch,raw=await A.read('neulbomAccess');if(stamp!==epoch)return;accountData=raw||{};
 $('accounts').innerHTML=Object.entries(accountData).map(([uid,a])=>'<tr><td>'+escapeHTML(a.username)+'</td><td>'+escapeHTML(a.label)+'</td><td>'+(a.active?'사용 중':'중지')+'</td><td><button data-account="'+escapeHTML(uid)+'">'+(a.active?'사용 중지':'사용 허용')+'</button></td></tr>').join('')||'<tr><td colspan="4">발급된 계정이 없습니다.</td></tr>';
}
function connectionMessage(text,error=false){
 const el=$('connectionResult');el.hidden=false;el.textContent=text;el.classList.toggle('error',error);
}
async function checkServerConnection(enable=false){
 if(connectionBusy)return;connectionBusy=true;const stamp=epoch;
 $('connect').disabled=true;$('activateSync').disabled=true;
 connectionMessage(enable?'자동 정산 연결을 확인하고 있습니다…':'주문수집 서버에 연결하고 있습니다…');
 try{
  if(viewer||!A.owner(A.auth.currentUser))throw Error('관리자 로그인이 필요합니다.');
  if(enable){
   const worker=await manualRequest('cloud/prepare',{});
   if(stamp!==epoch)throw Error('로그인 상태가 변경됐습니다. 다시 로그인하세요.');
   if(!/^[A-Za-z0-9_-]{1,128}$/.test(worker.uid||''))throw Error('자동 정산 계정을 확인하지 못했습니다.');
   await A.write('neulbomSync',{uid:worker.uid,enabled:true});
   await manualRequest('cloud/enable',{});
  }
  const result=await manualRequest('connection',undefined,'GET');
  if(stamp!==epoch)return;
  if(result.app!=='neulbom-wms')throw Error('주문수집 서버 응답을 확인할 수 없습니다.');
  const cloud=result.cloud||{};
  let message='서버 연결 정상 · 이 화면에서 입출고 기록을 바로 저장할 수 있습니다.';
  if(cloud.enabled){message+='\n자동 정산 '+(cloud.error?'재시도 중: '+cloud.error:'연결됨');if(cloud.last_success)message+=' · 마지막 동기화 '+new Date(cloud.last_success).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});}
  else message+='\n자동 정산은 아직 연결되지 않았습니다. 아래 자동 정산 연결을 눌러 주세요.';
  if(enable)await load();
  if(stamp===epoch){connectionMessage(message,!!cloud.error);status(message,!!cloud.error);}
 }catch(e){if(stamp===epoch){const msg=e.name==='TimeoutError'?'서버 응답이 늦습니다. 서버 PC와 인터넷 연결을 확인한 뒤 다시 눌러 주세요.':e instanceof TypeError?'주문수집 서버에 연결하지 못했습니다. 서버 PC가 켜져 있는지 확인하세요.':e.message;connectionMessage(msg,true);status(msg,true);}}
 finally{connectionBusy=false;$('connect').disabled=false;$('activateSync').disabled=false;}
}
document.querySelectorAll('.admin-only').forEach(el=>el.hidden=viewer);
$('viewerLogin').hidden=false;
if(viewer){$('loginTitle').textContent='늘봄 조회 로그인';$('loginHelp').textContent='TS3PL에서 발급받은 아이디와 비밀번호를 입력하세요.';}
else{$('loginHelp').textContent='관리자 아이디와 비밀번호를 입력해 주세요.';$('username').value='ts3pl';}
$('viewerLogin').onsubmit=e=>{e.preventDefault();const button=e.submitter;if(button.disabled)return;run(async()=>{button.disabled=true;button.textContent='로그인 중…';status('로그인 정보를 확인하고 있습니다.');try{const name=$('username').value.trim(),pw=$('password').value;
 if(viewer)await A.auth.signInWithEmailAndPassword(A.email(name),pw);else await A.loginOwner(name,pw);$('password').value='';}finally{button.disabled=false;button.textContent='조회하기';}});};
$('logout').onclick=()=>run(async()=>{clearData();await A.auth.signOut();});
$('query').onclick=()=>run(async()=>{render();await load();});$('print').onclick=()=>window.print();
$('thisMonth').onclick=()=>run(async()=>{$('from').value=C.today().slice(0,7)+'-01';$('to').value=C.today();render();});
$('connect').onclick=()=>checkServerConnection();
$('activateSync').onclick=()=>checkServerConnection(true);
$('savePallet').onclick=()=>run(async()=>{const raw=$('palletSize').value,n=raw?Number(raw):null;if(n!==null&&(!Number.isInteger(n)||n<1||n>100000))throw Error('박스 수를 확인하세요.');await A.write('neulbom_data/settings/boxesPerPallet',n);settings={...settings,boxesPerPallet:n};render();status('파렛트 환산 기준을 저장했습니다.');});
$('stockForm').addEventListener('input',()=>{stockDirty=true;});
$('stockReload').onclick=()=>run(async()=>{stockDirty=false;await load();status('최신 재고를 불러왔습니다.');});
$('stockForm').onsubmit=e=>{e.preventDefault();run(async()=>{
 if(viewer||!A.owner(A.auth.currentUser))throw Error('관리자만 재고를 변경할 수 있습니다.');
 const values={goods:$('stockGoods').value,hose:$('stockHose').value};
 if(!Object.values(values).some(v=>v!==''))throw Error('수정할 재고 수량을 입력하세요.');
 for(const v of Object.values(values))if(v!==''&&(!Number.isSafeInteger(Number(v))||Number(v)<0||Number(v)>10000000))throw Error('재고는 0~10,000,000 사이 정수로 입력하세요.');
 const b=$('stockSave'),stamp=epoch;b.disabled=true;
 try{
  const [latest,fresh]=await Promise.all([A.readVersion('neulbom_data/inventory'),A.read('neulbom_data/source')]);
  if(stamp!==epoch)throw Error('로그인 상태가 변경됐습니다. 다시 로그인하세요.');
  const previous=C.normalizeInventory(latest.value);
  if(previous.revision!==stock.revision)throw Error('다른 화면에서 재고가 변경됐습니다. 최신 재고 불러오기를 누른 뒤 다시 입력하세요.');
  const day=C.today(),net=C.stockNet(fresh,day),next={...previous,revision:previous.revision+1,updated_at:new Date().toISOString()};
  for(const key of ['goods','hose'])if(values[key]!=='')next[key]={quantity:Number(values[key]),baseline:net[key],day,...(key==='hose'?{parcel_rule:1}:{}),...(key==='goods'&&$('stockThroughDay').checked?{through_day:true}:{})};
  await A.compareWrite('neulbom_data/inventory',next,latest.etag);
  stockDirty=false;stock=next;await load();status('재고만 저장했습니다. 화주 조회 화면과 화주라운지에 반영되며 정산 금액은 그대로입니다.');
 }finally{b.disabled=false;}
});};
let manualPreview=null;
async function manualRequest(path,body,method='POST'){
 if(viewer||!A.owner(A.auth.currentUser))throw Error('관리자 로그인이 필요합니다.');
 const user=A.auth.currentUser;
 let response;
 for(let attempt=0;attempt<2;attempt++){
  const token=await user.getIdToken(attempt===1);
  response=await fetch(sourceOrigin+'/api/settlement/manual/'+path,{method,credentials:'omit',cache:'no-store',headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json','ngrok-skip-browser-warning':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(path.startsWith('cloud/')?60000:20000)});
  if(response.status!==401||attempt===1)break;
 }
 if(A.auth.currentUser?.uid!==user.uid)throw Error('로그인 상태가 변경됐습니다. 다시 로그인하세요.');
 const result=await response.json();if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'기록 반영에 실패했습니다.');return result;
}
async function showManualSource(raw){
 const normalized=C.normalize(raw);
 try{await A.write('neulbom_data/source',normalized);}catch{data=normalized;render();status('기록은 저장됐습니다. 화주 화면 자료는 자동 갱신됩니다.');return false;}
 data=normalized;render();return true;
}
$('manualForm').addEventListener('input',()=>{if(manualBusy)return;manualRequestKey=crypto.randomUUID();$('manualResult').textContent='늘봄 피킹리스트의 신규 송장을 품목별로 반영합니다.';});
$('manualForm').onsubmit=e=>{e.preventDefault();if(manualBusy)return;run(async()=>{
 manualBusy=true;const stamp=epoch,controls=[...document.querySelectorAll('#manualForm input,#manualForm textarea,#manualForm button')];controls.forEach(x=>x.disabled=true);
 try{
  status('파일을 읽고 있습니다…');$('manualResult').textContent='파일을 읽고 있습니다…';
  const body={day:$('manualDay').value,party:$('manualParty').value,note:$('manualNote').value,tracking:$('manualTracking').value,client_key:manualRequestKey};
  const file=$('manualFile').files[0];
  if(file){if(file.size>10*1024*1024)throw Error('파일은 10MB 이하로 선택하세요.');const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));body.file={name:file.name,content:btoa(binary)};}
  status('출고 기록·재고·비용 정산을 반영하고 있습니다…');$('manualResult').textContent='재고 차감과 비용 정산을 반영하고 있습니다…';
  const result=await manualRequest('upload',body);if(stamp!==epoch)return;
  await showManualSource(result.source);$('manualForm').reset();$('manualDay').value=C.today();manualRequestKey=crypto.randomUUID();
  $('manualResult').textContent=result.day+' 택배 출고 총 '+money(result.boxes)+'박스 반영 완료 · 유록스 '+money(result.eurox_boxes)+'개 / 호스 '+money(result.hose_pieces)+'개 차감 · 유로플러스 출고 '+money(result.europlus_boxes)+'박스 · 에탄올 '+money(result.ethanol_boxes||0)+'박스 · 기등록 제외 '+money(result.already||0)+'건 · 타사 제외 '+money(result.other_senders||0)+'건 · 택배비 '+money(result.total)+'원 (부가세 포함)';status('출고 기록·재고·비용 정산을 반영했습니다.');
 }catch(e){$('manualResult').textContent=e.name==='TimeoutError'?'서버 응답이 늦습니다. 다시 누르면 같은 요청의 저장 결과를 확인합니다.':e.message;throw e;}
 finally{manualBusy=false;controls.forEach(x=>x.disabled=false);$('manualCommit').disabled=true;}
});};
const voidToggle=$('toggleManualVoids');
if(voidToggle)voidToggle.onclick=()=>{
 const expanded=voidToggle.getAttribute('aria-expanded')!=='true';
 voidToggle.setAttribute('aria-expanded',String(expanded));
 voidToggle.textContent=expanded?'취소 기록 숨기기':'취소 기록 보기';
 render();
};
$('manualEntries').onclick=e=>run(async()=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.manualEdit){await openNeulbomManualEdit(Number(b.dataset.manualEdit));return;}const id=Number(b.dataset.manual),entry=data?.manual_dispatches.find(x=>x.id===id);if(!entry)return;const stamp=epoch;const result=await manualRequest(id+'/void',{revision:entry.revision,voided:!entry.voided});if(stamp!==epoch)return;await showManualSource(result.source);status('수동 택배 출고 상태를 변경했습니다.');});
$('manualDay').value=C.today();
$('entryReset').onclick=resetEntry;
$('entryProduct').onchange=updateEntryProduct;
if($('entryPlus')){
 $('entryKind').onchange=()=>{if($('entryKind').value==='receipt'&&$('entryProduct').value==='mixed'){$('entryProduct').value='eurox';updateEntryProduct();}};
 for(const id of ['entryGoods','entryPlus'])$(id).addEventListener('input',()=>{if($('entryProduct').value==='mixed')updateEntryProduct()});
}
$('entryForm').onsubmit=e=>{e.preventDefault();if($('entrySave').disabled)return;run(async()=>{
 if(viewer||!A.owner(A.auth.currentUser))throw Error('관리자만 입출고 기록을 변경할 수 있습니다.');
 const stamp=epoch;$('entrySave').disabled=true;try{
 entryMessage('입출고 기록을 저장하고 있습니다…');
 const body={day:$('entryDay').value,kind:$('entryKind').value,party:$('entryParty').value,goods_boxes:Number($('entryGoods').value),pallets:Number($('entryPallets').value),hose_boxes:Number($('entryHose').value),note:$('entryNote').value,product:$('entryProduct').value};
 const mixed=body.product==='mixed';
 if(body.note.trim().startsWith('[혼합출고 ·'))throw Error('혼합출고는 품목 선택에서 등록하세요.');
 if(mixed){
  if(body.kind!=='outbound'||!Number.isInteger(body.goods_boxes)||body.goods_boxes<1)throw Error('유록스와 유로플러스 수량을 모두 입력하세요.');
  body.note=C.mixedNote(Number($('entryPlus').value),body.note);
  body.product='eurox';
 }
 if(editing)body.revision=editing.revision;else body.client_key=entryKey;
 const result=await manualRequest('entries'+(editing?'/'+editing.id:''),body,editing?'PUT':'POST');
 if(stamp!==epoch)return;resetEntry();const synced=await showManualSource(result.source);
 const message=body.day+' '+(body.party||'입출고')+' 기록 저장 완료 · '+(body.product==='ethanol'?'에탄올':body.product==='europlus'?'유로플러스':'유록스')+' '+money(body.goods_boxes)+'박스'+(mixed?' · 유로플러스 '+money(C.mixedBoxes(body))+'박스 · 차량 1대':'')+(body.product==='europlus'?'':' · 호스 '+money(body.hose_boxes)+'박스 ('+money(body.hose_boxes*25)+'개)');
 entryMessage(message+(synced?'':' · 화주 화면 자료는 자동 갱신됩니다.'));status(message);
 }catch(e){if(stamp===epoch)entryMessage(e.message||'입출고 기록 저장에 실패했습니다.',true);throw e;}finally{$('entrySave').disabled=false;}
 });};
$('entries').onclick=e=>run(async()=>{
 const b=e.target.closest('button');if(!b||!data)return;const id=Number(b.dataset.edit||b.dataset.void),entry=allStockEntries().find(x=>x.id===id);if(!entry)return;
 if(b.dataset.edit){editing=entry;$('entryDay').value=entry.day;$('entryKind').value=entry.kind;$('entryParty').value=entry.party;$('entryGoods').value=entry.goods_boxes;$('entryPallets').value=entry.pallets;$('entryHose').value=entry.hose_boxes;$('entryNote').value=entry.note;$('entryProduct').value=entry.product;
 const plus=C.mixedBoxes(entry);
 if($('entryPlus'))$('entryPlus').value=plus||'';
 if(plus){
  $('entryProduct').value='mixed';
  $('entryNote').value=entry.note.slice(C.mixedNote(plus,'').length).trim();
 }
 updateEntryProduct();entryMessage(entry.day+' '+entry.party+' 기록 수정 중');$('entrySave').textContent='기록 수정';$('entryForm').scrollIntoView({behavior:'smooth'});}
 else{const stamp=epoch,result=await manualRequest('entries/'+id+'/void',{revision:entry.revision,voided:!entry.voided});if(stamp!==epoch)return;await showManualSource(result.source);status('기록 상태가 변경됐습니다. 취소 기록은 복원할 수 있습니다.');}
});
$('accountForm').onsubmit=e=>{e.preventDefault();run(async()=>{const b=e.submitter;b.disabled=true;try{
 const username=$('accountName').value.trim();await A.issue(username,$('accountPassword').value,$('accountLabel').value);$('accountPassword').value='';
 $('accountResult').hidden=false;$('accountResult').textContent='계정 발급 완료\n아이디: '+username+'\n조회 주소: '+new URL('./neulbom-view.html',location.href).href+'\n입력한 비밀번호와 주소를 화주에게 전달해 주세요.';await loadAccounts();status('화주 조회 계정이 발급됐습니다.');
 }finally{b.disabled=false;}});};
$('accounts').onclick=e=>run(async()=>{const uid=e.target.closest('button')?.dataset.account;if(!uid||!accountData[uid])return;await A.write('neulbomAccess/'+uid,{...accountData[uid],active:!accountData[uid].active});await loadAccounts();status('조회 계정 사용 상태를 변경했습니다.');});
A.auth.onAuthStateChanged(user=>{clearData();$('loginPanel').hidden=!!user;$('logout').hidden=!user;if(!user){status('로그인해 주세요.');return;}
 if(!viewer&&!A.owner(user)){$('loginPanel').hidden=false;status('관리자 계정이 아닙니다. 로그아웃 후 관리자 아이디로 로그인해 주세요.',true);return;}
 $('accessLabel').textContent=viewer?'화주 조회 전용':'TS3PL 관리자';run(async()=>{await load();await loadAccounts();});
});
$('from').value=C.today().slice(0,7)+'-01';$('to').value=C.today();resetEntry();
setInterval(()=>{if(!document.hidden&&A.auth.currentUser&&(viewer||A.owner(A.auth.currentUser)))run(load);},60000);

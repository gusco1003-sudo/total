(function(){
 'use strict';
 const K=KoreaInventory,el=id=>document.getElementById(id),html=esc,number=money;
 let sourceRows=[],mapping=null,draftRows=[],workbook=null,page=0,lastPreview=null,editingShipment=null,editingReceipt=null;
 const options=(selected='',blank=false)=>(blank?'<option value="">품목 선택</option>':'')+K.catalog.map(p=>'<option value="'+p.id+'"'+(p.id===selected?' selected':'')+'>'+p.name+'</option>').join('');
 const palletText=r=>{const groups=new Map();for(const qty of r.palletQty)groups.set(qty,(groups.get(qty)||0)+1);return [...groups].map(([qty,count])=>number(qty)+K.product(r.product).unit+' × '+count+' PLT').join(' + ');};
 const lineText=lines=>lines.map(l=>K.product(l.product).name+' '+number(l.qty)+K.product(l.product).unit).join(' · ');
 const managed=e=>K.isManagedEntry(data,e);
 const root=document.createElement('div');root.id='kpInventoryApp';
 root.innerHTML=`
 <section class="panel kp-inventory" aria-labelledby="inventoryTitle">
  <div class="panelhead"><h3 id="inventoryTitle">품목별 재고</h3><span class="tag" id="inventorySummary">서버 자료 확인 중</span></div>
  <div class="tablewrap"><table><thead><tr><th>품목</th><th class="num">현재 수량</th><th class="num">보관 파렛트</th><th class="num">입고 예정</th><th class="num">예정분 입고 후</th></tr></thead><tbody id="productStockBody"></tbody></table></div>
  <div class="kp-inline"><p class="muted" id="emptyPalletHint"></p><button id="releaseEmptyBtn" data-inventory-mutation hidden style="display:none">빈 파렛트 실제 출고</button><button id="inventoryExportBtn">품목 재고 CSV</button></div>
  <details class="kp-details"><summary>빈 파렛트 자동 차감 근거</summary><div class="tablewrap"><table><thead><tr><th>품목</th><th>파렛트</th><th>비워진 날짜</th><th>보관료 제외 시작일</th></tr></thead><tbody id="storageDeductionBody"></tbody></table></div></details>
  <p class="notice">피킹리스트는 먼저 입고한 파렛트부터 상품 수량을 차감합니다. 상품 수량이 0이 된 파렛트는 비워진 다음 날부터 보관료에서 자동 제외됩니다. 별도 버튼을 누를 필요가 없습니다. 입고 예정분은 입고 확정일부터 계산합니다.</p>
 </section>
 <section class="panel" aria-labelledby="plannedReceiptTitle">
  <div class="panelhead"><h3 id="plannedReceiptTitle">입고 예정 / 품목 입고</h3><span class="tag">2026.10.15 예정분 등록</span></div>
  <div class="kp-inline"><div><label for="receiptConfirmDate">실제 입고일</label><input type="date" id="receiptConfirmDate"></div><p class="muted">예정일 이후 실제 입고를 확인한 품목의 ‘입고 확정’을 누르세요.</p></div>
  <div class="tablewrap"><table><thead><tr><th>예정일</th><th>품목</th><th>파렛트별 수량</th><th class="num">총 수량</th><th class="num">PLT</th><th>상태 / 처리</th></tr></thead><tbody id="plannedReceiptBody"></tbody></table></div>
  <details class="kp-details"><summary>추가 입고 / 입고 예정 등록</summary>
   <form id="productReceiptForm"><div class="row"><div><label for="receiptMode">등록 구분</label><select id="receiptMode"><option value="actual">실제 입고</option><option value="planned">입고 예정</option></select></div><div><label for="receiptDate">입고일 / 예정일</label><input type="date" id="receiptDate" required></div><div><label for="receiptProduct">품목</label><select id="receiptProduct">${options()}</select></div></div>
    <div class="row kp-space"><div class="wide"><label for="receiptPalletQty">파렛트별 수량 (쉼표로 구분)</label><input id="receiptPalletQty" required placeholder="예: 120,120,116"></div><div class="wide"><label for="receiptNote">메모</label><input id="receiptNote" maxlength="200" placeholder="적재 상태, 품목 입고 내용"></div><button type="button" id="receiptEditCancel" hidden>수정 취소</button><button class="primary" id="receiptSubmit" data-inventory-mutation>입고 등록</button></div><p class="muted">DE)클래식8kg·DE)어트랙8kg·DE)울트라8kg 기준 120개/PLT, 3호 상자 480매/PLT. 실제 적재 수량을 파렛트마다 입력하세요.</p>
   </form>
  </details>
  <details class="kp-details"><summary>품목 입고 내역</summary><div class="tablewrap"><table><thead><tr><th>입고일</th><th>품목</th><th>수량 / 파렛트</th><th>처리</th></tr></thead><tbody id="productReceiptHistory"></tbody></table></div></details>
 </section>

 <section class="panel" id="returnPanel" aria-labelledby="returnsTitle">
 <div class="panelhead"><h3 id="returnsTitle">반품 등록 / 재고 복원</h3><span class="tag" id="returnPeriodFee"></span></div>
 <form id="returnForm"><div class="row"><div><label for="returnDate">반품 입고일</label><input id="returnDate" type="date" required></div><div><label for="returnTracking">반품 송장번호 (선택)</label><input id="returnTracking" maxlength="100"></div></div>
 <div id="returnLines"></div><button id="returnAddLine" type="button">품목 추가</button>
 <div class="row kp-space"><div><label for="returnParcels">반품 송장 수 (박스 수)</label><input id="returnParcels" type="number" min="1" max="1000000" step="1" value="1" required></div><div><label for="returnJeju">제주 송장 수</label><input id="returnJeju" type="number" min="0" step="1" value="0" required></div><div><label for="returnNote">반품 메모</label><input id="returnNote" maxlength="200"></div></div>
 <p class="notice" id="returnPreview" role="status"></p><button class="primary" data-inventory-mutation>반품 등록 · 재고 및 비용 반영</button></form>
 <p class="muted">반품비는 송장당 택배비 2,900원 + 500원 = 3,400원(부가세 별도)입니다. 상품 2개/박스로 송장 수를 제안하며 실제 박스 수로 수정할 수 있습니다. 제주 송장은 3,000원 추가됩니다. 상품 재고만 복원하며 3호 상자는 자동 복원하지 않습니다. 새 파렛트가 필요한 경우 입고비 없이 해당 일부터 보관료가 적용됩니다.</p>
 <div class="tablewrap"><table><thead><tr><th>입고일</th><th>품목 / 수량</th><th>송장 수</th><th>반품비</th><th>처리</th></tr></thead><tbody id="returnHistory"></tbody></table></div></section>
 <section class="panel" aria-labelledby="pickingTitle">
  <div class="panelhead"><h3 id="pickingTitle">택배 피킹리스트 / 품목 차감</h3><button id="pickingTemplateBtn">입력 양식 CSV</button></div>
  <div class="row"><div><label for="pickingDate">택배 출고일</label><input type="date" id="pickingDate"></div><div class="wide"><label for="pickingFile">피킹리스트 파일 (.xlsx, .xls, .csv)</label><input type="file" id="pickingFile" accept=".xlsx,.xls,.csv"></div><div id="pickingSheetWrap" hidden><label for="pickingSheet">시트 선택</label><select id="pickingSheet"></select></div></div>
  <details class="kp-details"><summary>엑셀 표 붙여넣기 / CSV 직접 입력</summary><label for="pickingPaste">운송장번호, 품목, 수량이 있는 표를 붙여넣으세요.</label><textarea id="pickingPaste" rows="5" placeholder="운송장번호,품목,수량,배송주소&#10;12345678901,DE)울트라8kg,2,제주특별자치도 제주시 ..."></textarea><button id="pickingPasteBtn">붙여넣은 표 읽기</button></details>
  <div id="pickingMapping" hidden><div class="row kp-space"><div><label for="pickingHeaderRow">제목 행 번호</label><input type="number" id="pickingHeaderRow" min="1" step="1"></div><div><label for="trackingColumn">운송장 / 배송키 열</label><select id="trackingColumn"></select></div><div id="productColumnWrap"><label for="productColumn">품목 열</label><select id="productColumn"></select></div><div id="qtyColumnWrap"><label for="qtyColumn">수량 열</label><select id="qtyColumn"></select></div><div><label for="addressColumn">배송주소 열</label><select id="addressColumn"></select></div><button id="pickingRemapBtn">열 적용</button></div><p id="pickingFormatHint" class="muted"></p></div>
  <div id="pickingDraftWrap" hidden><p class="muted">인식된 품목과 개수를 확인하세요. 선택되지 않은 품목은 직접 지정할 수 있습니다. 수량은 상품 개수이며 세트 구성 수량은 직접 반영하세요.</p><div class="tablewrap"><table><thead><tr><th>원본 행</th><th>운송장 / 배송키</th><th>원본 품목</th><th>차감 품목</th><th class="num">수량</th><th>배송주소</th></tr></thead><tbody id="pickingDraftBody"></tbody></table></div><div class="kp-inline"><button id="pickingPreviousBtn">이전</button><span id="pickingPageLabel" class="muted"></span><button id="pickingNextBtn">다음</button><button id="pickingClearBtn">입력 비우기</button></div></div>
  <div id="pickingResult" class="notice" role="status" aria-live="polite">파일 또는 표를 읽으면 차감할 품목과 택배비를 미리 확인할 수 있습니다.</div>
  <label class="kp-check" hidden style="display:none"><input type="checkbox" id="pickingReleaseEmpty">빈 파렛트 보관료 자동 차감</label><p class="muted">파렛트가 비워지면 다음 날부터 보관료가 자동 차감됩니다. 출고 취소 시 재고와 보관료도 함께 재계산됩니다.</p>
  <button class="primary" id="pickingApplyBtn" data-inventory-mutation disabled>출고 확정 · 재고 차감</button>
  <p class="muted">송장 1건당 택배비 2,900원, 제주 배송은 송장당 3,000원 추가(부가세 별도), 3호 상자 1매가 자동 반영됩니다. 같은 송장에 여러 상품이 있어도 한 건으로 계산합니다. 이미 등록한 송장은 다시 차감하지 않습니다.</p>
  <form id="shipmentDateEditor" class="notice" hidden><strong id="shipmentEditLabel"></strong><div class="row"><div><label for="shipmentEditDate">출고일</label><input type="date" id="shipmentEditDate" required></div><button type="submit" class="primary" data-inventory-mutation>택배 수정 저장</button><button type="button" id="shipmentEditCancel">수정 취소</button></div><label for="shipmentEditRows">송장별 품목 내역</label><textarea id="shipmentEditRows" rows="8" required></textarea><p class="muted">한 줄에 송장번호, 품목 코드, 수량, 배송지역을 쉼표로 구분해 입력하세요. 배송지역은 제주, 제주 외 또는 빈칸입니다. 품목 코드 ${K.catalog.map(p=>p.id+' ('+p.name+')').join(' · ')}</p></form>
  <details class="kp-details"><summary>택배 출고 / 빈 파렛트 출고 내역</summary><div class="tablewrap"><table><thead><tr><th>일자</th><th>구분</th><th>품목 / 수량</th><th class="num">건수 / PLT</th><th>처리</th></tr></thead><tbody id="productShipmentHistory"></tbody></table></div></details>
 </section>`;
 document.querySelector('main>.grid').before(root);
 for(const id of ['returnDate','receiptConfirmDate','receiptDate','pickingDate'])el(id).value=today();
 el('returnDate').max=today();el('receiptConfirmDate').max=today();el('pickingDate').max=today();el('receiptDate').max=today();
 function active(){return ready&&!storageBlocked&&!busy&&!loading&&!!data.inventory;}
 function controls(){const locked=!active();for(const b of document.querySelectorAll('#kpInventoryApp [data-inventory-mutation], #logsBody [data-inventory-mutation]'))b.disabled=locked||b.dataset.date>today();el('releaseEmptyBtn').disabled=locked||!data.inventory||!K.snapshot(data,today()).pallets.some(p=>!p.remaining&&!p.released);el('pickingApplyBtn').disabled=locked||!lastPreview||!(lastPreview.parcelCount||lastPreview.addressUpdates.length);}
 function render(){
  if(!ready||!data.inventory){el('productStockBody').innerHTML='<tr><td colspan="5" class="empty">'+(ready?'품목 재고 초기화를 확인하고 있습니다.':'서버 자료를 확인하고 있습니다.')+'</td></tr>';el('inventorySummary').textContent='서버 확인 중';controls();return;}
  const inv=data.inventory,state=K.snapshot(data,today());
  el('inventorySummary').textContent='현재 '+number(state.rows.reduce((n,p)=>n+p.pallets,0))+' PLT · 예정 '+number(state.rows.reduce((n,p)=>n+p.plannedPallets,0))+' PLT';
  el('productStockBody').innerHTML=state.rows.map(p=>'<tr><td><strong>'+p.name+'</strong><div class="muted">기준 '+p.standard+p.unit+'/PLT</div></td><td class="num kp-qty">'+number(p.qty)+'<small> '+p.unit+'</small></td><td class="num">'+p.pallets+' PLT'+(p.empty?'<div class="muted">빈 파렛트 '+p.empty+'개 포함</div>':'')+'</td><td class="num">'+number(p.plannedQty)+p.unit+' / '+p.plannedPallets+' PLT</td><td class="num">'+number(p.qty+p.plannedQty)+p.unit+'</td></tr>').join('');
  const empty=state.rows.reduce((n,p)=>n+p.empty,0);el('emptyPalletHint').textContent='보관료는 파렛트가 비워진 다음 날부터 자동 차감 · 오늘 비워져 내일부터 제외되는 파렛트 '+empty+'개';
  el('storageDeductionBody').innerHTML=K.storageDeductions(data).map(p=>'<tr><td>'+K.product(p.product).name+'</td><td>'+html((state.pallets.find(x=>x.id===p.palletId)?.date||'')+' 입고 · '+(Number(p.palletId.slice(p.palletId.lastIndexOf('-')+1))+1)+'번')+'</td><td>'+p.emptiedOn+'</td><td>'+p.date+'</td></tr>').join('')||'<tr><td colspan="4">아직 비워진 파렛트가 없습니다.</td></tr>';
  const plans=inv.plans.filter(p=>!p.cancelled).sort((a,b)=>a.date.localeCompare(b.date));
  el('plannedReceiptBody').innerHTML=plans.map(p=>'<tr><td>'+p.date+'</td><td>'+K.product(p.product).name+'</td><td class="kp-wrap">'+palletText(p)+(p.note?'<div class="muted">'+html(KoreaProductNames.format(p.note))+'</div>':'')+'</td><td class="num">'+number(p.palletQty.reduce((n,q)=>n+q,0))+K.product(p.product).unit+'</td><td class="num">'+p.palletQty.length+'</td><td>'+(p.receivedId?'<span class="tag">입고 완료</span>':'<button class="primary" data-inventory-mutation data-date="'+p.date+'" data-confirm-plan="'+p.id+'">입고 확정</button> <button data-inventory-mutation data-cancel-plan="'+p.id+'">예정 취소</button>')+'</td></tr>').join('')||'<tr><td colspan="6" class="empty">입고 예정 내역이 없습니다.</td></tr>';
  el('productReceiptHistory').innerHTML=[...inv.receipts].reverse().map(r=>'<tr><td>'+r.date+'</td><td>'+K.product(r.product).name+'</td><td>'+number(r.palletQty.reduce((n,q)=>n+q,0))+K.product(r.product).unit+' / '+r.palletQty.length+' PLT</td><td>'+(r.openingEntryId?'기존 입고분':r.cancelled?'취소됨':'<button data-inventory-mutation data-edit-receipt="'+r.id+'">수정</button> <button class="danger" data-inventory-mutation data-cancel-receipt="'+r.id+'">삭제</button>')+'</td></tr>').join('');
  const history=[...inv.shipments.map(s=>({id:s.id,date:s.date,type:'택배',canEdit:true,lines:lineText(aggregate(s.packages.flatMap(p=>p.lines)))+'<br><span class="muted">기본 '+number(K.shipmentFees(s).baseFee)+'원 + 제주 '+K.shipmentFees(s).jejuCount+'건 '+number(K.shipmentFees(s).jejuFee)+'원</span><details class="kp-shipment-detail"><summary>송장별 내역 보기</summary>'+s.packages.map(p=>'<div><strong>'+html(p.tracking)+'</strong><br>'+lineText(p.lines)+(p.address?'<br>'+html(p.address)+(K.isJeju(p.address)?' <span class="tag">제주 +3,000원</span>':''):p.destinationRegion?'<br><span class="tag">'+(p.destinationRegion==='jeju'?'제주 +3,000원':'제주 외 지역')+'</span>':p.jejuReviewed?'':'<br><span class="muted">배송주소 미등록</span>')+'</div>').join('')+'</details>',qty:s.packages.length+'건',cancelled:s.cancelled,attr:'data-cancel-shipment'})),...inv.releases.map(r=>({id:r.id,date:r.date,type:'기존 수동 출고',lines:'수동 출고 이력 · 보관료는 비워진 다음 날부터 자동 차감',qty:r.palletIds.length+' PLT',cancelled:r.cancelled,attr:'data-cancel-release'}))].sort((a,b)=>b.date.localeCompare(a.date));
  el('productShipmentHistory').innerHTML=history.map(s=>'<tr><td>'+s.date+'</td><td>'+s.type+'</td><td class="kp-wrap">'+s.lines+'</td><td class="num">'+s.qty+'</td><td>'+(s.cancelled?'취소됨':(s.canEdit?'<button data-inventory-mutation data-edit-shipment="'+s.id+'">수정</button> ':'')+'<button data-inventory-mutation '+s.attr+'="'+s.id+'">삭제</button>')+'</td></tr>').join('')||'<tr><td colspan="5" class="empty">택배 출고 내역이 없습니다.</td></tr>';
  for(const cell of el('logsBody').querySelectorAll('td:last-child')){
   const id=cell.querySelector('[data-edit]')?.dataset.edit,entry=data.entries.find(e=>e.id===id);
   if(!entry||!managed(entry))continue;
   const [kind,ref]=(entry.inventoryRef||'').split(':');
   const actions={
    shipment:[['edit-shipment','수정'],['cancel-shipment','삭제']],
    receipt:[['edit-receipt','수정'],['cancel-receipt','삭제']],
    return:[['cancel-return','반품 취소']],
    release:[['cancel-release','삭제']]
   }[kind];
   cell.innerHTML=actions?actions.map(([action,label])=>'<button data-inventory-mutation data-'+action+'="'+html(ref)+'">'+label+'</button>').join(' '):'<span class="muted">재고 기준 내역</span>';
  }
  el('returnPeriodFee').textContent='조회기간 반품비 '+number(result.returnFee||0)+'원';
  el('returnHistory').innerHTML=[...(inv.returns||[])].sort((a,b)=>b.date.localeCompare(a.date)).map(r=>'<tr><td>'+r.date+'</td><td>'+lineText(r.lines)+(r.tracking?'<br>송장 '+html(r.tracking):'')+(r.note?'<br>'+html(r.note):'')+'</td><td>'+number(r.parcelCount)+'건</td><td>'+number(K.returnFee(r))+'원'+(r.cancelled?' (취소)':'')+'</td><td>'+(r.cancelled?'취소됨':'<button data-inventory-mutation data-cancel-return="'+r.id+'">반품 취소</button>')+'</td></tr>').join('')||'<tr><td colspan="5" class="empty">등록된 반품이 없습니다.</td></tr>';
  returnPreview();previewSummary();controls();
 }
 function aggregate(lines){const totals={};for(const l of lines)totals[l.product]=(totals[l.product]||0)+l.qty;return Object.entries(totals).map(([product,qty])=>({product,qty}));}
 async function save(operation,message){if(!active())return toast('서버 연결과 저장 상태를 먼저 확인해 주세요.');try{const next=operation();if(await commit(next)){toast(message);render();return true;}}catch(e){toast(e.message);el('pickingResult').textContent=e.message;}return false;}
 async function handleAction(event){const b=event.target.closest('button');if(!b||!active())return;const id=crypto.randomUUID();
  if(b.dataset.editShipment){
   const shipment=data.inventory.shipments.find(s=>s.id===b.dataset.editShipment&&!s.cancelled);if(!shipment)return;
   editingShipment={id:shipment.id,base:K.stableSignature(shipment)};
   el('shipmentEditLabel').textContent=shipment.date+' 출고 · 송장 '+shipment.packages.length+'건 수정';
   el('shipmentEditDate').value=shipment.date;el('shipmentEditDate').max=today();
   el('shipmentEditRows').value=shipment.packages.flatMap(p=>{
    const region=K.packageIsJeju(p)?'제주':p.destinationRegion||p.address||p.jejuReviewed?'제주 외':'';
    return p.lines.filter(l=>l.product!=='box3'||l.qty!==1||p.lines.length===1).map(l=>[p.tracking,l.product,l.qty,region].join(','));
   }).join('\n');
   el('shipmentDateEditor').hidden=false;el('shipmentDateEditor').scrollIntoView({behavior:'smooth',block:'center'});el('shipmentEditDate').focus({preventScroll:true});
  }
  else if(b.dataset.editReceipt){
   const r=data.inventory.receipts.find(r=>r.id===b.dataset.editReceipt&&!r.cancelled&&!r.openingEntryId);if(!r)return;
   editingReceipt={id:r.id,base:K.stableSignature(r)};
   el('receiptMode').value='actual';el('receiptMode').disabled=true;el('receiptDate').max=today();el('receiptDate').value=r.date;
   el('receiptProduct').value=r.product;el('receiptPalletQty').value=r.palletQty.join(',');el('receiptNote').value=r.note;
   el('receiptSubmit').textContent='입고 수정 저장';el('receiptEditCancel').hidden=false;
   el('productReceiptForm').closest('details').open=true;el('productReceiptForm').scrollIntoView({behavior:'smooth',block:'center'});el('receiptDate').focus({preventScroll:true});
  }
  else if(b.dataset.cancelReturn&&confirm('반품을 취소하면 복원된 상품 재고와 반품비가 함께 취소됩니다. 취소할까요?'))await save(()=>K.cancelReturn(data,b.dataset.cancelReturn),'반품 재고와 반품비를 취소했습니다.');
  else if(b.dataset.confirmPlan)await save(()=>K.confirmPlan(data,b.dataset.confirmPlan,id,el('receiptConfirmDate').value,today()),'품목 입고를 확정했습니다. 입고비와 보관료에 반영되었습니다.');
  else if(b.dataset.cancelPlan&&confirm('이 입고 예정을 취소할까요? 현재 재고와 보관료는 유지됩니다.'))await save(()=>K.cancelPlan(data,b.dataset.cancelPlan),'입고 예정을 취소했습니다.');
  else if(b.dataset.cancelReceipt&&confirm('이 품목 입고를 취소할까요? 관련 상품 출고가 있으면 취소할 수 없습니다.'))await save(()=>K.cancelReceipt(data,b.dataset.cancelReceipt),'품목 입고와 해당 입고비를 취소했습니다.');
  else if(b.dataset.cancelShipment&&confirm('이 피킹리스트로 확정한 송장 전체를 취소하고 상품·상자 재고와 택배비를 되돌릴까요?'))await save(()=>K.cancelShipment(data,b.dataset.cancelShipment),'택배 출고를 취소하고 재고를 복원했습니다.');
  else if(b.dataset.cancelRelease&&confirm('빈 파렛트 출고 처리를 취소하고 보관 수량으로 되돌릴까요?'))await save(()=>K.cancelRelease(data,b.dataset.cancelRelease),'빈 파렛트 출고를 취소했습니다.');
 }
 root.addEventListener('click',handleAction);
 el('logsBody').addEventListener('click',handleAction);
 el('shipmentDateEditor').onsubmit=async event=>{
  event.preventDefault();if(!editingShipment)return;
  const {id,base}=editingShipment,date=el('shipmentEditDate').value;
  const rows=el('shipmentEditRows').value.trim().split(/\r?\n/).filter(line=>line.trim()).map(line=>{
   const [tracking,product,qty,region='',...extra]=line.split(',').map(value=>value.trim());
   return {tracking,product,qty,region:extra.length?'invalid':({'제주':'jeju','제주 외':'other','':''})[region]};
  });
  if(await save(()=>K.editShipment(data,id,date,rows,base,today()),'택배 내역을 수정하고 재고와 정산을 다시 계산했습니다.'))el('shipmentEditCancel').click();
 };
 el('shipmentEditCancel').onclick=()=>{editingShipment=null;el('shipmentDateEditor').hidden=true;};
 function resetReceipt(){
  editingReceipt=null;el('receiptMode').disabled=false;el('receiptSubmit').textContent='입고 등록';el('receiptEditCancel').hidden=true;
  el('receiptPalletQty').value='';el('receiptNote').value='';
 }
 el('receiptEditCancel').onclick=resetReceipt;
 el('productReceiptForm').onsubmit=async event=>{
  event.preventDefault();
  const r={id:editingReceipt?.id||crypto.randomUUID(),date:el('receiptDate').value,product:el('receiptProduct').value,palletQty:el('receiptPalletQty').value.split(/[,\s]+/).filter(Boolean).map(Number),note:el('receiptNote').value.trim()};
  const planned=el('receiptMode').value==='planned';
  if(await save(()=>editingReceipt?K.editReceipt(data,r,editingReceipt.base,today()):planned?K.addPlan(data,r):K.addReceipt(data,r,today()),
   editingReceipt?'입고를 수정하고 재고와 정산을 다시 계산했습니다.':planned?'품목 입고 예정을 저장했습니다.':'품목 입고를 저장했습니다.'))resetReceipt();
 };
 el('receiptMode').onchange=()=>{if(el('receiptMode').value==='actual')el('receiptDate').max=today();else el('receiptDate').removeAttribute('max');};
 el('releaseEmptyBtn').onclick=async()=>{const count=K.snapshot(data,today()).pallets.filter(p=>!p.remaining&&!p.released).length;if(confirm('빈 파렛트 '+count+'개를 오늘 실제 출고 처리할까요? 오늘부터 보관료에서 제외합니다.'))await save(()=>K.releaseEmpty(data,today(),crypto.randomUUID(),today()),'빈 파렛트 실제 출고를 반영했습니다.');};
 function showMapping(){el('pickingMapping').hidden=!sourceRows.length;if(!sourceRows.length)return;el('pickingHeaderRow').value=mapping.header+1;const cols=sourceRows[mapping.header]||[];const colOptions='<option value="-1">열 선택</option>'+cols.map((name,i)=>'<option value="'+i+'">'+(i+1)+'열 · '+html(String(name))+'</option>').join('');for(const [id,key] of [['trackingColumn','tracking'],['productColumn','product'],['qtyColumn','qty'],['addressColumn','address']]){el(id).innerHTML=colOptions;el(id).value=String(mapping[key]??-1);}el('productColumnWrap').hidden=!!mapping.wide;el('qtyColumnWrap').hidden=!!mapping.wide;el('pickingFormatHint').textContent=mapping.wide?'품목별 수량 열 형식으로 인식했습니다.':'제목 행과 운송장/배송키, 품목, 수량 열을 확인하세요.';}
 function readSource(rows){sourceRows=rows;mapping=K.detectHeader(rows);showMapping();try{draftRows=K.parsePickingRows(rows,mapping);page=0;showDraft();}catch(e){draftRows=[];showDraft();el('pickingResult').textContent=e.message;}}
 function showDraft(){el('pickingDraftWrap').hidden=!draftRows.length;const from=page*100;el('pickingDraftBody').innerHTML=draftRows.slice(from,from+100).map((r,i)=>'<tr><td>'+r.rowNo+'</td><td><input aria-label="'+r.rowNo+'행 운송장" data-draft-index="'+(from+i)+'" data-field="tracking" value="'+html(r.tracking)+'"></td><td class="kp-wrap">'+html(r.originalName)+'</td><td><select aria-label="'+r.rowNo+'행 품목" data-draft-index="'+(from+i)+'" data-field="product">'+options(r.product,true)+'</select></td><td><input type="number" min="1" step="1" aria-label="'+r.rowNo+'행 수량" data-draft-index="'+(from+i)+'" data-field="qty" value="'+(Number.isFinite(r.qty)?r.qty:'')+'"></td><td><input aria-label="'+r.rowNo+'행 배송주소" data-draft-index="'+(from+i)+'" data-field="address" value="'+html(r.address||'')+'"></td></tr>').join('');el('pickingPageLabel').textContent=(from+1)+'~'+Math.min(from+100,draftRows.length)+' / '+number(draftRows.length)+'행';el('pickingPreviousBtn').disabled=page===0;el('pickingNextBtn').disabled=from+100>=draftRows.length;previewSummary();}
 function previewSummary(){lastPreview=null;const target=el('pickingResult');target.classList.remove('warn');if(!draftRows.length){target.textContent='파일 또는 표를 읽으면 차감할 품목과 택배비를 미리 확인할 수 있습니다.';el('pickingApplyBtn').disabled=true;return;}try{if(!data.inventory)throw Error('서버의 품목 재고를 먼저 확인해 주세요.');lastPreview=K.previewShipment(data,draftRows,el('pickingDate').value,today());const p=lastPreview;target.innerHTML='<strong>신규 송장 '+number(p.parcelCount)+'건 · 기존 송장 '+number(p.skipped)+'건 제외</strong><br>'+lineText(p.totals)+'<br>택배비 '+number(p.fee)+'원 (기본 '+number(p.baseFee)+'원 + 제주 '+p.jejuCount+'건 '+number(p.jejuFee)+'원, 부가세 별도)'+(p.addressUpdates.length?'<br>기존 송장 주소 보완 '+p.addressUpdates.length+'건 · 추가 재고 차감 없음 · 추가요금 '+number(p.addressUpdateFee)+'원':'')+(p.unknownAddressCount?'<br>배송주소 없는 신규 송장 '+p.unknownAddressCount+'건은 제주 자동 판정이 불가합니다. 주소를 입력하세요.':'')+' · 이번 피킹으로 빈 파렛트 '+p.freed.length+'개'+(p.parcelCount||p.addressUpdates.length?'':'<br>모두 이미 등록되어 추가 차감하지 않습니다.');el('pickingApplyBtn').disabled=!active()||!(p.parcelCount||p.addressUpdates.length);}catch(e){target.textContent=e.message;target.classList.add('warn');el('pickingApplyBtn').disabled=true;}}
 el('pickingDraftBody').onchange=event=>{const t=event.target;if(t.dataset.draftIndex===undefined)return;draftRows[Number(t.dataset.draftIndex)][t.dataset.field]=t.dataset.field==='qty'?Number(t.value):t.value;previewSummary();};
 el('pickingDate').onchange=previewSummary;
 el('pickingRemapBtn').onclick=()=>{try{const header=Number(el('pickingHeaderRow').value)-1;if(!Number.isInteger(header)||header<0||header>=sourceRows.length)throw Error('제목 행 번호를 확인해 주세요.');mapping={header,tracking:Number(el('trackingColumn').value),product:Number(el('productColumn').value),qty:Number(el('qtyColumn').value),address:Number(el('addressColumn').value)};const detected=K.detectHeader([sourceRows[header]]);if(detected.wide&&mapping.product<0&&mapping.qty<0)mapping.wide=detected.wide;draftRows=K.parsePickingRows(sourceRows,mapping);page=0;showMapping();showDraft();}catch(e){draftRows=[];showDraft();el('pickingResult').textContent=e.message;}};
 function invalidateMapping(){draftRows=[];page=0;showDraft();el('pickingResult').textContent='열 설정이 변경되었습니다. ‘열 적용’을 눌러 차감 수량을 다시 확인해 주세요.';}
 for(const id of ['trackingColumn','productColumn','qtyColumn','addressColumn'])el(id).onchange=invalidateMapping;
 el('pickingHeaderRow').onchange=()=>{invalidateMapping();const header=Number(el('pickingHeaderRow').value)-1;if(Number.isInteger(header)&&header>=0&&header<sourceRows.length){mapping={...K.detectHeader([sourceRows[header]]),header};showMapping();}};
 el('pickingPasteBtn').onclick=()=>{try{workbook=null;el('pickingSheetWrap').hidden=true;readSource(K.parseDelimited(el('pickingPaste').value));}catch(e){clearDraft();el('pickingResult').textContent=e.message;}};
 function clearDraft(){sourceRows=[];draftRows=[];mapping=null;workbook=null;lastPreview=null;page=0;el('pickingFile').value='';el('pickingPaste').value='';el('pickingMapping').hidden=true;el('pickingSheetWrap').hidden=true;el('pickingReleaseEmpty').checked=false;showDraft();}
 el('pickingFile').onchange=async()=>{const file=el('pickingFile').files[0];if(!file)return;try{if(file.size>20*1024*1024)throw Error('피킹리스트 파일은 20MB 이하로 입력해 주세요.');const buffer=await file.arrayBuffer();if(/\.csv$/i.test(file.name)){let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}catch{text=new TextDecoder('euc-kr').decode(buffer);}workbook=null;el('pickingSheetWrap').hidden=true;readSource(K.parseDelimited(text));return;}if(!window.XLSX)throw Error('엑셀 읽기 도구를 불러오지 못했습니다. 새로고침하거나 표를 붙여넣어 주세요.');workbook=XLSX.read(buffer,{type:'array',cellFormula:false});el('pickingSheet').innerHTML=workbook.SheetNames.map(name=>'<option>'+html(name)+'</option>').join('');el('pickingSheetWrap').hidden=workbook.SheetNames.length<2;readSheet();}catch(e){clearDraft();el('pickingResult').textContent=e.message;}};
 function readSheet(){if(!workbook)return;readSource(XLSX.utils.sheet_to_json(workbook.Sheets[el('pickingSheet').value],{header:1,raw:false,defval:'',blankrows:true}));}
 el('pickingSheet').onchange=readSheet;
 el('pickingClearBtn').onclick=clearDraft;el('pickingPreviousBtn').onclick=()=>{page--;showDraft();};el('pickingNextBtn').onclick=()=>{page++;showDraft();};
 el('pickingApplyBtn').onclick=async()=>{const date=el('pickingDate').value,release=el('pickingReleaseEmpty').checked,rows=JSON.parse(JSON.stringify(draftRows));if(await save(()=>K.ship(data,rows,date,crypto.randomUUID(),today()),'택배 출고를 저장하고 상품·상자 재고를 차감했습니다.')){clearDraft();el('pickingResult').textContent='택배 출고 저장 완료 · 상품 재고와 송장당 3호 상자 1매, 택배비가 반영되었습니다.';}};
 el('pickingTemplateBtn').onclick=()=>download('한국프로바이던스_피킹리스트_양식.csv','\uFEFF운송장번호,품목,수량,배송주소\r\n','text/csv;charset=utf-8');
 el('inventoryExportBtn').onclick=()=>{if(!ready||!data.inventory)return toast('서버 자료를 확인해 주세요.');const rows=[['기준일',today()],['품목','현재 수량','단위','보관 PLT','입고 예정 수량','예정 PLT'],...K.snapshot(data,today()).rows.map(p=>[p.name,p.qty,p.unit,p.pallets,p.plannedQty,p.plannedPallets])];download('한국프로바이던스_품목재고_'+today()+'.csv','\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');};

 let returnId=crypto.randomUUID(),returnCountManual=false;
 function returnLine(){const row=document.createElement('div');row.className='row kp-space';row.innerHTML='<div><label>반품 품목<select data-return-product>'+K.catalog.filter(p=>p.id!=='box3').map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join('')+'</select></label></div><div><label>상품 수량 (개)<input data-return-qty type="number" min="1" max="1000000" step="1" required></label></div><button type="button" data-return-remove>품목 삭제</button>';el('returnLines').append(row);}
 function returnRecord(){return {id:returnId,date:el('returnDate').value,lines:[...el('returnLines').children].map(row=>({product:row.querySelector('[data-return-product]').value,qty:Number(row.querySelector('[data-return-qty]').value)})),parcelCount:Number(el('returnParcels').value),jejuCount:Number(el('returnJeju').value),tracking:el('returnTracking').value.trim(),note:el('returnNote').value.trim()};}
 function returnPreview(){if(!ready||!data.inventory)return;try{const r=returnRecord();if(!r.lines.some(l=>l.qty)){el('returnPreview').textContent='품목과 상품 개수를 입력하면 복원할 재고와 반품비를 확인할 수 있습니다.';return;}const p=K.previewReturn(data,r,today());el('returnPreview').textContent=lineText(r.lines)+' 재고 복원 · 송장 '+r.parcelCount+'건 · 반품비 '+number(p.fee)+'원 (부가세 별도) · 추가 보관 '+p.palletsAdded+' PLT';}catch(e){el('returnPreview').textContent=e.message;}}
 el('returnAddLine').onclick=()=>{returnLine();returnPreview();};
 el('returnLines').onclick=e=>{if(e.target.hasAttribute('data-return-remove')){if(el('returnLines').children.length>1)e.target.parentElement.remove();updateReturnCount();}};
 function updateReturnCount(){if(!returnCountManual){const qty=returnRecord().lines.reduce((n,l)=>n+l.qty,0);el('returnParcels').value=Math.max(1,Math.ceil(qty/2));}returnPreview();}
 el('returnLines').oninput=updateReturnCount;el('returnLines').onchange=updateReturnCount;
 el('returnParcels').oninput=()=>{returnCountManual=true;returnPreview();};
 for(const id of ['returnDate','returnJeju','returnTracking','returnNote'])el(id).oninput=returnPreview;
 el('returnForm').onsubmit=async event=>{event.preventDefault();const r=returnRecord();if(await save(()=>K.addReturn(data,r,today()),'반품을 등록하고 상품 재고와 반품비를 반영했습니다.')){returnId=crypto.randomUUID();returnCountManual=false;el('returnForm').reset();el('returnDate').value=today();el('returnLines').replaceChildren();returnLine();render();}};
 returnLine();
 el('openReturns').onclick=()=>{el('returnPanel').scrollIntoView({behavior:'smooth',block:'start'});el('returnDate').focus({preventScroll:true});};
 window.KoreaInventoryUI={render,controls,hasDraft:()=>!!(returnRecord().lines.some(l=>l.qty)||el('returnNote').value||el('returnTracking').value||editingShipment||editingReceipt||draftRows.length||el('receiptPalletQty').value||el('receiptNote').value)};
 render();
})();

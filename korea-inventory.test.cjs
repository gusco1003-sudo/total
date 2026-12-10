'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const K=require('./korea-inventory-core.js'),XLSX=require('./vendor/xlsx-0.20.3.full.min.js');
const engine=fs.readFileSync(__dirname+'/korea-providence.html','utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const context={module:{exports:{}}};vm.runInNewContext(engine+'\nmodule.exports={initialData,calculate,validateData};',context);const E=context.module.exports;
const initial=()=>JSON.parse(JSON.stringify(E.initialData()));
// Keep legacy-policy fixtures to verify previously saved documents still load.
const seeded=()=>{const d=K.seed(initial());delete d.inventory.storagePolicy;return d;};
function arrived(){let d=seeded();for(const p of d.inventory.plans)d=K.confirmPlan(d,p.id,'receipt-'+p.product,'2026-10-15','2026-10-15');return d;}
const stock=(d,p)=>K.snapshot(d,'2026-10-15').rows.find(x=>x.id===p);
const row=(tracking,product,qty)=>({tracking,product,qty});
test('return restores units, charges per parcel, preserves boxes and cancels atomically',()=>{
 let d=K.ship(K.enableAutoStorage(arrived()),[row('out-return','classic',2)],'2026-10-15','out-return','2026-10-16');
 const before=JSON.stringify(d),r={id:'return-1',date:'2026-10-16',lines:[{product:'classic',qty:2}],parcelCount:1,jejuCount:0,tracking:'R1',note:''};
 const p=K.previewReturn(d,r,'2026-10-16');assert.equal(p.fee,3400);assert.equal(p.palletsAdded,0);
 const n=K.addReturn(d,r,'2026-10-16');assert.equal(JSON.stringify(d),before);assert.equal(K.snapshot(n,'2026-10-16').rows.find(p=>p.id==='classic').qty,836);assert.equal(K.snapshot(n,'2026-10-16').rows.find(p=>p.id==='box3').qty,479);
 assert.equal(E.calculate(n,'2026-10-16','2026-10-16').returnFee,3400);assert.deepEqual(K.addReturn(n,r,'2026-10-16'),n);assert.throws(()=>K.addReturn(n,{...r,id:'duplicate'},'2026-10-16'),/송장/);
 const cancelled=K.cancelReturn(n,r.id);assert.equal(E.calculate(cancelled,'2026-10-16','2026-10-16').returnFee,0);assert.equal(K.snapshot(cancelled,'2026-10-16').rows.find(p=>p.id==='classic').qty,834);
});
test('return overflow adds storage pallets without a second inbound handling fee',()=>{
 const d=K.enableAutoStorage(arrived()),n=K.addReturn(d,{id:'overflow',date:'2026-10-16',lines:[{product:'ultra',qty:121}],parcelCount:61,jejuCount:1,note:''},'2026-10-16');
 const fees=E.calculate(n,'2026-10-16','2026-10-16');assert.equal(fees.inFee,0);assert.equal(fees.inQty,2);assert.equal(fees.returnFee,61*3400+3000);assert.equal(fees.balance,32);E.validateData(n);
 assert.throws(()=>K.addReturn(d,{id:'bad',date:'2026-10-16',lines:[{product:'ultra',qty:0}],parcelCount:1},'2026-10-16'));
});
test('return cancellation is blocked when subsequent shipments require the restored units',()=>{
 let d=K.enableAutoStorage(arrived());d=K.addReturn(d,{id:'dependent',date:'2026-10-16',lines:[{product:'classic',qty:10}],parcelCount:5,note:''},'2026-10-17');d=K.ship(d,[row('dependent-out','classic',846)],'2026-10-17','dependent-out','2026-10-17');const before=JSON.stringify(d);assert.throws(()=>K.cancelReturn(d,'dependent'),/부족/);assert.equal(JSON.stringify(d),before);
});
test('Jeju is recognized from destination prefixes, not unrelated mainland street names',()=>{
 for(const address of ['제주특별자치도 제주시 연동','제주도 서귀포시','제주시 한림읍','서귀포시 대정읍','[63000] 제주특별자치도 제주시'])assert.equal(K.isJeju(address),true);
 for(const address of ['경기도 고양시 제주식당','서울특별시 제주로 12','',null])assert.equal(K.isJeju(address),false);
});
test('a multi-product Jeju waybill adds exactly 3000 once and stores only its region',()=>{
 const rows=[{...row('jeju','classic',2),address:'제주특별자치도 제주시 테스트길 10'},{...row('jeju','ultra',2),address:'제주특별자치도 제주시 테스트길 10'}];
 const preview=K.previewShipment(arrived(),rows,'2026-10-15','2026-10-15');assert.equal(preview.parcelCount,1);assert.equal(preview.jejuCount,1);assert.equal(preview.fee,5900);
 const d=K.ship(arrived(),rows,'2026-10-15','jeju','2026-10-15'),p=d.inventory.shipments[0].packages[0];assert.equal(p.destinationRegion,'jeju');assert.equal(p.address,undefined);
 const fees=E.calculate(d,'2026-10-15','2026-10-15');assert.equal(fees.parcelFee,5900);assert.equal(fees.jejuFee,3000);
 assert.equal(K.previewShipment(d,rows,'2026-10-15','2026-10-15').fee,0);
});
test('reimporting addresses updates historical fees without repeating stock deductions or moving dates',()=>{
 const original=K.ship(arrived(),[row('address','classic',2)],'2026-10-15','address','2026-10-16');
 const rows=[{...row('address','classic',2),address:'서귀포시 테스트길 10'}];const p=K.previewShipment(original,rows,'2026-10-16','2026-10-16');
 assert.equal(p.parcelCount,0);assert.equal(p.addressUpdates.length,1);assert.equal(p.addressUpdateFee,3000);
 const d=K.ship(original,rows,'2026-10-16','not-created','2026-10-16');assert.equal(d.inventory.shipments.length,1);assert.equal(d.inventory.shipments[0].date,'2026-10-15');assert.equal(stock(d,'classic').qty,834);assert.equal(stock(d,'box3').qty,479);
 assert.equal(E.calculate(d,'2026-10-15','2026-10-15').parcelFee,5900);assert.deepEqual(original.inventory.shipments[0].packages[0].address,undefined);
});
test('changing a shipment date moves Jeju charges and next-day storage between months without changing stock',()=>{
 let d=K.ship(K.enableAutoStorage(arrived()),[{...row('date-jeju','ultra',120),address:'제주시 연동'}],'2026-11-30','date-jeju','2026-12-02');const before=JSON.parse(JSON.stringify(d));
 d=K.changeShipmentDate(d,'date-jeju','2026-12-01','2026-12-02');assert.equal(before.inventory.shipments[0].date,'2026-11-30');assert.deepEqual(d.inventory.shipments[0].packages,before.inventory.shipments[0].packages);
 assert.equal(E.calculate(d,'2026-11-01','2026-11-30').parcelFee,0);assert.equal(E.calculate(d,'2026-12-01','2026-12-02').parcelFee,5900);
 assert.equal(K.storageDeductions(d)[0].date,'2026-12-02');assert.equal(K.snapshot(d,'2026-12-02').rows.find(r=>r.id==='ultra').qty,2400);
 assert.throws(()=>K.changeShipmentDate(d,'date-jeju','2026-12-03','2026-12-02'),/처리일/);
 assert.throws(()=>K.changeShipmentDate(d,'date-jeju','2026-09-01','2026-12-02'),/부족/);
 assert.equal(E.calculate(K.cancelShipment(d,'date-jeju'),'2026-12-01','2026-12-02').parcelFee,0);
});
test('automatic storage date correction remains possible after an old manual empty-pallet action',()=>{
 let d=K.ship(arrived(),[row('legacy-date','ultra',120)],'2026-11-03','legacy-date','2026-12-02');d=K.releaseEmpty(d,'2026-11-03','old-manual','2026-12-02');d=K.enableAutoStorage(d);
 d=K.changeShipmentDate(d,'legacy-date','2026-11-05','2026-12-02');assert.equal(K.storageDeductions(d)[0].date,'2026-11-06');assert.equal(d.inventory.releases[0].date,'2026-11-03');
});
test('picking address columns are retained and contradictory addresses are rejected',()=>{
 const rows=K.parsePickingRows(K.parseDelimited('운송장번호,품목,수량,받는분 주소\n0001,울트라,2,제주시 연동'));
 assert.equal(rows[0].address,'제주시 연동');assert.equal(K.previewShipment(arrived(),rows,'2026-10-15','2026-10-15').jejuCount,1);
 assert.throws(()=>K.previewShipment(arrived(),[{...row('conflict','classic',1),address:'제주시 연동'},{...row('conflict','ultra',1),address:'서울시 강남구'}],'2026-10-15','2026-10-15'),/배송주소/);
});
test('new inventories enable automatic next-day storage exclusion',()=>{
 assert.equal(K.autoStorage(K.seed(initial())),true);
});
test('automatic storage includes the emptying day and excludes the next day without a button',()=>{
 let d=K.enableAutoStorage(arrived());d=K.ship(d,[row('auto-1','ultra',120)],'2026-10-15','auto-1','2026-10-15');
 assert.equal(stock(d,'ultra').pallets,21);assert.equal(K.snapshot(d,'2026-10-16').rows.find(p=>p.id==='ultra').pallets,20);
 assert.equal(E.calculate(d,'2026-10-15','2026-10-15').storageFee,21000);
 assert.equal(E.calculate(d,'2026-10-16','2026-10-16').storageFee,20300);
 assert.equal(d.inventory.releases.length,0);assert.equal(d.entries.filter(e=>e.inventoryRef?.startsWith('auto-empty:')).length,1);
 assert.deepEqual(K.rebuild(d),d);
});
test('automatic deduction is undone by shipment cancellation and respects partial pallets',()=>{
 let d=K.enableAutoStorage(arrived());d=K.ship(d,[row('partial','classic',719)],'2026-10-15','partial','2026-10-15');
 assert.equal(K.storageDeductions(d).filter(p=>p.product==='classic').length,5);
 d=K.ship(d,[row('last','classic',1)],'2026-10-16','last','2026-10-16');
 assert.equal(K.storageDeductions(d).filter(p=>p.product==='classic').length,6);
 assert.equal(K.snapshot(d,'2026-10-17').rows.find(p=>p.id==='classic').pallets,1);
 d=K.cancelShipment(d,'last');assert.equal(K.storageDeductions(d).filter(p=>p.product==='classic').length,5);
 assert.equal(K.snapshot(d,'2026-10-17').rows.find(p=>p.id==='classic').qty,117);
});
test('manual releases are retained as history without double deduction, regardless of button date',()=>{
 for(const releaseDay of ['2026-10-15','2026-10-20']){
  let legacy=K.ship(arrived(),[row('release','ultra',120)],'2026-10-15','release','2026-10-20');
  legacy=K.releaseEmpty(legacy,releaseDay,'manual','2026-10-20');const original=JSON.parse(JSON.stringify(legacy));
  const d=K.enableAutoStorage(legacy);assert.deepEqual(legacy,original);assert.deepEqual(d.inventory.releases,legacy.inventory.releases);
  const outs=d.entries.filter(e=>e.type==='OUT');assert.equal(outs.length,1);assert.equal(outs[0].date,'2026-10-16');assert.equal(outs[0].qty,1);
  assert.equal(K.snapshot(d,'2026-10-15').rows.find(p=>p.id==='ultra').pallets,21);
  assert.equal(E.calculate(d,'2026-10-16','2026-10-20').storageFee,5*29*700);
 }
});
test('month-end emptying is billed on the final day and excluded from the first day of next month',()=>{
 let d=K.enableAutoStorage(arrived());d=K.ship(d,[row('month-end','ultra',120)],'2026-10-31','month-end','2026-10-31');
 assert.equal(K.storageDeductions(d)[0].date,'2026-11-01');
 assert.equal(E.calculate(d,'2026-10-31','2026-10-31').storageFee,30*700);
 assert.equal(E.calculate(d,'2026-11-01','2026-11-01').storageFee,29*700);
 assert.throws(()=>K.previewShipment(d,[row('month-end','ultra',119)],'2026-10-31','2026-10-31'),/수량이 다릅니다/);
});
test('opening products and planned pallets do not alter any existing settlement entry or fee',()=>{
 const original=initial(),d=K.seed(original);assert.deepEqual(d.entries,original.entries);assert.equal(E.calculate(d,'2026-10-01','2026-10-14').storageFee,196000);assert.equal(E.calculate(d,'2026-10-01','2026-10-14').total,215600);assert.equal(stock(d,'ultra').qty,2400);assert.equal(stock(d,'ultra').pallets,20);assert.equal(stock(d,'classic').qty,0);assert.equal(stock(d,'classic').plannedQty,836);assert.equal(K.snapshot(d).rows.reduce((n,p)=>n+p.plannedPallets,0),10);assert.deepEqual(K.seed(d),d);
});
test('scheduled receipt cannot be confirmed before its date',()=>{
 assert.throws(()=>K.confirmPlan(seeded(),'planned-20261015-classic','r1','2026-10-14','2026-10-14'),/예정일 이전/);assert.throws(()=>K.confirmPlan(seeded(),'planned-20261015-classic','r1','2026-10-15','2026-10-14'),/처리일/);
});
test('receipt confirmations add exactly 10 pallets, 836/120/120/480 units and contract fees',()=>{
 const d=arrived();assert.equal(stock(d,'classic').qty,836);assert.equal(stock(d,'attract').qty,120);assert.equal(stock(d,'ultra').qty,2520);assert.equal(stock(d,'box3').qty,480);assert.equal(K.snapshot(d,'2026-10-15').rows.reduce((n,p)=>n+p.pallets,0),30);const r=E.calculate(d,'2026-10-01','2026-10-15');assert.equal(r.inFee,50000);assert.equal(r.storageFee,217000);assert.equal(r.total,293700);assert.equal(E.calculate(d,'2026-10-01','2026-10-14').total,215600);assert.throws(()=>K.confirmPlan(d,'planned-20261015-classic','r2','2026-10-15','2026-10-15'),/이미 입고/);E.validateData(d);
});
test('one waybill with several product rows charges once and deducts one box',()=>{
 const d=arrived(),rows=[row('000-123','ultra',2),row('000123','classic',3),row('000123','ultra',1)],before=JSON.parse(JSON.stringify(d));const p=K.previewShipment(d,rows,'2026-10-15','2026-10-15');assert.deepEqual(d,before);assert.equal(p.parcelCount,1);assert.equal(p.fee,2900);assert.equal(p.totals.find(x=>x.product==='box3').qty,1);const saved=K.ship(d,rows,'2026-10-15','s1','2026-10-15');assert.equal(stock(saved,'ultra').qty,2517);assert.equal(stock(saved,'classic').qty,833);assert.equal(stock(saved,'box3').qty,479);assert.equal(E.calculate(saved,'2026-10-15','2026-10-15').parcelFee,2900);E.validateData(saved);
});
test('reimported waybills are skipped; changed quantities on the same key are rejected',()=>{
 const rows=[row('000123','ultra',2)],d=K.ship(arrived(),rows,'2026-10-15','s1','2026-10-15');const p=K.previewShipment(d,rows,'2026-10-15','2026-10-15');assert.equal(p.skipped,1);assert.equal(p.parcelCount,0);assert.throws(()=>K.ship(d,rows,'2026-10-15','s2','2026-10-15'),/이미 등록/);assert.throws(()=>K.previewShipment(d,[row('000123','ultra',3)],'2026-10-15','2026-10-15'),/수량이 다릅니다/);
});
test('explicit box rows do not double-consume packaging',()=>{
 const d=K.ship(arrived(),[row('1','ultra',1),row('1','box3',1)],'2026-10-15','s1','2026-10-15');assert.equal(stock(d,'box3').qty,479);assert.throws(()=>K.previewShipment(d,[row('2','ultra',1),row('2','box3',2)],'2026-10-15','2026-10-15'),/송장 1건당 1매/);
});
test('short stock and unreceived plans cannot be dispatched; document stays unchanged',()=>{
 const d=seeded(),before=JSON.parse(JSON.stringify(d));assert.throws(()=>K.ship(d,[row('1','classic',1)],'2026-10-14','s1','2026-10-14'),/부족/);assert.deepEqual(d,before);assert.throws(()=>K.ship(arrived(),[row('1','classic',837)],'2026-10-15','s1','2026-10-15'),/부족/);assert.throws(()=>K.ship(arrived(),[row('1','ultra',0)],'2026-10-15','s1','2026-10-15'),/정수/);
});
test('empty pallets remain billable until actual release and then stop that same day',()=>{
 let d=arrived();d=K.ship(d,[row('1','ultra',119)],'2026-10-15','s1','2026-10-15');assert.equal(stock(d,'ultra').empty,0);d=K.ship(d,[row('2','ultra',1)],'2026-10-15','s2','2026-10-15');assert.equal(stock(d,'ultra').empty,1);assert.equal(stock(d,'ultra').pallets,21);assert.equal(E.calculate(d,'2026-10-15','2026-10-15').storageFee,21000);d=K.releaseEmpty(d,'2026-10-15','release-1','2026-10-15');assert.equal(stock(d,'ultra').pallets,20);assert.equal(E.calculate(d,'2026-10-15','2026-10-15').storageFee,20300);assert.throws(()=>K.cancelShipment(d,'s2'),/빈 파렛트 출고/);d=K.cancelRelease(d,'release-1');d=K.cancelShipment(d,'s2');assert.equal(stock(d,'ultra').qty,2401);assert.equal(stock(d,'box3').qty,479);E.validateData(d);
});
test('shipment cancellation restores product and box stock and removes its fee',()=>{
 let d=K.ship(arrived(),[row('1','classic',120)],'2026-10-15','s1','2026-10-15','release-1');assert.equal(stock(d,'classic').pallets,6);d=K.cancelRelease(d,'release-1');d=K.cancelShipment(d,'s1');assert.equal(stock(d,'classic').qty,836);assert.equal(stock(d,'box3').qty,480);assert.equal(E.calculate(d,'2026-10-15','2026-10-15').parcelFee,0);assert.equal(d.inventory.shipments[0].cancelled,true);E.validateData(d);
});
test('receipts that underpin shipments cannot be removed; opening entry stays protected',()=>{
 const d=K.ship(arrived(),[row('1','classic',5)],'2026-10-15','s1','2026-10-15');assert.throws(()=>K.cancelReceipt(d,'receipt-classic'),/부족/);assert.throws(()=>K.cancelReceipt(d,'opening-ultra'),/기초 입고/);const changed=seeded();changed.entries[0].qty=19;assert.throws(()=>K.normalize(changed),/기초 재고/);assert.equal(K.isManagedEntry(d,d.entries[0]),true);
});
test('Firebase omitted empty arrays normalize without losing planned receipts',()=>{
 const d=seeded();delete d.inventory.shipments;delete d.inventory.releases;const normalized=K.normalize(d);assert.deepEqual(normalized.inventory.shipments,[]);assert.equal(normalized.inventory.plans.length,4);const reversed=Object.fromEntries(Object.entries(normalized.inventory).reverse());assert.equal(K.stableSignature(normalized.inventory),K.stableSignature(reversed));
});
test('tab and quoted CSV inputs preserve shipment keys; ambiguous products need a selection',()=>{
 const labels=require('./korea-product-names.js');
 const renamed=K.parsePickingRows(K.parseDelimited('운송장번호,품목,수량\n001,DE)클래식8kg,1\n002,DE)울트라8kg,1\n003,DE)어트랙8kg,1'));
 assert.deepEqual(renamed.map(r=>r.product),['classic','ultra','attract']);
 assert.equal(labels.format('클래식 836개 · 울트라 120개 · 어트랙 120개'),'DE)클래식8kg 836개 · DE)울트라8kg 120개 · DE)어트랙8kg 120개');
 assert.equal(labels.format('DE)울트라8kg'),'DE)울트라8kg');
 assert.equal(K.previewShipment(arrived(),renamed,'2026-10-15','2026-10-15').parcelCount,3);
 const tab=K.parsePickingRows(K.parseDelimited('제목\n운송장번호\t상품명\t수량\n000123\t울트라\t2'));assert.equal(tab[0].tracking,'000123');assert.equal(tab[0].product,'ultra');const csv=K.parsePickingRows(K.parseDelimited('운송장번호,품목,수량\r\n000123,"클래식, 제품",2\r\n'));assert.equal(csv[0].product,'classic');assert.equal(K.matchProduct('클래식+울트라'), '');assert.throws(()=>K.previewShipment(arrived(),[row('1','',1)],'2026-10-15','2026-10-15'),/품목/);
});
test('wide picking list and workbook reading preserve per-product quantities',()=>{
 const aoa=[['운송장번호','클래식','어트랙','울트라'],['000123',2,0,3]],ws=XLSX.utils.aoa_to_sheet(aoa),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'피킹');const bytes=XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),read=XLSX.read(bytes),rows=XLSX.utils.sheet_to_json(read.Sheets['피킹'],{header:1,raw:false,defval:''}),parsed=K.parsePickingRows(rows);assert.equal(parsed.length,2);assert.equal(parsed[0].tracking,'000123');const p=K.previewShipment(arrived(),parsed,'2026-10-15','2026-10-15');assert.equal(p.parcelCount,1);assert.equal(p.totals.find(l=>l.product==='classic').qty,2);assert.equal(p.totals.find(l=>l.product==='ultra').qty,3);assert.equal(p.totals.find(l=>l.product==='box3').qty,1);
});

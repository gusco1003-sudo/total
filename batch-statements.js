'use strict';
const MonthlyBills=(()=>{
 const fmt=v=>v.toLocaleString('ko-KR'), won=v=>fmt(v)+'원', short=d=>d.slice(5).replace('-','.'), sum=(a,f)=>a.reduce((s,r)=>s+f(r),0);
 const rules={
 neulbom:['택배 · 반품 · 화물 출고','택배는 송장 기준입니다. 제주 추가운임과 반품비는 해당 건만 별도 합산합니다.','화물 출고는 공급가액 5,000원에 부가세를 더한 5,500원입니다.'],
 riseup:['택배 · 작업비 및 입고','택배와 기본 작업비는 송장당 3,000원입니다. 보관료는 없습니다.','2026년 12월 24일 출고부터 세트 포함 에어핏 1개당 300원이 추가됩니다.'],
 hestia:['포장 수량별 택배비','송장별 포장 수량에 따라 단가를 적용하고 지역 추가운임은 별도로 집계합니다.'],
 jette:['파렛트 보관과 상하차','입고일부터 출고 당일까지 보관료를 계산합니다. 출고분은 다음 날부터 빠집니다.'],
 taeyang3c:['파렛트 보관과 상하차','여러 품목을 함께 실은 파렛트는 한 장으로 계산합니다. 입고와 출고는 각각 집계합니다.'],
 jinjubulgyosa:['컨테이너 하차와 출고 방식별 정산','컨테이너 하차는 회차별 등록 금액을 적용하고 제주 추가운임은 따로 표시합니다.','보관료는 일별 보관 파렛트 수량을 기준으로 계산합니다.'],
 counton:['보관 · 택배 및 화물 출고','출고 방식과 품목에 따라 등록된 작업비와 운임을 합산합니다.'],
 lunox:['보관 및 출고 작업','큰 램프의 재고는 송장 5건당 1박스 기준입니다. 운임은 출고 기록에 따라 합산합니다.'],
 koreaprovidence:['보관 · 입고 · 택배 및 반품','택배와 반품은 각각의 단가를 적용합니다. 제주 추가운임은 해당 건만 집계합니다.'],
 jeongsu:['픽업과 출고','배차 횟수와 처리 건수를 구분해 계산합니다.'],
 nineblackkitchen:['파렛트 보관과 입출고','보관료는 입고일과 출고일을 포함하고 출고분은 다음 날부터 차감합니다.'],
 sbnutrition:['보관 및 입출고 작업','입고 예정 건을 제외하고 실제 입출고 기록을 기준으로 계산합니다.'],
 fcmaterial:['보관과 상하차','일별 보관 파렛트 수와 실제 입출고 작업을 구분해 계산합니다.']
 };
 function charges(key,rows){
  const list=[];
  for(const r of rows){
   const date=r.date;
   function add(title,amount,qty=0,unit='',hint=''){
    if(!Number.isFinite(amount))throw Error('금액을 확인해 주세요.');
    if(amount)list.push({date,title,amount,qty:Number(qty)||0,unit,hint});
   }
   if(key==='neulbom'){
    const eth=r.ethanol_parcel_boxes||0, base=r.parcel_boxes-eth;
    const plus=r.europlus_parcel_boxes||0;
    add('유록스',(base-plus)*2400,base-plus,'박스');add('유로플러스',plus*2400,plus,'박스'); add('에탄올 워셔액',eth*2800,eth,'박스');
    add('제주 추가운임',r.jeju_amount||0,r.jeju_boxes,'건'); add('반품',r.return_invoices*2500,r.return_invoices,'건');
    add('화물 출고',Math.round(r.cargo_supply*1.1),r.cargo_count,'건'); continue;
   }
   const {kind:k,amount:a,qty:q,extra:x}=r;
   if(!a)continue;
   if(k==='보관료'){add(k,a,q,' PLT');continue;}
   if(k==='컨테이너 하차'){add(k,a,1,'회',short(date)+' · '+(x===40?'40FT':'20FT')+(r.mixed?' 혼적':'')+' 1회 ('+fmt(q)+' PLT 입고)');continue;}
   if(k==='택배'&&key==='riseup'&&a>=3000*q&&q>0&&(a-3000*q)%300===0){
    add('택배 · 기본 작업',3000*q,q,'건');add('에어핏 추가 작업',a-3000*q,(a-3000*q)/300,'개');continue;
   }
   if(k==='큰램프 출고'||k==='작은램프 출고'){add(k,a,1,'회 청구');continue;}
   if(k==='추가비용'||k==='추가 작업'||k==='화물 운송비'||k==='제주 운송'||k==='직접 수령'){
    add(k,a,0,'',short(date)+' · 해당일 등록 금액');continue;
   }
   if(k==='포장'){add(fmt(q)+'개 포장',a,1,'건');continue;}
   if(k==='택배'||k==='반품'){
    const jeju=(x||0)*3000;add(k==='택배'?'택배 출고':k,a-jeju,q,'건');add('제주 추가운임',jeju,x,'건');continue;
   }
   add(k,a,q,({'파렛트 입고':' PLT','파렛트 출고':' PLT','박스 출고':'박스','박스 입고':'박스','배차':'회','제주 추가운임':'건'})[k]||'');
  }
  return list;
 }
 function build(c){
  const {key,name,month,end}=c, total=Math.round(c.total), sub=Math.round(c.subtotal),vat=Math.round(c.vat);
  if(!(total>0)||![total,sub,vat].every(Number.isSafeInteger)||sub+vat!==total||end.slice(0,7)!==month)throw Error(name+' 정산 기간과 합계를 확인해 주세요.');
  const items=charges(key,c.rows), value=Math.round(sum(items,r=>r.amount)), gross=key==='neulbom'||(value===total&&vat!==0);
  if(value!==(gross?total:sub)||items.some(r=>r.date<month+'-01'||r.date>end))throw Error(name+' 상세 내역과 합계가 다릅니다. 새로고침 후 확인해 주세요.');
  const days={}, groups=new Map();
  for(const r of items){
   const day=days[r.date]??={date:r.date,qty:0,storage:0,other:0,labels:new Set(),counts:{}};day.labels.add(r.title);day.counts[r.title]=(day.counts[r.title]||0)+r.qty;
   const storage=r.title==='보관료';
   if(storage){day.storage+=r.amount;day.qty+=r.qty;}else day.other+=r.amount;
   const rate=r.qty&&r.unit?Math.round(r.amount/r.qty*1e4)/1e4:0;
   const id=JSON.stringify([r.title,rate,r.hint]);
   const g=groups.get(id)||{title:r.title,rate,qty:0,unit:r.unit,hint:r.hint,amount:0,dates:new Set()};
   g.qty+=r.qty;g.amount+=r.amount;g.dates.add(r.date);groups.set(id,g);
  }
  const details=Object.values(days).sort((a,b)=>a.date.localeCompare(b.date));
  const order=['보관료','컨테이너 하차','파렛트 입고','입고비','박스 입고','유록스','유로플러스','에탄올 워셔액','택배 · 기본 작업','에어핏 추가 작업','큰램프 출고','작은램프 출고','택배 출고','제주 추가운임','반품','박스 출고','파렛트 출고','화물 출고','화물 운송비'];
  const rank=g=>order.indexOf(g.title)<0?100:order.indexOf(g.title);
  const lines=Array.from(groups.values()).sort((a,b)=>rank(a)-rank(b)||a.hint.localeCompare(b.hint)||a.title.localeCompare(b.title)||a.rate-b.rate).map(g=>{
   const n=g.dates.size;
   let basis=g.hint|| (g.rate?fmt(g.qty)+g.unit+' × '+won(g.rate): (n===1?short([...g.dates][0]):n+'일간')+' · 등록 금액 합산');
   if(g.title==='보관료'){
    const fixed=details.filter(d=>g.dates.has(d.date)).every(d=>Math.abs(d.qty*n-g.qty)<1e-6);
    basis=(fixed?fmt(g.qty/n)+' PLT × '+n+'일':'일별 보관 수량 합계')+' × '+won(g.rate)+(fixed?'':' · '+n+'일 합산');
   }
   return [g.title,basis,fmt(Math.round(g.amount))];
  });
  if(key==='jette'){
   const spans=[];
   for(const d of details.filter(d=>d.storage)){
    const prev=spans.at(-1),rate=d.storage/d.qty;
    if(prev&&Date.parse(d.date)-Date.parse(prev.end)===86400000&&prev.qty===d.qty&&prev.rate===rate){
     prev.end=d.date;prev.n++;prev.amount+=d.storage;
    }else spans.push({start:d.date,end:d.date,n:1,qty:d.qty,rate,amount:d.storage});
   }
   if(spans.length&&spans.length<=7){
    const expanded=spans.map(g=>['보관료  '+short(g.start)+(g.n===1?'':' – '+short(g.end)),fmt(g.qty)+' PLT × '+g.n+'일 × '+won(g.rate),fmt(g.amount)]);
    lines.splice(0,lines.filter(l=>l[0]==='보관료').length,...expanded);
   }
  }
  const rule=rules[key]||['일별 보관과 부대 작업','일별 보관 수량과 해당 날짜의 단가를 적용합니다. 추가 작업은 별도로 합산합니다.'];
  return {name,key,month,end,total,sub,vat,gross,value,lines,details,rule};
 }
 const ink='#122f46', muted='#51697f',teal='#006e62',light='#e5f5f1',grey='#e9f0f4';
 function pages(b){
  const sheets=[];
  for(let i=0;i<b.lines.length;i+=10)sheets.push({rows:b.lines.slice(i,i+10),last:i+10>=b.lines.length});
  if(b.details.length>1) sheets.push({daily:true,rows:b.details});
  return sheets.map((sheet,idx)=>{
   const cv=document.createElement('canvas');cv.width=1190;cv.height=1684;
   const p=cv.getContext('2d',{alpha:false});p.scale(2,2);
   function box(x,y,w,h,color,r=0){p.fillStyle=color;p.beginPath();p.roundRect(x,y,w,h,r);p.fill();}
   function t(str,x,y,size=10,bold=0,color=ink,align='left',max=520){
    p.fillStyle=color;p.font=(bold?'700 ':'400 ')+size+'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';p.textAlign=align;p.fillText(str,x,y,max);
   }
   box(0,0,595,842,'white');box(36,30,8,17,teal,1);box(46,30,8,11,ink,1);t('TS3PL',62,45,15,1);t('물류 서비스',124,44,10,0,muted);box(458,26,101,24,light,12);t('예상 정산  /  미확정',508,42,9,1,teal,'center');box(36,61,523,1,grey);
   t(sheet.daily?'일자별 산출 내역':'물류비 정산서'+(idx?'  ·  계속':''),36,99,23,1);
   t(b.month.slice(0,4)+'년 '+Number(b.month.slice(5))+'월',559,96,15,1,ink,'right');
   t('화주',36,125,10,0,muted);t(b.name,70,125,12,1,ink,'left',280);t('정산 기간    '+b.month.replace('-','.')+'.01  –  '+short(b.end),559,125,10,0,muted,'right');
   const basis=b.gross?'부가세 포함':b.vat?'부가세 별도':'부가세 없음', label=b.gross?'부가세 포함 합계':'공급가액 합계';
   const row=(y,h,i)=>box(36,y,523,h,i%2?'#f6f9fb':'white');
   if(!sheet.daily){
    box(36,146,523,88,ink,9);box(297,165,1,50,'#426077');t('예상 합계  ·  부가세 포함',54,172,10,1,'#b5e8e1');t(won(b.total),54,212,26,1,'white','left',227);
    ['공급가액','부가세'].forEach((s,i)=>{t(s,318,179+i*28,10,0,'#d4e4ef');t(won(i?b.vat:b.sub),539,179+i*28,12,1,'white','right')});
    t(b.rule[0],36,266,13,1);t(basis+'   /   원',559,266,10,0,muted,'right');
    box(36,279,523,32,grey);
    function line(values,y,head=false){
     const color=head?muted:ink;t(values[0],46,y,10,head,color,'left',130);t(values[1],186,y,10,head,color,'left',257);t(values[2],549,y,10,1,color,'right',99);
    }
    line(['항목','산출 근거','금액'],299,true);
    let y=311;
    sheet.rows.forEach((r,i)=>{row(y,32,i);line(r,y+20);y+=32;});
    if(sheet.last){box(36,y,523,33,light);t(label,46,y+21,10,1,teal);t(fmt(b.value),549,y+21,11,1,teal,'right');y+=33;}
    y+=18;box(36,y,523,86,'#f1f6f8',6);box(36,y+10,3,66,teal);t('정산 안내',51,y+21,10,1,teal);
    const notes=b.rule.slice(1);if(idx+1<sheets.length)notes.push(sheet.last?'다음 페이지에서 날짜별 산출 내역을 확인할 수 있습니다.':'다음 페이지에 정산 항목이 이어집니다.');
    notes.forEach((s,i)=>t(s,51,y+39+16*i,9.6,0,ink,'left',488));
   }else{
    const has=b.details.some(d=>d.storage);
    const products=b.key==='neulbom'?['유록스','유로플러스','에탄올 워셔액','제주 추가운임','반품','화물 출고']:b.key==='riseup'?['택배 · 기본 작업','에어핏 추가 작업','박스 입고','반품']:null;
    const x=products?(b.key==='neulbom'?[46,139,212,277,325,370,422,549]:[46,165,261,343,424,549]):has?[46,218,322,433,549]:[46,410,549];
    t(b.key==='neulbom'?'제품은 박스 수량입니다. 제주는 택배 중 추가운임 대상 건수입니다.':b.key==='riseup'?'택배와 반품은 건수, 에어핏 추가 작업은 개수로 표시합니다.':'비용이 발생한 날짜만 표시합니다.',36,150,10,0,muted);t(basis+'   /   원',559,150,10,0,muted,'right');
    function cols(a,y,head=false,tot=false){a.forEach((v,i)=>t(v,x[i],9.5+y,9.4,head||tot||i===a.length-1,tot?teal:head?muted:ink,i?'right':'left',i?x[i]-x[i-1]-6:98));}
    box(36,161,523,22,grey);cols(products?(b.key==='neulbom'?['일자','유록스','유로플러스','에탄올','제주','반품','화물','합계']:['일자','택배','에어핏 추가','입고 박스','반품','합계']):has?['일자','보관 파렛트','보관료','입출고 및 기타','합계']:['일자','발생 항목','합계'],166,true);
    let y=183;
    sheet.rows.forEach((r,i)=>{row(y,18,i);const a=[short(r.date)];if(products)a.push(...products.map(k=>fmt(r.counts[k]||0)));else if(has)a.push(r.qty?fmt(r.qty)+' PLT':'–',fmt(r.storage),fmt(r.other));else a.push([...r.labels].join(' · '));a.push(fmt(Math.round(r.storage+r.other)));cols(a,y+3);y+=18;});
    box(36,y,523,25,light);cols(products?['합계',...products.map(k=>fmt(sum(sheet.rows,r=>r.counts[k]||0))),fmt(b.value)]:has?[label,'',fmt(sum(sheet.rows,r=>r.storage)),fmt(sum(sheet.rows,r=>r.other)),fmt(b.value)]:[label,'',fmt(b.value)],y+6,false,true);
   }
   box(36,785,523,1,grey);t('TS3PL     /     '+b.name+'     ·     '+b.end.replaceAll('-','.')+'까지 집계한 예상 정산액입니다.',36,806,9,0,muted,'left',455);t((idx+1)+'  /  '+sheets.length,559,806,10,1,ink,'right');
   return cv;
  });
 }

 const enc=s=>new TextEncoder().encode(s);
 function join(arr){
  const out=new Uint8Array(sum(arr,r=>r.length));let pos=0;
  for(const a of arr){out.set(a,pos);pos+=a.length;}return out;
 }
 function pdf(b,canvases){
  if(!(b.total>0))throw Error('발급 대상이 아닙니다.');
  let pos=0;const chunks=[],offset=[0];
  function push(a){if(typeof a==='string')a=enc(a);chunks.push(a);pos+=a.length;}
  function object(num,...args){offset[num]=pos;push(num+' 0 obj\n');args.forEach(push);push('\nendobj\n');}
  push('%PDF-1.4\n%âãÏÓ\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count '+canvases.length+' /Kids ['+canvases.map((_,i)=>(i*3+3)+' 0 R').join(' ')+'] >>');
  canvases.forEach((cv,i)=>{
   const k=3+i*3,bytes=Uint8Array.from(atob(cv.toDataURL('image/jpeg',.94).split(',')[1]),s=>s.charCodeAt(0));
   if(bytes[0]!==255||bytes[1]!==216)throw Error('페이지를 변환하지 못했습니다.');
   const cmd='q\n595 0 0 842 0 0 cm\n/PageImage Do\nQ\n';
   object(k,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage '+(k+1)+' 0 R >> >> /Contents '+(k+2)+' 0 R >>');
   object(k+1,'<< /Type /XObject /Subtype /Image /Width '+cv.width+' /Height '+cv.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n',bytes,'\nendstream');
   object(k+2,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream');
  });
  const info=offset.length;
  object(info,'<< /Title <FEFF'+(b.month+' '+b.name+' 정산서').split('').map(ch=>ch.charCodeAt(0).toString(16).padStart(4,'0')).join('')+'> /Subject (KRW '+b.total+') /Author (TS3PL) >>');
  const xref=pos;
  push('xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offset.length+' /Root 1 0 R /Info '+info+' 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return join(chunks);
 }
 const table=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
 function crc(a){let v=-1;for(const x of a)v=(v>>>8)^table[(v^x)&255];return (v^-1)>>>0;}
 function zip(files){
  const word=x=>[x&255,(x>>>8)&255],long=x=>[...word(x),...word(x>>>16)];
  const arr=[],dir=[],dt=new Date(),date=((dt.getFullYear()-1980)<<9)|((dt.getMonth()+1)<<5)|dt.getDate(),time=(dt.getHours()<<11)|(dt.getMinutes()<<5)|(dt.getSeconds()>>1);
  let off=0;
  for(const {name,data} of files){
   const fn=enc(name),size=data.length,common=[...word(20),...word(2048),0,0,...word(time),...word(date),...long(crc(data)),...long(size),...long(size),...word(fn.length),0,0];
   const local=new Uint8Array([80,75,3,4,...common,...fn]);
   arr.push(local,data);dir.push(new Uint8Array([80,75,1,2,20,0,...common,0,0,0,0,0,0,0,0,0,0,...long(off),...fn]));off+=local.length+size;
  }
  const count=word(files.length),central=join(dir);
  return join([...arr,central,new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...long(central.length),...long(off),0,0])]);
 }
 function verify(bytes,files){
  const v=new DataView(bytes.buffer),u=i=>v.getUint16(i,true),l=i=>v.getUint32(i,true),decode=(i,n)=>new TextDecoder().decode(bytes.subarray(i,i+n));
  function check(ok){if(!ok)throw Error('ZIP 내부의 업체별 PDF 검사에 실패했습니다.');}
  const end=bytes.length-22;let d=l(end+16);
  check(files.length>0&&l(end)===0x06054b50&&u(end+10)===files.length&&new Set(files.map(f=>f.name)).size===files.length);
  for(const f of files){
   const h=l(d+42),n=u(d+28),start=h+30+n,size=l(d+24),body=bytes.subarray(start,start+size);
   check(l(d)===0x02014b50&&l(h)===0x04034b50&&decode(d+46,n)===f.name&&decode(h+30,n)===f.name&&size===f.data.length&&crc(body)===l(d+16)&&l(d+16)===l(h+14)&&decode(start,5)==='%PDF-'&&decode(start+size-6,5)==='%%EOF');
   d+=46+n;
  }
  check(d===end);
 }
 function save(bytes,name,type){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),120000);
 }
 const filename=b=>b.month+'_'+b.name.replace(/[\\/:*?"<>|]/g,'_')+'_정산서.pdf';
 let busy=false,modal=null;
 function close(){
  if(!modal)return;
  modal.remove();modal=null;document.body.classList.remove('ts-billing');
 }
 async function run(job,status){
  if(busy)return;
  busy=true;
  try{await job();}catch(err){status.textContent='발급 중단 · '+err.message;}finally{busy=false;}
 }
 async function archive(bills,status,allowed){
  if(!bills.length||bills.some(b=>!(b.total>0)))throw Error('발급할 업체를 선택해 주세요.');
  const files=[];
  for(const b of bills){
   status.textContent='PDF 생성 중  '+(files.length+1)+' / '+bills.length+' · '+b.name;
   await new Promise(r=>setTimeout(r,10));
   const canvases=pages(b);
   files.push({name:filename(b),data:pdf(b,canvases)});canvases.forEach(c=>c.width=0);
  }
  const bytes=zip(files);verify(bytes,files);
  if(!allowed())throw Error('조회 조건이 변경되었습니다. 다시 시도해 주세요.');
  const name='TS3PL_'+bills[0].month+'_업체별_정산서.zip';
  save(bytes,name,'application/zip');
  status.textContent=name+' · 개별 PDF '+files.length+'개 검증 완료 · '+won(sum(bills,b=>b.total))+' · 다운로드 요청됨';
 }
 function preview(bills,admin,allowed){
  close();const el=document.createElement('dialog');modal=el;el.className='ts-modal'+(admin?'':' ts-one');
  el.innerHTML='<div class="ts-head"><strong>물류비 정산서</strong><span></span><button data-close>닫기</button></div><div class="ts-grid">'+
   (admin?'<div class="ts-choose"><input type="search" placeholder="업체 검색" aria-label="업체 검색"><div class="ts-tools"><button data-all>전체 선택</button><button data-none>선택 해제</button></div><div class="ts-list"></div><strong class="ts-sum"></strong><button class="ts-main" data-zip>선택한 업체 ZIP 다운로드</button></div>':'')+
   '<div class="ts-right"><div class="ts-tools"><strong></strong><button data-print>인쇄</button><button class="ts-main" data-pdf>PDF 다운로드</button></div><div class="ts-paper"></div></div></div><div class="ts-status" role="status"></div>';
  document.body.append(el);document.body.classList.add('ts-billing');
  const get=q=>el.querySelector(q),status=get('.ts-status'),paper=get('.ts-paper');
  el.oncancel=e=>{e.preventDefault();if(!busy)close();};get('[data-close]').onclick=()=>{if(!busy)close();};
  get('.ts-head span').textContent=bills[0].month+(admin?'  ·  '+bills.length+'개 업체  ·  0원 제외':'');
  const chosen=new Set(bills);let current,canvases;
  function pick(b){
   current=b;get('.ts-right strong').textContent=b.name+'  ·  '+won(b.total);canvases=pages(b);paper.replaceChildren(...canvases);paper.scrollTop=0;
   el.querySelectorAll('.ts-entry').forEach((r,i)=>r.classList.toggle('ts-active',bills[i]===b));
  }
  if(admin){
   const boxes=[];
   function count(){get('.ts-sum').textContent=chosen.size+'개 선택  ·  '+won(sum([...chosen],b=>b.total));get('[data-zip]').disabled=!chosen.size;}
   bills.forEach(b=>{
    const row=document.createElement('div');row.className='ts-entry';row.innerHTML='<input type="checkbox" checked><button><span></span><b></b></button>';
    const input=row.firstChild;boxes.push(input);input.setAttribute('aria-label',b.name+' 선택');input.onchange=()=>{if(input.checked)chosen.add(b);else chosen.delete(b);count();};
    row.querySelector('span').textContent=b.name;row.querySelector('b').textContent=won(b.total);row.lastChild.onclick=()=>pick(b);get('.ts-list').append(row);
   });
   get('[type=search]').oninput=e=>boxes.forEach((x,i)=>x.parentNode.hidden=!bills[i].name.toLowerCase().includes(e.target.value.trim().toLowerCase()));
   function toggle(yes){boxes.forEach(x=>{x.checked=yes;x.onchange();});}
   get('[data-all]').onclick=()=>toggle(true);get('[data-none]').onclick=()=>toggle(false);
   get('[data-zip]').onclick=()=>run(()=>archive(bills.filter(b=>chosen.has(b)),status,allowed),status);count();
  }
  get('[data-pdf]').onclick=()=>run(()=>{if(!allowed())throw Error('다시 조회해 주세요.');save(pdf(current,canvases),filename(current),'application/pdf');status.textContent=filename(current)+' 다운로드 요청됨';},status);
  get('[data-print]').onclick=()=>{if(allowed())window.print();};
  el.showModal();pick(bills[0]);
 }
 function start(load,status,mode,allowed){
  return run(async()=>{
   status.textContent='정산 내역을 확인하고 있습니다…';
   const records=await load();
   if(!allowed())throw Error('조회 조건이 변경되었습니다. 다시 조회해 주세요.');
   const failed=records.filter(c=>c.error||!Number.isFinite(c.total));
   if(failed.length)throw Error(failed.map(c=>c.name).join(', ')+' 자료를 확인한 후 다시 발급해 주세요.');
   const bills=records.filter(c=>Math.round(c.total)>0).map(build);
   if(!bills.length){status.textContent='발급 대상이 없습니다. 0원 업체는 발급하지 않습니다.';return;}
   status.textContent=bills.length+'개 업체 · '+won(sum(bills,b=>b.total))+' · 부가세 포함';
   if(mode==='zip')await archive(bills,status,allowed);else preview(bills,mode==='select',allowed);
  },status);
 }
 return {start,close};
})();

function monthlySource(c,month,range){
 const key=c.key,m=calcClient(c,month),d=store[key],rows=[];
 const result={key,name:c.name,month,end:range.to,rows,subtotal:m.subtotal,vat:m.vat,total:m.total,error:m.error};
 if(m.error||!m.total)return result;
 const within=date=>date>=range.from&&date<=range.to;
 function push(date,kind,amount,qty=0,extra=0,mixed=false){if(within(date)&&amount)rows.push({date,kind,amount,qty,extra,mixed});}
 if(c.schema==='neulbom')result.rows=m.daily;
 else if(c.schema==='providence'){
  for(const r of Providence.calculate(d,range.from,range.to).daily)push(r.date,'보관료',r.fee,r.balance);
  for(const e of toArray(d.entries))push(e.date,({IN:'파렛트 입고',PARCEL:'택배',RETURN:'반품'})[e.type],KoreaInventory.entryFee(e),e.qty,e.jejuCount||0);
 }else if(c.schema==='wms'){
  for(const [date,qty] of Object.entries(buildDailyStorage(month,d,c.pltMode==='pcs')))push(date,'보관료',num(qty)*c.storageRate,num(qty));
  const names=new Map(toArray(d.inventory).map(i=>[i.id,i.name]));
  for(const l of toArray(d.logs)){
   if(!l?.time)continue;
   const type=String(l.type||'').toUpperCase().trim();
   const name=String(l.itemName||names.get(l.itemId)||'').replaceAll(' ','');
   const label=type.startsWith('IN')||type==='입고'?'입고비':/화물|운송비/.test(name)?'화물 운송비':key==='lunox'&&name.includes('큰램프')?'큰램프 출고':key==='lunox'&&name.includes('작은램프')?'작은램프 출고':key==='counton'?'택배 · 박스 출고':type.includes('PARCEL')||/\[송장\]\s*[0-9][0-9\- ]{5,30}(?=\s*\||$)/.test(l.memo||'')?'택배 출고':'기타 출고';
   push(String(l.time).slice(0,10),label,num(l.fee));
  }
 }else if(['dailyLedger','costLedger'].includes(c.schema)){
  for(const day of m.days)push(day.date,'보관료',day.amount,day.qty);
  for(const w of m.works){
   let label=({inFee:'입고비',outFee:'출고비'})[w.category]||'추가비용';
   if(key==='riseup')label=({inFee:'박스 입고',outFee:'택배',etc:'반품'})[w.category]||label;
   if(key==='hestia'){
    const q=Number((w.desc||'').match(/([1-4])개/)?.[1]);
    if(w.category==='outFee'&&q)label=q+'개 포장';if(w.category==='etc')label='지역 추가운임';
   }
   push(w.date,label,w.amount,w.qty);
  }
 }else if(c.schema==='orders'){
  for(const date of Object.keys(d).filter(x=>isValidDateKey(x)&&within(x))){
   const count=Object.values(d[date]?.files||{}).reduce((s,r)=>s+num(r),0),units=pickupUnits(d[date]);
   push(date,'배차',units*c.pickupFee,units);push(date,'택배',count*c.perItemFee,count);
  }
 }else{
  const st=settingsOf(c);
  for(const seg of calcStorageSettlement(c,range.from,range.to).segments){
   for(let day=seg.start;day<=seg.end;day=new Date(Date.parse(day)+86400000).toISOString().slice(0,10))push(day,'보관료',seg.fee/seg.days,seg.balance);
  }
  for(const e of settlementEvents(c,d)){
   if(!within(e.date))continue;
   const a=eventFee(st,e,key);
   if(e.type==='in'){
    if(st.containerFee)push(e.date,'컨테이너 하차',a,num(e.qty),e.containerSize==='40ft'?40:20,!!e.mixedLoad);
    else push(e.date,'파렛트 입고',a,num(e.qty));
   }else if(e.method==='courier')push(e.date,'택배',a,num(e.count),key==='jinjubulgyosa'?JinjuCourierFees.event(e).jeju:0);
   else if(e.method==='box')push(e.date,'박스 출고',a,num(e.count));
   else push(e.date,'파렛트 출고',a,num(e.qty));
  }
  for(const r of toArray(d.costs))push(r.date,/제주/.test(r.desc)?'제주 운송':/직접/.test(r.desc)?'직접 수령':/화물|운송|운임|배송|용차|차량|배차/.test(r.desc)?'화물 운송비':'추가 작업',num(r.amount));
 }
 return result;
}
function issueMonthlyStatements(mode,key){
 const selector=document.getElementById('monthSelector'),month=selector.value,range=monthRange(month),status=document.getElementById('batchStatus');
 MonthlyBills.start(async()=>{
  if(!range)throw Error('조회 월을 확인해 주세요.');
  for(let i=0;loading&&i<200;i++)await new Promise(resolve=>setTimeout(resolve,100));
  if(loading)throw Error('동기화가 지연되고 있습니다. 잠시 후 다시 시도해 주세요.');
  loading=true;selector.disabled=true;
  try{
   await loadData(false);render();
   return CLIENTS.filter(c=>!key||c.key===key).map(c=>monthlySource(c,month,range));
  }finally{loading=false;selector.disabled=false;}
 },status,mode,()=>selector.value===month);
}
document.getElementById('batchStatements').onclick=()=>issueMonthlyStatements('zip');
document.getElementById('chooseStatements').onclick=()=>issueMonthlyStatements('select');
document.getElementById('detailBody').addEventListener('click',e=>{
 const key=e.target.closest('[data-statement]')?.dataset.statement;
 if(key)issueMonthlyStatements('single',key);
});

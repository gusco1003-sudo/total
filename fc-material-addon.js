// 에프씨머티리얼 전용 페이지와 동일한 정산 자료를 읽습니다.
if(!CLIENTS.some(c=>c.key==='fcmaterial')) CLIENTS.unshift({
 key:'fcmaterial', name:'에프씨머티리얼', emoji:'🏭', accent:'#38bdf8', accentRgb:'56,189,248',
 schema:'settlement', path:'fcmaterial',
 defaults:{unloadFee:5000,storageFee:800,vatRate:0.1},
 desc:'하차·상차 5,000원/PLT · 보관 800원/PLT·일', link:'https://ts3pl-wms.onrender.com/manage/fcmaterial'
});
if(!CLIENTS.some(c=>c.key==='taeyang3c')) CLIENTS.unshift({
 key:'taeyang3c',name:'태양3C',emoji:'📦',accent:'#15803d',accentRgb:'21,128,61',
 schema:'settlement',path:'taeyang3c',defaults:{unloadFee:5000,storageFee:900,vatRate:0.1},
 desc:'입고·출고 각각 5,000원/PLT · 보관 900원/PLT·일',link:'https://ts3pl-wms.onrender.com/manage/taeyang3c'
});
CLIENTS.unshift({key:'hestia',name:'헤스티아',emoji:'📦',accent:'#d97706',accentRgb:'217,119,6',schema:'costLedger',path:'hestia',desc:'송장별 포장·택배비 및 지역 추가운임 · 부가세 별도',link:'https://ts3pl-wms.onrender.com/manage/hestia'});
CLIENTS.unshift({key:'jette',name:'제떼 (JETTE)',emoji:'📦',accent:'#12695c',accentRgb:'18,105,92',schema:'settlement',path:'jette',defaults:{unloadFee:4000,storageFee:1000,vatRate:.1},desc:'입고·출고 각각 4,000원/PLT · 보관 1,000원/PLT·일 · 부가세 별도',link:'https://ts3pl-wms.onrender.com/manage/jette'});
CLIENTS.unshift({key:'riseup',name:'라이즈업',emoji:'📦',accent:'#0d9488',accentRgb:'13,148,136',schema:'costLedger',path:'riseup',desc:'입고 500원/박스 · 택배 3,000원 · 작업비 포함 · 반품 건별 입력 · 부가세 별도',link:'https://ts3pl-wms.onrender.com/manage/riseup'});
async function fetchPortalLedger(key){
 await NeulbomAuth.ready;
 const user=NeulbomAuth.auth.currentUser;
 if(!NeulbomAuth.owner(user))throw Error('관리자 연결이 필요합니다.');
 const token=await user.getIdToken();
 const r=await fetch('https://ts3pl-wms.onrender.com/api/'+key+'/total',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(25000)});
 return {ok:r.ok,status:r.status,json:async()=>{const d=await r.json();if(NeulbomAuth.auth.currentUser?.uid!==user.uid)throw Error('관리자 연결이 해제됐습니다.');return d;}};
}
    async function loadData(showLoader) {
      if (showLoader) {
        document.getElementById('loader').classList.remove('hidden');
        document.getElementById('loader').classList.add('flex');
      }

      const noCache = '?t=' + Date.now();
      const results = await Promise.allSettled(
        CLIENTS.map(c => ['jette','riseup','hestia'].includes(c.key) ? fetchPortalLedger(c.key) : c.key==='taeyang3c' ? fetchNeulbomForTotal('taeyang3c') : c.schema==='neulbom' ? fetchNeulbomForTotal() : fetch(c.dataUrl ? `${c.dataUrl}${noCache}` : `${FIREBASE_BASE}/${c.path}.json${noCache}`, {signal:AbortSignal.timeout(15000)}))
      );

      for (let i = 0; i < CLIENTS.length; i++) {
        const c = CLIENTS[i];
        const r = results[i];
        let json = null, err = null;

        if (r.status !== 'fulfilled') {
          err = r.reason && r.reason.message ? r.reason.message : '네트워크 오류';
        } else if (!r.value.ok) {
          err = 'HTTP ' + r.value.status;
        } else {
          try { json = await r.value.json(); }
          catch (e) { err = '응답 해석 실패'; }
          // Firebase 권한 오류는 200에 {error:"..."} 형태로 오기도 한다.
          if (json && typeof json === 'object' && json.error) { err = String(json.error); json = null; }
        }

        if (!err && ['dailyLedger','costLedger'].includes(c.schema)) {
          try { json = (c.schema==='costLedger'?CostLedger:NewHansol).normalize(json); if(json.app!==c.key)throw Error('거래처 자료를 확인해 주세요.'); }
          catch (e) { err = e.message; json = null; }
        }
        if (!err && c.schema === 'providence') {
          try {
            if (!json) throw new Error('개별 정산프로그램에서 서버 연결을 먼저 완료해 주세요.');
            if (json.entries === undefined) json.entries = [];
            if(KoreaInventory.autoStorage(json))json=KoreaInventory.rebuild(json);
            Providence.validateData(json);
            if (json.vat !== 'exclusive') throw new Error('부가세 별도 10% 자료를 확인해 주세요.');
          } catch (e) { err = e.message; json = null; }
        }
        if (!err && c.schema==='neulbom') {try {json=Neulbom.normalize(json);}catch(e){err=e.message;json=null;}}
        syncErr[c.key] = err;
        store[c.key] = (json && typeof json === 'object') ? json : {};

        if (c.schema === 'wms') patchDailyPlt(store[c.key], c.pltMode === 'pcs');
      }

      calcCache = {};

      if (showLoader) {
        document.getElementById('loader').classList.add('hidden');
        document.getElementById('loader').classList.remove('flex');
      }
    }


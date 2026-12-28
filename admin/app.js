'use strict';
const $=id=>document.getElementById(id);
const statuses=['Новая','В работе','Подтверждена','Отклонена'];
const tariffs={'mini-main':'MINI — основная','mini-low':'MINI — нижняя','standard-main':'STANDARD — основная','standard-low':'STANDARD — нижняя',storage:'Склад',single:'Один предмет'};
const pageSize=25, batchSize=100;
let session=null, refreshPromise=null, generation=0, rows=[], page=0, loading=false;
const pending=new Set();
function notice(message='',error=false){
  $('msg').textContent=message;
  $('msg').dataset.error=String(error);
}
function origin(){
  if(!window.CONFIG?.url || !CONFIG.key) throw new Error('Сначала необходимо подключить базу данных.');
  const url=new URL(CONFIG.url);
  if(url.protocol!=='https:') throw new Error('Для базы данных требуется HTTPS.');
  return url.origin;
}
async function request(path,{method='GET',body,token,prefer,signal}={}){
  const headers={apikey:CONFIG.key};
  if(body!==undefined) headers['Content-Type']='application/json';
  if(token) headers.Authorization='Bearer '+token;
  if(prefer) headers.Prefer=prefer;
  return fetch(origin()+path,{method,headers,credentials:'omit',cache:'no-store',body:body===undefined?undefined:JSON.stringify(body),signal});
}
function takeSession(data){
  if(!data.access_token || !data.refresh_token) throw new Error('Не получен сеанс входа.');
  session={access:data.access_token,refresh:data.refresh_token,expires:Date.now()+Number(data.expires_in||3600)*1000};
}
async function refresh(force=false){
  if(!session) throw new Error('Войдите снова.');
  if(!force && session.expires>Date.now()+60000) return;
  if(refreshPromise) return refreshPromise;
  const g=generation, rt=session.refresh;
  const p=(async()=>{
    const r=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:rt}});
    if(!r.ok) throw new Error('Сеанс истёк. Войдите снова.');
    const d=await r.json();
    if(g===generation) takeSession(d);
  })();
  refreshPromise=p;
  try { await p; } finally { if(refreshPromise===p) refreshPromise=null; }
}
async function api(path,options={}){
  const g=generation;
  await refresh();
  if(g!==generation || !session) throw new Error('Сеанс завершён.');
  let r=await request(path,{...options,token:session.access});
  if(r.status===401){
    await refresh(true);
    if(g!==generation || !session) throw new Error('Сеанс завершён.');
    r=await request(path,{...options,token:session.access});
  }
  return r;
}
function reset(){
  generation++; session=null; refreshPromise=null; rows=[]; page=0; loading=false; pending.clear();
  $('rows').replaceChildren(); $('panel').hidden=true; $('login-box').hidden=false; $('logout').hidden=true;
  $('search').value=''; $('status-filter').value='';
  for(const name of ['all','new','work','confirmed']) $('count-'+name).textContent='0';
}
function filtered(){
  const q=$('search').value.trim().toLocaleLowerCase('ru'), status=$('status-filter').value;
  return rows.filter(r=>(!status||r.status===status)&&(!q||[r.id,r.name,r.contact,r.products,tariffs[r.tariff],r.status].some(v=>String(v??'').toLocaleLowerCase('ru').includes(q))));
}
function render(){
  const data=filtered(), pageCount=Math.max(1,Math.ceil(data.length/pageSize));
  page=Math.min(page,pageCount-1);
  $('count-all').textContent=String(rows.length);
  $('count-new').textContent=String(rows.filter(r=>r.status==='Новая').length);
  $('count-work').textContent=String(rows.filter(r=>r.status==='В работе').length);
  $('count-confirmed').textContent=String(rows.filter(r=>r.status==='Подтверждена').length);
  $('result-count').textContent='Найдено: '+data.length+' из '+rows.length;
  $('page').textContent=(page+1)+' / '+pageCount;
  $('previous').disabled=loading||page===0;
  $('next').disabled=loading||page>=pageCount-1;
  $('refresh').disabled=loading||pending.size>0;
  $('export').disabled=loading||data.length===0||pending.size>0;
  $('rows').replaceChildren();
  $('empty').hidden=loading||data.length>0;
  $('empty').textContent=rows.length?'По выбранным условиям ничего не найдено.':'Заявок пока нет.';
  for(const r of data.slice(page*pageSize,(page+1)*pageSize)){
    const tr=$('rows').insertRow();
    const date=new Date(r.created_at);
    const dateText=Number.isNaN(date.getTime())?'—':date.toLocaleString('ru-RU');
    for(const v of [dateText+'\n№ '+r.id,r.name,r.contact,r.products,tariffs[r.tariff]??r.tariff,r.weeks,r.consent_given?'Принято':'—']) tr.insertCell().textContent=String(v??'');
    const select=document.createElement('select');
    select.setAttribute('aria-label','Статус заявки № '+r.id);
    for(const status of statuses) select.add(new Option(status,status));
    select.value=r.status;
    select.disabled=loading||pending.has(r.id);
    tr.insertCell().append(select);
    select.addEventListener('change',()=>saveStatus(r,select.value));
  }
}
async function load(){
  if(loading||pending.size||!session) return;
  const g=generation;
  loading=true; notice('Загружаем заявки…'); render();
  try{
    const collected=[];
    let cursor=null;
    for(;;){
      const params=new URLSearchParams({select:'id,created_at,name,contact,products,tariff,weeks,status,consent_given,consent_at',order:'id.desc',limit:String(batchSize)});
      if(cursor!==null) params.set('id','lt.'+cursor);
      const r=await api('/rest/v1/applications?'+params);
      if(!r.ok) throw new Error('Не удалось загрузить заявки. Проверьте права доступа.');
      const part=await r.json();
      if(g!==generation) return;
      if(!Array.isArray(part)) throw new Error('Некорректный ответ базы данных.');
      collected.push(...part);
      if(part.length<batchSize) break;
      const nextCursor=String(part[part.length-1].id);
      if(nextCursor===cursor) throw new Error('Не удалось завершить загрузку.');
      cursor=nextCursor;
    }
    rows=collected; page=0; notice('Заявки обновлены.');
  }catch(e){if(g===generation) notice(e.message||'Ошибка загрузки.',true);}
  finally{if(g===generation){loading=false;render();}}
}
async function saveStatus(row,status){
  if(!statuses.includes(status)||pending.has(row.id)||loading||status===row.status) return;
  const g=generation;
  pending.add(row.id); render(); notice('Сохраняем статус…');
  try{
    const r=await api('/rest/v1/applications?'+new URLSearchParams({id:'eq.'+row.id,select:'id,status'}),{method:'PATCH',body:{status},prefer:'return=representation'});
    if(!r.ok) throw new Error('Не удалось сохранить статус.');
    const data=await r.json();
    if(g!==generation) return;
    if(data.length!==1||data[0].status!==status) throw new Error('Статус не подтверждён сервером. Обновите заявки.');
    row.status=data[0].status;
    notice('Статус заявки № '+row.id+' сохранён.');
  }catch(e){if(g===generation) notice(e.message||'Ошибка сохранения.',true);}
  finally{if(g===generation){pending.delete(row.id);render();}}
}
$('login').addEventListener('submit',async e=>{
  e.preventDefault();
  const b=e.target.querySelector('button[type=submit]');
  if(b.disabled||!secureAdmin)return;
  if(!window.CONFIG?.url||!CONFIG.key){notice('Приём заявок ещё не подключён к базе данных.',true);return;}
  b.disabled=true;notice('Выполняется вход…');
  const g=++generation;
  try{
    const d=new FormData(e.target);
    const r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:String(d.get('email')).trim(),password:String(d.get('password'))}});
    if(!r.ok)throw new Error('Не удалось войти. Проверьте email и пароль.');
    const auth=await r.json();
    if(g!==generation)return;
    takeSession(auth);
    const a=await api('/rest/v1/application_admins?select=user_id');
    if(!a.ok||!(await a.json()).length)throw new Error('У этой учётной записи нет доступа администратора.');
    if(g!==generation)return;
    $('login-box').hidden=true; $('logout').hidden=false; $('panel').hidden=false;
    await load();
  }catch(err){
    if(g===generation){reset();notice(err.message||'Ошибка входа.',true);}
  }finally{b.disabled=false;e.target.elements.password.value='';}
});
$('logout').addEventListener('click',async ()=>{
  const token=session?.access;
  reset();notice('Вы вышли из панели.');
  if(token)try{await request('/auth/v1/logout?scope=local',{method:'POST',token});}catch{/* local session already cleared */}
});
$('refresh').addEventListener('click',load);
$('search').addEventListener('input',()=>{page=0;render();});
$('status-filter').addEventListener('change',()=>{page=0;render();});
$('previous').addEventListener('click',()=>{page--;render();});
$('next').addEventListener('click',()=>{page++;render();});
function csvCell(value){
  let s=String(value??'');
  // Prevent formulas (including ones prefixed by whitespace) in spreadsheet apps.
  if(/^[\s\uFEFF]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
$('export').addEventListener('click',()=>{
  const header=['Номер','Дата (местное время)','Имя','Контакт','Товары','Тариф','Недель','Согласие (местное время)','Статус'];
  const records=filtered().map(r=>[r.id,new Date(r.created_at).toLocaleString('ru-RU'),r.name,r.contact,r.products,tariffs[r.tariff]??r.tariff,r.weeks,r.consent_given&&r.consent_at?new Date(r.consent_at).toLocaleString('ru-RU'):'',r.status]);
  const csv='\uFEFF'+[header,...records].map(r=>r.map(csvCell).join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a'); link.href=url; link.download='artterapiya-zayavki.csv'; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});

const secureAdmin=location.protocol==='https:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname);
if(secureAdmin&&window.CONFIG?.url&&CONFIG.key){$('login-fields').disabled=false;}
else{$('login-box').hidden=true;notice('Откройте защищённую HTTPS-версию административной панели.',true);}

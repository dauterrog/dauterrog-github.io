const tariffs=[['mini-main','MINI — основная',250],['mini-low','MINI — нижняя',200],['standard-main','STANDARD — основная',350],['standard-low','STANDARD — нижняя',300],['storage','Склад',150],['single','Один предмет',50]];
const $=id=>document.getElementById(id);
$('tariff').innerHTML=tariffs.map(t=>`<option value="${t[0]}">${t[1]} — ${t[0]==='single'?'от ':''}${t[2]} ₽</option>`).join('');
$('choices').innerHTML=tariffs.map(t=>`<button type="button" class="choice" data-tariff="${t[0]}" aria-pressed="false"><span>${t[1]}</span><b>${t[0]==='single'?'от ':''}${t[2]} ₽ <small>/ нед.</small></b></button>`).join('');
$('choices').onclick=e=> {
    const b=e.target.closest('[data-tariff]');
    if(b) {
        $('tariff').value=b.dataset.tariff;
        calc()
    }
};
for(const [id,delta] of [['minus',-1],['plus',1]])$(id).onclick=()=> {
    $('weeks').value=Math.min(520,Math.max(4,(Number($('weeks').value)||4)+delta));
    calc()
};
function calc() {
    let t=tariffs.find(t=>t[0]===$('tariff').value);
    document.querySelectorAll('.choice').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tariff===t[0])));
    $('summary-name').textContent=t[1];
    $('summary-rate').textContent=(t[0]==='single'?'от ':'')+t[2]+' ₽';
    $('summary-weeks').textContent=Math.max(4,Number($('weeks').value)||4);
    $('total').textContent=(t[0]==='single'?'от ':'')+(t[2]*Math.max(4,Number($('weeks').value)||4)).toLocaleString('ru-RU')+' ₽'
}$('form').oninput=calc;
calc();
const form=$('form'), submit=form.querySelector('button[type=submit]'), msg=$('message');
const secureForm=location.protocol==='https:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname);
let pendingSubmission=null;
submit.disabled=!secureForm||!window.CONFIG?.url||!CONFIG.key;
if(!secureForm) msg.textContent='Для безопасной отправки заявки откройте HTTPS-версию сайта.';
else if(submit.disabled) msg.textContent='Приём заявок ещё не подключён.';
form.onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled||!secureForm) return;
    const data=new FormData(form);
    const d={name:String(data.get('name')||'').trim(),contact:String(data.get('contact')||'').trim(),
        products:String(data.get('products')||'').trim(),tariff:String(data.get('tariff')||''),weeks:Number(data.get('weeks')),consent_given:data.get('consent')==='yes'};
    if(data.get('website')) {
        msg.textContent='Не удалось отправить заявку. Проверьте поля и попробуйте ещё раз.';
        return;
    }
    if(!d.name||d.name.length>120||!d.contact||d.contact.length>200||!d.products||d.products.length>2000||
        !tariffs.some(t=>t[0]===d.tariff)||!Number.isInteger(d.weeks)||d.weeks<4||d.weeks>520||!d.consent_given){
        msg.textContent='Проверьте заполнение полей, срок аренды и согласие на обработку данных.';
        return;
    }
    const fingerprint=JSON.stringify(d);
    if(!pendingSubmission||pendingSubmission.fingerprint!==fingerprint)
        pendingSubmission={fingerprint,id:crypto.randomUUID()};
    d.submission_id=pendingSubmission.id;
    submit.disabled=true;
    msg.textContent='Отправляем заявку…';
    try{
        const url=new URL(CONFIG.url);
        if(url.protocol!=='https:') throw new Error('HTTPS required');
        const r=await fetch(url.origin+'/rest/v1/applications',{
            method:'POST',credentials:'omit',
            headers:{apikey:CONFIG.key,'Content-Type':'application/json',Prefer:'return=minimal'},
            body:JSON.stringify(d)
        });
        let saved=r.ok;
        if(!saved&&r.status===409){
            const error=await r.json().catch(()=>({}));
            saved=error.code==='23505'&&String(error.message||'').includes('applications_submission_id_key');
        }
        if(!saved){
            msg.textContent='Не удалось сохранить заявку. Проверьте данные и попробуйте ещё раз.';
            return;
        }
        pendingSubmission=null;
        msg.textContent='Заявка отправлена! Мы свяжемся с вами.';
        form.reset();
        calc();
    }catch{
        msg.textContent='Нет подтверждения от сервера. Проверьте соединение и повторите отправку без изменения данных.';
    }finally{submit.disabled=false;}
};

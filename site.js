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
const testFields={name:'ТЕСТ — заявка',contact:'TEST-CONTACT',products:'Вымышленные изделия для проверки'};
const localTest=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
if(window.CONFIG?.testMode){
    const f=$('form');
    for(const [name,value] of Object.entries(testFields)){
        const field=f.elements.namedItem(name);
        field.defaultValue=value;
        field.value=value;
        field.readOnly=true;
    }
    $('message').textContent=localTest?'Тестовый режим: передаются только вымышленные данные.':'Тестовая версия. Для отправки откройте сайт через локальный сервер.';
    f.querySelector('button[type=submit]').disabled=!localTest;
}
$('form').onsubmit = async e => {
    e.preventDefault();
    const f=e.target, b=f.querySelector('button[type=submit]'), msg=$('message');
    if(b.disabled || (window.CONFIG?.testMode && !localTest)) return;
    if(!window.CONFIG?.url || !CONFIG.key) {
        msg.textContent='Приём заявок ещё не подключён.';
        return;
    }
    const data=new FormData(f);
    const d={name:String(data.get('name')||'').trim(),contact:String(data.get('contact')||'').trim(),
        products:String(data.get('products')||'').trim(),tariff:String(data.get('tariff')||''),weeks:Number(data.get('weeks'))};
    if(window.CONFIG?.testMode) Object.assign(d,testFields);
    if(!d.name || !d.contact || !d.products || !tariffs.some(t=>t[0]===d.tariff)
        || !Number.isInteger(d.weeks) || d.weeks<4 || d.weeks>520) {
        msg.textContent='Заполните все поля и проверьте срок аренды.';
        return;
    }
    b.disabled=true;
    msg.textContent='Отправляем заявку…';
    try {
        const url=new URL(CONFIG.url);
        if(url.protocol!=='https:') throw new Error('HTTPS required');
        const r=await fetch(url.origin+'/rest/v1/applications', {
            method:'POST',credentials:'omit',
            headers:{apikey:CONFIG.key,'Content-Type':'application/json',Prefer:'return=minimal'},
            body:JSON.stringify(d)
        });
        if(!r.ok) {
            msg.textContent='Не удалось сохранить заявку. Проверьте данные и попробуйте позже.';
            return;
        }
        msg.textContent=window.CONFIG?.testMode?'Тестовая заявка сохранена в Supabase.':'Заявка отправлена! Мы свяжемся с вами.';
        f.reset();
        calc();
    } catch {
        msg.textContent='Нет подтверждения от сервера. Проверьте соединение и свяжитесь с магазином перед повторной отправкой.';
    } finally { b.disabled=false; }
};

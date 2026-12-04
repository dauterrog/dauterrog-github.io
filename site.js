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
$('form').onsubmit=async e=> {
    e.preventDefault();
    let f=e.target,b=f.querySelector('button[type=submit]');
    if(!CONFIG.url||!CONFIG.key) {
        $('message').textContent='Приём заявок ещё не подключён.';
        return
    }b.disabled=true;
    try {
        let d=Object.fromEntries(new FormData(f));
        d.weeks=Number(d.weeks);
        let r=await fetch(CONFIG.url+'/rest/v1/applications', {
            method:'POST',headers: {
                apikey:CONFIG.key,'Content-Type':'application/json'
            },body:JSON.stringify(d)
        });
        if(!r.ok)throw Error();
        $('message').textContent='Заявка отправлена!';
        f.reset();
        calc()
    }catch {
        $('message').textContent='Не удалось отправить заявку. Попробуйте позже.'
    }finally {
        b.disabled=false
    }
};

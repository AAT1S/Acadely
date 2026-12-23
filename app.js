import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import * as A from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import * as F from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ВСТАВЬТЕ СВОИ ДАННЫЕ из консоли Firebase
const app=initializeApp({
 apiKey:"AIzaSyCqoZQwoKFDsGNjFLSTNwlXS0jb3ucPidc",
 authDomain:"acadely-9d968.firebaseapp.com",
 projectId:"acadely-9d968",
 storageBucket:"acadely-9d968.firebasestorage.app",
 messagingSenderId:"433591625465",
 appId:"1:433591625465:web:6b65c6138d9ca1e390e428"
});
const auth=A.getAuth(app),db=F.getFirestore(app);
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const day=d=>d.toLocaleDateString('sv');
let me,D={},tab='dash',off=0,week=false,regName='',form=false;
const T=()=>me.role==='teacher';
const fail=e=>alert('Ошибка: '+(e.code||e.message));

const setTheme=d=>{document.documentElement.classList.toggle('dark',d);try{localStorage.dark=d?1:''}catch{}};
try{setTheme(!!localStorage.dark)}catch{}
$('#theme').onclick=()=>setTheme(!document.documentElement.classList.contains('dark'));

const picked=()=>$('[name=role]:checked').value;
$('#auth').onsubmit=e=>{e.preventDefault();form=true;regName='';A.signInWithEmailAndPassword(auth,$('#email').value,$('#pass').value).catch(fail)};
$('#reg').onclick=()=>{regName=$('#name').value.trim();if(!regName)return alert('Введите имя');form=true;A.createUserWithEmailAndPassword(auth,$('#email').value,$('#pass').value).catch(fail)};
$('#reset').onclick=()=>A.sendPasswordResetEmail(auth,$('#email').value).then(()=>alert('Если аккаунт существует, письмо для сброса отправлено')).catch(fail);

A.onAuthStateChanged(auth,async u=>{
 $('#auth').hidden=!!u;$('#app').hidden=!u;
 if(!u){me=null;$('#view').innerHTML='';return}
 const ref=F.doc(db,'users',u.uid);let has=false;
 try{
  let p=await F.getDoc(ref);has=p.exists();
  if(!has){
   const name=regName||u.email;
   if(picked()==='teacher'){
    const w=F.writeBatch(db);w.set(ref,{name,email:u.email,role:'teacher',group:''});w.set(F.doc(db,'config','owner'),{uid:u.uid});
    await w.commit().catch(x=>{throw x.code==='permission-denied'?new Error('Учитель уже зарегистрирован (или не опубликованы новые правила). Войдите в его аккаунт'):x});
   }else{
   const code=$('#code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
   const inv=code?await F.getDoc(F.doc(db,'invites',code)):null;
   if(!inv?.exists())throw new Error('Введите верный код приглашения');
   const {role,group}=inv.data();
   if(role!==picked())throw new Error('Этот код для другой роли');
   const w=F.writeBatch(db);w.set(ref,{name:regName||u.email,email:u.email,role,group,code});
   await w.commit();
   }
   p=await F.getDoc(ref);has=true;
  }
  me={id:u.uid,...p.data()};
  if(me.archived)throw new Error('Аккаунт заблокирован');
  if(form&&me.role!==picked())throw new Error('Выбрана не та роль');
  $('#auth').reset();form=false;tab='dash';await load();
 }catch(e){
  fail(e);
  // не оставляем пустой аккаунт после неудачной регистрации
  if(!has&&regName)await u.delete().catch(()=>A.signOut(auth));else await A.signOut(auth);
 }
});

async function get(c,mine){
 const r=F.collection(db,c),s=await F.getDocs(mine&&!T()?F.query(r,F.where('uid','==',me.id)):r);
 return s.docs.map(d=>({id:d.id,...d.data()}));
}
async function load(){
 D.grades=await get('grades',1);D.tasks=await get('tasks');D.subs=await get('subs',1);
 D.all=T()?await get('users'):[me];D.invites=T()?await get('invites'):[];
 D.users=T()?D.all.filter(u=>u.role==='student'&&!u.archived):[me];
 D.keys=T()?await get('keys'):[];
 if(!T())D.tasks=D.tasks.filter(t=>!t.to||t.to===me.group||t.to===me.id);
 // автопроверка тестов (выполняется у преподавателя)
 if(T())for(const s of D.subs){
  const k=D.keys.find(k=>k.id===s.taskId),t=D.tasks.find(t=>t.id===s.taskId);
  if(k&&t&&s.score==null)await grade(s,t,Math.round(100*k.a.filter((a,i)=>a===s.answer[i]).length/k.a.length),'');
 }
 render();
}
async function grade(s,t,score,comment){
 await F.updateDoc(F.doc(db,'subs',s.id),{score,comment});
 const g={uid:s.uid,type:t.kind,title:t.title,score,date:day(new Date())};
 await F.setDoc(F.doc(db,'grades',s.id),g);
 s.score=score;s.comment=comment;D.grades=D.grades.filter(x=>x.id!==s.id).concat({id:s.id,...g});
}

// универсальное окно: поля = [ключ, подпись, тип, значение, варианты]
function modal(title,fields,save){
 const d=$('#dlg');
 d.innerHTML=`<form><h3>${esc(title)}</h3><br>${fields.map(([k,l,type='text',v='',opts])=>`<label>${esc(l)}${opts?`<select name="${k}">${opts.map(([val,txt])=>`<option value="${esc(val)}" ${val===v?'selected':''}>${esc(txt)}</option>`).join('')}</select>`:type==='area'?`<textarea name="${k}">${esc(v)}</textarea>`:`<input name="${k}" type="${type}" value="${esc(v)}" ${type==='number'?'min="0" max="100" required':''}>`}</label>`).join('')}<div class="row"><button class="p">Сохранить</button><button type="button" value="x">Отмена</button></div></form>`;
 d.querySelector('[value=x]').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await save(Object.fromEntries(new FormData(e.target)));d.close();await load()}catch(x){fail(x)}};
 d.showModal();
}

const avg=a=>a.length?Math.round(a.reduce((s,g)=>s+g.score,0)/a.length):0;
const of=id=>D.grades.filter(g=>g.uid===id);
const found=()=>D.users.filter(u=>(u.name+' '+u.group).toLowerCase().includes($('#q').value.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
const table=(h,rows)=>rows.length?`<table><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</table>`:'<p class="mut">Пока пусто</p>';
const btn=(act,text,id='',p='')=>`<button class="${p}" data-act="${act}" data-id="${esc(id)}">${text}</button>`;
const types={lesson:'Урок',homework:'Домашнее задание',test:'Тест'};
const pending=()=>D.tasks.filter(t=>t.kind!=='lesson'&&(T()?D.subs.some(s=>s.taskId===t.id&&s.score==null):!D.subs.some(s=>s.taskId===t.id)));

const views={
 dash(){
  const next=D.tasks.filter(t=>t.date>=day(new Date())).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);
  const g=[...D.grades].sort((a,b)=>a.date.localeCompare(b.date));
  const dates=[...new Set(g.map(x=>x.date))].slice(-10);
  return `<div class="grid">${[[T()?'Студентов':'Оценок',T()?D.users.length:g.length],['Средний балл',avg(g)],[T()?'Ждут проверки':'Не выполнено',pending().length]].map(([l,v])=>`<div class="card">${l}<div class="big">${v}</div></div>`).join('')}</div>
  <div class="card"><h3>Успеваемость по датам</h3><br><div class="bars">${dates.map(d=>{const v=avg(g.filter(x=>x.date===d));return `<div style="height:${v}%" title="${esc(d)}">${v}</div>`}).join('')}</div></div><br>
  <div class="grid"><div class="card"><h3>Последние оценки</h3>${table(['Студент','Работа','Балл'],g.slice(-5).reverse().map(x=>[esc(D.users.find(u=>u.id===x.uid)?.name),esc(x.title),x.score]))}</div>
  <div class="card"><h3>Ближайшее</h3>${table(['Дата','Событие'],next.map(t=>[esc(t.date),esc(t.title)]))}</div></div>`;
 },
 students(){
  return `<div class="card">${table(['Имя','Группа','Телефон','Средний',''],found().map(u=>[`<b>${esc(u.name)}</b><div class="mut">${esc(u.email)}</div>`,esc(u.group),esc(u.phone),avg(of(u.id)),btn('student','Изменить',u.id)+btn('archive','Заблокировать',u.id)]))}</div><p class="mut">Ученик регистрируется по коду из админ-панели.</p>`;
 },
 journal(){
  const rank=found().sort((a,b)=>avg(of(b.id))-avg(of(a.id)));
  const groups=[...new Set(D.users.map(u=>u.group).filter(Boolean))];
  return `<div class="row">${T()?btn('addGrade','Поставить оценку','','p'):''}${btn('csv','Скачать для Excel')}${btn('print','Печать / PDF')}</div>
  <div class="card">${table(['Место','Студент','Оценки','Итог'],rank.map((u,i)=>[T()?i+1:'—',esc(u.name),of(u.id).map(g=>`<a class="chip" ${T()?`data-act="editGrade" data-id="${esc(g.id)}"`:''} title="${esc(types[g.type]+': '+g.title+', '+g.date)}">${g.score}</a>`).join(''),`<b>${avg(of(u.id))}</b>`]))}</div>
  ${T()&&groups.length?`<br><div class="card"><h3>Сравнение групп</h3>${table(['Группа','Средний балл'],groups.map(n=>[esc(n),avg(D.grades.filter(g=>D.users.some(u=>u.id===g.uid&&u.group===n)))]))}</div>`:''}`;
 },
 tasks(){
  return `${T()?`<div class="row">${btn('addTest','Создать тест','','p')}${btn('addTask','Задание или урок')}</div>`:''}<div class="grid">${D.tasks.filter(t=>t.kind!=='lesson').map(t=>{
   const s=D.subs.find(s=>s.taskId===t.id&&s.uid===me.id);
   return `<div class="card"><span class="chip">${types[t.kind]}</span><h3>${esc(t.title)}</h3><p>${esc(t.desc)}</p><p class="mut">Срок: ${esc(t.date)}</p>${T()?D.subs.filter(x=>x.taskId===t.id).map(x=>`<p>${esc(D.users.find(u=>u.id===x.uid)?.name)}: ${x.score??'на проверке'} ${t.kind==='homework'?btn('check','Проверить',x.id):''}</p>`).join('')+(t.kind==='test'?btn('testEdit','Изменить',t.id)+btn('results','Результаты',t.id):'')+btn('delTask','Удалить',t.id):s?`<b>${s.score??'Отправлено, ждёт проверки'}</b><p>${esc(s.comment)}</p>`:btn('solve','Выполнить',t.id,'p')}</div>`}).join('')||'<p class="mut">Заданий пока нет</p>'}</div>`;
 },
 calendar(){
  const s=new Date();s.setHours(12,0,0,0);
  if(week)s.setDate(s.getDate()+off*7);else s.setMonth(s.getMonth()+off,1);
  const title=s.toLocaleDateString('ru',{month:'long',year:'numeric'}),month=s.getMonth();
  s.setDate(s.getDate()-(s.getDay()+6)%7);
  const n=week?7:42;
  return `<div class="row">${btn('prev','Назад')}${btn('next','Вперёд')}${btn('mode',week?'Месяц':'Неделя')}${T()?btn('dayAdd','Добавить урок',day(new Date()),'p'):''}<b>${title}</b></div><div class="cal">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>`<b>${x}</b>`).join('')}${Array.from({length:n},(_,i)=>{const d=new Date(s);d.setDate(s.getDate()+i);const k=day(d);return `<div ${T()?`data-act="dayAdd" data-id="${k}"`:''} class="${k===day(new Date())?'today':''}" style="opacity:${week||d.getMonth()===month?1:.4}">${d.getDate()}${D.tasks.filter(t=>t.date===k).sort((a,b)=>(a.time||'').localeCompare(b.time||'')).map(t=>`<span class="chip k-${t.kind}" data-act="event" data-id="${esc(t.id)}" title="${esc(types[t.kind])}">${esc((t.time?t.time+' ':'')+t.title)}</span>`).join('')}</div>`}).join('')}</div><p class="mut"><span class="chip k-lesson">Урок</span><span class="chip k-homework">Домашнее задание</span><span class="chip k-test">Тест</span> ${T()?'Нажмите на день, чтобы добавить урок, или на событие, чтобы изменить его.':''}</p>`;
 },
 admin(){
  return `<div class="row">${btn('codeStudent','Код для группы учеников','','p')}</div>
  <div class="card"><h3>Коды приглашения</h3>${table(['Код','Для кого','Группа',''],D.invites.map(i=>[`<b>${esc(i.id)}</b>`,i.role==='teacher'?'Учитель (одноразовый)':'Ученики',esc(i.group),btn('delCode','Удалить',i.id)]))}</div><br>
  <div class="card"><h3>Все аккаунты</h3>${table(['Имя','Роль','Статус',''],D.all.map(u=>[`${esc(u.name)}<div class="mut">${esc(u.email)}</div>`,u.role==='teacher'?'Учитель':'Ученик',u.archived?'Заблокирован':'Активен',u.id===me.id?'Это вы':btn('role','Сменить роль',u.id)+btn('block',u.archived?'Разблокировать':'Заблокировать',u.id)]))}</div>`;
 },
 settings(){
  const dark=document.documentElement.classList.contains('dark');
  const item=(icon,title,text,control)=>`<div class="item"><i data-lucide="${icon}"></i><div><b>${title}</b><div class="mut">${text}</div></div>${control}</div>`;
  return `<div class="set"><h2>Настройки</h2>
  <div class="card me"><span class="ava">${esc(me.name.trim()[0]?.toUpperCase())}</span><div><h3>${esc(me.name)}</h3><div class="mut">${esc(me.email)}</div><span class="chip">${T()?'Преподаватель':'Ученик'}</span>${me.group?`<span class="chip">${esc(me.group)}</span>`:''}</div></div>
  <div class="card"><h3>Профиль</h3>${item('user','Имя','Так вас видят в журнале',btn('rename','Изменить'))}</div>
  <div class="card"><h3>Безопасность</h3>${item('lock','Пароль','Нужен текущий пароль',btn('passw','Сменить'))}${item('mail','Забыли пароль?','Пришлём письмо для сброса',btn('resetMe','Отправить'))}</div>
  <div class="card"><h3>Оформление</h3>${item('moon','Тема','Сохраняется в этом браузере',`<div class="row">${btn('light','Дневная','',dark?'':'p')}${btn('night','Ночная','',dark?'p':'')}</div>`)}</div>
  <div class="card"><h3>Сеанс</h3>${item('log-out','Выход из аккаунта','На этом устройстве',btn('logout','Выйти','','danger'))}</div></div>`;
 }
};
const menu=[['dash','layout-dashboard','Главная'],['students','users','Студенты'],['journal','book-open','Журнал'],['tasks','clipboard-check','Задания и тесты'],['calendar','calendar','Календарь'],['admin','shield','Админ-панель'],['settings','settings','Настройки']];
function render(){
 $('#nav').innerHTML=menu.filter(m=>T()||!['students','admin'].includes(m[0])).map(([k,i,l])=>`<a class="${k===tab?'on':''}" data-tab="${k}"><i data-lucide="${i}"></i>${l}</a>`).join('');
 $('#who').textContent=me.name;$('#view').innerHTML=views[tab]();window.lucide?.createIcons();
}
$('#q').oninput=()=>me&&render();

const newCode=(role,group)=>{const c=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');return F.setDoc(F.doc(db,'invites',c),{role,group})};

function builder(t){
 const d=$('#dlg'),key=t&&D.keys.find(k=>k.id===t.id);
 let qs=t?t.q.map((q,i)=>({text:q.text,o:[...q.o],c:Math.max(0,q.o.indexOf(key?.a[i]))})):[{text:'',o:['',''],c:0}];
 const m={title:t?.title||'',date:t?.date||day(new Date()),time:t?.time||'',to:t?.to||'',desc:t?.desc||''};
 const draw=()=>{
  d.innerHTML=`<form><h3>${t?'Изменить тест':'Новый тест'}</h3><br>
  <label>Название<input data-m="title" value="${esc(m.title)}"></label>
  <div class="row"><label style="flex:1">Дата<input type="date" data-m="date" value="${m.date}"></label><label style="flex:1">Время<input type="time" data-m="time" value="${m.time}"></label></div>
  <label>Кому<select data-m="to">${groupsTo().map(([v,x])=>`<option value="${esc(v)}" ${v===m.to?'selected':''}>${esc(x)}</option>`).join('')}</select></label>
  <label>Описание<textarea data-m="desc">${esc(m.desc)}</textarea></label>
  ${qs.map((q,i)=>`<div class="card q"><div class="row"><b>Вопрос ${i+1}</b><button type="button" data-q="del" data-i="${i}">Удалить вопрос</button></div>
   <input data-f="text" data-i="${i}" placeholder="Текст вопроса" value="${esc(q.text)}">
   ${q.o.map((o,k)=>`<div class="opt"><input type="radio" name="c${i}" data-i="${i}" data-k="${k}" ${q.c===k?'checked':''} title="Верный ответ"><input data-f="opt" data-i="${i}" data-k="${k}" placeholder="Вариант ${k+1}" value="${esc(o)}"><button type="button" data-q="delo" data-i="${i}" data-k="${k}">×</button></div>`).join('')}
   <p class="mut">Отметьте кружком верный ответ</p>${q.o.length<6?`<button type="button" data-q="addo" data-i="${i}">+ Вариант</button>`:''}</div>`).join('')}
  <div class="row"><button type="button" data-q="add">+ Вопрос</button></div>
  <div class="row"><button class="p">Сохранить тест</button><button type="button" data-q="close">Отмена</button></div></form>`;
  d.querySelector('form').onsubmit=save;
 };
 const save=async e=>{
  e.preventDefault();
  try{
   if(!m.title.trim())throw new Error('Введите название теста');
   qs.forEach((q,i)=>{const o=q.o.map(x=>x.trim());if(!q.text.trim())throw new Error('Вопрос '+(i+1)+': введите текст');if(o.some(x=>!x)||new Set(o).size<o.length)throw new Error('Вопрос '+(i+1)+': варианты должны быть заполнены и не повторяться')});
   const ref=t?F.doc(db,'tasks',t.id):F.doc(F.collection(db,'tasks')),w=F.writeBatch(db);
   w.set(ref,{kind:'test',...m,q:qs.map(q=>({text:q.text.trim(),o:q.o.map(x=>x.trim())}))});
   w.set(F.doc(db,'keys',ref.id),{a:qs.map(q=>q.o[q.c].trim())});
   await w.commit();d.close();await load();
  }catch(x){fail(x)}
 };
 d.oninput=e=>{const g=e.target.dataset;if(g.m)m[g.m]=e.target.value;else if(g.f==='text')qs[g.i].text=e.target.value;else if(g.f==='opt')qs[g.i].o[g.k]=e.target.value;else if(g.k!==undefined&&e.target.type==='radio')qs[g.i].c=+g.k};
 d.onchange=d.oninput;
 d.onclick=e=>{
  const b=e.target.closest('[data-q]');if(!b)return;const {q,i,k}=b.dataset;
  if(q==='close')return d.close();
  if(q==='add')qs.push({text:'',o:['',''],c:0});
  if(q==='del'&&qs.length>1)qs.splice(i,1);
  if(q==='addo')qs[i].o.push('');
  if(q==='delo'&&qs[i].o.length>2){qs[i].o.splice(k,1);if(qs[i].c>=qs[i].o.length||qs[i].c>+k)qs[i].c=Math.max(0,qs[i].c-(qs[i].c>=+k?1:0))}
  draw();
 };
 d.className='wide';d.onclose=()=>{d.className='';d.oninput=d.onclick=d.onchange=null};
 draw();d.showModal();
}
function take(t){
 const d=$('#dlg');
 d.innerHTML=`<form><h3>${esc(t.title)}</h3><p class="mut">${esc(t.desc)}</p>${t.q.map((q,i)=>`<div class="card q"><b>${i+1}. ${esc(q.text)}</b>${q.o.map(o=>`<label class="pick"><input type="radio" name="q${i}" value="${esc(o)}" required>${esc(o)}</label>`).join('')}</div>`).join('')}<div class="row"><button class="p">Отправить ответы</button><button type="button" value="x">Отмена</button></div></form>`;
 d.querySelector('[value=x]').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await F.setDoc(F.doc(db,'subs',t.id+'_'+me.id),{uid:me.id,taskId:t.id,answer:t.q.map((_,i)=>f.get('q'+i))});d.close();await load();alert('Ответы отправлены. Результат появится после проверки.')}catch(x){fail(x)}};
 d.showModal();
}
const groupsTo=()=>[['','Всем'],...[...new Set(D.users.map(u=>u.group).filter(Boolean))].map(g=>[g,'Группа '+g]),...D.users.map(u=>[u.id,u.name])];
const acts={
 addTest(){builder()},testEdit(id){builder(D.tasks.find(t=>t.id===id))},
 results(id){
  const t=D.tasks.find(x=>x.id===id),k=D.keys.find(x=>x.id===id),ss=D.subs.filter(s=>s.taskId===id),d=$('#dlg');
  d.innerHTML=`<h3>${esc(t.title)}</h3><p class="mut">Прошли: ${ss.length} из ${D.users.length}. Средний балл: ${avg(ss.filter(s=>s.score!=null).map(s=>({score:s.score})))}</p>${table(['Студент','Результат'],D.users.map(u=>{const s=ss.find(s=>s.uid===u.id);return [esc(u.name),s?(s.score??'проверяется'):'не проходил']}))}<br><h4>Процент верных ответов по вопросам</h4>${table(['Вопрос','Верно'],t.q.map((q,i)=>[esc(q.text),ss.length?Math.round(100*ss.filter(s=>s.answer[i]===k?.a[i]).length/ss.length)+'%':'—']))}<br><form method="dialog"><button class="p">Закрыть</button></form>`;
  d.showModal();
 },
 dayAdd(date){modal('Новый урок',[['title','Тема урока'],['date','Дата','date',date||day(new Date())],['time','Время начала','time'],['to','Кому','text','',groupsTo()],['desc','Заметка','area']],v=>{if(!v.title.trim())throw new Error('Введите тему');return F.addDoc(F.collection(db,'tasks'),{...v,kind:'lesson',q:[]})})},
 event(id){
  const t=D.tasks.find(t=>t.id===id);
  if(!T())return alert(types[t.kind]+': '+t.title+'\n'+t.date+(t.time?' '+t.time:'')+(t.desc?'\n\n'+t.desc:''));
  modal(types[t.kind]+': '+t.title,[['title','Название','text',t.title],['date','Дата','date',t.date],['time','Время','time',t.time||''],['desc','Описание','area',t.desc||''],['del','Действие','text','',[['','Сохранить изменения'],['1','Удалить']]]],v=>{const {del,...d}=v;return del?F.deleteDoc(F.doc(db,'tasks',id)):F.updateDoc(F.doc(db,'tasks',id),d)});
 },
 codeStudent(){modal('Код для учеников',[['group','Группа']],v=>newCode('student',v.group.trim()))},
 async delCode(id){await F.deleteDoc(F.doc(db,'invites',id));await load()},
 async role(id){const u=D.all.find(u=>u.id===id),r=u.role==='teacher'?'student':'teacher';if(confirm('Изменить роль: '+u.name+'?')){await F.updateDoc(F.doc(db,'users',id),{role:r});await load()}},
 async block(id){const u=D.all.find(u=>u.id===id);await F.updateDoc(F.doc(db,'users',id),{archived:!u.archived});await load()},
 student(id){const u=D.users.find(u=>u.id===id);modal('Профиль студента',[['name','Имя','text',u.name],['group','Группа','text',u.group],['phone','Телефон','tel',u.phone]],v=>F.updateDoc(F.doc(db,'users',id),v))},
 async archive(id){if(confirm('Заблокировать ученика?')){await F.updateDoc(F.doc(db,'users',id),{archived:true});await load()}},
 addGrade(){modal('Новая оценка',[['uid','Студент','text','',D.users.map(u=>[u.id,u.name])],['type','Тип','text','lesson',Object.entries(types)],['title','Тема'],['score','Балл (0–100)','number'],['date','Дата','date',day(new Date())]],v=>F.addDoc(F.collection(db,'grades'),{...v,score:+v.score}))},
 editGrade(id){const g=D.grades.find(g=>g.id===id);modal('Изменить оценку: '+g.title,[['score','Балл','number',g.score],['del','Действие','text','',[['','Сохранить'],['1','Удалить оценку']]]],v=>v.del?F.deleteDoc(F.doc(db,'grades',id)):F.updateDoc(F.doc(db,'grades',id),{score:+v.score}))},
 addTask(){modal('Новое событие',[['kind','Тип','text','homework',Object.entries(types).filter(([k])=>k!=='test')],['title','Название'],['desc','Описание','area'],['date','Дата или срок','date',day(new Date())],['to','Кому','text','',[['','Всем'],...[...new Set(D.users.map(u=>u.group).filter(Boolean))].map(g=>[g,'Группа '+g]),...D.users.map(u=>[u.id,u.name])]]],async({qs,...t})=>{
  let q=[],a=[];
  if(t.kind==='test'){for(const line of qs.split('\n').filter(x=>x.trim())){const [text,...o]=line.split('|').map(x=>x.trim());const right=o.find(x=>x.startsWith('*'));if(!right)throw new Error('Отметьте * верный ответ: '+text);q.push({text,o:o.map(x=>x.replace(/^\*/,''))});a.push(right.slice(1))}if(!q.length)throw new Error('Добавьте вопросы')}
  const ref=F.doc(F.collection(db,'tasks')),b=F.writeBatch(db);b.set(ref,{...t,q});if(a.length)b.set(F.doc(db,'keys',ref.id),{a});await b.commit();
 })},
 async delTask(id){if(confirm('Удалить задание?')){await F.deleteDoc(F.doc(db,'tasks',id));await load()}},
 solve(id){const t=D.tasks.find(t=>t.id===id);if(t.kind==='test')return take(t);modal(t.title,t.kind==='test'?t.q.map((q,i)=>['q'+i,q.text,'text','',[['','Выберите ответ'],...q.o.map(o=>[o,o])]]):[['text','Ваш ответ или ссылка на работу','area']],v=>F.setDoc(F.doc(db,'subs',id+'_'+me.id),{uid:me.id,taskId:id,answer:Object.values(v)}))},
 check(id){const s=D.subs.find(s=>s.id===id),t=D.tasks.find(t=>t.id===s.taskId);modal('Ответ: '+s.answer.join(' '),[['score','Балл (0–100)','number',s.score??''],['comment','Комментарий','area',s.comment]],v=>grade(s,t,+v.score,v.comment))},
 csv(){const cell=x=>'"'+String(x).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';const rows=[['Студент','Тип','Тема','Дата','Балл'],...D.grades.map(g=>[D.users.find(u=>u.id===g.uid)?.name??'',types[g.type],g.title,g.date,g.score])];const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\n')],{type:'text/csv'}));a.download='acadely.csv';a.click()},
 print(){window.print()},
 prev(){off--;render()},next(){off++;render()},mode(){week=!week;off=0;render()},
 rename(){modal('Изменить имя',[['name','Имя','text',me.name]],async v=>{if(!v.name.trim())throw new Error('Имя пустое');await F.updateDoc(F.doc(db,'users',me.id),v);me.name=v.name})},
 passw(){modal('Смена пароля',[['old','Текущий пароль','password'],['nw','Новый пароль','password']],async v=>{await A.reauthenticateWithCredential(auth.currentUser,A.EmailAuthProvider.credential(me.email,v.old));await A.updatePassword(auth.currentUser,v.nw);alert('Пароль изменён')})},
 resetMe(){A.sendPasswordResetEmail(auth,me.email).then(()=>alert('Письмо отправлено')).catch(fail)},
 light(){setTheme(false);render()},night(){setTheme(true);render()},
 logout(){A.signOut(auth)}
};
document.addEventListener('click',async e=>{
 const t=e.target.closest('[data-tab],[data-act]');if(!t||!me)return;
 if(t.dataset.tab){tab=t.dataset.tab;render();return}
 try{await acts[t.dataset.act](t.dataset.id)}catch(x){fail(x)}
});

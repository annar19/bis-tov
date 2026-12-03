const paths = {
  leaf:'<path d="M20 4c-8 0-14 3-14 9a5 5 0 0 0 5 5c6 0 9-6 9-14Z"/><path d="M4 20c2-4 5-7 10-10"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  book:'<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18m3-13h5m-5 4h5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  cart:'<path d="M2 3h3l3 12h11l3-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-3 3 2 2-1 4 3 2 3-1 2 4 3-1 1-3 3-1 2-3-2-2V7l-3-2-2 1-2-3Z"/>',
  meal:'<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18m13 0V3c-3 1-5 5-5 10h5"/>',
  symptom:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  pain:'<path d="M13 2 4 14h7l-1 8 10-12h-7l1-8z"/>',
  activity:'<circle cx="15" cy="4" r="2"/><path d="m5 11 3-4 4 1 4 5h4m-9-4-2 6-5 4m5-4 5 2 3 4"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', left:'<path d="m15 6-6 6 6 6"/>',
  right:'<path d="m9 6 6 6-6 6"/>', edit:'<path d="m4 20 4-1L20 7l-4-4L4 15zM14 5l4 4"/>',
  trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[name]+'</svg>';
const pages = {
  home:['סקירה כללית','grid'], journal:['יומן מעקב','book'], foods:['מפת סבילות','leaf'],
  plan:['תכנון שבועי','calendar'], shopping:['רשימת קניות','cart'], settings:['גיבוי ושחזור','settings']
};
const types = {
  meal:['ארוחה','תיעוד מזון וכמות'],symptom:['תסמין','תיעוד תחושה ועוצמה'],
  pain:['כאב','תיעוד מיקום ועוצמה'],activity:['פעילות','תיעוד סוג ומשך']
};
const phases = {eliminate:'הפחתה',reintroduce:'החזרה'};
const statuses = {good:'נסבל היטב',partial:'סבילות חלקית',poor:'לא נסבל',unknown:'טרם ידוע'};
const blank = () => ({version:1, phase:'eliminate', journal:[], foods:[], plan:[], shopping:[]});
const dialog = document.querySelector('#dialog');
const main = document.querySelector('#main');
const zone = 'Asia/Jerusalem';
const dateFormat = new Intl.DateTimeFormat('sv-SE',{timeZone:zone});
const timeFormat = new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit'});
const today = () => dateFormat.format(new Date());
const fromDate = value => new Date(value+'T12:00:00Z');
const shift = (value, days) => {
  const date = fromDate(value);
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
};
const weekStart = value => shift(value,-fromDate(value).getUTCDay());
const displayDate = (value, options={day:'numeric',month:'short'}) => fromDate(value).toLocaleDateString('he-IL',{...options,timeZone:zone});
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const has = (object,key) => Object.hasOwn(object,key);
let state = blank();
const cloud = createCloudClient(window.BIS_TOV_CLOUD);
const localAccounts = cloud ? null : createLocalAccounts();
let signedIn = false;
const confirmationUrl = new URL(location.href);
let confirmationToken = cloud ? confirmationUrl.searchParams.get('confirm_email') : null;
if (confirmationToken !== null) {
  confirmationUrl.searchParams.delete('confirm_email');
  history.replaceState(null,'',confirmationUrl);
}
const genders = {unspecified:'מעדיפ/ה לא לציין',female:'נקבה',male:'זכר',other:'אחר'};
const authMode = () => ['sign-in','sign-up'].includes(location.hash.slice(1)) ? location.hash.slice(1) : '';
function openSignIn() { history.replaceState(null,'','#sign-in'); }
let authNotice = '';
let saving = false;
let sessionVersion = 0;
let week = weekStart(today());
let selectedDay = today();
let journalFilter = 'all';
let foodQuery = '';
let toastTimer;

function notify(message) {
  document.querySelector('#toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => document.querySelector('#toast').textContent = '', 4500);
}
async function persist(next, message) {
  if (saving || !signedIn) return false;
  saving = true;
  try {
    if (!await (cloud || localAccounts).save(next)) {
      notify(cloud?'היומן עודכן במכשיר אחר. לחצו על רענון מהענן, ואז נסו שוב.':'היומן השתנה בחלון אחר. היכנסו שוב לחשבון לפני השמירה.');
      return false;
    }
  } catch (error) {
    notify(error.status===401?'תוקף הכניסה פג. התנתקו והיכנסו מחדש.':'שמירת היומן נכשלה. נסו שוב.');
    return false;
  } finally {
    saving = false;
  }
  state = next;
  render();
  notify(message);
  return true;
}
function route() {
  const hash = location.hash.slice(1);
  return has(pages, hash) ? hash : 'home';
}
function link(page, label, style='text-button') {
  return '<a class="'+style+'" href="#'+page+'">'+label+icon('left')+'</a>';
}
function button(label, command, glyph='plus', style='button') {
  return '<button type="button" class="'+style+'" '+command+'>'+icon(glyph)+label+'</button>';
}
function head(title, subtitle, action='') {
  return '<div class="page-head"><div><h1>'+title+'</h1><p>'+subtitle+'</p></div>'+action+'</div>';
}
function empty(glyph,title,subtitle) {
  return '<div class="empty"><span class="badge">'+icon(glyph)+'</span><strong>'+title+'</strong><small>'+subtitle+'</small></div>';
}
function badge(glyph) { return '<span class="badge '+glyph+'">'+icon(glyph)+'</span>'; }
function rowActions(list,id) {
  const attrs = ' data-list="'+list+'" data-id="'+escape(id)+'"';
  return '<div class="row-actions">'+button('','data-action="edit" aria-label="עריכה"'+attrs,'edit','icon-button')+
    button('','data-action="delete" aria-label="מחיקה"'+attrs,'trash','icon-button')+'</div>';
}
function weekStrip(start, current, interactive) {
  return '<div class="week">'+Array.from({length:7},(_,index) => {
    const date = shift(start,index);
    const selected = date === current;
    const marked = state.plan.some(item => item.date === date);
    const contents = '<span>'+['א׳','ב׳','ג׳','ד׳','ה׳','ו׳','ש׳'][index]+'</span><b>'+Number(date.slice(-2))+'</b><em aria-hidden="true">'+(marked?'•':'')+'</em>';
    const classes = 'day'+(selected?' active':'');
    const attrs = ' class="'+classes+'" aria-label="'+escape(displayDate(date,{weekday:'long',day:'numeric',month:'long'})+(marked?' · יש תכנון':''))+'"';
    return interactive ? '<button type="button"'+attrs+' data-day="'+date+'" aria-pressed="'+selected+'">'+contents+'</button>' :
      '<span'+attrs+(selected?' aria-current="date"':'')+'>'+contents+'</span>';
  }).join('')+'</div>';
}
function journalRows(items, editable) {
  return items.map(item => {
    const detail = [displayDate(item.date),item.time,item.amount,item.intensity && 'עוצמה '+item.intensity+'/10',item.duration && item.duration+' דקות'].filter(Boolean).join(' · ');
    return '<div class="row"><div class="row-main">'+badge(item.type)+'<div><strong>'+escape(item.title)+'</strong><small>'+escape(detail)+'</small>'+
      (item.notes && editable ? '<small class="subline">'+escape(item.notes)+'</small>':'')+'</div></div>'+(editable?rowActions('journal',item.id):'')+'</div>';
  }).join('');
}
function orderedJournal() {
  return [...state.journal].sort((a,b) => (b.date+b.time).localeCompare(a.date+a.time));
}
function home() {
  const count = state.plan.filter(item => item.date >= weekStart(today()) && item.date <= shift(weekStart(today()),6)).length;
  return '<section class="hero"><div><span class="phase">'+icon('leaf')+' שלב '+phases[state.phase]+'</span><h1>ברוכים הבאים לביס טוב</h1>'+
    '<p>יומן Low FODMAP להכיר את הסבילות האישית שלכם.</p>'+button('רישום חדש','data-new="journal"','plus','button light')+'</div></section>'+
    '<section class="section"><h2>רישום מהיר</h2><div class="actions">'+Object.entries(types).map(([type,[name,description]]) =>
      '<button class="action" type="button" data-new="journal" data-type="'+type+'">'+badge(type)+'<span><strong>'+name+'</strong><small>'+description+'</small></span>'+icon('left')+'</button>').join('')+'</div></section>'+
    '<section class="section dashboard"><article class="panel"><div class="panel-head"><div><h2 class="panel-title">'+icon('book')+' יומן אחרון</h2><p>הרישומים האחרונים שלך</p></div>'+link('journal','לכל הרישומים')+'</div>'+
    (state.journal.length?journalRows(orderedJournal().slice(0,3),false):empty('book','עוד אין רישומים ביומן','ארוחות, תסמינים, כאב ופעילות יופיעו כאן.'))+
    '</article><article class="panel"><div class="panel-head"><div><h2 class="panel-title">'+icon('calendar')+' השבוע שלי</h2><p>תכנון הפחתה והחזרה</p></div>'+link('plan','לתכנון')+'</div>'+
    weekStrip(weekStart(today()),today(),false)+'<div class="week-note">'+(count?count+' פריטים בתכנון השבועי':'השבוע עדיין פנוי')+'</div></article></section>'+
    (!cloud ? window.BIS_TOV_ABOUT || '' : '')+
    '<div class="section">'+link('settings','גיבוי ושחזור')+'</div>';
}
function options(values,selected) {
  return Object.entries(values).map(([value,label]) => '<option value="'+escape(value)+'"'+(selected===value?' selected':'')+'>'+escape(label)+'</option>').join('');
}
function journal() {
  const items = orderedJournal().filter(item => journalFilter==='all' || item.type===journalFilter);
  return head('יומן מעקב','ארוחות, תסמינים, כאב ופעילות גופנית',button('רישום חדש','data-new="journal"'))+
    '<section class="panel"><div class="toolbar"><label for="journal-filter">סוג רישום</label><div><select id="journal-filter">'+
    options({all:'הכול',...Object.fromEntries(Object.entries(types).map(([key,[name]])=>[key,name]))},journalFilter)+'</select></div></div>'+
    (items.length?journalRows(items,true):empty('book','אין רישומים להצגה','אפשר להוסיף רישום או לשנות את הסינון.'))+'</section>';
}
function foodRows() {
  const items = state.foods.filter(item => (item.title+' '+item.amount).toLowerCase().includes(foodQuery.trim().toLowerCase()))
    .sort((a,b)=>a.title.localeCompare(b.title,'he'));
  return items.length?items.map(item => '<div class="row"><div class="row-main">'+badge('leaf')+'<div><strong>'+escape(item.title)+'</strong><small>'+escape(item.amount)+'</small>'+
    (item.notes?'<small class="subline">'+escape(item.notes)+'</small>':'')+'</div></div><div class="row-actions"><span class="tag '+item.status+'">'+statuses[item.status]+'</span>'+
    rowActions('foods',item.id)+'</div></div>').join(''):empty('leaf','אין מזונות להצגה',foodQuery?'אפשר לחפש מזון או כמות אחרים.':'הוסיפו מזון וכמות כדי לתעד את הסבילות שלכם.');
}
function foods() {
  return head('מפת סבילות','איך הגוף שלך הגיב לכל מזון ובכל כמות',button('הוספת מזון','data-new="foods"'))+
    '<section class="panel"><div class="toolbar"><label for="food-query">חיפוש במפה</label><div><input type="search" id="food-query" placeholder="מזון או כמות" value="'+escape(foodQuery)+'"></div></div><div id="food-rows">'+foodRows()+'</div></section>';
}
function plan() {
  const items=state.plan.filter(item=>item.date===selectedDay);
  return head('תכנון שבועי','תכנון הפחתה והחזרה של מזונות לפי יום',button('הוספה לתכנון','data-new="plan"'))+
    '<div class="stack"><section class="panel"><div class="panel-head"><div><h2>השבוע שלי</h2><p>'+displayDate(week)+' – '+displayDate(shift(week,6),{day:'numeric',month:'short',year:'numeric'})+'</p></div>'+
    '<div class="row-actions">'+button('','data-week="-7" aria-label="השבוע הקודם"','right','icon-button')+
    button('','data-week="7" aria-label="השבוע הבא"','left','icon-button')+'</div></div>'+weekStrip(week,selectedDay,true)+
    '<div class="toolbar"><label for="phase">שלב נוכחי</label><div><select id="phase">'+options(phases,state.phase)+'</select></div></div></section>'+
    '<section class="panel"><h2>'+displayDate(selectedDay,{weekday:'long',day:'numeric',month:'long'})+'</h2>'+
    (items.length?items.map(item=>'<div class="row"><div class="row-main">'+badge('calendar')+'<div><strong>'+escape(item.title)+'</strong><small>'+
    escape([item.amount,phases[item.phase]].filter(Boolean).join(' · '))+'</small>'+(item.notes?'<small class="subline">'+escape(item.notes)+'</small>':'')+'</div></div>'+rowActions('plan',item.id)+'</div>').join(''):
    empty('calendar','אין פריטים ליום הזה','אפשר להוסיף מזון להפחתה או להחזרה.'))+'</section></div>';
}
function shopping() {
  const count=state.shopping.filter(item=>item.done).length;
  return head('רשימת קניות','כל מה שצריך לקנות בסופר',button('הוספת פריט','data-new="shopping"'))+
    '<section class="panel"><div class="panel-head"><h2>פריטי קנייה</h2><p>'+count+' מתוך '+state.shopping.length+' סומנו</p></div>'+
    (state.shopping.length?[...state.shopping].sort((a,b)=>Number(a.done)-Number(b.done)).map(item=>'<div class="row"><label class="row-main"><input class="check" type="checkbox" data-check="'+escape(item.id)+'"'+
    (item.done?' checked':'')+'><div class="'+(item.done?'done':'')+'"><strong>'+escape(item.title)+'</strong><small>'+escape(item.amount)+'</small></div></label>'+rowActions('shopping',item.id)+'</div>').join(''):
    empty('cart','רשימת הקניות ריקה','אפשר להוסיף מצרכים ולסמן אותם בסופר.'))+'</section>';
}
function settings() {
  const profile=state.profile;
  const details=profile ? '<section class="panel"><h2>הפרופיל שלי</h2><p>'+escape([profile.firstName,profile.lastName].filter(Boolean).join(' '))+'</p>'+
    '<p class="muted">'+escape([profile.birthDate && 'גיל '+ageFromBirthDate(profile.birthDate),genders[profile.gender]].filter(Boolean).join(' · '))+'</p></section>' : '';
  return head('גיבוי ושחזור',cloud?'הנתונים מסונכרנים בחשבון הפרטי שלך.':'הנתונים נשמרים בדפדפן במכשיר הזה.')+
    '<div class="stack">'+details+'<section class="panel"><h2>הורדת גיבוי</h2><p class="muted">קובץ הגיבוי כולל את היומן, מפת הסבילות, התכנון ורשימת הקניות.</p>'+
    button('הורדת קובץ גיבוי','data-action="export"','book')+'</section><section class="panel"><h2>שחזור מגיבוי</h2><p class="muted">שחזור מחליף את הנתונים הנוכחיים בנתונים שבקובץ.</p>'+
    button('בחירת קובץ גיבוי','data-action="import"','book','button secondary')+'<input id="backup-file" type="file" accept=".json,application/json" hidden></section></div>';
}
function render() {
  const page = route();
  const locked = !signedIn;
  document.querySelector('.sidebar').hidden = locked;
  document.body.classList.toggle('locked',locked);
  if (locked) {
    document.querySelector('#nav').replaceChildren();
    document.querySelector('#crumb').textContent='כניסה והרשמה';
    if (confirmationToken || authMode()) renderAuth();
    else renderWelcome();
    return;
  }
  document.querySelector('#nav').innerHTML = Object.entries(pages).filter(([name])=>name!=='settings').map(([name,[label,glyph]]) =>
    '<a href="#'+name+'"'+(name===page?' aria-current="page"':'')+'>'+icon(glyph)+'<span>'+label+'</span></a>').join('');
  document.querySelector('#crumb').textContent = pages[page][0];
  document.querySelector('#today').textContent = displayDate(today(),{weekday:'long',day:'numeric',month:'long'});
  const settingsButton = document.querySelector('[data-page="settings"]');
  settingsButton.toggleAttribute('aria-current',page==='settings');
  if(page==='settings') settingsButton.setAttribute('aria-current','page');
  main.innerHTML = {home,journal,foods,plan,shopping,settings}[page]();
  if (cloud) {
    document.querySelector('.sidebar-bottom small').textContent='היומן מסונכרן בענן';
    main.insertAdjacentHTML('beforeend','<div class="section toolbar">'+
      button('רענון מהענן','data-action="refresh-cloud"','book','button secondary')+
      button('התנתקות','data-action="sign-out"','settings','button secondary')+'</div>');
  } else {
    document.querySelector('.sidebar-bottom small').textContent='יומן חשבון מוצפן במכשיר';
    main.insertAdjacentHTML('beforeend','<div class="section">'+button('התנתקות מהחשבון המקומי','data-action="sign-out"','settings','button secondary')+'</div>');
  }
}
const textField = (name,label,value='',required=false) => field(name,label,value,'text',required);
function field(name,label,value='',type='text',required=false,limits='') {
  return '<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+escape(value)+'"'+(required?' required':'')+limits+'></label>';
}
function selectField(name,label,values,value) {
  return '<label class="field">'+label+'<select name="'+name+'">'+options(values,value)+'</select></label>';
}
const notes = value => '<label class="field">הערות<textarea name="notes" rows="2">'+escape(value)+'</textarea></label>';
function journalFields(type,item) {
  const [label,extra] = {
    meal:['מה אכלת?',textField('amount','כמות או פירוט מנות',item.amount)],
    symptom:['איזה תסמין הופיע?',field('intensity','עוצמת התסמין (1–10)',item.intensity,'number',true,' min="1" max="10"')],
    pain:['איפה או איך כאב?',field('intensity','עוצמת הכאב (1–10)',item.intensity,'number',true,' min="1" max="10"')],
    activity:['איזו פעילות עשית?',field('duration','משך בדקות',item.duration,'number',true,' min="1" max="1440"')]
  }[type];
  return textField('title',label,item.title,true)+extra;
}
function modal(title,fields,submit,onSubmit) {
  dialog.innerHTML = '<form><h2 id="dialog-title">'+title+'</h2><div class="form-fields">'+fields+
    '</div><p class="error" role="alert" hidden></p><div class="form-actions"><button class="button" type="submit">'+submit+
    '</button><button class="button secondary" type="button" data-action="cancel">ביטול</button></div></form>';
  const form=dialog.querySelector('form');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const values=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
    if(Object.entries(values).some(([key,value])=>!value && form.elements[key].required)) {
      const error=form.querySelector('.error');
      error.textContent='יש למלא את שדות החובה.';
      error.hidden=false;
      return;
    }
    const submitButton=form.querySelector('[type=submit]');
    submitButton.disabled=true;
    try {
      if(await onSubmit(values)) dialog.close();
    } finally {
      submitButton.disabled=false;
    }
  });
  dialog.showModal();
  return form;
}
function openEditor(list,item,type='meal') {
  const existing = Boolean(item);
  const defaults = {
    journal:{type,date:today(),time:timeFormat.format(new Date())},
    foods:{status:'unknown'},plan:{date:selectedDay,phase:state.phase},shopping:{done:false}
  };
  item ??= defaults[list];
  const fields = {
    journal:selectField('type','סוג הרישום',Object.fromEntries(Object.entries(types).map(([key,[label]])=>[key,label])),item.type || type)+
      field('date','תאריך',item.date,'date',true)+field('time','שעה',item.time,'time',true)+
      '<div class="form-fields journal-fields" style="margin:0">'+journalFields(item.type || type,item)+'</div>'+notes(item.notes),
    foods:textField('title','שם המזון',item.title,true)+textField('amount','כמות ויחידת מידה',item.amount,true)+
      selectField('status','סבילות אישית',statuses,item.status || 'unknown')+notes(item.notes),
    plan:field('date','תאריך',item.date,'date',true)+selectField('phase','פעולה מתוכננת',phases,item.phase || state.phase)+
      textField('title','שם המזון',item.title,true)+textField('amount','כמות מתוכננת',item.amount)+notes(item.notes),
    shopping:textField('title','שם הפריט',item.title,true)+textField('amount','כמות',item.amount)
  }[list];
  const nouns={journal:'רישום',foods:'מזון',plan:'פריט בתכנון',shopping:'פריט קנייה'};
  const form=modal((existing?'עריכת ':'הוספת ')+nouns[list],fields,'שמירה',async values=>{
    const record={id:item.id || crypto.randomUUID(),...values};
    if(list==='shopping') record.done=item.done;
    for (const name of ['intensity','duration']) {
      if (has(record,name)) record[name]=String(Number(record[name]));
    }
    const entries = existing ? state[list].map(entry=>entry.id===item.id?record:entry) : [...state[list],record];
    if (!await persist({...state,[list]:entries},cloud?'נשמר בענן':'נשמר במכשיר')) return false;
    if(list==='plan') {
      selectedDay=record.date;
      week=weekStart(record.date);
      render();
    }
    return true;
  });
  if(list==='journal') form.elements.type.addEventListener('change',event=>{
    const previousTitle=form.elements.title.value;
    form.querySelector('.journal-fields').innerHTML=journalFields(event.target.value,{title:previousTitle});
  });
}
const isObject = value => Boolean(value) && typeof value==='object' && !Array.isArray(value);
const isText = value => typeof value==='string';
const nonempty = value => isText(value) && Boolean(value.trim());
const dateOK = value => isText(value) && /^\d{4}-\d\d-\d\d$/.test(value) && !isNaN(fromDate(value)) && fromDate(value).toISOString().slice(0,10)===value;
const intBetween = (value,min,max) => isText(value) && /^\d+$/.test(value) && Number(value)>=min && Number(value)<=max;
function validate(data) {
  if(!isObject(data) || data.version!==1 || !has(phases,data.phase)) throw Error('Invalid backup');
  const rules = {
    journal:item=>has(types,item.type) && dateOK(item.date) && isText(item.time) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.time) &&
      isText(item.notes) && (item.type==='meal'?isText(item.amount):item.type==='activity'?intBetween(item.duration,1,1440):intBetween(item.intensity,1,10)),
    foods:item=>nonempty(item.amount) && has(statuses,item.status) && isText(item.notes),
    plan:item=>dateOK(item.date) && has(phases,item.phase) && isText(item.amount) && isText(item.notes),
    shopping:item=>isText(item.amount) && typeof item.done==='boolean'
  };
  for(const [list,rule] of Object.entries(rules)) {
    if(!Array.isArray(data[list])) throw Error('Invalid list');
    const ids=new Set();
    for(const item of data[list]) {
      if(!isObject(item) || !nonempty(item.id) || ids.has(item.id) || !nonempty(item.title) || !rule(item)) throw Error('Invalid item');
      ids.add(item.id);
    }
  }
  return data;
}
function download() {
  const {profile,...journal}=state;
  const url=URL.createObjectURL(new Blob([JSON.stringify(journal,null,2)],{type:'application/json'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='bis-tov-'+today()+'.json';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function restore(file) {
  const version = sessionVersion;
  let next;
  try { next=validate(JSON.parse(await file.text())); }
  catch { notify('לא ניתן לקרוא את הקובץ כגיבוי תקין של ביס טוב.'); return; }
  if (!signedIn || version!==sessionVersion) return;
  delete next.profile;
  if (state.profile) next.profile=state.profile;
  modal('החלפת הנתונים','<p>השחזור יחליף את כל הנתונים הנוכחיים בתוכן קובץ הגיבוי.</p>','שחזור',()=>persist(next,'הנתונים שוחזרו'));
}
document.addEventListener('click',async event=>{
  const target=event.target.closest('button');
  if(!target) return;
  const {page,new:list,type,day,week:offset,action,list:editedList,id}=target.dataset;
  if (signedIn && action==='sign-out' && !saving) {
    saving=true;
    try { await (cloud || localAccounts).signOut(); } catch { /* Clear this device even if offline. */ }
    finally {
      saving=false;
      signedIn=false;
      sessionVersion++;
      state=blank();
      journalFilter='all';
      foodQuery='';
      location.hash='home';
      if(dialog.open) dialog.close();
      dialog.replaceChildren();
      document.querySelector('#toast').textContent='';
      render();
    }
    return;
  }
  if (!signedIn) return;
  if (cloud && action==='refresh-cloud' && !saving) {
    saving=true;
    try {
      const remote=await cloud.load();
      const profile=state.profile;
      state=remote?validate(remote):blank();
      if (profile) state.profile=profile;
      render();
      notify('היומן מעודכן');
    } catch { notify('טעינת היומן נכשלה. נסו להיכנס מחדש.'); }
    finally { saving=false; }
    return;
  }
  if(page) location.hash=page;
  if(list) openEditor(list,null,type);
  if(day) { selectedDay=day; render(); main.querySelector('[data-day="'+day+'"]').focus(); }
  if(offset) { week=shift(week,Number(offset)); selectedDay=shift(selectedDay,Number(offset)); render(); main.querySelector('[data-week="'+offset+'"]').focus(); }
  if(action==='cancel') dialog.close();
  if(action==='export') download();
  if(action==='import') document.querySelector('#backup-file').click();
  if(action==='edit') openEditor(editedList,state[editedList].find(item=>item.id===id));
  if(action==='delete') modal('מחיקת הפריט','<p>למחוק את הפריט מהמעקב?</p>','מחיקה',()=>
    persist({...state,[editedList]:state[editedList].filter(item=>item.id!==id)},'הפריט נמחק'));
});
document.addEventListener('input',event=>{
  if(event.target.id==='food-query') {
    foodQuery=event.target.value;
    document.querySelector('#food-rows').innerHTML=foodRows();
  }
});
document.addEventListener('change',async event=>{
  const field=event.target;
  if(field.id==='journal-filter') {
    journalFilter=field.value;
    render();
    document.querySelector('#journal-filter').focus();
  }
  if(field.id==='phase') {
    if(!await persist({...state,phase:field.value},'שלב המעקב עודכן')) field.value=state.phase;
    document.querySelector('#phase').focus();
  }
  if(field.hasAttribute('data-check')) {
    const shopping=state.shopping.map(item=>item.id===field.dataset.check?{...item,done:field.checked}:item);
    if(await persist({...state,shopping},'רשימת הקניות עודכנה')) {
      [...document.querySelectorAll('[data-check]')].find(input=>input.dataset.check===field.dataset.check)?.focus();
    } else field.checked=!field.checked;
  }
  if(field.id==='backup-file' && field.files[0]) {
    const file=field.files[0];
    field.value='';
    restore(file);
  }
});
window.addEventListener('hashchange',()=>{confirmationToken=null; authNotice=''; render(); window.scrollTo(0,0);});
document.querySelectorAll('[data-icon]').forEach(element=>element.innerHTML=icon(element.dataset.icon));
render();

function welcomeHeader() {
  return '<header class="welcome-header"><a class="welcome-brand" href="#home">'+badge('leaf')+'<span>ביס טוב <small>יומן Low FODMAP</small></span></a></header>';
}
function renderWelcome() {
  const features = [
    ['book','יומן אישי','תיעוד ארוחות, תסמינים, כאב ופעילות גופנית לפי יום.'],
    ['leaf','מפת סבילות','מעקב אחר התגובה למזונות בכמויות שונות.'],
    ['calendar','תכנון שבועי','תכנון שלבי ההפחתה וההחזרה של מזונות.'],
    ['cart','רשימת קניות','ריכוז המצרכים שצריך לקנות וסימונם בסופר.']
  ];
  main.innerHTML = '<div class="welcome">'+welcomeHeader()+'<section class="hero welcome-hero"><div>'+
    '<span class="phase">'+icon('leaf')+' יומן Low FODMAP</span>'+
    '<h1>להכיר את מה שעושה לכם טוב</h1>'+
    '<p>ביס טוב עוזרת לעשות סדר במה שאכלתם, באיך שהרגשתם ובמזונות שתרצו לבדוק בהמשך.</p>'+
    '<div class="welcome-actions"><a class="button light" href="#sign-up">פתיחת חשבון</a>'+
    '<a class="button secondary" href="#sign-in">כניסה לחשבון</a></div></div></section>'+
    '<section class="section"><h2>מה אפשר לעשות בביס טוב?</h2><div class="welcome-features">'+features.map(([glyph,title,description])=>
      '<article class="panel">'+badge(glyph)+'<h3>'+title+'</h3><p class="muted">'+description+'</p></article>').join('')+
    '</div></section>'+(!cloud?'<p class="muted welcome-note">כל חשבון שומר יומן מוצפן ופרטי בדפדפן שבו נוצר.</p>':'')+'</div>';
}
function ageFromBirthDate(birthDate) {
  const current=today();
  return Number(current.slice(0,4))-Number(birthDate.slice(0,4))-(current.slice(5)<birthDate.slice(5)?1:0);
}
function readProfile(profile) {
  if (!isObject(profile)) return undefined;
  const {firstName,lastName,birthDate,gender}=profile;
  if (!nonempty(firstName) || !nonempty(lastName) ||
      (birthDate && (!dateOK(birthDate) || birthDate>today())) || !has(genders,gender)) return undefined;
  return {firstName:firstName.trim(),lastName:lastName.trim(),birthDate:birthDate || '',gender};
}
function profileFields() {
  return '<div class="profile-grid">'+
    '<label class="field">שם פרטי<input name="firstName" autocomplete="given-name" maxlength="64" required></label>'+
    '<label class="field">שם משפחה<input name="lastName" autocomplete="family-name" maxlength="64" required></label>'+
    field('birthDate','תאריך לידה (רשות)','','date',false,' max="'+today()+'"')+
    selectField('gender','מין (רשות)',genders,'unspecified')+'</div>';
}
function renderAuth() {
  const registration = authMode() === 'sign-up';
  const heading = confirmationToken ? 'אימות כתובת דוא״ל' :
    registration ? 'יצירת חשבון בביס טוב' : 'כניסה לביס טוב';
  const controls = confirmationToken ?
    '<p>לאישור כתובת הדוא״ל ולסיום ההרשמה, לחצו על הכפתור.</p><div><button class="button" type="submit">אימות דוא״ל</button></div>' :
    (registration?profileFields():'')+
    (cloud?'<label class="field">דוא״ל<input name="email" type="email" autocomplete="username" required></label>':
    '<label class="field">שם משתמש<input name="username" maxlength="64" autocomplete="username" required></label>')+
    '<label class="field">סיסמה<input name="password" type="password" autocomplete="'+
    (registration?'new-password" minlength="8':'current-password')+'" required></label>'+
    (registration?'<small>יש לבחור סיסמה של 8 תווים לפחות.</small>':'')+
    '<button class="button" type="submit">'+(registration?'יצירת חשבון':'כניסה')+'</button>';
  main.innerHTML = '<div class="welcome">'+welcomeHeader()+'<section class="panel login"><a class="text-button" href="#home">חזרה לעמוד הפתיחה</a><h1>'+heading+'</h1>'+
    (cloud?'':'<p class="muted">החשבון והיומן זמינים בדפדפן שבו נוצר החשבון.</p>')+
    '<p role="status"'+(authNotice?'':' hidden')+'>'+escape(authNotice)+'</p>'+
    '<form id="auth-form" method="post" class="form-fields">'+controls+'<p class="error" role="alert" hidden></p></form>'+
    (confirmationToken?'':'<a class="text-button" href="'+(registration?'#sign-in">כבר יש לך חשבון? כניסה':'#sign-up">עוד אין לך חשבון? הרשמה')+'</a>')+
    '</section></div>';
}

document.addEventListener('submit',async event=>{
  const form=event.target;
  if (form.id!=='auth-form') return;
  event.preventDefault();
  if (saving) return;
  saving=true;
  const submit=form.querySelector('[type=submit]');
  const password=form.elements.password;
  const errorText=form.querySelector('.error');
  const registration=!confirmationToken && authMode()==='sign-up';
  const profile=registration ? readProfile(Object.fromEntries(new FormData(form))) : undefined;
  if (registration && !profile) {
    errorText.textContent='בדקו שהשם ותאריך הלידה הוזנו כראוי.';
    errorText.hidden=false;
    saving=false;
    return;
  }
  submit.disabled=true;
  errorText.hidden=true;
  try {
    if (!cloud) {
      const username=form.elements.username.value.trim();
      const journal=registration ? await localAccounts.signUp(username,password.value,{...blank(),profile}) :
        await localAccounts.signIn(username,password.value);
      state=validate(journal);
      state.profile=readProfile(state.profile);
      signedIn=true;
      location.hash='home';
    } else if (confirmationToken) {
      await cloud.confirmEmail(confirmationToken);
      confirmationToken=null;
      openSignIn();
      authNotice='כתובת הדוא״ל אומתה. אפשר להיכנס עם הדוא״ל והסיסמה שבחרתם.';
    } else if (registration) {
      await cloud.signUp(form.elements.email.value.trim(),password.value,profile);
      openSignIn();
      authNotice='אם ניתן ליצור חשבון לכתובת הזו, תקבלו הודעה עם קישור לאימות. בדקו גם את תיקיית הספאם.';
    } else {
      const accountProfile=readProfile(await cloud.signIn(form.elements.email.value.trim(),password.value));
      const remote=await cloud.load();
      state=remote?validate(remote):blank();
      state.profile=accountProfile || readProfile(state.profile);
      if (authMode()) history.replaceState(null,'','#home');
      signedIn=true;
      authNotice='';
    }
    render();
  } catch (error) {
    if (cloud && !confirmationToken && !registration) {
      try { await cloud.signOut(); } catch { /* The client discards the session. */ }
    }
    if (!cloud) {
      localAccounts.signOut();
      errorText.textContent = {
        duplicate:'שם המשתמש כבר קיים בדפדפן הזה.',
        username:'יש למלא שם משתמש.',
        crypto:'הדפדפן לא מאפשר הצפנה בפתיחה הזו. נסו לפתוח את האפליקציה ישירות בדפדפן תומך.'
      }[error.message] || (registration?'יצירת החשבון נכשלה. בדקו שאחסון הדפדפן זמין.':'הכניסה נכשלה. בדקו את שם המשתמש והסיסמה.');
      errorText.hidden=false;
      return;
    }
    errorText.textContent = error.status===429 ? 'בוצעו יותר מדי ניסיונות. נסו שוב מאוחר יותר.' :
      confirmationToken ? 'לא הצלחנו לאמת את הכתובת. פתחו שוב את הקישור האחרון שקיבלתם.' :
      registration ? 'לא הצלחנו להשלים את ההרשמה. בדקו את הפרטים ונסו שוב.' :
      'הכניסה או טעינת היומן נכשלה. בדקו את פרטי הכניסה ושכתובת הדוא״ל אומתה.';
    errorText.hidden=false;
  } finally {
    if (password) password.value='';
    submit.disabled=false;
    saving=false;
  }
});

const C = [['Sabor', 'cuenta doble'], ['Presentación', 'cómo entra por los ojos'], ['Originalidad', 'sorpresa e ingenio']];
const KINDS = { croqueta: 'Croqueta', gilda: 'Gilda', tortilla: 'Tortilla', gamba: 'Gamba', jamon: 'Jamón', queso: 'Queso', salmon: 'Salmón', dulce: 'Dulce' };
const G = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/></svg>';
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = n => Number(n).toFixed(2).replace('.', ',');
const url = new URL(location.href);
let code = (url.searchParams.get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
let S = null, raw = '', tab = 'votar', cur = null, pick = [0, 0, 0], sure = '', busy = false, lost = 0, off, form = '', creating = url.searchParams.has('nuevo'), asGuest = false, member = false;
let stage = null, shot = '';

function say(t, keep) { $('msg').textContent = t; $('msg').hidden = !t; clearTimeout(off); if (t && !keep) off = setTimeout(() => say(''), 6000); }
if (url.searchParams.has('error')) say('No se ha podido entrar con Google. Inténtalo otra vez.');
if (url.searchParams.has('error') || creating) history.replaceState(null, '', code ? '?c=' + code : '/');

async function call(a, body) {
  const r = await fetch(`/api?a=${a}&c=${encodeURIComponent(code)}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error), { known: true });
  return j;
}
function apply(j) { const n = JSON.stringify(j); if (n === raw) return; raw = n; S = j; draw(); }
async function send(a, body) {
  if (busy) return false;
  busy = true;
  try {
    const j = await call(a, body);
    if (a === 'create') { code = j.contest.code; history.pushState(null, '', '?c=' + code); creating = false; tab = 'org'; }
    apply(j); return true;
  } catch (e) { say(e.known ? e.message : 'Sin conexión. Comprueba los datos o la wifi.'); return false; } finally { busy = false; }
}
let timer;
async function poll() {
  clearTimeout(timer);
  if (!busy && !document.hidden) {
    const asked = code;
    try { const j = await call('state'); if (lost > 1) say(''); lost = 0; if (!busy && asked === code) apply(j); }
    catch (e) { if (++lost === 2) say(e.known ? e.message : 'Sin conexión. Seguimos intentándolo.', true); }
  }
  timer = setTimeout(poll, !code ? 15000 : S?.contest?.phase === 'closed' ? 1500 : 3500);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
addEventListener('popstate', () => { code = (new URL(location.href).searchParams.get('c') || '').toUpperCase(); raw = ''; S = null; form = ''; cur = null; creating = false; poll(); });

const field = (label, input) => `<label>${label}${input}</label>`;
const googleBtn = (extra = '') => `<a class="btn google" href="/api/google${code ? '?c=' + encodeURIComponent(code) : ''}">${G} Entrar con Google</a>${extra}`;
const shareOptions = () => (S.tapas || []).map(t => `<option value="${esc(t.id)}">Comparto «${esc(t.name)}» con ${esc(t.cooks)}</option>`).join('');
const personFields = () => field('Tu nombre', `<input id="nombre" maxlength="30" autocomplete="given-name" required value="${esc(S.user?.name)}">`)
  + field('¿Presentas tapa?', `<select id="modo"><option value="no">No, solo soy juez</option><option value="new">Sí, una tapa mía</option>${shareOptions()}</select>`)
  + `<div id="nueva" hidden style="display:grid;gap:14px">${field('Nombre de la tapa', '<input id="tapa" maxlength="40" autocomplete="off">')}<fieldset><legend>¿A cuál se parece más?</legend><div class="kinds">${Object.entries(KINDS).map(([k, n], i) => `<label><input type="radio" name="kind" id="k-${k}" value="${k}" ${i ? '' : 'checked'}>${n}</label>`).join('')}</div></fieldset></div>`;

function home() {
  if (creating) {
    if (S.google && !S.user?.email) return ['crear-login', `<h2>Crear un concurso</h2><p class="soft gap">Quien organiza entra con Google para no perder el concurso si cambia de móvil.</p><div class="gap">${googleBtn()}</div><button class="gap" id="inicio" data-home>Volver</button>`];
    return ['crear', `<h2>Crear un concurso</h2><form id="f" data-form="create">${field('Nombre del concurso', '<input id="concurso" maxlength="40" required placeholder="Tapas de Navidad">')}${field('Máximo de personas, contándote a ti', '<input id="max" type="number" inputmode="numeric" min="2" max="60" value="12" required>')}${personFields()}${S.google ? '<label class="check"><input type="checkbox" id="guests"><span>Dejar entrar también sin Google. Seguirás aceptando a cada persona.</span></label>' : ''}<button class="go" id="ok">Crear concurso</button></form><button class="gap" id="inicio" data-home>Volver</button>`];
  }
  const mine = S.mine || [];
  return ['inicio' + JSON.stringify([mine, S.user]), `<h2>¿Tienes un código?</h2><form id="f" data-form="code"><input id="codigo" aria-label="Código del concurso" maxlength="6" minlength="6" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234"><button class="go" id="ok">Entrar al concurso</button></form><button class="alt gap" id="crear" data-create>Crear un concurso</button>`
    + (mine.length ? `<h2 class="top">Tus concursos</h2>${mine.map(k => `<a class="item" href="?c=${esc(k.code)}"><span>${esc(k.name)}<small>${k.owner ? 'Lo organizas tú' : 'Participas'}</small></span><span>${esc(k.code)}</span></a>`).join('')}` : '')
    + (S.user?.email ? `<p class="soft top">Has entrado como ${esc(S.user.email)}</p><button class="alt gap" id="fuera" data-logout>Cerrar sesión</button>` : '')];
}
function join() {
  const k = S.contest, head = `<h2>${esc(k.name)}</h2><p class="soft gap">Organiza ${esc(k.owner)}. ${k.count} de ${k.max} personas dentro.</p>`;
  if (k.phase === 'closed') return ['cerrado', head + '<p class="gap">La votación ya está cerrada.</p>' + (S.user ? '' : `<div class="gap">${googleBtn()}</div>`)];
  if (S.google && !S.user?.email && !(k.guests && (asGuest || S.user))) return ['login' + k.guests, head + `<div class="gap">${googleBtn(k.guests ? '<button class="alt gap" id="sin" data-guest>Entrar sin Google</button>' : '')}</div>`];
  return ['unirse', head + `<form id="f" data-form="join">${personFields()}<button class="go" id="ok">Pedir entrar</button></form>${S.user?.email ? `<p class="soft gap">Entras como ${esc(S.user.email)}. <button id="fuera" data-logout class="link" style="width:auto;display:inline;min-height:44px">Usar otra cuenta</button></p>` : ''}`];
}

function votar() {
  if (S.contest.phase === 'closed') return final();
  const ts = S.tapas.filter(t => t.id !== S.me.tapa), open = S.contest.phase === 'vote', t = open && ts.find(t => t.id === cur);
  if (t) return `<p class="soft">De ${esc(t.cooks)}</p><h2 style="font-size:34px">${esc(t.name)}</h2>` + C.map((c, i) => `<div class="crit" role="group" aria-label="${c[0]}"><h3>${c[0]}<small>${c[1]}</small></h3><div class="five">${[1, 2, 3, 4, 5].map(n => `<button id="c${i}${n}" data-crit="${i}" data-n="${n}" class="${n <= pick[i] ? 'on' : ''}" aria-pressed="${n === pick[i]}" aria-label="${c[0]}: ${n} de 5">${n}</button>`).join('')}</div></div>`).join('')
    + `<div class="row"><button class="alt" id="volver" data-back>Volver</button><button class="go" id="guardar" data-save ${pick.every(Boolean) ? '' : 'disabled'}>Guardar voto</button></div>`;
  const d = ts.filter(t => t.vote).length;
  const text = !open ? 'Ya estás dentro. La votación empezará cuando la abra quien organiza.' : !ts.length ? 'Aún no hay tapas que votar.' : d === ts.length ? 'Has votado todas. Puedes cambiar tus notas hasta que se cierre la votación.' : `Llevas ${d} de ${ts.length}. Toca una tapa cuando la hayas probado.`;
  return `<h2>Hola, ${esc(S.me.name)}</h2><p class="soft" style="margin:6px 0 16px">${text}</p>` + S.tapas.map(t => t.id === S.me.tapa || !open
    ? `<div class="item own"><span>${esc(t.name)}<small>${t.id === S.me.tapa ? 'Tu tapa' : esc(t.cooks)}</small></span><span>${t.id === S.me.tapa && open ? 'No la votas' : ''}</span></div>`
    : `<button class="item ${t.vote ? 'ok' : ''}" id="v-${esc(t.id)}" data-vote="${esc(t.id)}"><span>${esc(t.name)}<small>${esc(t.cooks)}</small></span><span>${t.vote ? 'Votada' : 'Votar'}</span></button>`).join('');
}
const revealBtn = () => S.me.owner && S.shown < S.top ? `<button class="go gap" id="rev" data-do="reveal">${['Revelar a la ganadora', 'Revelar el segundo puesto', 'Revelar el tercer puesto'][S.top - S.shown - 1]}</button>` : '';
function final() {
  const { top, shown, podium, ranking } = S, N = ['Tapa ganadora', 'Segundo puesto', 'Tercer puesto'];
  if (!top) return '<h2>Votación cerrada</h2><p class="gap">No hay ningún voto.</p>';
  let h = shown < top ? `<h2>${shown ? 'Y ahora…' : 'Votación cerrada'}</h2><p class="soft gap">${shown ? (top - shown > 1 ? 'Aún queda sitio en el podio.' : 'Falta por saber quién gana.') : 'El podio está a punto de aparecer.'}</p>${revealBtn()}` : '';
  h += podium.map((g, i) => { const p = top - shown + i; return `<div class="pod ${p ? '' : 'win'}"><b>${N[p]}${g.length > 1 ? ', empate' : ''}</b>${g.map(t => `<h2>${esc(t.name)}</h2><p>${esc(t.cooks)}, ${num(t.score)} de 5</p>`).join('')}</div>`; }).join('');
  if (ranking) h += '<h2 class="top">Clasificación</h2>' + ranking.map((g, i) => g.map(t => `<div class="rk"><h3><span>${i + 1}. ${esc(t.name)}</span><span>${num(t.score)}</span></h3><div class="bar"><i style="width:${Number(t.score) * 20}%"></i></div><p class="soft">Sabor ${num(t.s)}, presentación ${num(t.p)}, originalidad ${num(t.o)}. ${esc(t.n)} ${t.n === 1 ? 'voto' : 'votos'}</p></div>`).join('')).join('') + '<p class="soft gap">Nota media de los jueces; el sabor vale la mitad. Si hay empate, gana la de más sabor.</p>';
  return h;
}
function org() {
  const k = S.contest, wait = S.people.filter(p => !p.accepted), inside = S.people.filter(p => p.accepted), left = inside.filter(p => p.done < p.of), link = `${location.origin}/?c=${k.code}`;
  const who = p => `<b>${esc(p.name)}</b><br><span class="soft">${esc(p.email || 'Sin cuenta de Google')}<br>${esc(p.tapa || 'Solo juez')}`;
  let h = '';
  if (k.phase !== 'closed' && wait.length) h += `<h2>${wait.length} ${wait.length === 1 ? 'persona espera' : 'personas esperan'}</h2>` + wait.map(p => `<div class="per"><div>${who(p)}</span></div><button class="yes" id="a-${esc(p.id)}" data-do="accept" data-id="${esc(p.id)}">Aceptar</button><button class="link" id="d-${esc(p.id)}" data-do="remove" data-id="${esc(p.id)}">${sure === 'remove' + p.id ? '¿Seguro?' : 'Rechazar'}</button></div>`).join('') + '<div class="top"></div>';
  if (k.phase === 'closed') h += '<h2>Votación cerrada</h2>' + (S.shown < S.top ? revealBtn() + '<p class="soft gap">Aparece en todos los móviles a la vez.</p>' : '<p class="soft gap">El podio está en la pestaña Concurso.</p>') + (S.shown ? '' : '<button class="alt gap" id="abrir" data-do="reopen">Reabrir la votación</button>');
  else {
    const text = `Te invito a «${k.name}». Entra aquí para votar las tapas: ${link}`;
    let svg = ''; try { const q = qrcode(0, 'M'); q.addData(link); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch { /* queda el código escrito */ }
    h += `<h2>Invita</h2><a class="btn wa gap" id="wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Enviar por WhatsApp</a><div id="qr">${svg}</div><p class="code">${esc(k.code)}</p>`;
    h += k.phase === 'join' ? `<button class="go top" id="abre" data-do="vote">Abrir la votación</button>` : `<button class="go top" id="cierra" data-do="close">${sure === 'close' ? (left.length ? 'Faltan votos. ¿Cerrar igualmente?' : '¿Seguro que quieres cerrarla?') : 'Cerrar la votación'}</button>`;
  }
  h += `<h2 class="top">Dentro: ${inside.length} de ${k.max}</h2>` + inside.map(p => `<div class="per"><div>${who(p)}${k.phase === 'join' ? '' : `. ${p.done} de ${p.of} votos`}</span></div>${p.owner || k.phase === 'closed' ? '' : `<button class="link" id="d-${esc(p.id)}" data-do="remove" data-id="${esc(p.id)}">${sure === 'remove' + p.id ? '¿Seguro?' : 'Quitar'}</button>`}</div>`).join('');
  if (k.phase !== 'closed') h += `<div class="row"><button class="alt" id="menos" data-max="${k.max - 1}" ${k.max <= Math.max(2, inside.length) ? 'disabled' : ''}>Una plaza menos</button><button class="alt" id="mas" data-max="${k.max + 1}" ${k.max >= 60 ? 'disabled' : ''}>Una plaza más</button></div>`;
  return h;
}

function syncForm() { // muestra los campos de la tapa y la previsualiza en 3D
  const m = $('modo'); if (!m) return;
  $('nueva').style.display = m.value === 'new' ? 'grid' : 'none'; $('nueva').hidden = m.value !== 'new'; $('tapa').required = m.value === 'new';
}
function mount(key, html) {
  if (form === key) { // no se redibuja mientras se escribe; solo se actualizan las tapas compartibles
    const m = $('modo');
    if (m && document.activeElement !== m) { const v = m.value; m.querySelectorAll('option:nth-child(n+3)').forEach(o => o.remove()); m.insertAdjacentHTML('beforeend', shareOptions()); m.value = v; if (!m.value) m.value = 'no'; syncForm(); }
    return;
  }
  form = key; $('view').innerHTML = html; syncForm();
}
function draw() {
  if (!S) return;
  const f = document.activeElement?.id, me = S.me, k = S.contest;
  $('title').textContent = k?.name || 'Concurso de tapas'; document.title = k?.name || 'Concurso de tapas';
  $('nav').hidden = !me?.owner;
  if (me?.accepted && !member) { member = true; if (form === 'espera') say(`Dentro. ¡Suerte, ${me.name}!`); }
  if (me && !me.accepted) member = false;
  if (!me && member) { member = false; say('Quien organiza te ha quitado del concurso.'); }
  if (!code) mount(...home());
  else if (!k) mount('nada', '<h2>Ese concurso no existe</h2><p class="soft gap">Revisa el código.</p><button class="go gap" id="inicio" data-home>Escribir otro código</button>');
  else if (!me) mount(...join());
  else if (!me.accepted) mount('espera', k.phase === 'closed' ? '<h2>La votación ya está cerrada</h2>' : `<h2>Esperando a ${esc(k.owner)}</h2><p class="soft gap">Le ha llegado tu petición, ${esc(me.name)}. Cuando te acepte, entrarás solo. No hace falta recargar.</p><button class="alt top" id="cancela" data-cancel>Cambiar mis datos</button>`);
  else {
    form = '';
    const wait = S.people?.filter(p => !p.accepted).length || 0;
    $('t-org').textContent = wait && k.phase !== 'closed' ? `Organizar (${wait})` : 'Organizar';
    for (const x of ['votar', 'org']) x === tab ? $('t-' + x).setAttribute('aria-current', 'page') : $('t-' + x).removeAttribute('aria-current');
    $('view').innerHTML = tab === 'org' && me.owner ? org() : votar();
    if (f && document.activeElement?.id !== f) $(f)?.focus({ preventScroll: true });
  }
  scene();
}
function scene() {
  if (!stage || !S) return;
  const all = (S.tapas || []).map(({ id, name, kind }) => ({ id, name, kind }));
  const demo = ['jamon', 'gilda', 'croqueta'].map((kind, i) => ({ id: 'd' + i, name: '', kind }));
  let next;
  const kind = $('modo')?.value === 'new' && document.querySelector('[name=kind]:checked')?.value;
  if (kind) next = { mode: 'tapa', focus: 'p' + kind, tapas: [{ id: 'p' + kind, name: '', kind }] };
  else if (S.me?.accepted && S.contest.phase === 'closed' && S.top) next = { mode: 'podio', tapas: all, top: S.top, shown: S.shown, podium: S.podium.map(g => g.map(t => t.id)) };
  else if (S.me?.accepted && cur && tab === 'votar' && S.contest.phase === 'vote' && all.some(t => t.id === cur)) next = { mode: 'tapa', focus: cur, tapas: all };
  else next = { mode: 'mesa', tapas: all.length ? all : demo };
  const n = JSON.stringify(next); if (n !== shot) { shot = n; stage.set(next); }
}

document.addEventListener('change', e => { if (e.target.id === 'modo' || e.target.name === 'kind') { syncForm(); scene(); } });
document.addEventListener('submit', async e => {
  e.preventDefault(); const kind = e.target.dataset.form;
  if (kind === 'code') { location.href = '/?c=' + encodeURIComponent($('codigo').value.trim().toUpperCase()); return; }
  const m = $('modo').value;
  const p = { name: $('nombre').value, mode: /^\d+$/.test(m) ? +m : m, tapa: $('tapa').value, kind: document.querySelector('[name=kind]:checked')?.value };
  $('ok').disabled = true;
  const ok = kind === 'create' ? await send('create', { ...p, contest: $('concurso').value, max: +$('max').value, guests: $('guests')?.checked === true }) : await send('join', p);
  if (ok) scrollTo(0, 0); else if ($('ok')) $('ok').disabled = false;
});
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !S || b.id === 'ok') return;
  const d = b.dataset, was = sure; sure = '';
  if (d.tab) { tab = d.tab; cur = null; }
  else if ('create' in d) { creating = true; scrollTo(0, 0); }
  else if ('home' in d) { creating = false; if (code) { location.href = '/'; return; } }
  else if ('guest' in d) asGuest = true;
  else if ('logout' in d) { member = false; await send('logout', {}); }
  else if ('cancel' in d) await send('cancel', {});
  else if (d.vote) { cur = +d.vote; pick = [...(S.tapas.find(t => t.id === cur)?.vote || [0, 0, 0])]; scrollTo({ top: 0, behavior: 'smooth' }); }
  else if ('back' in d) cur = null;
  else if (d.crit) pick[d.crit] = +d.n;
  else if ('save' in d) { if (await send('vote', { tapa: cur, s: pick })) { cur = null; scrollTo({ top: 0, behavior: 'smooth' }); } }
  else if (d.max) await send('admin', { do: 'max', max: +d.max });
  else if (d.do) {
    const key = d.do + (d.id || '');
    if (['remove', 'close'].includes(d.do) && was !== key) sure = key;
    else if (await send('admin', { do: d.do, id: +d.id || 0, from: S.shown ?? 0 }) && d.do === 'reveal') { tab = 'votar'; scrollTo({ top: 0, behavior: 'smooth' }); }
  }
  draw();
});

poll();
// El 3D se carga aparte: si falla, la votación sigue funcionando.
Promise.all([import('./escena.js'), document.fonts?.load('40px "Lilita One"').catch(() => {})]).then(([m]) => { stage = m.createStage($('c')); scene(); }).catch(e => { console.warn('Sin 3D:', e); document.body.classList.add('no3d'); });

/* Sign-in, saving and the phone widget for the hosted planner. Loaded before the planner's own script. */
{
const V = '13.5.1', URL_ = f => `https://www.gstatic.com/firebasejs/${V}/firebase-${f}.js`;
const cfg = window.FIREBASE || {}, on = !!cfg.apiKey;
let quiet, FS, AU, auth, db, uid, items = new Map(), lastSent = '';
const S = document.createElement('style');
S.textContent = `#gate{position:fixed;inset:0;z-index:60;background:#FAF5CF;color:#0B0F2E;display:grid;place-content:center;justify-items:center;gap:16px;text-align:center;padding:24px}#gate[hidden]{display:none}#gate h1{color:#0B0F2E;font:400 clamp(90px,24vw,150px)/.85 "League Gothic",Impact,sans-serif;text-transform:uppercase}#gate img{width:150px;border-radius:34px}#gate p{max-width:36ch}`;
document.head.append(S);
const gate = document.createElement('div'); gate.id = 'gate'; gate.hidden = !on;
gate.innerHTML = '<img src="icon-512.png" alt=""><h1>suki 2027</h1><p id="gmsg" role="status">Opening…</p><button class="btn" id="gin" hidden>Sign in with Google</button>';
document.body.append(gate);
const msg = t => document.getElementById('gmsg').textContent = t;
const why = e => ({'auth/unauthorized-domain': 'This web address isn’t allowed yet. Add it in Firebase under Authentication, Settings, Authorized domains.', 'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.', 'auth/operation-not-allowed': 'Google sign-in is off. Turn it on in Firebase under Authentication, Sign-in method.', 'auth/popup-closed-by-user': 'The sign-in window closed. Try again.', 'auth/network-request-failed': 'No connection. Check your internet and try again.'}[e?.code] || 'Sign-in didn’t work. ' + (e?.code || ''));
let signedIn; const user = new Promise(r => signedIn = r);
async function start() {
  try {
    const [A, U, F] = await Promise.all([import(URL_('app')), import(URL_('auth')), import(URL_('firestore'))]);
    AU = U; FS = F;
    const app = A.initializeApp(cfg);
    auth = U.getAuth(app);
    db = F.initializeFirestore(app, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()})});
    U.onAuthStateChanged(auth, u => {
      if (u) { uid = u.uid; gate.hidden = true; signedIn(u); }
      else { gate.hidden = false; msg('Sign in to open your planner.'); document.getElementById('gin').hidden = false; }
    });
  } catch (e) { msg('Couldn’t load. Check your internet and reload.'); console.error(e); }
}
document.getElementById('gin').onclick = () => AU.signInWithPopup(auth, new AU.GoogleAuthProvider()).catch(e => msg(why(e)));

if (on) {
  const col = () => FS.collection(db, 'users', uid, 'items'), ref = id => FS.doc(db, 'users', uid, 'items', id);
  const store = {collection: () => ({
    doc: id => ({set: v => FS.setDoc(ref(id), v), delete: () => FS.deleteDoc(ref(id))}),
    // Metadata changes matter: an empty account is only confirmed by one. If the server stays quiet, open anyway.
    onSnapshot: (ok, bad) => FS.onSnapshot(col(), {includeMetadataChanges: true}, q => {
      items = new Map(q.docs.map(d => [d.id, d.data()])); clearTimeout(quiet); ok(q); later();
      if (q.metadata.fromCache && !q.docs.length) quiet = setTimeout(() => ok({docs: [], metadata: {fromCache: false}}), 6000);
    }, e => { if (e.code === 'permission-denied') { gate.hidden = false; msg('This Google account isn’t allowed. Check the email in your Firestore rules, then sign in again.'); document.getElementById('gin').hidden = false; AU.signOut(auth); } bad(e); })
  })};
  window.claude = {use: async n => { if (n === 'db') { await user; return store; } if (n === 'user') { await user; return {id: async () => uid}; } return null; }};
  start();
}

/* ---------- phone widget: a small summary for the next 7 days, never weight or money ---------- */
const p2 = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const plus = n => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const mon = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7);
function quarters() { // the next few quarter starts, so the widget can count down on its own
  const y = new Date().getFullYear(), o = [];
  for (let k = -1; k < 9; k++) o.push({q: 'Q' + ((k % 4 + 4) % 4 + 1), s: iso(mon(new Date(y, k * 3, 1)))});
  return o;
}
function summary() {
  const L = [...items.values()], days = {};
  for (let n = 0; n < 7; n++) { const d = plus(n); days[d] = L.filter(i => i.t === 'task' && !i.done && (i.d === d || (n === 0 && i.d && i.d < d))).sort((a, b) => (a.h || '99') < (b.h || '99') ? -1 : 1).slice(0, 6).map(i => (i.h ? i.h + ' ' : '') + i.text); }
  const t = plus(0), H = L.filter(i => i.t === 'habit');
  return {days, q: quarters(), today: t, habits: H.length, done: H.filter(h => h.days && h.days[t]).length, steps: items.get('w-' + t)?.steps || 0};
}
let tm; function later() { clearTimeout(tm); tm = setTimeout(send, 1500); }
async function send() {
  const id = items.get('settings')?.widget; if (!id || !uid) return;
  const j = JSON.stringify(summary()); if (j === lastSent) return;
  try { await FS.setDoc(FS.doc(db, 'widget', id), {j}); lastSent = j; } catch (e) { console.error('widget', e); }
}
const code = id => `// suki 2027 widget for Scriptable
const URL = "https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/widget/${id}?key=${cfg.apiKey}";
const HOME = "${location.origin + location.pathname}";
const C = {bg: new Color("#FAF5CF"), text: new Color("#0B0F2E"), accent: new Color("#E57B62")};
const pad = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const fm = FileManager.local(), file = fm.joinPath(fm.documentsDirectory(), "suki-2027.json");
let data = null;
try {
  const r = await new Request(URL).loadJSON();
  data = JSON.parse(r.fields.j.stringValue);
  fm.writeString(file, JSON.stringify(data));
} catch (e) { if (fm.fileExists(file)) data = JSON.parse(fm.readString(file)); }

const w = new ListWidget();
w.backgroundColor = C.bg;
w.url = HOME;
w.setPadding(14, 16, 14, 16);
const add = (t, size, color, bold) => { const x = w.addText(t); x.font = bold ? Font.blackRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size); x.textColor = color; x.lineLimit = 1; x.minimumScaleFactor = 0.7; return x; };
if (!data) {
  add("suki 2027", 16, C.accent, true);
  add("Open the planner once, then come back.", 13, C.text).lineLimit = 3;
} else {
  const now = new Date(), t = iso(now), small = config.widgetFamily === "small";
  let k = 0; while (k + 2 < data.q.length && data.q[k + 1].s <= t) k++;
  const e = data.q[k + 1].s.split("-").map(Number);
  const left = Math.round((new Date(e[0], e[1] - 1, e[2]) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5) - 1;
  const tasks = data.days[t] || [], same = data.today === t;
  add(tasks.length ? tasks.length + " to go" : "Nothing planned", small ? 24 : 28, C.accent, true);
  add(data.q[k].q + ", " + left + " days left", 13, C.text);
  w.addSpacer(8);
  for (const x of tasks.slice(0, small ? 2 : config.widgetFamily === "large" ? 6 : 3)) add("\\u25CB " + x, 14, C.text);
  w.addSpacer();
  add("Habits " + (same ? data.done : 0) + "/" + data.habits + (same && data.steps ? "   " + data.steps.toLocaleString() + " steps" : ""), 13, C.accent, true);
}
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();
`;
window.siteSettings = () => {
  if (!on) return '<div><b>Login and sync</b><p class="mut">Not set up yet. Fill in config.js to save to your own account and use the phone widget.</p></div>';
  const id = items.get('settings')?.widget;
  return `<div><b>Phone widget</b><p class="mut">Shows today’s tasks, habits, steps and days left. Never weight or money. Anyone who has the widget code can read that summary, so keep it to yourself.</p><div class="row" style="margin-top:10px">${id ? '<button class="btn" data-cloud="copy">Copy widget code</button><button class="lnk" data-cloud="off">Turn off</button>' : '<button class="btn" data-cloud="on">Turn on</button>'}</div></div><div><b>Account</b><div class="row"><button class="lnk" data-cloud="out">Sign out</button></div></div>`;
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-cloud]'); if (!b) return; const k = b.dataset.cloud, P = window.planner;
  if (k === 'on') { const id = [...crypto.getRandomValues(new Uint8Array(20))].map(x => x.toString(16).padStart(2, '0')).join(''); lastSent = ''; P.setWidget(id); }
  if (k === 'off') { const id = items.get('settings')?.widget; P.setWidget(null); if (id) FS.deleteDoc(FS.doc(db, 'widget', id)).catch(() => P.say('Couldn’t remove the summary. Try again online.')); }
  if (k === 'copy') navigator.clipboard.writeText(code(items.get('settings').widget)).then(() => P.say('Copied. Paste it into Scriptable.'), () => P.say('Your browser blocked copying'));
  if (k === 'out') { await AU.signOut(auth); location.reload(); }
});
window.__code = code;
}

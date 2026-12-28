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

/* ---------- phone widget: one small summary, two widgets, never weight or amounts of money ---------- */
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
  const m = t.slice(0, 7), last = c => { const x = [...(c.log || [])].sort((a, b) => a.d < b.d ? -1 : 1).pop(); return x ? +x.v || 0 : 0; };
  const soc = L.find(i => i.t === 'goal' && i.mode === 'social');
  const dom = {month: m, bills: L.filter(i => i.t === 'bill' && !(i.paid && i.paid[m])).length, allBills: L.filter(i => i.t === 'bill').length, proj: L.filter(i => i.t === 'proj' && i.st === 'doing').length, fol: ((soc && soc.ch) || []).reduce((n, c) => n + last(c), 0), goals: L.filter(i => i.t === 'goal').length, mind: L.filter(i => i.t === 'thought').length};
  return {dom, days, q: quarters(), today: t, habits: H.length, done: H.filter(h => h.days && h.days[t]).length, steps: items.get('w-' + t)?.steps || 0};
}
let tm; function later() { clearTimeout(tm); tm = setTimeout(send, 1500); }
async function send() {
  const id = items.get('settings')?.widget; if (!id || !uid) return;
  const j = JSON.stringify(summary()); if (j === lastSent) return;
  try { await FS.setDoc(FS.doc(db, 'widget', id), {j}); lastSent = j; } catch (e) { console.error('widget', e); }
}
const base = (id, name) => `// suki 2027 ${name} widget for Scriptable
const URL = "https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/widget/${id}?key=${cfg.apiKey}";
const HOME = "${location.origin + location.pathname}";
const cream = new Color("#FAF5CF"), paper = new Color("#FFFCEE"), navy = new Color("#0B0F2E"), coral = new Color("#E57B62");
const pad = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const big = n => new Font("AvenirNextCondensed-Heavy", n), body = n => new Font("AvenirNext-DemiBold", n);
const add = (to, t, font, color, lines) => { const x = to.addText(t); x.font = font; x.textColor = color; x.lineLimit = lines || 1; x.minimumScaleFactor = 0.6; return x; };
async function load() {
  const fm = FileManager.local(), file = fm.joinPath(fm.documentsDirectory(), "suki-2027.json");
  try {
    const r = await new Request(URL).loadJSON(), d = JSON.parse(r.fields.j.stringValue);
    fm.writeString(file, JSON.stringify(d));
    return d;
  } catch (e) { return fm.fileExists(file) ? JSON.parse(fm.readString(file)) : null; }
}
`;
const ideaCode = id => base(id, 'brain dump') + `
if (config.runsInWidget) {
  const data = await load(), n = data && data.dom ? data.dom.mind : 0, small = config.widgetFamily === "small";
  const w = new ListWidget();
  w.backgroundColor = navy;
  w.url = URLScheme.forRunningScript();
  w.setPadding(16, 16, 16, 16);
  add(w, small ? "WHAT'S ON\\nYOUR MIND?" : "WHAT'S ON YOUR MIND?", big(small ? 25 : 36), cream, 2);
  if (n) { w.addSpacer(2); add(w, n + (n === 1 ? " thought" : " thoughts") + " to sort", body(13), cream); }
  w.addSpacer();
  const row = w.addStack(), pill = row.addStack();
  pill.backgroundColor = coral; pill.cornerRadius = 16; pill.setPadding(7, 14, 7, 14);
  add(pill, "+ Add an idea", body(14), navy);
  row.addSpacer();
  w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
  Script.setWidget(w);
} else {
  const a = new Alert();
  a.title = "What's on your mind?";
  a.addTextField("Type it before it goes");
  a.addAction("Save");
  a.addCancelAction("Cancel");
  const pick = await a.presentAlert(), text = a.textFieldValue(0).trim();
  if (pick === 0 && text) Safari.open(HOME + "#idea=" + encodeURIComponent(text));
}
Script.complete();
`;
const overCode = id => base(id, 'overview') + `
const data = await load(), w = new ListWidget(), fam = config.widgetFamily || "medium", small = fam === "small", large = fam === "large";
w.backgroundColor = cream;
w.url = HOME;
w.setPadding(12, 12, 12, 12);
if (!data || !data.dom) {
  add(w, "SUKI 2027", big(26), navy);
  add(w, "Open the planner once, then come back.", body(13), navy, 3);
} else {
  const now = new Date(), t = iso(now), D = data.dom, same = data.today === t;
  let k = 0; while (k + 2 < data.q.length && data.q[k + 1].s <= t) k++;
  const e = data.q[k + 1].s.split("-").map(Number);
  const left = Math.round((new Date(e[0], e[1] - 1, e[2]) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5) - 1;
  const short = n => n >= 1e4 ? Math.round(n / 1e3) + "K" : n >= 1e3 ? String(+(n / 1e3).toFixed(1)) + "K" : String(n);
  const bills = D.month === t.slice(0, 7) ? D.bills : D.allBills, todo = (data.days[t] || []).length;
  let T = [
    ["today", "Today", String(todo), todo ? "to do" : "all clear", "today"],
    ["well", "Wellness", (same ? data.done : 0) + "/" + data.habits, "habits", "habits"],
    ["money", "Money", String(bills), bills === 1 ? "bill to pay" : "bills to pay", bills === 1 ? "bill to pay" : "bills to pay"],
    ["proj", "Projects", String(D.proj), "on the go", "projects"],
    ["social", "Social", short(D.fol), "followers", "followers"],
    ["goals", "Goals", String(D.goals), "in play", D.goals === 1 ? "goal" : "goals"]
  ];
  if (small) T = [T[0], T[1], T[3], T[4]];
  const top = w.addStack();
  add(top, small ? data.q[k].q : "SUKI 2027", big(large ? 26 : 16), navy);
  top.addSpacer();
  add(top, small ? left + " days left" : data.q[k].q + ", " + left + " days left", body(large ? 14 : 11), navy);
  w.addSpacer(large ? 10 : 6);
  const per = small || large ? 2 : 3, W = small ? 61 : large ? 148 : 97, H = small ? 50 : large ? 88 : 51;
  for (let r = 0; r < T.length; r += per) {
    if (r) w.addSpacer(large ? 8 : 6);
    const row = w.addStack();
    T.slice(r, r + per).forEach((x, i) => {
      if (i) row.addSpacer();
      const c = row.addStack(), on = x[0] === "today";
      c.layoutVertically(); c.size = new Size(W, H); c.cornerRadius = 10; c.backgroundColor = on ? navy : paper;
      c.setPadding(large ? 8 : 4, large ? 12 : 8, large ? 8 : 4, 6);
      if (!small) c.url = HOME + "#" + x[0];
      const ink = on ? cream : navy, line = (t, f) => { const z = c.addStack(); add(z, t, f, ink); z.addSpacer(); };
      if (large) line(x[1], body(13));
      line(x[2], big(large ? 34 : 23));
      line(large ? x[3] : x[4], body(large ? 13 : 10));
    });
  }
}
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();
`;
window.siteSettings = () => {
  if (!on) return '<div><b>Login and sync</b><p class="mut">Not set up yet. Fill in config.js to save to your own account and use the phone widget.</p></div>';
  const id = items.get('settings')?.widget;
  return `<div><b>Phone widget</b><p class="mut">Two widgets: one to add an idea, one with every part of your year at a glance. They show counts and today’s tasks, never your weight or any amounts of money. Anyone who has the widget code can read that summary, so keep it to yourself.</p><div class="row" style="margin-top:10px">${id ? '<button class="btn" data-cloud="idea">Copy brain dump widget</button><button class="btn" data-cloud="over">Copy overview widget</button><button class="lnk" data-cloud="off">Turn off</button>' : '<button class="btn" data-cloud="on">Turn on</button>'}</div></div><div><b>Account</b><div class="row"><button class="lnk" data-cloud="out">Sign out</button></div></div>`;
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-cloud]'); if (!b) return; const k = b.dataset.cloud, P = window.planner;
  if (k === 'on') { const id = [...crypto.getRandomValues(new Uint8Array(20))].map(x => x.toString(16).padStart(2, '0')).join(''); lastSent = ''; P.setWidget(id); }
  if (k === 'off') { const id = items.get('settings')?.widget; P.setWidget(null); if (id) FS.deleteDoc(FS.doc(db, 'widget', id)).catch(() => P.say('Couldn’t remove the summary. Try again online.')); }
  if (k === 'idea' || k === 'over') navigator.clipboard.writeText((k === 'idea' ? ideaCode : overCode)(items.get('settings').widget)).then(() => P.say('Copied. Paste it into Scriptable.'), () => P.say('Your browser blocked copying'));
  if (k === 'out') { await AU.signOut(auth); location.reload(); }
});
window.__code = {idea: ideaCode, over: overCode};
}

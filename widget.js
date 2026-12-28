// suki 2027 widgets. The phone downloads this file, so changes here reach the Home Screen on their own.
const URL = cfg.url, HOME = cfg.home;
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
// Pictures come from the planner's site once, then stay on the phone.
async function pic(name) {
  const fm = FileManager.local(), f = fm.joinPath(fm.documentsDirectory(), "suki-2027-v1-" + name);
  try {
    if (!fm.fileExists(f)) { const r = new Request(HOME + name), i = await r.loadImage(); if (r.response.statusCode !== 200) return null; fm.writeImage(f, i); return i; }
    return fm.readImage(f);
  } catch (e) { return null; }
}
if (cfg.kind === "idea") {
  const INBOX = URL.replace("/widget/", "/inbox/").replace("?key=", "/ideas?key=");
  const fm = FileManager.local(), qf = fm.joinPath(fm.documentsDirectory(), "suki-2027-ideas.json");
  const read = () => { try { return JSON.parse(fm.readString(qf)); } catch (e) { return {wait: [], base: null, sent: 0}; } };
  const keep = q => fm.writeString(qf, JSON.stringify(q));
  // Sends every idea still waiting. Anything that fails stays on the phone for next time.
  async function send() {
    const q = read(), left = []; let code = 200;
    for (const x of q.wait) {
      try {
        const r = new Request(INBOX + "&documentId=" + x.id);
        r.method = "POST"; r.timeoutInterval = 10;
        r.headers = {"Content-Type": "application/json"};
        r.body = JSON.stringify({fields: {text: {stringValue: x.text}, at: {integerValue: String(x.at)}}});
        await r.loadString();
        code = r.response.statusCode;
        if (code === 200 || code === 409) q.sent++; else left.push(x);
      } catch (e) { code = 0; left.push(x); }
    }
    q.wait = left; keep(q);
    return left.length ? code : 200;
  }
  if (config.runsInWidget) {
    await send();
    const data = await load(), mind = data && data.dom ? data.dom.mind : 0, q = read(), small = config.widgetFamily === "small";
    if (mind !== q.base) { if (q.base !== null) q.sent = 0; q.base = mind; keep(q); }
    const n = mind + q.sent + q.wait.length;
    const w = new ListWidget(), fam = small ? "small" : config.widgetFamily === "large" ? "large" : "medium";
    w.backgroundColor = cream;
    const bg = await pic("widget-" + fam + ".png"), title = await pic("widget-title-" + (small ? "2" : "1") + ".png");
    if (bg) w.backgroundImage = bg;
    w.url = URLScheme.forRunningScript();
    w.setPadding(16, 16, 16, 16);
    if (title) {
      const t = w.addImage(title), wide = small ? 104 : fam === "large" ? 250 : 196;
      t.imageSize = new Size(wide, Math.round(wide * title.size.height / title.size.width));
    } else add(w, "What's on your mind?", new Font("Georgia", small ? 20 : 25), navy, 2);
    if (n) { w.addSpacer(small ? 4 : 6); add(w, n + (small ? "" : n === 1 ? " thought" : " thoughts") + " to sort", body(small ? 11 : 13), navy); }
    w.addSpacer();
    const row = w.addStack(), pill = row.addStack();
    pill.backgroundColor = coral; pill.cornerRadius = 16; pill.setPadding(7, 14, 7, 14);
    add(pill, small ? "+ Add" : "+ Add an idea", body(14), navy);
    row.addSpacer();
    w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
    Script.setWidget(w);
  } else {
    let again = true, title = "What's on your mind?", note = "";
    while (again) {
      const a = new Alert();
      a.title = title; a.message = note;
      a.addTextField("Type it before it goes");
      a.addAction("Save");
      a.addCancelAction("Done");
      const pick = await a.presentAlert(), text = a.textFieldValue(0).trim().slice(0, 500);
      if (pick !== 0 || !text) break;
      const q = read();
      q.wait.push({id: "i" + Date.now() + Math.random().toString(36).slice(2, 8), text, at: Date.now()});
      keep(q);
      const code = await send();
      title = code === 200 ? "Saved" : "Saved on this phone";
      note = code === 200 ? "Anything else?" : code === 403 ? "Your planner isn't accepting ideas yet. Add the inbox rule in Firebase and this will send itself." : "It will send itself when you're back online.";
    }
  }
} else {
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
}

// Écrans GRC : registres, audits, bibliothèque, suivi et rapports. Utilise les aides définies dans index.html.
const chip = (text, cls = "") => `<span class="sev ${cls}">${esc(text)}</span>`;
const LEVEL_CLS = { Faible: "sev1", "Modéré": "sev2", "Modérée": "sev2", "Élevé": "sev3", "Élevée": "sev3", Critique: "sev4", "Risque élevé": "sev4" };
const dayValue = (d) => d ? String(d).slice(0, 10) : "";
const inDays = (n) => n < 0 ? `en retard de ${-n} j` : n === 0 ? "aujourd'hui" : `dans ${n} j`;
const dueCls = (n) => n < 0 ? "sev4" : n <= 7 ? "sev3" : "sev1";
const setTabs = (id, tabs, on, pick) => { $(id).innerHTML = tabs.map(([k, l]) => `<button data-t="${k}" class="${k === on ? "on" : ""}">${esc(l)}</button>`).join(""); $(id).querySelectorAll("button").forEach((b) => b.onclick = () => pick(b.dataset.t)); };
function openDrawer(html) { $("modalRoot").innerHTML = `<div class="modal-bg"><div class="drawer">${html}</div></div>`; $("modalRoot").firstChild.onclick = (e) => { if (e.target === e.currentTarget) closeModal(); }; }
function closeModal() { $("modalRoot").innerHTML = ""; }

/* ==================== Registres ==================== */
let registers = [], regModule = null, regKind = null, regRows = [], regClosed = false;
const def = () => registers.find((r) => r.kind === regKind);
async function enterRegister(module, kind) {
  registers = await api("/api/records").catch(() => []);
  regModule = module; const mine = registers.filter((r) => r.module === module);
  regKind = kind || (mine.some((r) => r.kind === regKind) ? regKind : mine[0]?.kind);
  setTabs("regTabs", mine.map((r) => [r.kind, r.label]), regKind, (k) => { regKind = k; enterRegister(module, k); });
  $("regTabs").classList.toggle("hidden", mine.length < 2);
  if (regKind) await loadRegister();
}
async function loadRegister() {
  const d = def(), edit = can(d.module, "modificateur");
  regRows = await api("/api/records/" + d.kind);
  const cols = d.fields.filter((f) => f.column), rows = regRows.filter((r) => regClosed || !r.closed), hiddenCount = regRows.length - regRows.filter((r) => !r.closed).length;
  const cell = (r, f) => { const v = r.data[f.key]; return v == null || v === "" ? '<span class="muted">—</span>' : LEVEL_CLS[v] ? chip(v, LEVEL_CLS[v]) : f.type === "date" ? fmtDate(v) : esc(v); };
  $("regBody").innerHTML = `<div class="card-head"><h3>${esc(d.label.replace(/^\d\. /, ""))}</h3>${edit ? `<button class="btn sm2" onclick="editRecord()">${esc(d.one)}</button>` : ""}</div>
    ${hiddenCount ? `<label class="check"><input type="checkbox" ${regClosed ? "checked" : ""} onchange="regClosed=this.checked;loadRegister()"> Montrer aussi les fiches closes (${hiddenCount})</label>` : ""}
    ${rows.length ? `<div class="tablewrap"><table><thead><tr><th>N°</th><th>Titre</th>${cols.map((f) => `<th>${esc(f.label)}</th>`).join("")}${d.questions ? "<th>Questionnaire</th>" : ""}${d.level ? `<th>${esc(d.level)}</th>` : ""}<th>Statut</th><th>${esc(d.due || "Échéance")}</th>${d.periodic && edit ? "<th></th>" : ""}</tr></thead><tbody>
      ${rows.map((r) => `<tr class="click" onclick="editRecord('${r.id}')"><td class="mono sm" style="white-space:nowrap">${esc(r.ref)}</td><td style="min-width:200px"><b>${esc(r.title)}</b>${r.owner ? `<div class="sm muted">${esc(r.owner)}</div>` : ""}</td>${cols.map((f) => `<td>${cell(r, f)}</td>`).join("")}${d.questions ? `<td>${r.score == null ? '<span class="muted">—</span>' : chip(r.score + " %", r.score >= 80 ? "sev1" : r.score >= 50 ? "sev3" : "sev4")}</td>` : ""}${d.level ? `<td>${r.level ?? "—"}</td>` : ""}<td>${esc(r.status)}</td><td style="white-space:nowrap">${r.dueDate ? (r.closed ? fmtDate(r.dueDate) : `<span style="${new Date(r.dueDate) < new Date(new Date().toISOString().slice(0, 10)) ? "color:var(--danger);font-weight:650" : ""}">${fmtDate(r.dueDate)}</span>`) : "—"}</td>${d.periodic && edit ? `<td><button class="ghost sm2" onclick="event.stopPropagation();recordDone('${r.id}')">Marquer fait</button></td>` : ""}</tr>`).join("")}
    </tbody></table></div>` : `<div class="empty">${regRows.length ? "Tout est clos." : "Rien ici pour l'instant."}</div>`}`;
}
const SOURCES = { asset: ["/api/assets", "name"], risk: ["/api/risks", "title"], control: ["/api/controls", "name"], document: ["/api/documents", "title"], action: ["/api/actions", "title"] };
async function linkChoices(to) {
  if (to === "requirement") { const fws = await api("/api/frameworks"), lists = await Promise.all(fws.map((f) => api(`/api/frameworks/${f.id}/requirements`))); return fws.flatMap((f, i) => lists[i].map((r) => ({ value: r.id, label: `${f.name}, ${r.code} ${r.title}` }))); }
  const [path, name] = SOURCES[to] || ["/api/records/" + to, "title"];
  return (await api(path)).map((x) => ({ value: x.id, label: (x.ref ? x.ref + " " : "") + x[name] }));
}
async function editRecord(id, kind) {
  if (kind && kind !== regKind) { regKind = kind; if (!registers.length) registers = await api("/api/records"); }
  const d = def(), edit = can(d.module, "modificateur"), r = id ? await api(`/api/records/${d.kind}/${id}`) : { title: "", status: d.statuses[0], data: {}, citedBy: [], history: [] };
  const links = [...new Set(d.fields.filter((f) => f.type === "link").map((f) => f.to))], choices = {};
  await Promise.all(links.map(async (to) => { choices[to] = await linkChoices(to).catch(() => null); }));
  await ensureDirectory();
  const off = edit ? "" : "disabled";
  const input = (f) => { const v = r.data[f.key], a = `id="r_${f.key}" ${off || (f.auto ? "disabled" : "")}`;
    if (f.type === "area") return `<textarea ${a} rows="3">${esc(v || "")}</textarea>`;
    if (f.type === "select") return `<select ${a}><option value="">—</option>${f.options.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    if (f.type === "link") { const list = choices[f.to], sel = new Set((v || []).map((x) => x.id)); if (!list) return `<div class="sm muted">${(v || []).map((x) => esc(x.label)).join(", ") || "Vous n'avez pas accès à cette liste."}</div>`;
      if (!list.length) return `<div class="sm muted">Aucun élément à relier pour l'instant.</div>`;
      return `<select ${a} ${f.many ? `multiple size="${Math.min(5, Math.max(2, list.length))}"` : ""}>${f.many ? "" : '<option value="">—</option>'}${list.map((o) => `<option value="${esc(o.value)}" ${sel.has(o.value) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`; }
    return `<input ${a} type="${f.type}" ${f.type === "number" ? 'min="0" step="any"' : ""} value="${esc(v ?? "")}">`; };
  const field = (f) => `<div class="field ${f.type === "area" || f.type === "link" ? "wide" : ""}"><label for="r_${f.key}">${esc(f.label)}${f.required ? " (requis)" : ""}</label>${input(f)}</div>`;
  const quiz = d.questions ? `<details ${r.data.answers ? "open" : ""}><summary>Questionnaire de sécurité${r.score != null ? ` : ${r.score} %` : ""}</summary>${d.questions.map((q, i) => `<div class="quiz"><label for="q_${i}">${esc(q)}</label><select id="q_${i}" ${off}><option value="">—</option>${["Oui", "Partiel", "Non", "Sans objet"].map((o) => `<option ${r.data.answers?.[i] === o ? "selected" : ""}>${o}</option>`).join("")}</select></div>`).join("")}</details>` : "";
  openDrawer(`<div class="card-head"><h3>${id ? `${esc(r.ref)} ${esc(r.title)}` : esc(d.one)}</h3><button class="ghost sm2" onclick="closeModal()">Fermer</button></div>
    <datalist id="people">${(cache.directory || []).map((u) => `<option value="${esc(u.displayName)}">`).join("")}</datalist>
    <div class="fields">
      <div class="field wide"><label for="r__title">Titre (requis)</label><input id="r__title" ${off} value="${esc(r.title)}"></div>
      <div class="field"><label for="r__status">Statut</label><select id="r__status" ${off}>${d.statuses.map((s) => `<option ${s === r.status ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></div>
      <div class="field"><label for="r__owner">Responsable</label><input id="r__owner" list="people" ${off} value="${esc(r.owner || "")}"></div>
      <div class="field"><label for="r__due">${esc(d.due || "Échéance")}</label><input id="r__due" type="date" ${off} value="${dayValue(r.dueDate)}"></div>
      ${d.fields.map(field).join("")}
    </div>${quiz}
    ${r.level != null ? `<p class="notice" style="margin-top:12px">${esc(d.level)} : <b>${r.level}</b></p>` : ""}
    <div id="r_msg" class="msg"></div>
    ${edit ? `<div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn auto" onclick="saveRecord('${id || ""}')">Enregistrer</button>
      ${id && d.fields.some((f) => f.key === "actions") && can("action_plan", "modificateur") ? `<button class="ghost" onclick="deriveRecord('${id}','action')">Créer une action</button>` : ""}
      ${id && d.toRisk && can("risk_analysis", "modificateur") ? `<button class="ghost" onclick="deriveRecord('${id}','risk')">Créer un risque</button>` : ""}
      ${id ? `<button class="ghost" style="color:var(--danger)" onclick="deleteRecord('${id}')">Supprimer</button>` : ""}</div>` : ""}
    ${r.citedBy.length ? `<h3 style="margin:22px 0 6px">Cité par</h3>${r.citedBy.map((c) => `<div style="padding:3px 0"><a href="#" onclick="event.preventDefault();openItem('register','${c.id}','${c.kind}')">${esc(c.ref)} ${esc(c.title)}</a></div>`).join("")}` : ""}
    ${r.history.length ? `<details style="margin-top:18px"><summary>Historique</summary>${r.history.map((h) => `<div class="sm muted" style="padding:3px 0">${fmtDateTime(h.ts)}, ${esc(h.userEmail || "système")} : ${esc(historyText(h))}</div>`).join("")}</details>` : ""}`);
}
function historyText(h) {
  let x = {}; try { x = JSON.parse(h.details || "{}"); } catch {}
  const verb = h.action.split(".").pop();
  return x.statut ? `statut ${x.statut}` : verb === "done" ? `fait${x.note ? ` (${x.note})` : ""}` : ({ create: "création", update: "modification", actions: "action créée", risks: "risque créé" })[verb] || verb;
}
async function saveRecord(id) {
  const d = def(), data = {};
  for (const f of d.fields) { const e = $("r_" + f.key); if (!e || e.disabled) continue; data[f.key] = f.type === "link" ? [...e.selectedOptions].map((o) => o.value).filter(Boolean) : e.value; }
  if (d.questions) data.answers = Object.fromEntries(d.questions.map((_, i) => [i, $("q_" + i).value]).filter(([, v]) => v));
  const body = { title: $("r__title").value, status: $("r__status").value, owner: $("r__owner").value, dueDate: $("r__due").value, data };
  try { await api(`/api/records/${d.kind}${id ? "/" + id : ""}`, { method: id ? "PATCH" : "POST", body: JSON.stringify(body) }); closeModal(); if (currentView.startsWith("reg-")) await loadRegister(); else await show(currentView); }
  catch (e) { $("r_msg").textContent = e.message; $("r_msg").className = "msg err"; }
}
async function deleteRecord(id) { if (!confirm("Supprimer cette fiche ?")) return; try { await api(`/api/records/${regKind}/${id}`, { method: "DELETE" }); closeModal(); loadRegister(); } catch (e) { alert(e.message); } }
async function recordDone(id) { const note = prompt("Résultat du contrôle (facultatif)"); if (note === null) return; try { await api(`/api/records/${regKind}/${id}/done`, { method: "POST", body: JSON.stringify({ note }) }); loadRegister(); } catch (e) { alert(e.message); } }
async function deriveRecord(id, what) { try { const r = await api(`/api/records/${regKind}/${id}/${what}`, { method: "POST" }); closeModal(); await openItem(what === "risk" ? "risks" : "actions", r.id); } catch (e) { $("r_msg").textContent = e.message; $("r_msg").className = "msg err"; } }

// Ouvre un élément depuis la recherche, une échéance ou un contrôle de cohérence.
async function openItem(view, id, kind, parent) {
  if (view === "register") { registers = await api("/api/records").catch(() => []); const d = registers.find((r) => r.kind === kind); if (!d) return; await show("reg-" + d.module, kind); return editRecord(id, kind); }
  if (!["assets", "risks", "controls", "actions", "documents", "evidence", "compliance"].includes(view)) return show("reg-" + view);
  await show(view);
  if (view === "compliance") { if (parent) { await openFramework(parent); if (can("compliance", "modificateur")) openReqEditor(id); } else if (id) openAudit(id).catch(() => {}); return; }
  ({ assets: editAsset, risks: editRisk, controls: editControl, actions: editAction, documents: editDocument, evidence: editEvidence })[view]?.(id);
}
function setupSearch() {
  const box = $("gsOut"), input = $("gs"); let timer;
  input.oninput = () => { clearTimeout(timer); const q = input.value.trim(); if (q.length < 2) return box.classList.add("hidden");
    timer = setTimeout(async () => { const list = await api("/api/steering/search?q=" + encodeURIComponent(q)).catch(() => []);
      box.innerHTML = list.map((x) => `<div class="it" onclick="$('gsOut').classList.add('hidden');$('gs').value='';openItem(${jsArg(x.view)},${jsArg(x.id)},${jsArg(x.kind)},${jsArg(x.parent)})">${esc(x.title)}<small>${esc(x.label)}</small></div>`).join("") || `<div class="none">Aucun résultat</div>`; box.classList.remove("hidden"); }, 250); };
  input.onkeydown = (e) => { if (e.key === "Escape") box.classList.add("hidden"); if (e.key === "Enter") box.querySelector(".it")?.click(); };
  document.addEventListener("click", (e) => { if (!e.target.closest(".gsearch")) box.classList.add("hidden"); });
}

/* ==================== Bibliothèque ==================== */
let library = null;
const loadLibrary = async () => (library = await api("/api/library").catch(() => ({ frameworks: [], controls: [], scenarios: [], themes: {} })));
async function drawFrameworkLibrary() {
  await loadLibrary(); const adm = can("compliance", "admin");
  $("fwLibrary").innerHTML = library.frameworks.map((f) => `<div class="modrow"><div class="grow"><b>${esc(f.name)}</b> <span class="muted sm">${esc(f.version)}, ${f.count} exigences</span><small>${esc(f.description)} ${esc(f.notice)}</small></div>${f.adopted ? '<span class="muted sm">Ajouté</span>' : adm ? `<button class="ghost sm2" onclick="adoptFramework('${f.key}',this)">Ajouter</button>` : ""}</div>`).join("");
}
async function adoptFramework(key, btn) { btn.disabled = true; try { await api("/api/library/frameworks/" + key, { method: "POST" }); await loadFrameworks(); drawFrameworkLibrary(); } catch (e) { alert(e.message); btn.disabled = false; } }
async function drawControlLibrary() {
  await loadLibrary(); const left = library.controls.filter((c) => !c.adopted);
  $("ctlLibrary").innerHTML = !left.length ? `<p class="muted sm">Toutes les mesures proposées sont déjà dans votre liste.</p>` : `<p class="sm muted" style="margin:8px 0">Chaque mesure ajoutée est reliée aux exigences du même thème dans vos référentiels. Relisez ces liens : c'est une proposition, et le statut des exigences ne change pas.</p>
    ${Object.entries(library.themes).map(([k, label]) => { const l = left.filter((c) => c.theme === k); return l.length ? `<fieldset><legend>${esc(label)}</legend>${l.map((c) => `<label class="check"><input type="checkbox" value="${esc(c.name)}"> <span>${esc(c.name)}<small>${esc(c.description)}</small></span></label>`).join("")}</fieldset>` : ""; }).join("")}
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn auto" onclick="adoptControls()">Ajouter la sélection</button><button class="ghost" onclick="$('ctlLibrary').querySelectorAll('input').forEach(i=>i.checked=true)">Tout cocher</button></div>`;
}
async function adoptControls() { const names = [...$("ctlLibrary").querySelectorAll("input:checked")].map((i) => i.value); $("cf_msg").className = "msg err"; if (!names.length) return void ($("cf_msg").textContent = "Cochez au moins une mesure."); try { const r = await api("/api/library/controls", { method: "POST", body: JSON.stringify({ names }) }); await loadControls(); await drawControlLibrary(); $("cf_msg").className = "msg ok"; $("cf_msg").textContent = `${r.created} mesure(s) ajoutée(s), ${r.linked} lien(s) proposé(s) vers les exigences.`; } catch (e) { alert(e.message); } }
async function drawScenarios() { await loadLibrary(); $("rf_model").innerHTML = `<option value="">Partir d'une page blanche</option>` + library.scenarios.map((s, i) => `<option value="${i}">${esc(s.title)}</option>`).join(""); }
function useScenario() { const s = library.scenarios[$("rf_model").value]; if (!s) return; $("rf_title").value = s.title; $("rf_source").value = s.source; $("rf_desc").value = s.description; $("rf_likelihood").value = s.likelihood; $("rf_impact").value = s.impact; }

/* ==================== Audits ==================== */
let auditCur = null;
function compTab(t) { compTabOnly(t); if (t === "audits") return loadAudits(); }
async function loadAudits() {
  auditCur = null; const list = await api("/api/audits").catch(() => []), edit = can("compliance", "modificateur"), adm = can("compliance", "admin");
  await ensureFrameworks(true);
  $("comp-audits").innerHTML = `${edit ? `<div class="card"><div class="card-head"><h3>Nouvel audit</h3></div><div class="row">
      <div class="field" style="flex:2"><label for="au_name">Nom</label><input id="au_name" placeholder="Audit interne 2027"></div>
      <div class="field" style="flex:2"><label for="au_fw">Référentiel</label><select id="au_fw">${cache.frameworks.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join("")}</select></div>
      <div class="field"><label for="au_scope">Périmètre</label><input id="au_scope" placeholder="Siège, filiale, service…"></div>
      <div class="field"><label for="au_who">Auditeur</label><input id="au_who"></div>
      <div class="field"><label for="au_due">À finir le</label><input id="au_due" type="date"></div></div>
      <label class="check"><input type="checkbox" id="au_copy"> Reprendre les réponses actuelles du référentiel</label>
      <button class="btn auto" onclick="createAudit()">Commencer l'audit</button><div id="au_msg" class="msg"></div></div>` : ""}
    <div class="card"><div class="card-head"><h3>Audits</h3></div>${list.length ? `<div class="tablewrap"><table><thead><tr><th>Audit</th><th>Référentiel</th><th>Avancement</th><th>Conformité</th><th>Maturité</th><th>Statut</th><th>À finir le</th><th></th></tr></thead><tbody>${list.map((a) => `<tr class="click" onclick="openAudit('${a.id}')"><td><b>${esc(a.name)}</b><div class="sm muted">${esc([a.scope, a.auditor].filter(Boolean).join(", "))}</div></td><td>${esc(a.framework)}</td><td>${a.evaluated}/${a.total}</td><td>${a.rate == null ? "—" : a.rate + " %"}</td><td>${a.maturity ?? "—"}</td><td>${esc(a.status)}</td><td>${fmtDate(a.dueDate)}</td><td>${adm ? `<button class="del" onclick="event.stopPropagation();deleteAudit('${a.id}')">×</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Aucun audit. Un audit garde une photo datée d'un référentiel, pour un périmètre.</div>`}</div>`;
}
async function createAudit() { try { const r = await api("/api/audits", { method: "POST", body: JSON.stringify({ name: $("au_name").value, frameworkId: $("au_fw").value, scope: $("au_scope").value, auditor: $("au_who").value, dueDate: $("au_due").value, copy: $("au_copy").checked }) }); openAudit(r.id); } catch (e) { $("au_msg").textContent = e.message; $("au_msg").className = "msg err"; } }
async function deleteAudit(id) { if (!confirm("Supprimer cet audit et ses réponses ?")) return; await api("/api/audits/" + id, { method: "DELETE" }).catch((e) => alert(e.message)); loadAudits(); }
const ASSESS = ["Non évalué", "Conforme", "Partiellement conforme", "Non conforme", "Non applicable"], MATURITY = ["0 Inexistant", "1 Improvisé", "2 Reproductible", "3 Défini", "4 Mesuré", "5 Optimisé"];
const maturityOptions = (v) => `<option value="">—</option>` + MATURITY.map((m, i) => `<option value="${i}" ${v === i ? "selected" : ""}>${m}</option>`).join("");
async function openAudit(id) {
  compTabOnly("audits"); const a = auditCur = await api("/api/audits/" + id), edit = a.status === "En cours" && can("compliance", "modificateur");
  const gap = (i) => ["Non conforme", "Partiellement conforme"].includes(i.status) && can("findings", "modificateur") ? `<button class="ghost sm2" onclick="auditFinding('${i.requirementId}',this)">Créer un constat</button>` : "";
  $("comp-audits").innerHTML = `<div class="card"><div class="card-head"><h3>${esc(a.name)}</h3><button class="ghost sm2" onclick="loadAudits()">Tous les audits</button></div>
    <p class="muted sm">${esc([a.framework.name, a.scope, a.auditor, a.status].filter(Boolean).join(", "))}</p>
    <p id="auScore" style="margin:10px 0"></p>
    ${edit ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn auto" onclick="closeAudit(true)">Terminer et mettre à jour le référentiel</button><button class="ghost" onclick="closeAudit(false)">Terminer sans rien changer</button></div>` : ""}
    <div class="tablewrap"><table><thead><tr><th>Code</th><th>Exigence</th><th>Statut</th><th>Maturité</th><th>Commentaire</th><th></th></tr></thead><tbody>${a.items.map((i) => { const at = (k) => `aria-label="${k} de ${esc(i.code)}" onchange="saveAuditItem('${i.requirementId}','${k === "Statut" ? "status" : k === "Maturité" ? "maturity" : "comment"}',this)"`; return `<tr><td><b>${esc(i.code)}</b></td><td style="min-width:220px">${esc(i.title)}</td>
      <td>${edit ? `<select class="inline" ${at("Statut")}>${ASSESS.map((s) => `<option ${s === i.status ? "selected" : ""}>${s}</option>`).join("")}</select>` : reqPill(i.status)}</td>
      <td>${edit ? `<select class="inline" ${at("Maturité")}>${maturityOptions(i.maturity)}</select>` : i.maturity ?? "—"}</td>
      <td>${edit ? `<input ${at("Commentaire")} value="${esc(i.comment || "")}" style="min-width:180px;margin:0">` : esc(i.comment || "—")}</td><td data-gap="${i.requirementId}">${gap(i)}</td></tr>`; }).join("")}</tbody></table></div></div>`;
  auditCur.gap = gap; drawAuditScore();
}
function compTabOnly(t) { for (const k of ["refs", "audits"]) $("comp-" + k).classList.toggle("hidden", k !== t); setTabs("compTabs", [["refs", "Référentiels"], ["audits", "Audits"]], t, compTab); }
function drawAuditScore() {
  const a = auditCur, n = (s) => a.items.filter((i) => i.status === s).length, total = a.items.length - n("Non applicable");
  const rate = total ? Math.round(100 * (n("Conforme") + n("Partiellement conforme") / 2) / total) : null;
  $("auScore").innerHTML = `<b>${rate ?? "—"} %</b> conforme, ${a.items.length - n("Non évalué")}/${a.items.length} exigences évaluées, ${n("Non conforme")} non conforme(s).${a.previous ? ` Audit précédent (${esc(a.previous.name)}) : ${a.previous.rate ?? "—"} %.` : ""}`;
}
async function saveAuditItem(rid, key, el) {
  const i = auditCur.items.find((x) => x.requirementId === rid);
  try { await api(`/api/audits/${auditCur.id}/items/${rid}`, { method: "PATCH", body: JSON.stringify({ [key]: el.value }) }); i[key] = key === "maturity" ? (el.value === "" ? null : +el.value) : el.value; document.querySelector(`[data-gap="${rid}"]`).innerHTML = auditCur.gap(i); drawAuditScore(); }
  catch (e) { alert(e.message); el.value = i[key] ?? ""; }
}
async function closeAudit(apply) { if (!confirm(apply ? "Terminer l'audit ? Ses réponses remplaceront l'évaluation actuelle du référentiel." : "Terminer l'audit ? Il ne sera plus modifiable.")) return; try { await api(`/api/audits/${auditCur.id}/close`, { method: "POST", body: JSON.stringify({ apply }) }); openAudit(auditCur.id); } catch (e) { alert(e.message); } }
async function auditFinding(rid, btn) { const i = auditCur.items.find((x) => x.requirementId === rid); btn.disabled = true; try { const r = await api("/api/records/finding", { method: "POST", body: JSON.stringify({ title: `${i.code} ${i.title}`.slice(0, 200), data: { origin: "Audit interne", severity: i.status === "Non conforme" ? "Élevée" : "Modérée", description: i.comment || "" } }) }); btn.textContent = r.ref + " créé"; } catch (e) { alert(e.message); btn.disabled = false; } }

/* ==================== Suivi et rapports ==================== */
async function enterSteering(t = "due") {
  setTabs("stTabs", [["due", "Échéances"], ["quality", "Cohérence"], ["report", "Rapport"], ...(can("compliance") ? [["soa", "Applicabilité"]] : [])], t, enterSteering);
  await ({ due: drawDue, quality: drawQuality, report: drawReport, soa: drawSoa })[t]();
}
const dueTable = (list) => `<div class="tablewrap"><table><thead><tr><th>Date</th><th>Délai</th><th>Type</th><th>Élément</th><th>Responsable</th></tr></thead><tbody>${list.map((x) => `<tr class="click" onclick="openItem(${jsArg(x.view)},${jsArg(x.id)},${jsArg(x.kind)})"><td style="white-space:nowrap">${fmtDate(x.date)}</td><td>${chip(inDays(x.days), dueCls(x.days))}</td><td>${esc(x.type)}</td><td><b>${esc(x.title)}</b></td><td>${esc(x.owner || "—")}</td></tr>`).join("")}</tbody></table></div>`;
async function drawDue() { const list = await api("/api/steering/deadlines"); $("stBody").innerHTML = `<div class="card"><div class="card-head"><h3>Échéances</h3></div>${list.length ? `<p class="sm muted" style="margin-bottom:10px">${list.filter((x) => x.days < 0).length} en retard, ${list.filter((x) => x.days >= 0 && x.days <= 30).length} dans les 30 jours.</p>${dueTable(list)}` : `<div class="empty">Aucune date à venir. Les dates des actions, revues, contrats, preuves et contrôles apparaîtront ici.</div>`}</div>`; }
async function drawQuality() { const list = await api("/api/steering/quality"); $("stBody").innerHTML = `<div class="card"><div class="card-head"><h3>Ce qui manque ou se contredit</h3></div>${list.length ? list.map((q) => `<details class="qual"><summary>${chip(q.count, "sev3")} ${esc(q.message)}</summary>${q.items.map((i) => `<div style="padding:4px 0 4px 22px"><a href="#" onclick="event.preventDefault();openQuality(${jsArg(q.view)},${jsArg(i.id)},${jsArg(i.parent)})">${esc(i.label)}</a></div>`).join("")}${q.count > q.items.length ? `<div class="sm muted" style="padding-left:22px">et ${q.count - q.items.length} autre(s)</div>` : ""}</details>`).join("") : `<div class="empty">Aucune incohérence trouvée.</div>`}</div>`; }
const openQuality = (view, id, parent) => view === "third_parties" ? openItem("register", id, "third_party") : view === "privacy" ? openItem("register", id, "processing") : openItem(view, id, null, parent);
const level = (l, i) => l && i ? chip(`${l * i} ${sevLabel(l * i)}`, sevCls(l * i)) : "—";
const printHead = (title, org, date) => `<div class="card-head"><h3>${esc(title)}</h3><button class="ghost sm2 no-print" onclick="print()">Imprimer ou enregistrer en PDF</button></div><p class="muted sm">${esc(org)}, le ${fmtDate(date)}</p>`;
async function drawReport() {
  const r = await api("/api/steering/report"), tbl = (h, rows, none) => rows.length ? `<div class="tablewrap"><table><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : `<p class="muted">${none}</p>`;
  const late = (r.actions || []).filter((a) => a.dueDate && new Date(a.dueDate) < new Date(new Date().toISOString().slice(0, 10)));
  $("stBody").innerHTML = `<div class="card report">${printHead("Rapport de sécurité", r.org, r.date)}
    ${r.risks ? `<h4>Risques</h4><p>${r.risks.length} risque(s) suivi(s), dont ${r.risks.filter((x) => x.likelihood * x.impact > 9).length} critique(s) et ${r.risks.filter((x) => x.status === "Accepté").length} accepté(s).</p>${tbl(["Risque", "Brut", "Actuel", "Visé", "Traitement", "Responsable", "Mesures"], r.risks.slice(0, 15).map((x) => `<tr><td>${esc(x.title)}</td><td>${level(x.initialLikelihood, x.initialImpact)}</td><td>${level(x.likelihood, x.impact)}</td><td>${level(x.targetLikelihood, x.targetImpact)}</td><td>${esc(x.treatment || "—")}</td><td>${esc(x.owner || "—")}</td><td>${x.controls.map((c) => esc(c.control.name)).join(", ") || "—"}</td></tr>`), "Aucun risque enregistré.")}` : ""}
    ${r.frameworks ? `<h4>Conformité</h4>${tbl(["Référentiel", "Conformité", "Maturité", "Évaluées", "Non conformes"], r.frameworks.map((f) => `<tr><td>${esc(f.name)}</td><td>${f.rate == null ? "—" : f.rate + " %"}</td><td>${f.maturity ?? "—"}</td><td>${f.evaluated}/${f.total}</td><td>${f.gaps}</td></tr>`), "Aucun référentiel.")}` : ""}
    ${r.controls ? `<h4>Mesures</h4><p>${r.controls.map((c) => `${esc(c.status)} : ${c.count}`).join(", ") || "Aucune mesure."}</p>` : ""}
    ${r.incidents ? `<h4>Incidents en cours</h4>${tbl(["N°", "Incident", "Gravité", "Statut"], r.incidents.map((i) => `<tr><td>${esc(i.ref)}</td><td>${esc(i.title)}</td><td>${esc(i.severity || "—")}</td><td>${esc(i.status)}</td></tr>`), "Aucun incident en cours.")}` : ""}
    ${r.actions ? `<h4>Plan d'action</h4><p>${r.actions.length} action(s) ouverte(s), dont ${late.length} en retard.</p>${tbl(["Action", "Responsable", "Échéance", "Priorité"], r.actions.slice(0, 20).map((a) => `<tr><td>${esc(a.title)}</td><td>${esc(a.owner?.displayName || "—")}</td><td>${fmtDate(a.dueDate)}</td><td>${esc(a.priority)}</td></tr>`), "Aucune action ouverte.")}` : ""}
    ${r.registers.length ? `<h4>Registres</h4>${tbl(["Registre", "Fiches", "Ouvertes"], r.registers.map((x) => `<tr><td>${esc(x.label)}</td><td>${x.total}</td><td>${x.open}</td></tr>`), "")}` : ""}</div>`;
}
async function drawSoa(id) {
  await ensureFrameworks(true); id = cache.frameworks.some((f) => f.id === id) ? id : cache.frameworks[0]?.id;
  if (!id) return void ($("stBody").innerHTML = `<div class="card"><div class="empty">Ajoutez d'abord un référentiel dans Conformité.</div></div>`);
  const s = await api("/api/steering/soa/" + id);
  $("stBody").innerHTML = `<div class="card report"><div class="no-print" style="margin-bottom:14px"><label for="soaFw">Référentiel</label><select id="soaFw" onchange="drawSoa(this.value)">${cache.frameworks.map((f) => `<option value="${f.id}" ${f.id === id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}</select></div>
    ${printHead("Déclaration d'applicabilité : " + s.name, s.org, new Date())}<p class="sm muted">${esc(s.notice || "")}</p>
    <div class="tablewrap"><table><thead><tr><th>Code</th><th>Exigence</th><th>Applicable</th><th>Statut</th><th>Mesures</th><th>Documents</th><th>Preuves</th><th>Justification</th></tr></thead><tbody>${s.requirements.map((r) => `<tr><td><b>${esc(r.code)}</b></td><td>${esc(r.title)}</td><td>${r.status === "Non applicable" ? "Non" : "Oui"}</td><td>${esc(r.status)}</td><td>${r.controls.map((c) => `${esc(c.name)} (${esc(c.status.toLowerCase())})`).join(", ") || "—"}</td><td>${r.documents.map(esc).join(", ") || "—"}</td><td>${r.evidences}</td><td>${esc(r.comment || "—")}</td></tr>`).join("")}</tbody></table></div></div>`;
}

/* ==================== Rappels ==================== */
async function loadReminders() { const r = await api("/api/steering/reminders").catch(() => null); if (!r) return; $("rm_freq").value = r.frequency; $("rm_days").value = r.days; $("rm_hour").value = r.hour; }
async function saveReminders() { try { await api("/api/steering/reminders", { method: "PUT", body: JSON.stringify({ frequency: $("rm_freq").value, days: $("rm_days").value, hour: $("rm_hour").value }) }); $("rm_msg").textContent = "Enregistré."; $("rm_msg").className = "msg ok"; loadReminders(); } catch (e) { $("rm_msg").textContent = e.message; $("rm_msg").className = "msg err"; } }
async function testReminders() { try { const r = await api("/api/steering/reminders/test", { method: "POST" }); $("rm_msg").textContent = `Envoyé à votre adresse : ${r.items} échéance(s).`; $("rm_msg").className = "msg ok"; } catch (e) { $("rm_msg").textContent = e.message; $("rm_msg").className = "msg err"; } }

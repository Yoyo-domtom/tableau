"use strict";
/* À faire : les tâches par jour, cochables d'un doigt, et reliées au planning. Une tâche peut être « pour » un cours
   ou un contrôle (champs lie et lieDate) : « Réviser · Thermique » samedi, pour le contrôle de lundi. */

const TF = {filtre: "afaire"};

/** L'événement (et la date) pour lequel la tâche est à faire, s'il existe encore. */
function lienDe(n) {
  const id = str(n && n.lie);
  if (!id || !S.vis.has(id)) return null;
  const ev = S.N.get(id);
  if (!ev || (ev.type !== "evenement" && ev.type !== "tache")) return null;
  const date = DATE_RE.test(str(n.lieDate)) ? n.lieDate : (ev.type === "tache" ? ev.date : (prochaineDate(ev) || ev.date));
  return {n: ev, date};
}
function libelleLien(l) {
  if (!l) return "";
  const h = l.n.type === "evenement" && l.n.heure ? " " + fmtHeure(l.n.heure) : "";
  return l.n.titre + (l.date ? " · " + F_DAY.format(pd(l.date)) + h : "");
}
const tachesVisibles = () => [...S.vis].map(i => S.N.get(i)).filter(n => n && n.type === "tache");
/** Les tâches pour un événement (pour une de ses dates s'il se répète). */
function tachesDe(id, date) {
  return tachesVisibles().filter(t => t.lie === id && (!date || !t.lieDate || t.lieDate === date))
    .sort((a, b) => (a.statut === "fait") - (b.statut === "fait") || (a.date || "9").localeCompare(b.date || "9"));
}
/** Pour la pastille de l'onglet : ce qui est pour aujourd'hui ou en retard. */
function compteAFaire() { const t = today(); return tachesVisibles().filter(n => n.statut !== "fait" && n.date && n.date <= t).length; }

/** Planning › À faire : pour les tâches qui ne vont dans aucune matière (recréé s'il manque). */
function dossierTaches() {
  const ex = S.N.get("planning-taches");
  if (ex && S.vis.has(ex.id)) return ex.id;
  if (D.nodes["planning-taches"]) { D.nodes["planning-taches"] = Object.assign({}, D.nodes["planning-taches"], {corbeille: false}); reindexer(); return "planning-taches"; }
  const pl = visKids("root").find(n => n.type === "dossier" && (n.id === "planning" || norm(n.titre) === "planning"));
  const now = maintenantIso();
  D.nodes["planning-taches"] = Object.assign(blankNode(now), {parent: pl ? pl.id : "root", type: "dossier", titre: "À faire", info: "Tâches sans matière", couleur: pl ? "" : "gris", ordre: pl ? visKids(pl.id).length + 1 : 9});
  reindexer();
  return "planning-taches";
}
/** Une tâche pour un cours ou un contrôle va dans le même dossier que lui (la matière). */
function dossierPour(ev) {
  const p = ev ? parentOf(ev) : "root";
  return p !== "root" && S.vis.has(p) && S.N.get(p).type === "dossier" ? p : "";
}

/* ---------- onglet À faire ---------- */
function vueTaches() {
  const t = today(), ouvertes = tachesVisibles().filter(n => n.statut !== "fait");
  const auj = ouvertes.filter(n => n.date === t).length, retard = ouvertes.filter(n => n.date && n.date < t).length;
  const sous = [auj ? plural(auj, "tâche") + " pour aujourd’hui" : "Rien pour aujourd’hui", retard ? retard + " en retard" : ""].filter(Boolean).join(" · ");
  return `<header class="page-head top"><p class="eyebrow">${esc(dateLine())}</p><h1 class="h1">À faire</h1><p class="lede">${esc(sous)}</p></header><div id="t-body">${corpsTaches()}</div>`;
}
const parDate = (a, b) => a.date.localeCompare(b.date) || a.titre.localeCompare(b.titre, "fr");
function corpsTaches() {
  if (TF.filtre === "faites") return corpsFaites();
  const t = today(), ouvertes = tachesVisibles().filter(n => n.statut !== "fait");
  let h = blocControles();
  const groupes = [];
  const retard = ouvertes.filter(n => n.date && n.date < t).sort(parDate);
  if (retard.length) groupes.push({titre: "En retard", late: true, l: retard, dates: true});
  for (let k = 0; k < 14; k++) {
    const d = addDays(t, k), l = ouvertes.filter(n => n.date === d).sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
    if (l.length || k < 2) groupes.push({titre: k === 0 ? "Aujourd’hui" : k === 1 ? "Demain" : cap(F_HEAD.format(pd(d))), date: d, l, we: isoDow(d) >= 6});
  }
  const plusTard = ouvertes.filter(n => n.date && n.date >= addDays(t, 14)).sort(parDate);
  if (plusTard.length) groupes.push({titre: "Plus tard", l: plusTard, dates: true});
  const sans = ouvertes.filter(n => !n.date).sort((a, b) => str(b.maj).localeCompare(str(a.maj)));
  if (sans.length) groupes.push({titre: "Sans date", l: sans, sansDate: true});
  if (!ouvertes.length) return h + `<div class="block"><div class="empty"><p><strong>Rien à faire pour l’instant.</strong></p><p class="muted">Ajoute une tâche avec le bouton +. Pour un contrôle, « Préparer » choisit les jours où réviser et les met ici.</p><button class="btn sm primary" type="button" data-act="tache-nouvelle">${ICON.plus}<span>Nouvelle tâche</span></button></div></div>`;
  for (const g of groupes) {
    const ajout = g.date ? `<button class="link" type="button" data-act="tache-nouvelle" data-date="${g.date}">Ajouter</button>` : (g.sansDate ? `<button class="link" type="button" data-act="tache-nouvelle" data-date="">Ajouter</button>` : "");
    h += `<section class="block t-groupe"><div class="block-head"><h2 class="eyebrow${g.late ? " t-late" : ""}">${esc(g.titre)}${g.l.length ? " · " + g.l.length : ""}</h2>${ajout}</div>`;
    h += g.l.length ? `<div class="list carte-liste">${g.l.map(n => ligneTache(n, {date: g.dates})).join("")}</div>` : `<p class="quiet t-rien">Rien de prévu.</p>`;
    h += `</section>`;
  }
  return h;
}
function corpsFaites() {
  const l = tachesVisibles().filter(n => n.statut === "fait").sort((a, b) => str(b.maj).localeCompare(str(a.maj)));
  if (!l.length) return `<div class="block"><p class="quiet">Rien de coché pour l’instant.</p></div>`;
  return `<section class="block"><div class="block-head"><h2 class="eyebrow">Faites · ${l.length}</h2></div><div class="list carte-liste">${l.slice(0, 100).map(n => ligneTache(n, {date: true})).join("")}</div></section>`;
}
function ligneTache(n, o = {}) {
  const done = n.statut === "fait", l = lienDe(n), meta = [];
  if (o.date && n.date) meta.push(cap(relDay(n.date)));
  if (l) meta.push("Pour " + libelleLien(l));
  else { const chemin = pathLabel(n.id, false); if (chemin) meta.push(chemin); }
  const side = (n.statut === "en-cours" && !done ? '<span class="pill cu">En cours</span>' : "") + (n.rappel != null && !done && n.date ? ICON.cloche : "") + tagClaude(n);
  return `<div class="row t-row${done ? " is-done" : ""}"><button class="check${done ? " on" : ""}" type="button" data-act="toggle" data-id="${esc(n.id)}" aria-pressed="${done}" aria-label="${done ? "Remettre à faire" : "Marquer comme fait"} : ${esc(n.titre)}">${ICON.check}</button><button class="row-link" type="button" data-go="n:${esc(n.id)}"><span class="row-main"><span class="row-title">${esc(n.titre || "Sans titre")}</span>${meta.length ? `<span class="row-meta">${esc(meta.join(" · "))}</span>` : ""}</span>${side ? `<span class="row-side">${side}</span>` : ""}</button></div>`;
}

/* ---------- contrôles à préparer ---------- */
function controlesAPreparer() {
  const t = today(), deja = D.config.propositions && typeof D.config.propositions === "object" ? D.config.propositions : {}, res = [];
  for (const id of S.vis) {
    const n = S.N.get(id);
    if (!estExamen(n) || (n.type === "tache" && n.statut === "fait") || deja[n.id] === "non") continue;
    const d = n.type === "tache" ? n.date : prochaineDate(n);
    if (!d || d <= t || diffDays(t, d) > 30) continue;
    const prepare = !!deja[n.id] || tachesDe(n.id).length > 0 || revisionsDe(n).length > 0;
    res.push({n, d, prepare});
  }
  return res.sort((a, b) => a.d.localeCompare(b.d));
}
function blocControles() {
  const l = controlesAPreparer().filter(x => !x.prepare);
  if (!l.length) return "";
  const lignes = l.slice(0, 4).map(p => `<div class="prop-row"><span class="prop-dot c-${couleurDe(p.n)}" aria-hidden="true"></span><span class="row-main"><span class="row-title">${esc(p.n.titre)}</span><span class="row-meta">${esc(cap(relDay(p.d)))} · dans ${plural(diffDays(today(), p.d), "jour")}</span></span><button class="btn sm primary" type="button" data-act="preparer" data-id="${esc(p.n.id)}">Préparer</button><button class="icon-btn sm" type="button" data-act="prop-ignorer" data-id="${esc(p.n.id)}" aria-label="Ne plus proposer">${ICON.x}</button></div>`).join("");
  return `<section class="block"><div class="block-head"><h2 class="eyebrow">Contrôles à préparer${l.length > 4 ? " · " + l.length : ""}</h2></div><div class="card prop-card">${lignes}</div></section>`;
}
/** La matière d'un contrôle : son dossier s'il a des ECTS, sinon son titre sans « contrôle de ». */
function matiereDe(n) {
  const c = chain(n.id);
  c.pop();
  for (const x of c.reverse()) if (x.type === "dossier" && ectsDe(x) != null) return x.titre;
  const t = titreCourt(n.titre).replace(/(partiels?|examens?|exams?|contr[ôo]les?|\bds\b|interro(gation)?s?|qcm|[ée]valuations?)\s*/ig, "").replace(/^[\s·:,–-]*(?:(?:de|du|des|en)\s+|d['’]\s*)?/i, "").trim();
  return t ? cap(t) : titreCourt(n.titre);
}
/** Jours pour réviser : contrôle en début de semaine → le samedi d'avant ; sinon deux jours avant (au plus tôt aujourd'hui). */
function jourConseille(d) {
  const t = today(), dow = isoDow(d);
  let j = dow <= 3 ? addDays(d, -(dow + 1)) : addDays(d, -2);
  if (j < t) j = addDays(d, -1) >= t ? addDays(d, -1) : t;
  return j < d ? j : "";
}
function feuillePreparer(id, opt = {}) {
  const n = S.N.get(id);
  if (!n) return;
  const d = n.type === "tache" ? n.date : prochaineDate(n), t = today();
  if (!d || d <= t) { toast(d === t ? "C’est aujourd’hui : bon courage !" : "Ce contrôle est passé."); return; }
  const conseil = jourConseille(d);
  const jours = [];
  for (let k = 7; k >= 1; k--) { const j = addDays(d, -k); if (j >= t) jours.push(j); }
  const deja = new Set(tachesDe(id).map(x => x.date));
  ST.prep = {id, date: d};
  const corps = `${opt.ajoute ? ligneAjoute(n, n.type === "tache" ? "Rendu" : "Contrôle") : ""}<div class="prop-cours c-${couleurDe(n)}"><span class="prop-fil" aria-hidden="true"></span><div><p class="prop-t">${esc(n.titre)}</p><p class="prop-m">${esc(cap(relDay(d)))} · dans ${plural(diffDays(t, d), "jour")}</p></div></div>
    <p class="muted" style="margin:0">Choisis les jours où tu révises : une tâche s’ajoute à ta liste À faire pour chacun, reliée à ce contrôle.</p>
    <fieldset class="field"><legend class="lbl">Jours</legend><div class="t-jours">${jours.map(j => `<label class="t-jour${isoDow(j) >= 6 ? " we" : ""}"><input type="checkbox" name="pr-jour" value="${j}"${j === conseil && !deja.has(j) ? " checked" : ""}${deja.has(j) ? " disabled" : ""}><span><b>${esc(j === t ? "Auj." : wdCourt(j))}</b><i>${pd(j).getDate()}</i>${deja.has(j) ? "<small>déjà</small>" : ""}</span></label>`).join("")}</div></fieldset>
    <div class="field"><label for="pr-titre">La tâche</label><input type="text" id="pr-titre" value="${esc("Réviser · " + matiereDe(n))}" maxlength="160" autocomplete="off"></div>
    <label class="switch" for="pr-rappel"><span>Rappel le matin à 8 h<small>Une notification discrète</small></span><input type="checkbox" id="pr-rappel" checked></label>
    <p class="err" id="sheet-err" hidden></p>
    <div class="prop-liens"><button class="link" type="button" data-act="prop-plan" data-id="${esc(id)}">Plutôt réserver des créneaux dans le planning</button><button class="link muted-link" type="button" data-act="prop-jamais" data-id="${esc(id)}">Ne plus proposer pour ce contrôle</button></div>`;
  ouvrirFeuille(formFeuille("f-preparer", "Préparer ce contrôle", corps, "Ajouter à ma liste", "Pas maintenant"), "preparer");
}
function enregistrerPreparer() {
  const p = ST.prep;
  if (!p) return;
  const n = S.N.get(p.id);
  const jours = $$('input[name="pr-jour"]:checked').map(x => x.value).filter(j => DATE_RE.test(j));
  if (!n || !jours.length) { erreurFeuille("Choisis au moins un jour."); return; }
  const titre = val("pr-titre").trim() || "Réviser · " + matiereDe(n);
  const rappel = coche("pr-rappel") ? 0 : null, now = maintenantIso();
  const parent = dossierPour(n) || dossierTaches();
  for (const j of jours) {
    D.nodes[newId("n")] = Object.assign(blankNode(now), {parent, type: "tache", titre, date: j, statut: "a-faire", lie: n.id, lieDate: p.date,
      rappel, rappelMode: rappel == null ? "" : "discret", texte: "Pour « " + n.titre + " », " + jourLong(p.date).toLowerCase() + ".", majPar: "nathan"});
  }
  marquerProposition(n.id, "taches");
  ST.prep = null;
  fermerFeuille();
  sauver({text: plural(jours.length, "tâche ajoutée", "tâches ajoutées") + " pour « " + titreCourt(n.titre) + " »", action: ST.route === "taches" ? null : {label: "Voir", fn: () => allerOnglet("taches")}});
  verifierNotifs({rappel});
}

/* ---------- ajouter une tâche (onglet À faire, un cours, un contrôle) ---------- */
/** Les cours, contrôles et événements des 30 prochains jours, pour relier une tâche. */
function evenementsAVenir() {
  const t = today(), vus = new Set(), res = [];
  for (const o of occurrences(t, addDays(t, 30))) {
    if (o.tache || vus.has(o.cle)) continue;
    vus.add(o.cle);
    res.push(o);
  }
  return res.slice(0, 120);
}
function optionsLien(lie, lieDate) {
  const evs = evenementsAVenir();
  let pris = false;
  const opts = evs.map(o => {
    const sel = !pris && lie === o.n.id && (!lieDate || lieDate === o.date);
    if (sel) pris = true;
    return `<option value="${esc(o.n.id + "@" + o.date)}"${sel ? " selected" : ""}>${esc(F_DAY.format(pd(o.date)) + (o.journee ? "" : " " + fmtMin(o.s)) + " · " + o.n.titre)}</option>`;
  });
  let h = `<option value="">Rien de précis</option>`;
  if (lie && !pris && S.vis.has(lie)) {
    const l = lienDe({lie, lieDate});
    if (l) h += `<option value="${esc(lie + "@" + (l.date || ""))}" selected>${esc(libelleLien(l))}</option>`;
  }
  return h + opts.join("");
}
const veilleDe = d => { const v = addDays(d, -1), t = today(); return v >= t ? v : t; };
function prochainJour(dow) { let d = addDays(today(), 1); while (isoDow(d) !== dow) d = addDays(d, 1); return d; }
function chipsDates(date) {
  const t = today(), choix = [[t, "Aujourd’hui"], [addDays(t, 1), "Demain"]];
  for (const [dow, nom] of [[6, "Samedi"], [7, "Dimanche"]]) { const d = prochainJour(dow); if (!choix.some(c => c[0] === d)) choix.push([d, nom + " " + pd(d).getDate()]); }
  choix.push(["", "Sans date"]);
  return `<div class="chips" id="t-chips">${choix.map(([d, l]) => `<button class="chip sm" type="button" data-act="t-date" data-v="${d}" aria-pressed="${d === date}">${esc(l)}</button>`).join("")}</div>`;
}
function feuilleTache(opts = {}) {
  const t = today();
  const lie = opts.lie && S.vis.has(opts.lie) ? opts.lie : "";
  const ev = lie ? S.N.get(lie) : null;
  const lieDate = DATE_RE.test(str(opts.lieDate)) ? opts.lieDate : (ev ? (ev.type === "tache" ? ev.date : (prochaineDate(ev) || ev.date)) : "");
  const date = opts.date != null ? str(opts.date) : (lieDate && lieDate > t ? veilleDe(lieDate) : t);
  const dossier = (ev && dossierPour(ev)) || (S.N.get("planning-taches") && S.vis.has("planning-taches") ? "planning-taches" : "");
  ST.edit = {tache: true, dossierTouche: false};
  const corps = `<div class="field"><label for="t-titre">À faire</label><input type="text" id="t-titre" value="" maxlength="160" autocomplete="off" enterkeyhint="done" placeholder="${ev ? esc("Ex. : Réviser · " + matiereDe(ev)) : "Ex. : Rendre le TD de thermique"}"><p class="err" id="sheet-err" hidden></p></div>
    <div class="field"><span class="lbl">Quand</span>${chipsDates(date)}<input type="date" id="t-date" value="${esc(date)}" aria-label="Date"></div>
    <div class="field"><label for="t-pour">Pour (cours ou contrôle)</label><select id="t-pour">${optionsLien(lie, lieDate)}</select></div>
    <div class="row2"><div class="field"><label for="t-rappel">Rappel</label><select id="t-rappel">${RAPPELS_JOUR.map(([k, l]) => `<option value="${k}"${k === (date ? "0" : "") ? " selected" : ""}>${l}</option>`).join("")}</select></div>
    <div class="field"><label for="t-dossier">Rangé dans</label><select id="t-dossier">${dossier ? "" : '<option value="" selected>Planning › À faire</option>'}${optionsDossiers(dossier)}</select></div></div>`;
  ouvrirFeuille(formFeuille("f-tache", ev ? "Tâche pour « " + titreCourt(ev.titre) + " »" : "Nouvelle tâche", corps, "Ajouter"), "tache", "#t-titre");
}
function choisirDateTache(d) {
  const el = $("#t-date");
  if (el) el.value = d;
  $$('#t-chips [data-act="t-date"]').forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === d)));
  const r = $("#t-rappel");
  if (r && !d) r.value = "";
}
function lienChoisi() {
  const v = val("t-pour"), i = v.indexOf("@");
  const lie = i > 0 ? v.slice(0, i) : "", lieDate = i > 0 ? v.slice(i + 1) : "";
  return {lie: lie && S.vis.has(lie) ? lie : "", lieDate: DATE_RE.test(lieDate) ? lieDate : ""};
}
/** Relier à un cours change le dossier proposé (sa matière) et, si la date n'a pas été choisie, la met la veille. */
function majLienTache() {
  const l = lienChoisi(), ev = l.lie ? S.N.get(l.lie) : null;
  if (ev && ST.edit && !ST.edit.dossierTouche) { const p = dossierPour(ev); const s = $("#t-dossier"); if (p && s) s.value = p; }
  if (ev && l.lieDate && !ST.edit.dateTouchee) choisirDateTache(l.lieDate > today() ? veilleDe(l.lieDate) : today());
}
function enregistrerTache() {
  const ed = ST.edit;
  if (!ed || !ed.tache) return;
  const titre = val("t-titre").trim();
  if (!titre) { erreurFeuille("Écris ce qu’il y a à faire.", "t-titre"); return; }
  const date = val("t-date");
  if (date && !DATE_RE.test(date)) { erreurFeuille("Choisis une date valide.", "t-date"); return; }
  const l = lienChoisi();
  let parent = val("t-dossier");
  if (!parent || parent === "root" || !S.vis.has(parent)) parent = (l.lie && dossierPour(S.N.get(l.lie))) || dossierTaches();
  const rappel = date ? cleanRappel(val("t-rappel")) : null, now = maintenantIso(), id = newId("n");
  D.nodes[id] = Object.assign(blankNode(now), {parent, type: "tache", titre, date, statut: "a-faire", lie: l.lie, lieDate: l.lie ? l.lieDate : "",
    rappel, rappelMode: rappel == null ? "" : "discret", majPar: "nathan"});
  fermerFeuille();
  sauver({text: "Ajouté" + (date ? " pour " + relDay(date) : ""), action: ST.route === "taches" ? null : {label: "Voir", fn: () => allerOnglet("taches")}});
  verifierNotifs({rappel});
}

/* ---------- sur la page d'un cours ou d'un contrôle ---------- */
function blocTachesLiees(n, date) {
  if (n.type !== "evenement" && !(n.type === "tache" && estExamen(n))) return "";
  const occ = n.repete ? (date || prochaineDate(n)) : "";
  const l = tachesDe(n.id, occ);
  const exam = estExamen(n);
  return `<section class="block t-liees"><div class="block-head"><h2 class="eyebrow">${exam ? "Pour le préparer" : "À faire pour ce cours"}${l.length ? " · " + l.length : ""}</h2><button class="link" type="button" data-act="tache-pour" data-id="${esc(n.id)}" data-date="${esc(occ || "")}">Ajouter une tâche</button></div>${l.length ? `<div class="list carte-liste">${l.map(x => ligneTache(x, {date: true})).join("")}</div>` : `<p class="quiet t-rien">${exam ? "Rien pour l’instant. « Préparer » propose des jours pour réviser." : "Rien pour l’instant."}</p>`}</section>`;
}
function dockTaches() {
  return `<div class="dock-in"><div class="seg dock-seg" role="group" aria-label="Afficher">${[["afaire", "À faire"], ["faites", "Faites"]].map(([v, l]) => `<button type="button" data-act="t-filtre" data-v="${v}" aria-pressed="${TF.filtre === v}">${l}</button>`).join("")}</div><button class="dock-add" type="button" data-act="tache-nouvelle" aria-label="Nouvelle tâche">${ICON.plus}</button></div>`;
}
function filtrerTaches(v) {
  TF.filtre = v === "faites" ? "faites" : "afaire";
  $$('#dock [data-act="t-filtre"]').forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === TF.filtre)));
  const b = $("#t-body");
  if (b) { b.innerHTML = corpsTaches(); entree(b, 0); }
  window.scrollTo(0, 0);
}

"use strict";
/* À faire : tout ce qui se coche, rangé dans les mêmes périodes que la page de garde (garde.js). Une tâche peut être « pour »
   un cours, un contrôle ou un sujet (champs lie et lieDate) : « Réviser · Thermique » samedi, pour le contrôle de lundi. */

const TF = {filtre: "afaire", listes: new Set()};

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
  const ouvertes = tachesVisibles().filter(n => n.statut !== "fait"), k = p => ouvertes.filter(n => periodeTache(n) === p).length;
  const auj = k("auj") + k("soir"), retard = k("retard");
  const sous = [auj ? plural(auj, "tâche") + " pour aujourd’hui" : "Rien pour aujourd’hui", retard ? retard + " en retard" : "", k("semaine") ? k("semaine") + " dans la semaine" : ""].filter(Boolean).join(" · ");
  return `<header class="page-head top"><p class="eyebrow">${esc(dateLine())}</p><h1 class="h1">À faire</h1><p class="lede">${esc(sous)}</p></header><div id="t-body">${corpsTaches()}</div>`;
}
const TITRE_PERIODE = {retard: "En retard", auj: "Aujourd’hui", soir: "Ce soir", semaine: "Dans la semaine", mois: "Dans le mois", plus: "Plus tard", sans: "Sans date"};
function corpsTaches() {
  if (TF.filtre === "faites") return corpsFaites();
  const t = today(), g = {retard: [], auj: [], soir: [], semaine: [], mois: [], plus: [], sans: []};
  for (const n of tachesVisibles()) if (n.statut !== "fait") g[periodeTache(n)].push(n);
  for (const p of Object.keys(g)) g[p] = p === "sans" ? g[p].sort((a, b) => str(b.maj).localeCompare(str(a.maj))).map(n => occ(n, "")) : g[p].map(n => occ(n, n.date)).sort(cmpOcc);
  const listes = listesACocher(), nb = Object.values(g).reduce((s, l) => s + l.length, 0);
  let h = blocOrganiser(99, true);
  if (!nb && !listes.length) return h + `<div class="block"><div class="empty"><p><strong>Rien à faire pour l’instant.</strong></p><p class="muted">Ajoute une tâche avec le bouton +, ou parles-en à Claude : elle arrivera ici toute seule.</p><button class="btn sm primary" type="button" data-act="tache-nouvelle">${ICON.plus}<span>Nouvelle tâche</span></button></div></div>`;
  const bloc = (p, corps, lien = "") => `<section class="block t-groupe" id="tg-${p}"><div class="block-head"><h2 class="eyebrow${p === "retard" ? " t-late" : ""}">${esc(TITRE_PERIODE[p])}${g[p].length ? " · " + g[p].length : ""}</h2>${lien}</div>${corps}</section>`;
  const carte = l => `<div class="g-carte">${l}</div>`, ajouter = (d, soir) => `<button class="link" type="button" data-act="tache-nouvelle" data-date="${d}"${soir ? ' data-soir="1"' : ""}>Ajouter</button>`;
  if (g.retard.length) h += bloc("retard", carte(g.retard.map(o => ligneGarde(o, {quand: cap(relDay(o.date)), tard: true})).join("")), `<button class="link" type="button" data-act="t-reporter">Reporter à aujourd’hui</button>`);
  h += bloc("auj", g.auj.length ? carte(g.auj.map(o => ligneGarde(o)).join("")) : `<p class="quiet t-rien">Rien de prévu.</p>`, ajouter(t));
  h += bloc("soir", g.soir.length ? carte(g.soir.map(o => ligneGarde(o)).join("")) : `<p class="quiet t-rien">Rien de prévu.</p>`, heureCeSoir() ? ajouter(t, true) : "");
  h += bloc("semaine", g.semaine.length ? carte(joursGarde(g.semaine)) : `<p class="quiet t-rien">Rien de prévu.</p>`, ajouter(addDays(t, 1)));
  if (g.mois.length) h += bloc("mois", carte(joursGarde(g.mois)));
  if (g.plus.length) h += bloc("plus", carte(g.plus.map(o => ligneGarde(o, {quand: F_DM.format(pd(o.date))})).join("")));
  if (g.sans.length) h += bloc("sans", carte(g.sans.map(o => ligneGarde(o, {quand: "", placer: true})).join("")), ajouter(""));
  if (listes.length) h += `<section class="block t-groupe" id="tg-listes"><div class="block-head"><h2 class="eyebrow">Listes à cocher · ${listes.length}</h2></div>${listes.map(carteListe).join("")}</section>`;
  return h;
}
/* Les cases « - [ ] » écrites dans une note, un dossier ou un événement se cochent aussi ici (celles d'une tâche sont sur sa page). */
function listesACocher() {
  const res = [], t = today();
  for (const id of S.vis) {
    const n = S.N.get(id);
    if (n.type === "tache" || !n.texte.includes("[ ]") || (n.type === "evenement" && !n.repete && n.date && (n.dateFin || n.date) < t)) continue;
    const cases = [];
    let faites = 0;
    n.texte.split(/\r?\n/).forEach((l, k) => {
      const m = l.match(/^\s*[-*•]\s+\[([ xX])\]\s*(.*)$/);
      if (!m) return;
      if (m[1].trim()) faites++; else if (m[2].trim()) cases.push({k, t: stripMd(m[2])});
    });
    if (cases.length) res.push({n, cases, faites, total: cases.length + faites});
  }
  return res.sort((a, b) => a.n.titre.localeCompare(b.n.titre, "fr"));
}
function carteListe(l) {
  const ouvert = TF.listes.has(l.n.id);
  return `<div class="g-carte t-liste"><button class="g-lien t-liste-t" type="button" data-act="t-liste" data-id="${esc(l.n.id)}" aria-expanded="${ouvert}"><span class="row-main"><span class="row-title">${esc(l.n.titre || "Sans titre")}</span></span><span class="t-part" aria-hidden="true"><i style="transform:scaleX(${l.faites / l.total})"></i></span><span class="g-quand">${l.faites}/${l.total}</span>${ICON.chev}</button>${ouvert ? l.cases.map(c => `<div class="g-row"><button class="md-box" type="button" data-act="md-case" data-id="${esc(l.n.id)}" data-ligne="${c.k}" aria-pressed="false" aria-label="Cocher : ${esc(c.t)}"></button><span class="g-lien t-case">${esc(c.t)}</span></div>`).join("") + `<button class="link g-plus" type="button" data-go="n:${esc(l.n.id)}">Ouvrir « ${esc(titreCourt(l.n.titre))} »</button>` : ""}</div>`;
}
/** Tout ce qui est en retard passe à aujourd'hui (les séances gardent leur heure). */
function reporterRetards() {
  const t = today(), avant = {}, l = tachesVisibles().filter(n => n.statut !== "fait" && n.date && n.date < t);
  for (const n of l) { avant[n.id] = D.nodes[n.id]; D.nodes[n.id] = Object.assign({}, D.nodes[n.id], {date: t}, tampon()); }
  if (l.length) sauver({text: plural(l.length, "tâche reportée", "tâches reportées") + " à aujourd’hui", action: {label: "Annuler", fn: () => { for (const k of Object.keys(avant)) D.nodes[k] = avant[k]; sauver(); }}});
}
function corpsFaites() {
  const l = tachesVisibles().filter(n => n.statut === "fait").sort((a, b) => str(b.maj).localeCompare(str(a.maj)));
  if (!l.length) return `<div class="block"><p class="quiet">Rien de coché pour l’instant.</p></div>`;
  return `<section class="block"><div class="block-head"><h2 class="eyebrow">Faites · ${l.length}</h2></div><div class="g-carte">${l.slice(0, 100).map(n => ligneGarde(occ(n, n.date), {quand: n.date ? cap(relDay(n.date)) : ""})).join("")}</div></section>`;
}
function ligneTache(n, o = {}) {
  return ligneGarde(occ(n, n.date), {quand: [o.date && n.date ? cap(relDay(n.date)) : "", n.heure ? fmtHeure(n.heure) : ""].filter(Boolean).join(" · ")});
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
function chipsDates(date, heure) {
  const t = today(), soir = heureCeSoir(), choix = [[t, "Aujourd’hui", ""]];
  if (soir) choix.push([t, "Ce soir", soir]);
  choix.push([addDays(t, 1), "Demain", ""]);
  for (const [dow, nom] of [[6, "Samedi"], [7, "Dimanche"]]) { const d = prochainJour(dow); if (!choix.some(c => c[0] === d)) choix.push([d, nom + " " + pd(d).getDate(), ""]); }
  choix.push(["", "Sans date", ""]);
  const estCeSoir = date === t && heure && toMin(heure) >= SOIR;
  return `<div class="chips" id="t-chips">${choix.map(([d, l, h]) => `<button class="chip sm" type="button" data-act="t-date" data-v="${d}"${h ? ` data-h="${h}"` : ""} aria-pressed="${d === date && (d !== t || !!h === !!estCeSoir)}">${esc(l)}</button>`).join("")}</div>`;
}
function feuilleTache(opts = {}) {
  const t = today();
  const lie = opts.lie && S.vis.has(opts.lie) ? opts.lie : "";
  const ev = lie ? S.N.get(lie) : null;
  const lieDate = DATE_RE.test(str(opts.lieDate)) ? opts.lieDate : (ev ? (ev.type === "tache" ? ev.date : (prochaineDate(ev) || ev.date)) : "");
  const date = opts.date != null ? str(opts.date) : (lieDate && lieDate > t ? veilleDe(lieDate) : t);
  const dossier = (ev && dossierPour(ev)) || (S.N.get("planning-taches") && S.vis.has("planning-taches") ? "planning-taches" : "");
  const heure = opts.soir ? heureCeSoir() : "";
  ST.edit = {tache: true, dossierTouche: false};
  const corps = `<div class="field"><label for="t-titre">À faire</label><input type="text" id="t-titre" value="" maxlength="160" autocomplete="off" enterkeyhint="done" placeholder="${ev ? esc("Ex. : Réviser · " + matiereDe(ev)) : "Ex. : Rendre le TD de thermique"}"><p class="err" id="sheet-err" hidden></p></div>
    <div class="field"><span class="lbl">Quand</span>${chipsDates(date, heure)}<div class="row2"><input type="date" id="t-date" value="${esc(date)}" aria-label="Date"><input type="time" id="t-heure" value="${esc(heure)}" aria-label="Heure (facultatif)"></div></div>
    <label class="switch" for="t-plusieurs"><span>À préparer en plusieurs fois<small>L’appli te demandera combien de fois et quels jours</small></span><input type="checkbox" id="t-plusieurs"></label>
    <div class="field"><label for="t-pour">Pour (cours ou contrôle)</label><select id="t-pour">${optionsLien(lie, lieDate)}</select></div>
    <div class="row2"><div class="field"><label for="t-rappel">Rappel</label><select id="t-rappel">${optionsRappelTache(heure, date ? (heure ? "10" : "0") : "")}</select></div>
    <div class="field"><label for="t-dossier">Rangé dans</label><select id="t-dossier">${dossier ? "" : '<option value="" selected>Planning › À faire</option>'}${optionsDossiers(dossier)}</select></div></div>`;
  ouvrirFeuille(formFeuille("f-tache", ev ? "Tâche pour « " + titreCourt(ev.titre) + " »" : "Nouvelle tâche", corps, "Ajouter"), "tache", "#t-titre");
}
/** Une tâche à une heure précise se rappelle avant l'heure ; sinon, à 8 h. */
const optionsRappelTache = (heure, courant) => (heure ? RAPPELS_HEURE : RAPPELS_JOUR).map(([k, l]) => `<option value="${k}"${k === courant ? " selected" : ""}>${l}</option>`).join("");
function choisirDateTache(d, h) {
  const el = $("#t-date"), eh = $("#t-heure");
  if (el) el.value = d;
  if (eh && h !== undefined) eh.value = h;
  majDateTache();
}
/** Après un changement de date ou d'heure : pastilles et choix du rappel. */
function majDateTache() {
  const d = val("t-date"), heure = d ? val("t-heure") : "", t = today(), soir = d === t && heure && toMin(heure) >= SOIR;
  $$('#t-chips [data-act="t-date"]').forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === d && (d !== t || !!b.dataset.h === !!soir))));
  const r = $("#t-rappel");
  if (!r) return;
  const etait = r.options.length === RAPPELS_HEURE.length, est = !!heure;
  const garde = !d ? "" : etait === est ? (r.value === "" && !(ST.edit && ST.edit.rappelTouche) ? (est ? "10" : "0") : r.value) : ST.edit && ST.edit.rappelTouche && r.value === "" ? "" : est ? "10" : "0";
  r.innerHTML = optionsRappelTache(heure, garde);
  r.value = garde;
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
  if (ev && l.lieDate && !ST.edit.dateTouchee) choisirDateTache(l.lieDate > today() ? veilleDe(l.lieDate) : today(), "");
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
  const heure = date && HEURE_RE.test(val("t-heure")) ? val("t-heure") : "", plusieurs = coche("t-plusieurs");
  const rappel = date ? cleanRappel(val("t-rappel")) : null, now = maintenantIso(), id = newId("n");
  D.nodes[id] = Object.assign(blankNode(now), {parent, type: "tache", titre, date, heure, statut: "a-faire", lie: l.lie, lieDate: l.lie ? l.lieDate : "",
    preparer: plusieurs ? cleanPreparer(true) : null, rappel, rappelMode: rappel == null ? "" : heure ? "vibreur" : "discret", majPar: "nathan"});
  if (plusieurs) D.config.demandes = Object.assign({}, D.config.demandes, {[id]: today()});
  fermerFeuille();
  sauver({text: "Ajouté" + (date ? " pour " + relDay(date) + (heure ? " à " + fmtHeure(heure) : "") : ""), action: ST.route === "taches" ? null : {label: "Voir", fn: () => allerOnglet("taches")}});
  if (plusieurs) setTimeout(() => { cacherToast(); feuillePreparer(id); }, 320);
  verifierNotifs({rappel});
}

/* ---------- sur la page d'un cours ou d'un contrôle ---------- */
function blocTachesLiees(n, date) {
  const occDate = n.repete ? (date || prochaineDate(n)) : "", l = tachesDe(n.id, occDate), sujet = n.type === "tache" && !n.lie;
  if (n.type !== "evenement" && !(sujet && (l.length || n.preparer || estExamen(n)))) return "";
  const prep = estExamen(n) || !!n.preparer || (l.length > 0 && propositionsFaites()[n.id] === "seances"), faites = l.filter(x => x.statut === "fait").length;
  return `<section class="block t-liees"><div class="block-head"><h2 class="eyebrow">${prep ? "Pour le préparer" : "À faire pour cet événement"}${l.length ? " · " + faites + "/" + l.length : ""}</h2><button class="link" type="button" data-act="tache-pour" data-id="${esc(n.id)}" data-date="${esc(occDate || "")}">Ajouter une tâche</button></div>${l.length ? `<div class="g-carte">${l.map(x => ligneTache(x, {date: true})).join("")}</div>` : `<p class="quiet t-rien">${prep ? "Rien pour l’instant : choisis en combien de fois et quels jours." : "Rien pour l’instant."}</p>`}</section>`;
}
function dockTaches() {
  return `<div class="dock-in"><div class="seg seg2 dock-seg" role="group" aria-label="Afficher">${[["afaire", "À faire"], ["faites", "Faites"]].map(([v, l]) => `<button type="button" data-act="t-filtre" data-v="${v}" aria-pressed="${TF.filtre === v}">${l}</button>`).join("")}</div><button class="dock-add" type="button" data-act="tache-nouvelle" aria-label="Nouvelle tâche">${ICON.plus}</button></div>`;
}
function filtrerTaches(v) {
  TF.filtre = v === "faites" ? "faites" : "afaire";
  $$('#dock [data-act="t-filtre"]').forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === TF.filtre)));
  const b = $("#t-body");
  if (b) { b.innerHTML = corpsTaches(); entree(b, 0); }
  window.scrollTo(0, 0);
}

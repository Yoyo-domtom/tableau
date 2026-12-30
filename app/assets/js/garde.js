"use strict";
/* Page de garde (3.0) : tout ce qu'il y a à faire aujourd'hui, ce soir, dans la semaine et dans le mois (les mêmes périodes
   rangent l'onglet À faire). Ensuite : les sujets à préparer (en combien de fois, quels jours) et « Actualiser ». */

ICON.actualiser = svg('<path d="M20 11.5a8 8 0 0 0-14.3-4.3L3.5 9.5"/><path d="M3.5 4.5v5h5"/><path d="M4 12.5a8 8 0 0 0 14.3 4.3l2.2-2.3"/><path d="M20.5 19.5v-5h-5"/>');
ICON.lune = svg('<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>');

/* ---------- périodes ---------- */
const SOIR = 17 * 60 + 30;
const JOURS_SEMAINE = 6, JOURS_MOIS = 30; // « dans la semaine » : les 6 jours qui suivent ; « dans le mois » : jusqu'à 30 jours
const estSoir = o => !o.journee && o.s >= SOIR;
/** Période d'une tâche : retard, auj, soir, semaine, mois, plus (plus tard) ou sans (sans date). */
function periodeTache(n) {
  const t = today();
  if (!n.date) return "sans";
  if (n.date < t) return "retard";
  if (n.date === t) return n.heure && toMin(n.heure) >= SOIR ? "soir" : "auj";
  const k = diffDays(t, n.date);
  return k <= JOURS_SEMAINE ? "semaine" : k <= JOURS_MOIS ? "mois" : "plus";
}
/** Ce qui revient toutes les semaines sans rien demander (cours, travail) : dans le planning, pas dans la liste de ce qu'il y a à faire. */
const ordinaire = n => estTravail(n) || estCours(n);
const surPlusieursJours = n => !!n.dateFin && n.dateFin > n.date && !n.heure;

/** Tout ce que montre la page de garde, trié par période. */
function contenuGarde() {
  const t = today(), mn = nowMin(), longs = new Set();
  const g = {retard: [], auj: [], soir: [], semaine: [], mois: [], faites: {auj: [], soir: []}, courant: [], suivant: null, sansDate: 0, plusTard: 0};
  const unique = o => { if (!surPlusieursJours(o.n)) return true; if (longs.has(o.n.id)) return false; longs.add(o.n.id); return true; };
  for (const n of tachesVisibles()) {
    if (n.statut === "fait") continue;
    const p = periodeTache(n);
    if (p === "retard") g.retard.push(occ(n, n.date));
    else if (p === "sans") g.sansDate++;
    else if (p === "plus") g.plusTard++;
  }
  g.retard.sort(cmpOcc);
  for (const o of avecTrajets(occurrences(t, t))) {
    const p = estSoir(o) ? "soir" : "auj";
    if (o.tache) { (o.n.statut === "fait" ? g.faites[p] : g[p]).push(o); continue; }
    if (!o.journee && o.e <= mn) continue; // déjà passé
    if (!g.suivant && !o.journee) { g.suivant = {o, p}; continue; }
    if (!o.virtuel && unique(o)) g[p].push(o);
  }
  for (const o of occurrences(addDays(t, 1), addDays(t, JOURS_MOIS))) {
    if (o.tache) { if (o.n.statut !== "fait") g[diffDays(t, o.date) <= JOURS_SEMAINE ? "semaine" : "mois"].push(o); continue; }
    if (diffDays(t, o.date) <= JOURS_SEMAINE) { if (ordinaire(o.n)) g.courant.push(o); else if (unique(o)) g.semaine.push(o); }
    else if (!ordinaire(o.n) && (!o.n.repete || estExamen(o.n)) && unique(o)) g.mois.push(o);
  }
  return g;
}

/* ---------- une ligne : à gauche ce qu'on coche (ou la couleur de l'agenda), à droite l'heure ---------- */
/** Séances d'un même sujet : « 2/3 ». */
function rangSeance(n) {
  if (!n.lie) return "";
  const l = tachesVisibles().filter(x => x.lie === n.lie && x.titre === n.titre).sort((a, b) => (a.date || "9").localeCompare(b.date || "9") || a.heure.localeCompare(b.heure));
  return l.length > 1 ? (l.findIndex(x => x.id === n.id) + 1) + "/" + l.length : "";
}
/** Cases à cocher écrites dans une tâche : « 1 étape sur 3 ». */
function etapes(n) {
  const c = n.texte.match(/^\s*[-*•]\s+\[[ xX]\]/gm);
  if (!c) return "";
  const f = c.filter(x => /\[[xX]\]/.test(x)).length;
  return f + (f > 1 ? " étapes" : " étape") + " sur " + c.length;
}
function metaGarde(o) {
  const n = o.n, meta = [];
  if (o.tache) {
    const l = lienDe(n), r = rangSeance(n), et = etapes(n);
    if (r) meta.push("Séance " + r);
    if (et) meta.push(et);
    if (l) meta.push("pour " + (l.date && l.date !== o.date ? relDay(l.date) : "aujourd’hui") + (norm(n.titre).includes(norm(titreCourt(l.n.titre))) ? "" : " · " + titreCourt(l.n.titre)));
    else { const c = pathLabel(n.id, false).split(" › ").slice(-1)[0]; if (c && norm(c) !== "a faire") meta.push(c); }
  } else {
    if (surPlusieursJours(n)) meta.push("jusqu’au " + F_DM.format(pd(n.dateFin)));
    const lieu = str(n.lieu).split(" · ").slice(0, 2).join(" · ");
    if (lieu) meta.push(lieu);
    else { const c = pathLabel(n.id, false).split(" › ").slice(-1)[0]; if (c) meta.push(c); }
  }
  return meta.length ? cap(meta.join(" · ")) : "";
}
function ligneGarde(o, opt = {}) {
  const n = o.n, fait = o.tache && n.statut === "fait", meta = metaGarde(o);
  const quand = opt.quand != null ? opt.quand : (o.journee ? "" : fmtMin(o.s));
  const corps = `<span class="row-main"><span class="row-title">${esc(n.titre || "Sans titre")}</span>${meta ? `<span class="row-meta">${esc(meta)}</span>` : ""}</span>${isFresh(n) ? tagClaude(n) : ""}${quand ? `<span class="g-quand${opt.tard ? " tard" : ""}">${esc(quand)}</span>` : ""}`;
  if (o.tache) return `<div class="g-row${fait ? " is-done" : ""}"><button class="check${fait ? " on" : ""}" type="button" data-act="toggle" data-id="${esc(n.id)}" aria-pressed="${fait}" aria-label="${fait ? "Remettre à faire" : "Marquer comme fait"} : ${esc(n.titre)}">${ICON.check}</button><button class="g-lien" type="button" data-go="n:${esc(n.id)}">${corps}</button>${!opt.placer ? "" : n.preparer && !tachesDe(n.id).length ? `<button class="btn sm g-placer" type="button" data-act="preparer" data-id="${esc(n.id)}">Organiser</button>` : `<button class="btn sm g-placer" type="button" data-act="t-quand" data-id="${esc(n.id)}">Quand ?</button>`}</div>`;
  return `<button class="g-row g-ev c-${couleurDe(n)}" type="button" data-occ="${esc(o.cle)}"><span class="g-fil" aria-hidden="true"></span><span class="g-lien">${corps}</span></button>`;
}
/** Plusieurs jours : une colonne avec le jour, les lignes à droite. */
function joursGarde(liste) {
  const mois = today().slice(0, 7);
  return [...grouper(liste)].map(([d, os]) => `<div class="g-jour"><button class="g-jd" type="button" data-act="aller-jour" data-date="${d}" aria-label="${esc(jourLong(d))}"><span class="ag-wd">${esc(wdCourt(d))}</span><span class="ag-dn">${pd(d).getDate()}</span>${d.slice(0, 7) !== mois ? `<span class="g-jm">${esc(F_MOIS_C.format(pd(d)).replace(".", ""))}</span>` : ""}</button><div class="g-lignes">${ferie(d) ? `<p class="g-ferie">${esc(ferie(d))}, férié</p>` : ""}${os.map(o => ligneGarde(o)).join("")}</div></div>`).join("");
}
/** « Et aussi : 4 cours (lun, mar) · travail (mer, jeu) » : le reste de la semaine, déjà dans le planning. */
function resumeCourant(l) {
  if (!l.length) return "";
  const cours = l.filter(o => !estTravail(o.n)), travail = l.filter(o => estTravail(o.n));
  const jours = os => [...new Set(os.map(o => o.date))].sort().map(wdCourt).join(", ");
  return [cours.length ? cours.length + " cours (" + jours(cours) + ")" : "", travail.length ? "travail (" + jours(travail) + ")" : ""].filter(Boolean).join(" · ");
}

/* ---------- la page de garde ---------- */
const LABEL_GARDE = {auj: "Aujourd’hui", soir: "Ce soir", semaine: "Dans la semaine", mois: "Dans le mois"};
const COURT_GARDE = {auj: "Aujourd’hui", soir: "Ce soir", semaine: "Semaine", mois: "Mois"};
const compteReel = (g, p) => g[p].filter(o => !surPlusieursJours(o.n)).length + (p === "auj" ? g.retard.length : 0) + (g.suivant && g.suivant.p === p && !g.suivant.o.virtuel ? 1 : 0);
/** Les quatre périodes d'un coup d'œil ; toucher une période y descend. */
function compteurs(g) {
  return `<div class="g-compteurs" role="group" aria-label="Ce qu’il y a à faire">${Object.keys(LABEL_GARDE).map(p => {
    const k = compteReel(g, p);
    return `<button class="g-dj g-dj-${p}${k ? "" : " vide"}" type="button" data-act="g-aller" data-v="${p}" aria-label="${esc(LABEL_GARDE[p])} : ${k ? plural(k, "chose") : "rien"}"><span class="g-dj-n">${k || ICON.check}</span><span class="g-dj-t">${esc(COURT_GARDE[p])}</span></button>`;
  }).join("")}</div>`;
}
function blocPeriode(p, sous, corps, lien = "") {
  return `<section class="g-bloc g-${p}" id="g-${p}" aria-labelledby="gt-${p}"><div class="g-tete"><h2 class="g-titre" id="gt-${p}">${p === "soir" ? ICON.lune : ""}${esc(LABEL_GARDE[p])}</h2>${sous ? `<span class="zone-sub">${esc(sous)}</span>` : ""}</div><div class="g-carte">${corps}</div>${lien}</section>`;
}
const avancement = (faites, reste) => faites ? faites + " sur " + (faites + reste) + (faites > 1 ? " faites" : " faite") : "";
function pageDeGarde() {
  const t = today(), mn = nowMin(), g = contenuGarde();
  let h = compteurs(g) + blocOrganiser(3);
  // Aujourd'hui : ce qui arrive, le reste de la journée, puis les retards ; ce qui est coché reste barré en bas.
  const jour = p => {
    let c = "";
    if (g.suivant && g.suivant.p === p) c += carteEnsuite(g.suivant.o, mn);
    c += g[p].map(o => ligneGarde(o)).join("");
    if (p === "auj") {
      c += g.retard.slice(0, 3).map(o => ligneGarde(o, {quand: cap(relDay(o.date)), tard: true})).join("");
      if (g.retard.length > 3) c += `<button class="link g-plus" type="button" data-tab-go="taches">Voir ${plural(g.retard.length - 3, "autre retard", "autres retards")}</button>`;
    }
    if (g.faites[p].length) c += g.faites[p].map(o => ligneGarde(o)).join("");
    return c;
  };
  const cj = jour("auj"), cs = jour("soir");
  const nbTaches = p => g[p].filter(o => o.tache).length;
  h += blocPeriode("auj", g.retard.length ? g.retard.length + " en retard" : avancement(g.faites.auj.length, nbTaches("auj")),
    cj || `<p class="quiet g-vide">${mn >= SOIR ? "La journée est finie." : "Rien de prévu dans la journée."}</p>`);
  h += blocPeriode("soir", avancement(g.faites.soir.length, nbTaches("soir")), cs || `<p class="quiet g-vide">${mn >= 22 * 60 ? "Plus rien ce soir." : "Soirée libre."}</p>`);
  // Dans la semaine : les 7 jours à toucher, ce qui est à faire jour par jour, et le reste en une phrase.
  const sem = g.semaine.slice(0, ST.gardeTout ? 99 : 9), suite = g.semaine.length - sem.length, courant = resumeCourant(g.courant);
  h += blocPeriode("semaine", g.semaine.length ? plural(g.semaine.length, "chose") : "",
    bandeJours() + (sem.length ? joursGarde(sem) : `<p class="quiet g-vide">Rien de particulier ces prochains jours.</p>`)
    + (suite > 0 ? `<button class="link g-plus" type="button" data-act="g-tout">Voir ${plural(suite, "autre chose", "autres choses")}</button>` : "")
    + (courant ? `<button class="g-aussi" type="button" data-tab-go="planning"><span>Et aussi : ${esc(courant)}</span>${ICON.chev}</button>` : ""));
  const mois = g.mois.slice(0, ST.gardeTout ? 99 : 8), suiteM = g.mois.length - mois.length;
  h += blocPeriode("mois", g.mois.length ? plural(g.mois.length, "chose") : "",
    (mois.length ? joursGarde(mois) : `<p class="quiet g-vide">Rien d’autre jusqu’au ${esc(F_DM.format(pd(addDays(t, JOURS_MOIS))))}.</p>`)
    + (suiteM > 0 ? `<button class="link g-plus" type="button" data-act="g-tout">Voir ${plural(suiteM, "autre chose", "autres choses")}</button>` : ""));
  const reste = [g.sansDate ? plural(g.sansDate, "tâche") + " sans date" : "", g.plusTard ? g.plusTard + " plus tard" : "", listesACocher().length ? plural(listesACocher().length, "liste") + " à cocher" : ""].filter(Boolean).join(" · ");
  h += `<div class="g-suite"><button class="zone-cta" type="button" data-tab-go="taches">${ICON.tache}<span>Tout ce qu’il y a à cocher${reste ? `<small>${esc(reste)}</small>` : ""}</span>${ICON.chev}</button><button class="zone-cta" type="button" data-tab-go="planning">${ICON.agenda}<span>Ouvrir le planning</span>${ICON.chev}</button></div>`;
  return h;
}
function allerPeriode(p) {
  const el = $("#g-" + p);
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - 10;
  window.scrollTo({top: Math.max(0, y), behavior: mouvementReduit() ? "auto" : "smooth"});
}

/* ---------- à organiser : les sujets à préparer, les contrôles, les cours sans révision ---------- */
const propositionsFaites = () => D.config.propositions && typeof D.config.propositions === "object" ? D.config.propositions : {};
const dateSujet = n => n.type === "tache" ? n.date : prochaineDate(n);
/** Sujets marqués « à préparer » dont on n'a pas encore choisi les séances. */
function sujetsAOrganiser() {
  const t = today(), deja = propositionsFaites(), res = [];
  for (const id of S.vis) {
    const n = S.N.get(id);
    if (!n.preparer || (n.type !== "tache" && n.type !== "evenement") || n.statut === "fait" || deja[id]) continue;
    const d = dateSujet(n);
    if ((d && d < t) || tachesDe(id).length) continue;
    res.push({n, d, k: "sujet"});
  }
  return res.sort((a, b) => (a.d || "0").localeCompare(b.d || "0") || a.n.titre.localeCompare(b.n.titre, "fr"));
}
/** Une tâche que Claude vient d'ajouter sans date (10 jours) : l'accueil demande quand, sinon elle se perdrait dans « Sans date ». */
function tachesAPlacer(vus) {
  const deja = propositionsFaites(), limite = Date.now() - 10 * 86400e3;
  return tachesVisibles().filter(n => !n.date && n.statut !== "fait" && !n.lie && !n.preparer && n.majPar === "claude" && Date.parse(n.cree) > limite && !deja[n.id] && !vus.has(n.id))
    .sort((a, b) => b.cree.localeCompare(a.cree)).map(n => ({n, d: "", k: "date"}));
}
function aOrganiser() {
  const l = sujetsAOrganiser(), vus = new Set(l.map(x => x.n.id));
  if (proposer()) {
    for (const x of controlesAPreparer()) if (!x.prepare && !vus.has(x.n.id)) { vus.add(x.n.id); l.push({n: x.n, d: x.d, k: "controle"}); }
    for (const x of propositionsEnAttente()) if (x.k === "cours" && !vus.has(x.n.id)) l.push({n: x.n, d: x.d, k: "cours"});
  }
  return l.filter(x => x.k !== "cours").concat(tachesAPlacer(vus), l.filter(x => x.k === "cours"));
}
/** sansPlacer : dans l'onglet À faire, les tâches sans date ont déjà leur « Quand ? » plus bas. */
function blocOrganiser(max = 99, sansPlacer = false) {
  const l = aOrganiser().filter(x => !sansPlacer || x.k !== "date");
  if (!l.length) return "";
  const t = today();
  const lignes = l.slice(0, max).map(x => {
    const quoi = x.k === "date" ? "Pas encore de date" : x.k === "cours" ? "Pas encore de révision · le " + JOURS_NOM[isoDow(x.d) - 1]
      : x.d ? cap(relDay(x.d)) + (x.d > addDays(t, 1) ? " · J-" + diffDays(t, x.d) : "") : "Pour quand ? En combien de fois ?";
    return `<div class="prop-row"><span class="prop-dot c-${couleurDe(x.n)}" aria-hidden="true"></span><button class="g-lien" type="button" data-go="n:${esc(x.n.id)}"><span class="row-main"><span class="row-title">${esc(x.n.titre)}</span><span class="row-meta">${esc(quoi)}</span></span></button><button class="btn sm${x.k === "cours" || x.k === "date" ? "" : " primary"}" type="button" data-act="${{cours: "prop-revision", date: "t-quand"}[x.k] || "preparer"}" data-id="${esc(x.n.id)}">${{cours: "Caler", date: "Quand ?"}[x.k] || "Organiser"}</button><button class="icon-btn sm" type="button" data-act="prop-ignorer" data-id="${esc(x.n.id)}" aria-label="Ne plus proposer">${ICON.x}</button></div>`;
  }).join("");
  const reste = l.length - Math.min(max, l.length);
  return `<section class="block g-orga"><div class="block-head"><h2 class="eyebrow">À organiser · ${l.length}</h2>${reste ? `<button class="link" type="button" data-tab-go="taches">Tout voir</button>` : ""}</div><div class="card prop-card">${lignes}</div></section>`;
}

/* ---------- préparer un sujet : pour quand, en combien de fois, combien de temps, quels jours ---------- */
const DUREES_PREP = [[20, "20 min"], [30, "30 min"], [45, "45 min"], [60, "1 h"], [90, "1 h 30"]];
const MAX_SEANCES = 6;
/** Dates probables pour un sujet sans date : le rendez-vous régulier indiqué, sinon ceux rangés dans le même dossier
    (ou au-dessus), sinon des repères simples. */
function echeancesProposees(n) {
  const t = today(), res = [], vus = new Set(), vise = n.preparer && n.preparer.pour && S.vis.has(n.preparer.pour) ? S.N.get(n.preparer.pour) : null;
  const reguliers = [...S.vis].map(i => S.N.get(i)).filter(x => x.type === "evenement" && x.repete && !ordinaire(x));
  let voisins = vise && vise.type === "evenement" ? [vise] : [];
  for (const d of chain(n.id).slice(0, -1).reverse()) { if (voisins.length) break; voisins = reguliers.filter(x => parentOf(x) === d.id); }
  for (const o of voisins.flatMap(x => occurrences(t, addDays(t, 21), x.id)).sort(cmpOcc)) {
    if (vus.has(o.date) || (o.date === t && !o.journee && o.s <= nowMin())) continue;
    vus.add(o.date);
    res.push({d: o.date, t: o.n.titre});
    if (res.length >= 4) break;
  }
  if (!res.length) for (const k of [3, 7, 14]) res.push({d: addDays(t, k), t: ""});
  return res;
}
/** Jours possibles : d'aujourd'hui à la veille (3 semaines au plus), avec le premier créneau libre de chacun. */
function joursPossibles(p) {
  const t = today(), fin = p.date ? (p.date <= t ? t : addDays(p.date, -1)) : addDays(t, 13), l = [];
  for (let d = t; d <= fin && l.length < 21; d = addDays(d, 1)) l.push({d, c: creneauLibre(d, p.duree, 0)});
  return l;
}
/** Répartit les séances : bien espacées, sur des jours qui ont un créneau libre, la dernière juste avant l'échéance. */
function repartir(p) {
  const l = joursPossibles(p).filter(x => !p.deja.has(x.d)), libres = l.filter(x => x.c), src = libres.length >= p.fois ? libres : l;
  let pris = [];
  if (p.fois === 1 && p.date) {
    const j = jourConseille(p.date);
    pris = src.filter(x => x.d === j);
  }
  if (!pris.length) {
    const k = Math.min(p.fois, src.length), idx = new Set();
    for (let i = 1; i <= k; i++) idx.add(Math.max(0, Math.round(i * src.length / k) - 1));
    pris = [...idx].map(i => src[i]);
  }
  p.choix = pris.map(x => ({date: x.d, heure: x.c ? fromMin(x.c.s) : "", main: false}));
}
function feuillePreparer(id, opt = {}) {
  const n = S.N.get(id);
  if (!n || (n.type !== "tache" && n.type !== "evenement")) return;
  const t = today(), exam = estExamen(n), d = dateSujet(n);
  if (d && d < t) { toast("C’est déjà passé."); return; }
  if (exam && d === t) { toast("C’est aujourd’hui : bon courage !"); return; }
  const v = n.preparer || {fois: 0, duree: 0}, dans = d ? diffDays(t, d) : 7;
  const liees = tachesDe(id);
  ST.prep = {id, exam, date: d || "", fixe: !!d, fois: v.fois || (exam ? 1 : dans >= 5 ? 3 : dans >= 2 ? 2 : 1), duree: v.duree || (exam ? 45 : 30), rappel: true, choix: [], main: false,
    deja: new Set(liees.map(x => x.date).filter(Boolean)), titre: exam ? "Réviser · " + matiereDe(n) : "Préparer · " + titreCourt(n.titre)};
  // Pas de date : on la demande, sans en choisir une à sa place.
  if (!ST.prep.fixe) { ST.prep.echeances = echeancesProposees(n); ST.prep.repondu = false; }
  repartir(ST.prep);
  const intro = opt.ajoute ? ligneAjoute(n, n.type === "tache" ? "Rendu" : "Contrôle") : opt.demande ? `<p class="prop-ok">${ICON.check}<span>Ajouté par Claude</span></p>` : "";
  const corps = `${intro}<div class="prop-cours c-${couleurDe(n)}"><span class="prop-fil" aria-hidden="true"></span><div><p class="prop-t">${esc(n.titre)}</p><p class="prop-m" id="pr-pour">${esc(texteEcheance(ST.prep))}</p></div></div><div id="pr-corps">${corpsPreparer(n)}</div>
    <p class="err" id="sheet-err" hidden></p>
    <div class="prop-liens">${exam ? `<button class="link" type="button" data-act="prop-plan" data-id="${esc(id)}">Plutôt réserver des créneaux dans le planning</button>` : ""}<button class="link muted-link" type="button" data-act="prop-jamais" data-id="${esc(id)}">Pas besoin de le préparer</button></div>`;
  ouvrirFeuille(formFeuille("f-preparer", exam ? "Préparer ce contrôle" : "Préparer ce sujet", corps, texteValiderPrep(), "Plus tard"), "preparer");
}
function texteEcheance(p) {
  const t = today();
  if (!p.date) return p.repondu ? "Pas de date précise" : "Date à choisir";
  return cap(relDay(p.date)) + (p.date > addDays(t, 1) ? " · dans " + plural(diffDays(t, p.date), "jour") : "");
}
const texteValiderPrep = () => { const k = ST.prep.choix.length; return k ? "Ajouter " + plural(k, "séance") : "Choisis un jour"; };
function corpsPreparer(n) {
  const p = ST.prep, t = today();
  const durees = DUREES_PREP.some(d => d[0] === p.duree) ? DUREES_PREP : DUREES_PREP.concat([[p.duree, fmtDureeMin(p.duree)]]).sort((a, b) => a[0] - b[0]);
  let h = "";
  if (!p.fixe) {
    // Toutes pour le même rendez-vous régulier : les dates suffisent, son nom est dit une fois.
    const noms = [...new Set(p.echeances.map(e => e.t))], commun = noms.length === 1 ? noms[0] : "";
    const ch = p.echeances.map(e => [e.d, cap(relDay(e.d)) + (e.t && !commun ? " · " + titreCourt(e.t) : "")]);
    const autre = p.date && !ch.some(c => c[0] === p.date);
    h += `<fieldset class="field"><legend class="lbl">C’est pour quand ?${commun ? ` <span class="pr-nom">${esc(commun)}</span>` : ""}</legend><div class="chips">${ch.map(([d, l]) => `<button class="chip sm" type="button" data-act="pr-date" data-v="${d}" aria-pressed="${d === p.date}">${esc(l)}</button>`).join("")}<button class="chip sm" type="button" data-act="pr-date" data-v="" aria-pressed="${!p.date && !!p.repondu}">Pas de date précise</button></div>
      <label class="pr-autre"><span>Autre date</span><input type="date" id="pr-date" min="${t}" value="${autre ? p.date : ""}"></label></fieldset>`;
  }
  h += `<fieldset class="field"><legend class="lbl">En combien de fois ?</legend><div class="seg seg6">${[1, 2, 3, 4, 5, 6].map(k => `<label><input type="radio" name="pr-fois" value="${k}"${k === p.choix.length ? " checked" : ""}><span>${k}</span></label>`).join("")}</div></fieldset>`;
  h += `<fieldset class="field"><legend class="lbl">Combien de temps à chaque fois ?</legend><div class="seg seg5"${durees.length > 5 ? ' style="grid-template-columns:repeat(6,minmax(0,1fr))"' : ""}>${durees.map(([m, l]) => `<label><input type="radio" name="pr-duree" value="${m}"${m === p.duree ? " checked" : ""}><span>${l}</span></label>`).join("")}</div></fieldset>`;
  h += `<fieldset class="field"><legend class="lbl">Quels jours ?</legend><div class="t-jours">${joursPossibles(p).map(({d, c}) => {
    const pris = p.deja.has(d), on = p.choix.some(x => x.date === d);
    return `<label class="t-jour${isoDow(d) >= 6 ? " we" : ""}"><input type="checkbox" name="pr-jour" value="${d}"${on ? " checked" : ""}${pris ? " disabled" : ""}><span><b>${esc(d === t ? "Auj." : wdCourt(d))}</b><i>${pd(d).getDate()}</i><small>${pris ? "déjà" : c ? esc(fmtCourt(c.s)) : "plein"}</small></span></label>`;
  }).join("")}</div><p class="hint">Sous chaque jour : le premier moment libre dans ton planning.</p></fieldset>`;
  if (p.choix.length) h += `<div class="field"><span class="lbl">Tes séances</span><div class="pr-seances">${p.choix.map((x, i) => `<div class="pr-seance"><span class="pr-n">${i + 1}</span><span class="pr-j">${esc(cap(relDay(x.date)))}</span><input type="time" data-seance="${i}" value="${esc(x.heure)}" aria-label="Heure de la séance ${i + 1}"></div>`).join("")}</div></div>`;
  h += `<label class="switch" for="pr-rappel"><span>Me le rappeler<small>10 min avant chaque séance</small></span><input type="checkbox" id="pr-rappel"${p.rappel ? " checked" : ""}></label>`;
  return h;
}
/** Redessine le bas de la feuille après un choix, sans perdre la position. */
function majPreparer() {
  const p = ST.prep, n = p && S.N.get(p.id), c = $("#pr-corps"), f = $("#sheet-in");
  if (!n || !c) return;
  p.choix.sort((a, b) => a.date.localeCompare(b.date));
  const y = f ? f.scrollTop : 0;
  c.innerHTML = corpsPreparer(n);
  if (f) f.scrollTop = y;
  const pour = $("#pr-pour"), ok = $("#f-preparer .sheet-actions .primary"), err = $("#sheet-err");
  if (pour) pour.textContent = texteEcheance(p);
  if (ok) { ok.textContent = texteValiderPrep(); ok.disabled = !p.choix.length; }
  if (err) err.hidden = true;
}
function choisirEcheance(d) {
  const p = ST.prep;
  if (!p) return;
  p.date = DATE_RE.test(d) && d >= today() ? d : "";
  p.repondu = true;
  repartir(p);
  majPreparer();
}
function choisirFois(k) { const p = ST.prep; if (!p) return; p.fois = Math.max(1, Math.min(MAX_SEANCES, k)); repartir(p); majPreparer(); }
function choisirDureePrep(m) {
  const p = ST.prep;
  if (!p) return;
  p.duree = m;
  // Les heures choisies à la main restent ; les autres suivent le premier moment libre de cette durée.
  for (const x of p.choix) if (!x.main) { const c = creneauLibre(x.date, m, 0); x.heure = c ? fromMin(c.s) : ""; }
  majPreparer();
}
function choisirJourPrep(d, oui) {
  const p = ST.prep;
  if (!p) return;
  p.choix = p.choix.filter(x => x.date !== d);
  if (oui && p.choix.length >= MAX_SEANCES) toast("6 séances au plus.");
  else if (oui) { const c = creneauLibre(d, p.duree, 0); p.choix.push({date: d, heure: c ? fromMin(c.s) : "", main: false}); }
  if (p.choix.length) p.fois = p.choix.length;
  majPreparer();
}
function enregistrerPreparer() {
  const p = ST.prep;
  if (!p) return;
  const n = S.N.get(p.id);
  if (!n || !p.choix.length) { erreurFeuille("Choisis au moins un jour."); return; }
  const now = maintenantIso(), parent = dossierPour(n) || dossierTaches();
  // La date choisie devient celle du sujet.
  if (!p.fixe && p.date && !n.repete) D.nodes[n.id] = Object.assign({}, D.nodes[n.id], {date: p.date}, tampon());
  for (const x of p.choix) {
    const s = HEURE_RE.test(x.heure) ? toMin(x.heure) : null, e = s == null ? null : Math.min(24 * 60 - 1, s + p.duree);
    D.nodes[newId("n")] = Object.assign(blankNode(now), {parent, type: "tache", titre: p.titre, date: x.date, heure: x.heure, fin: s != null && e > s ? fromMin(e) : "", statut: "a-faire", lie: n.id, lieDate: p.date,
      rappel: p.rappel ? (s == null ? 0 : 10) : null, rappelMode: p.rappel ? (s == null ? "discret" : "vibreur") : "", texte: "", majPar: "nathan"});
  }
  marquerProposition(n.id, "seances");
  const k = p.choix.length, premier = p.choix[0];
  ST.prep = null;
  fermerFeuille();
  sauver({text: plural(k, "séance ajoutée", "séances ajoutées") + " · première " + relDay(premier.date) + (premier.heure ? " à " + fmtHeure(premier.heure) : ""), action: ST.route === "taches" ? null : {label: "Voir", fn: () => allerOnglet("taches")}});
  verifierNotifs({rappel: p.rappel ? 0 : null});
}
/** Un sujet vient d'arriver : l'appli demande tout de suite en combien de fois et quels jours, une seule fois par sujet. */
function poserQuestion() {
  if (VR.actif || !D || !$("#sheet").hidden || !$("#viewer").hidden || !["accueil", "taches", "planning"].includes(ST.route)) return;
  const ae = document.activeElement;
  if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  const deja = D.config.demandes && typeof D.config.demandes === "object" ? D.config.demandes : {};
  const x = sujetsAOrganiser().find(s => !deja[s.n.id]);
  if (!x) return;
  D.config.demandes = Object.assign({}, deja, {[x.n.id]: today()});
  ecrire();
  cacherToast();
  feuillePreparer(x.n.id, {demande: x.n.majPar === "claude"});
}

/* ---------- placer une tâche sans date ---------- */
/** Premier moment libre ce soir (sinon la prochaine demi-heure) ; vide quand la soirée est finie. */
function heureCeSoir(duree = 30) {
  const t = today(), c = creneauLibre(t, duree, SOIR);
  if (c && c.s >= SOIR) return fromMin(c.s);
  const m = Math.max(SOIR, Math.ceil((nowMin() + 10) / 30) * 30);
  return m <= 23 * 60 ? fromMin(m) : "";
}
function feuilleQuand(id) {
  const n = S.N.get(id);
  if (!n || n.type !== "tache") return;
  ST.quand = id;
  const t = today(), soir = heureCeSoir(), choix = [[t, "", "Aujourd’hui", ""]];
  if (soir) choix.push([t, soir, "Ce soir", fmtHeure(soir)]);
  choix.push([addDays(t, 1), "", "Demain", cap(wdCourt(addDays(t, 1)))]);
  for (const [dow, nom] of [[6, "Samedi"], [7, "Dimanche"]]) { const d = prochainJour(dow); if (!choix.some(c => c[0] === d)) choix.push([d, "", nom, F_DM.format(pd(d))]); }
  const lundi = addDays(mondayOf(t), 7);
  if (!choix.some(c => c[0] === lundi)) choix.push([lundi, "", "Lundi", F_DM.format(pd(lundi))]);
  ouvrirFeuille(`<form id="f-quand" novalidate>${tete("Quand ?")}<div class="sheet-body"><p class="prop-t" style="margin:0">${esc(n.titre)}</p>
    <div class="q-grille">${choix.map(([d, h, l, s]) => `<button class="q-choix" type="button" data-act="q-choix" data-v="${d}" data-h="${h}"><b>${esc(l)}</b>${s ? `<small>${esc(s)}</small>` : ""}</button>`).join("")}</div>
    <div class="row2"><div class="field"><label for="q-date">Autre jour</label><input type="date" id="q-date" min="${t}" value="${esc(n.date)}"></div><div class="field"><label for="q-heure">Heure (facultatif)</label><input type="time" id="q-heure" value="${esc(n.heure)}"></div></div>
    <p class="err" id="sheet-err" hidden></p>
    <div class="prop-liens"><button class="link" type="button" data-act="preparer" data-id="${esc(id)}">Le faire en plusieurs fois</button></div></div>${pied("Enregistrer")}</form>`, "quand");
}
function placerTache(id, date, heure) {
  const n = D.nodes[id];
  if (!n) return;
  const avant = n;
  D.nodes[id] = Object.assign({}, n, {date, heure: heure || "", fin: "", rappel: heure ? 0 : n.rappel, rappelMode: heure ? "vibreur" : n.rappelMode}, tampon());
  fermerFeuille();
  sauver({text: "Prévu " + relDay(date) + (heure ? " à " + fmtHeure(heure) : ""), action: {label: "Annuler", fn: () => { D.nodes[id] = avant; sauver(); }}});
}
function enregistrerQuand() {
  const d = val("q-date"), h = val("q-heure");
  if (!DATE_RE.test(d)) { erreurFeuille("Choisis un jour.", "q-date"); return; }
  placerTache(ST.quand, d, HEURE_RE.test(h) ? h : "");
}

/* ---------- actualiser : les envois de Claude, la version de l'appli et l'emploi du temps, en une fois ---------- */
const ACT = {enCours: false, attente: new Set(), minuteur: null, bilan: {}};
function etatActu() {
  if (ACT.enCours) return "Actualisation…";
  const q = str(D.config.actualise), d = q ? new Date(q) : null;
  if (!d || isNaN(d)) return "";
  const j = isoDay(d);
  return "Actualisé " + (j === today() ? "à " + hm(d) : j === addDays(today(), -1) ? "hier à " + hm(d) : "le " + F_DM.format(d));
}
function majActu() {
  document.documentElement.classList.toggle("actualise", ACT.enCours);
  const e = $("#actu-etat");
  if (e) e.textContent = etatActu();
}
function actualiser() {
  if (ACT.enCours || VR.actif) return;
  const quoi = [];
  if (envoisPossibles() && etatCle().existe) quoi.push("envois");
  if (majPossible() && MAJ.etat !== "telechargement") quoi.push("maj");
  if (lienEdt() && A && typeof A.edtLire === "function") quoi.push("edt");
  if (!quoi.length) { toast(A ? "Rien à vérifier pour l’instant." : "Disponible dans l’appli Android."); finTirer(); return; }
  ACT.enCours = true;
  ACT.attente = new Set(quoi);
  ACT.bilan = {};
  clearTimeout(ACT.minuteur);
  ACT.minuteur = setTimeout(finActu, 20000);
  majActu();
  if (quoi.includes("envois")) verifierEnvois(false);
  if (quoi.includes("maj")) { MAJ.etat = MAJ.etat === "verif" ? "" : MAJ.etat; verifierMaj(false); }
  if (quoi.includes("edt")) verifierEdt(false);
}
/** Chaque vérification finie le dit ici (aussi celles faites toutes seules à l'ouverture). */
function actuFini(quoi, r) {
  if (!r || !r.erreur) { D.config.actualise = maintenantIso(); }
  if (!ACT.enCours || !ACT.attente.has(quoi)) { majActu(); return; }
  ACT.bilan[quoi] = r || {};
  ACT.attente.delete(quoi);
  if (!ACT.attente.size) finActu();
}
function finActu() {
  if (!ACT.enCours) return;
  clearTimeout(ACT.minuteur);
  const b = ACT.bilan, muet = ACT.attente.size > 0;
  ACT.enCours = false;
  ACT.attente = new Set();
  ecrire();
  majActu();
  finTirer();
  const erreurs = Object.values(b).filter(x => x.erreur);
  // Un message seulement si rien d'autre n'a déjà parlé (changements de Claude ou de l'emploi du temps).
  if (Object.values(b).some(x => x.change)) return;
  if (muet && !Object.keys(b).length) toast("Le site ne répond pas. Réessaie dans un moment.");
  else if (erreurs.length && erreurs.length === Object.keys(b).length) toast(messageErreurMaj(str(erreurs[0].erreur)));
  else if (infoAJour()) toast("Tableau " + infoAJour().nom + " est disponible", {label: "Mettre à jour", fn: telechargerMaj});
  else toast("Tout est à jour");
}

/* ---------- tirer vers le bas pour actualiser (accueil et À faire, en haut de la page) ---------- */
const TIR = {possible: false, actif: false, x: 0, y: 0, d: 0, pret: false};
const SEUIL_TIR = 64;
const RONDELLE = () => $("#tirer");
function debutTirer(e) {
  TIR.possible = e.touches.length === 1 && window.scrollY <= 0 && !ACT.enCours && !VR.actif && $("#sheet").hidden && $("#viewer").hidden
    && (ST.route === "accueil" || ST.route === "taches") && !e.target.closest("input,textarea,select,.fstrip,.chips.scroll");
  TIR.actif = false;
  TIR.pret = false;
  TIR.d = 0;
  if (TIR.possible) { TIR.x = e.touches[0].clientX; TIR.y = e.touches[0].clientY; }
}
/** Posé seulement sur les deux écrans qui s'actualisent : ailleurs, le défilement n'attend jamais la page. */
function tirer(e) {
  if (!TIR.possible || e.touches.length !== 1) return;
  const p = e.touches[0], dx = p.clientX - TIR.x, dy = p.clientY - TIR.y;
  if (!TIR.actif) {
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 0) { TIR.possible = false; return; }
    TIR.actif = true;
    geste = null;
    if (animVue) { try { animVue.cancel(); } catch (x) { /* rien */ } animVue = null; }
  }
  if (e.cancelable) e.preventDefault();
  TIR.d = Math.max(0, Math.min(120, dy * 0.45));
  const pret = TIR.d >= SEUIL_TIR;
  if (pret !== TIR.pret) { TIR.pret = pret; vibrer(); }
  const r = RONDELLE();
  if (r) {
    r.hidden = false;
    r.classList.toggle("pret", pret);
    r.style.transform = `translate3d(0,${Math.round(TIR.d - 52)}px,0) rotate(${Math.round(TIR.d * 3)}deg)`;
    r.style.opacity = String(Math.min(1, TIR.d / 40));
  }
  view.style.transform = `translate3d(0,${Math.round(TIR.d * 0.7)}px,0)`;
}
function lacherTirer() {
  if (!TIR.actif) return;
  const d = TIR.d, pret = TIR.pret;
  TIR.actif = false;
  TIR.possible = false;
  view.style.transform = "";
  if (!mouvementReduit() && typeof view.animate === "function" && d > 2) {
    try { view.animate([{transform: `translate3d(0,${Math.round(d * 0.7)}px,0)`}, {transform: "translate3d(0,0,0)"}], {duration: 220, easing: EASE}); } catch (e) { /* rien */ }
  }
  if (pret) {
    vibrer("confirme");
    const r = RONDELLE();
    if (r) { r.style.transform = "translate3d(0,14px,0)"; r.style.opacity = "1"; r.classList.add("tourne"); }
    actualiser();
  } else finTirer();
}
function finTirer() {
  const r = RONDELLE();
  if (!r) return;
  r.classList.remove("tourne", "pret");
  r.style.transform = "";
  r.style.opacity = "0";
  setTimeout(() => { if (!TIR.actif && !ACT.enCours) r.hidden = true; }, 200);
}
/** Appelé une fois au démarrage (app.js). */
function initTirer() {
  view.addEventListener("touchstart", debutTirer, {passive: true});
  view.addEventListener("touchend", lacherTirer, {passive: true});
  view.addEventListener("touchcancel", lacherTirer, {passive: true});
}
let tirerPose = false;
function brancherTirer() {
  const oui = ST.route === "accueil" || ST.route === "taches";
  if (oui === tirerPose) return;
  tirerPose = oui;
  if (oui) view.addEventListener("touchmove", tirer, {passive: false});
  else view.removeEventListener("touchmove", tirer, {passive: false});
}

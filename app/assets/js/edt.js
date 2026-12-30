"use strict";
/* Emploi du temps de la fac (2.7) : abonnement au lien iCal du planning de l'université.
   - Le lien se colle dans Paramètres › Emploi du temps de la fac, ou arrive dans un envoi de Claude (note « edt-lien »).
   - À l'ouverture (au plus toutes les 3 h) et sur « Vérifier », Android lit le calendrier (edtLire), la page le compare
     aux cours du tableau et applique : cours déplacés, changements de salle, nouveaux cours, cours annulés.
   - Seuls les cours qu'elle gère sont touchés : ceux qu'elle a créés (champ edt) et ceux de Claude (ids edt-AAAAMMJJ-HHMM),
     d'aujourd'hui à la fin du calendrier. Le passé n'est jamais modifié.
   - La première fois, ou si beaucoup de cours disparaîtraient d'un coup, elle montre d'abord les changements.
   - Le lien reste dans le téléphone : l'export envoyé à Claude dit seulement s'il y en a un. */

const EDT = {etat: "", manuel: false, propose: null, depuis: 0};
const EDT_INTERVALLE = 3 * 3600e3;
const CODE_UE_RE = /\b([A-Z]{2,5}\d{3}[A-Z]{0,2})\b/g;
const CODE_TETE_RE = /^([A-Z]{2,5}\d{3}[A-Z]{0,2})\b/;
const EXAM_RE = /\b(examen|partiel|contr[ôo]le|soutenance|oral|[ée]valuation|QCM|DS|CC\d?)\b/i;
const reglagesEdt = () => Object.assign({lien: "", auto: true, verifie: "", derniere: "", relie: "", nb: 0, erreur: "", inconnus: [], journal: [], aVoir: []},
  D && D.config.edt && typeof D.config.edt === "object" ? D.config.edt : {});
function majReglagesEdt(p) { D.config.edt = Object.assign(reglagesEdt(), p); }

/** Lien utilisable à partir de ce qui a été collé (webcal:// et http:// passent en https://), ou "". */
function normaliserLienEdt(u) {
  const m = /(?:webcal|https?):\/\/[^\s<>"'«»]+/i.exec(str(u));
  if (!m) return "";
  const s = m[0].replace(/^webcal:\/\//i, "https://").replace(/^http:\/\//i, "https://");
  return /^https:\/\/[^/\s]+\.[^/\s]+/.test(s) && s.length <= 4000 ? s : "";
}
function lienEdt() {
  const r = reglagesEdt();
  if (r.lien) return r.lien;
  const n = S.N.get("edt-lien");
  return n && !n.corbeille ? normaliserLienEdt(n.texte) : "";
}

/* ---------- lecture du fichier iCal (RFC 5545) ---------- */
const echapIcal = s => s.replace(/\\([nN,;\\])/g, (a, c) => (c === "n" || c === "N" ? "\n" : c));
function dateIcal(val) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(str(val).trim());
  if (!m) return null;
  if (!m[4]) return {date: m[1] + "-" + m[2] + "-" + m[3], min: 0, journee: true};
  // UTC (Z) : converti à l'heure du téléphone. Sinon (TZID=Europe/Paris ou heure flottante) : l'heure telle quelle.
  const d = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  return {date: isoDay(d), min: d.getHours() * 60 + d.getMinutes(), journee: false};
}
const dureeIcal = s => { const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(str(s).trim()); return m ? (+(m[1] || 0)) * 1440 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0; };
/** Position du « : » qui sépare le nom (et ses paramètres, parfois entre guillemets) de la valeur. */
function deuxPoints(l) {
  let q = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '"') q = !q;
    else if (c === ":" && !q) return i;
  }
  return -1;
}
function lireIcal(texte) {
  const t = String(texte || "");
  if (!/BEGIN:VCALENDAR/i.test(t.slice(0, 2000))) return null;
  const lignes = t.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const evs = [];
  let e = null, imbrique = 0;
  for (const brute of lignes) {
    const l = brute.replace(/\s+$/, "");
    if (/^BEGIN:VEVENT$/i.test(l)) { e = {}; imbrique = 0; continue; }
    if (/^END:VEVENT$/i.test(l)) { if (e) evs.push(e); e = null; continue; }
    if (!e) continue;
    if (/^BEGIN:/i.test(l)) { imbrique++; continue; }
    if (/^END:/i.test(l)) { if (imbrique) imbrique--; continue; }
    if (imbrique) continue;
    const i = deuxPoints(l);
    if (i < 1) continue;
    const nom = l.slice(0, i).split(";")[0].toUpperCase(), val = l.slice(i + 1);
    if (nom === "DTSTART" || nom === "DTEND") e[nom] = dateIcal(val);
    else if (nom === "DURATION") e.DURATION = val.trim();
    else if (nom === "UID" || nom === "SUMMARY" || nom === "LOCATION" || nom === "DESCRIPTION" || nom === "STATUS" || nom === "CATEGORIES") e[nom] = echapIcal(val).trim();
  }
  return evs;
}

/* ---------- du calendrier aux éléments du tableau ---------- */
/** Code d'UE → dossier de la matière : l'info ou le titre du dossier (« 2 ECTS · 18 h · HAN711E »),
    sinon le dossier des cours déjà rangés dont le texte commence par le code (« HAN711E · … »). */
function codesUE() {
  const m = new Map();
  for (const id of S.vis) {
    const n = S.N.get(id);
    if (!n || n.type !== "dossier") continue;
    for (const t of [n.info, n.titre]) for (const x of str(t).matchAll(CODE_UE_RE)) if (!m.has(x[1])) m.set(x[1], id);
  }
  for (const id of S.vis) {
    const n = S.N.get(id);
    if (!n || n.type !== "evenement") continue;
    const x = CODE_TETE_RE.exec(str(n.texte)), p = S.N.get(n.parent);
    if (x && !m.has(x[1]) && p && p.type === "dossier" && S.vis.has(p.id)) m.set(x[1], p.id);
  }
  return m;
}
const typeCours = t => { const m = /\b(CM|TD|TP)\b/.exec(str(t)); return m ? m[1] : ""; };
/** Nom court d'une matière : celui des cours déjà rangés (« Thermique (CM) » → Thermique), sinon le début du titre du dossier. */
function nomCourt(dossier) {
  const compte = new Map();
  for (const n of S.N.values()) {
    if (n.parent !== dossier || n.type !== "evenement" || n.corbeille) continue;
    const x = /^(.+?)\s*\((?:CM|TD|TP)\)\s*$/.exec(str(n.titre));
    if (x) compte.set(x[1], (compte.get(x[1]) || 0) + 1);
  }
  if (compte.size) return [...compte.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const t = str(S.N.get(dossier) && S.N.get(dossier).titre).split(/\s+:\s+|\s+\(|,\s/)[0].trim();
  return t.length > 34 ? t.slice(0, 33).trim() + "…" : (t || "Cours");
}
function resumeNettoye(resume, code) {
  const t = str(resume).replace(code || "\u0000", "").replace(/\b(CM|TD|TP)\b/g, "").replace(/\s{2,}/g, " ").replace(/^[\s\-–—·:|,/]+|[\s\-–—·:|,/]+$/g, "");
  return t || code || "Cours";
}
const salles = lieu => [...str(lieu).matchAll(/\b([A-Za-zÀ-ÿ]{1,6})\s?(\d{1,2})[.,](\d{2,3})\b/g)].map(x => ({code: x[0].replace(/\s+/g, " "), bat: String(Number(x[2])), num: x[3]}));
const etageDe = k => (k === 0 ? "rez-de-chaussée" : k === 1 ? "1er étage" : k + "e étage");
const etageSalle = s => (s.num.length === 3 ? etageDe(Number(s.num[0])) : "");
function lieuCours(loc, campus, ch) {
  const s = salles(loc)[0];
  if (!s) return str(loc).replace(/\s+/g, " ").trim().slice(0, 120);
  const e = etageSalle(s) || (ch && ch.bat === s.bat ? ch.etage : "");
  return ["Salle " + s.code, "bât. " + s.bat + (e ? ", " + e : ""), campus || (ch && ch.campus) || ""].filter(Boolean).join(" · ");
}
const cleSalle = lieu => { const s = salles(lieu); return s.length ? s.map(x => x.code.replace(/\s/g, "").toUpperCase()).join("+") : norm(lieu).replace(/\s+/g, " ").trim(); };
const salleCourte = lieu => { const s = salles(lieu)[0]; return s ? s.code : (str(lieu).split(" · ")[0] || "sans salle"); };
const capNom = t => t.toLowerCase().replace(/(^|[ '-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase());
const MOTS_NON_NOM = /\b(ENERGIES?|ÉNERGIES?|GREEN|MASTER|LICENCE|GROUPES?|APPRENTISSAGE|ALTERNANCE|ALTERNANTS?|CM|TD|TP|SALLE|AMPHI|BAT|BÂT|BATIMENT|BÂTIMENT|EXAMENS?|PARTIEL|CONTROLE|CONTRÔLE|PROJET|TUTORE|TUTORÉ|VISIO|DISTANCIEL|TRIOLET|MONTPELLIER)\b/i;
/** Enseignant dans la description : « NOTINGHER Petru », « HEHLEN  BERNARD » (nom puis prénom, tout en capitales)
    ou « Enseignant : … » → « Petru Notingher », « Bernard Hehlen ». */
function profDe(desc) {
  for (let l of str(desc).split("\n")) {
    l = l.trim().replace(/\s{2,}/g, " ").replace(/^(?:enseignants?|intervenants?|prof(?:esseur)?s?|responsables?)\s*:\s*/i, "");
    if (!l || /export|modifi|^\(|groupe|^gr\b|master|licence|^[ml]\d\b|\/|\d/i.test(l)) continue;
    const m = /^([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ' -]{1,40}?)\s+([A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ'-]+(?:[ -][A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ'-]+)*)$/.exec(l);
    if (m) return m[2] + " " + capNom(m[1]);
    if (/^[A-ZÀ-ÖØ-Þ'-]{2,}(?: [A-ZÀ-ÖØ-Þ'-]{2,}){1,3}$/.test(l) && !MOTS_NON_NOM.test(l)) {
      const mots = l.split(" ");
      return capNom(mots[mots.length - 1]) + " " + capNom(mots.slice(0, -1).join(" "));
    }
  }
  return "";
}
/** Chemin du lieu sur le planning de la fac : « Montpellier / Triolet / 16 / RdC » → campus, bâtiment, étage. */
function cheminLieu(...textes) {
  for (const t of textes) {
    for (const l of str(t).split("\n")) {
      const p = l.split("/").map(x => x.trim()).filter(Boolean);
      if (p.length < 3) continue;
      const i = p.findIndex(x => /^\d{1,3}[A-Z]?$/.test(x));
      if (i < 1) continue;
      const e = p[i + 1] || "";
      const etage = /^(rdc|r\.?d\.?c\.?|rez[- ]de[- ]chauss[ée]e)$/i.test(e) ? "rez-de-chaussée" : /^(\d{1,2})\s*(?:er|e|ème)?$/i.test(e) ? etageDe(Number(/\d+/.exec(e)[0])) : "";
      return {campus: p[i - 1], bat: p[i], etage};
    }
  }
  return null;
}
/** Nom du cours dans le calendrier (« Thermique », « Bio-ressources et bioconversion ») : une ligne en minuscules,
    qui n'est ni un groupe, ni une salle, ni un chemin de lieu. */
function nomsCours(resume, desc) {
  const l = [];
  // Le titre d'abord, puis la description ; les lignes qui sont un nom d'enseignant ne comptent pas.
  for (const x of [...str(resume).split(/\n| - /), ...str(desc).split("\n")]) {
    const t = x.trim();
    if (t.length < 4 || t.length > 90 || !/[a-zà-ÿ]/.test(t) || /\/|^\(|export|^[ml]\d\b|groupe/i.test(t) || profDe(t)) continue;
    l.push(t.replace(CODE_UE_RE, "").replace(/\b(?:CM|TD|TP)\b/g, "").replace(/\s{2,}/g, " ").replace(/^[\s\-–·:|,]+|[\s\-–·:|,]+$/g, "").trim());
  }
  return l.filter(t => t.length >= 4);
}
const cleNom = t => norm(t).replace(/[^a-z0-9]+/g, " ").trim();
/** Dossiers de matières (sans sous-dossier) rangés sous Master › Cours, par nom simplifié. */
function matieresParNom() {
  const l = [];
  for (const id of S.vis) {
    const n = S.N.get(id);
    if (!n || n.type !== "dossier" || !chain(id).some(x => x.id === "master-cours") || id === "master-cours") continue;
    if (visKids(id).some(k => k.type === "dossier")) continue;
    const k = cleNom(n.titre);
    if (k.length >= 5) l.push([k, id]);
  }
  return l;
}
function matiereParNom(noms, liste) {
  for (const nom of noms) {
    const k = cleNom(nom);
    if (k.length < 5) continue;
    for (const [t, id] of liste) if (t === k || t.startsWith(k + " ") || k.startsWith(t + " ") || (t.length >= 8 && k.startsWith(t))) return id;
  }
  return "";
}
function texteCours(code, prof, loc, ch) {
  const s = salles(loc)[0], brut = str(loc).replace(/\s+/g, " ").trim();
  const l1 = [code, prof].filter(Boolean).join(" · ");
  const e = s ? etageSalle(s) || (ch && ch.bat === s.bat ? ch.etage : "") : "";
  const l2 = s ? "Bâtiment " + s.bat + (e ? ", " + e : "") : "";
  const l3 = s && brut && brut.replace(/\s/g, "").toUpperCase() !== s.code.replace(/\s/g, "").toUpperCase() ? brut : "";
  return [l1, l2, l3].filter(Boolean).join("\n");
}
const gereParEdt = n => n && n.type === "evenement" && !n.corbeille && !n.repete && (!!str(n.edt) || /^edt-\d{8}-\d{4}/.test(n.id));
function campusEdt(geres) {
  const c = new Map();
  for (const n of geres) {
    const p = str(n.lieu).split(" · ");
    const k = p.length >= 3 ? p[p.length - 1].trim() : "";
    if (k && !/^(bât|salle)/i.test(k)) c.set(k, (c.get(k) || 0) + 1);
  }
  return c.size ? [...c.entries()].sort((a, b) => b[1] - a[1])[0][0] : "";
}
const quandCourt = (d, h) => F_DAY.format(pd(d)) + " " + fmtHeure(h);

/** Compare le calendrier aux cours du tableau : changements (format tableau-changes) et lignes lisibles. */
function comparerEdt(evs) {
  const t = today();
  const codes = codesUE(), inverse = new Map([...codes].map(([c, id]) => [id, c])), parNom = matieresParNom();
  const geres = [...S.N.values()].filter(gereParEdt);
  const campus = campusEdt(geres);
  const modele = geres.filter(n => n.rappel != null).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure))[0];
  const rappel = modele ? {rappel: modele.rappel, rappelMode: modele.rappelMode || ""} : {rappel: 10, rappelMode: "vibreur"};
  const ec = S.N.get("planning-ecole");
  const parDefaut = ec && !ec.corbeille ? "planning-ecole" : (S.N.get("master-cours") && !S.N.get("master-cours").corbeille ? "master-cours" : "root");
  const voulus = [], inconnus = new Set();
  let fin = "", nbCal = 0;
  for (const e of evs) {
    const s = e.DTSTART;
    if (!s || s.journee || /cancel/i.test(str(e.STATUS))) continue;
    let finMin;
    if (e.DTEND && !e.DTEND.journee) {
      if (e.DTEND.date !== s.date) continue; // sur plusieurs jours : pas un cours
      finMin = e.DTEND.min;
    } else finMin = s.min + (dureeIcal(e.DURATION) || 60);
    if (finMin <= s.min) finMin = s.min + 60;
    finMin = Math.min(finMin, 24 * 60 - 1);
    nbCal++;
    if (s.date > fin) fin = s.date;
    if (s.date < t) continue;
    const resume = str(e.SUMMARY), desc = str(e.DESCRIPTION), loc = str(e.LOCATION);
    let code = "";
    for (const x of (resume + "\n" + desc).matchAll(CODE_UE_RE)) { if (codes.has(x[1])) { code = x[1]; break; } if (!code) code = x[1]; }
    const noms = nomsCours(resume, desc);
    let dossier = codes.get(code) || "";
    if (!dossier) { dossier = matiereParNom(noms, parNom); if (dossier && inverse.has(dossier)) code = inverse.get(dossier); }
    if (!dossier) inconnus.add((resume || code || "Sans titre").slice(0, 80));
    const type = typeCours(resume) || typeCours(e.CATEGORIES) || typeCours(desc);
    const exam = EXAM_RE.exec(resume) || EXAM_RE.exec(str(e.CATEGORIES));
    const ch = cheminLieu(loc, desc);
    const court = dossier ? nomCourt(dossier) : (noms[0] && noms[0] !== code ? (noms[0].length > 40 ? noms[0].slice(0, 39).trim() + "…" : noms[0]) : resumeNettoye(resume, code));
    const titre = exam ? court + " · " + cap(exam[1].toLowerCase()) : court + (type ? " (" + type + ")" : "");
    voulus.push({uid: str(e.UID).slice(0, 300), date: s.date, heure: fromMin(s.min), fin: fromMin(finMin), titre, lieu: lieuCours(loc, campus, ch),
      texte: texteCours(code, profDe(desc), loc, ch), parent: dossier || parDefaut, code, cle: code + "|" + (exam ? "X" : type),
      brut: {resume: resume.slice(0, 200), lieu: loc.slice(0, 200), description: desc.slice(0, 400)}});
  }
  const exemple = voulus.slice().sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure))[0];
  const vide = {c: {format: "tableau-changes", version: 2, nodes: [], corbeille: []}, lignes: [], reconnus: 0, nb: nbCal, fin, inconnus: [...inconnus], risque: false, compte: {}, exemple: exemple ? exemple.brut : null};
  if (!fin) return vide;
  const noeuds = geres.filter(n => n.date >= t && n.date <= fin).map(n => ({n, date: n.date, heure: n.heure,
    cle: (CODE_TETE_RE.exec(str(n.texte)) || [])[1] || inverse.get(n.parent) || ""}))
    .map(x => Object.assign(x, {cle: x.cle + "|" + (EXAM_RE.test(x.n.titre) ? "X" : typeCours(x.n.titre))}));
  // Appariement : même uid, puis même cours à la même heure, le même jour, puis la même semaine (le plus proche).
  voulus.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  const restV = new Set(voulus), restN = new Set(noeuds), paires = [];
  const passe = test => {
    for (const v of [...restV]) {
      let best = null, bd = Infinity;
      for (const x of restN) { const d = test(v, x); if (d != null && d < bd) { bd = d; best = x; } }
      if (best) { paires.push([v, best]); restV.delete(v); restN.delete(best); }
    }
  };
  const avecCode = v => !v.cle.startsWith("|");
  passe((v, x) => (v.uid && str(x.n.edt) === v.uid ? 0 : null));
  passe((v, x) => (v.cle === x.cle && v.date === x.date && v.heure === x.heure ? 0 : null));
  passe((v, x) => (avecCode(v) && v.cle === x.cle && v.date === x.date ? Math.abs(toMin(v.heure) - toMin(x.heure)) : null));
  passe((v, x) => (avecCode(v) && v.cle === x.cle && mondayOf(v.date) === mondayOf(x.date) ? Math.abs(diffDays(x.date, v.date)) * 1440 + Math.abs(toMin(v.heure) - toMin(x.heure)) : null));
  const nodes = [], corbeille = [], lignes = [], compte = {deplace: 0, salle: 0, nouveau: 0, annule: 0};
  for (const [v, x] of paires) {
    const n = x.n, p = {id: n.id};
    const horaire = v.date !== n.date || v.heure !== n.heure || v.fin !== n.fin;
    const salle = cleSalle(v.lieu) !== cleSalle(n.lieu);
    if (horaire) Object.assign(p, {date: v.date, heure: v.heure, fin: v.fin});
    if (salle) { p.lieu = v.lieu; if (str(n.majPar) !== "nathan") p.texte = v.texte; }
    if (v.titre !== n.titre && (typeCours(v.titre) !== typeCours(n.titre) || EXAM_RE.test(v.titre) !== EXAM_RE.test(n.titre))) p.titre = v.titre;
    if (v.uid && v.uid !== str(n.edt)) p.edt = v.uid;
    if (Object.keys(p).length > 1) nodes.push(p);
    const titre = p.titre || n.titre || "Cours";
    if (horaire) {
      compte.deplace++;
      const t2 = v.date === n.date ? `${titre}, ${F_DAY.format(pd(v.date))} : ${fmtHeure(n.heure)} → ${fmtHeure(v.heure)}` : `${titre} : ${quandCourt(n.date, n.heure)} → ${quandCourt(v.date, v.heure)}`;
      lignes.push({k: "deplace", d: v.date + v.heure, t: t2 + (salle ? ", " + salleCourte(v.lieu) : "")});
    } else if (salle) {
      compte.salle++;
      lignes.push({k: "salle", d: v.date + v.heure, t: `${titre}, ${quandCourt(v.date, v.heure)} : ${salleCourte(n.lieu)} → ${salleCourte(v.lieu)}`});
    }
  }
  const pris = new Set(Object.keys(D.nodes));
  for (const v of restV) {
    const base = "edt-" + v.date.replace(/-/g, "") + "-" + v.heure.replace(":", "");
    let id = base, k = 2;
    while (pris.has(id)) id = base + "-" + k++;
    pris.add(id);
    nodes.push(Object.assign({id, parent: v.parent, type: "evenement", titre: v.titre, texte: v.texte, date: v.date, heure: v.heure, fin: v.fin, lieu: v.lieu, edt: v.uid}, rappel));
    compte.nouveau++;
    lignes.push({k: "nouveau", d: v.date + v.heure, t: `${v.titre}, ${quandCourt(v.date, v.heure)}${v.lieu ? " · " + salleCourte(v.lieu) : ""}`});
  }
  for (const x of restN) {
    corbeille.push(x.n.id);
    compte.annule++;
    lignes.push({k: "annule", d: x.date + x.heure, t: `${x.n.titre || "Cours"}, ${quandCourt(x.date, x.heure)}`});
  }
  lignes.sort((a, b) => a.d.localeCompare(b.d));
  return {c: {format: "tableau-changes", version: 2, nodes, corbeille}, lignes: lignes.map(l => ({k: l.k, t: l.t})), reconnus: paires.length, nb: nbCal, fin,
    inconnus: [...inconnus].slice(0, 12), compte, gere: noeuds.length, exemple: exemple ? exemple.brut : null,
    risque: compte.annule > 3 && compte.annule > noeuds.length * 0.25};
}
function resumeEdt(cp) {
  const p = [];
  if (cp.deplace) p.push(plural(cp.deplace, "cours déplacé", "cours déplacés"));
  if (cp.salle) p.push(plural(cp.salle, "changement de salle", "changements de salle"));
  if (cp.nouveau) p.push(plural(cp.nouveau, "nouveau cours", "nouveaux cours"));
  if (cp.annule) p.push(plural(cp.annule, "cours annulé", "cours annulés"));
  return p.join(", ");
}

/* ---------- vérifier, appliquer ---------- */
const lectureEdt = () => EDT.etat === "lecture" && Date.now() - EDT.depuis < 90e3; // sans réponse au bout de 90 s : on pourra relancer
function verifierEdtAuto() {
  if (VR.actif || !D || lectureEdt()) return;
  const r = reglagesEdt();
  if (!r.auto || !lienEdt()) return;
  const t = Date.parse(r.verifie);
  if (t && Date.now() - t < EDT_INTERVALLE) return;
  verifierEdt(false);
}
function verifierEdt(manuel) {
  const lien = lienEdt();
  if (!lien) { if (manuel) feuilleLienEdt(); return; }
  if (!A || typeof A.edtLire !== "function") { if (manuel) toast("Il faut l’appli Android pour lire l’emploi du temps."); return; }
  // Une lecture est déjà en route : la réponse servira aussi à celle-ci.
  if (lectureEdt()) { if (manuel) { EDT.manuel = true; toast("Lecture de l’emploi du temps…"); } return; }
  EDT.etat = "lecture";
  EDT.depuis = Date.now();
  EDT.manuel = !!manuel;
  majReglagesEdt({lien, verifie: maintenantIso()});
  ecrire();
  natif("edtLire", lien);
  if (manuel) { toast("Lecture de l’emploi du temps…"); if (ST.route === "reglages") render(); }
}
const MSG_EDT = {
  adresse: "Ce lien n’est pas valable : recopie le lien iCal en entier.",
  "pas-ical": "Ce lien ne donne pas un emploi du temps (page de connexion ?). Prends celui du bouton iCal.",
  "trop-gros": "Le calendrier est trop gros pour être lu.",
  reseau: "Pas de connexion : l’appli réessaiera à la prochaine ouverture.",
  securite: "Connexion refusée (sécurité). Réessaie plus tard.",
  lecture: "L’emploi du temps n’a pas pu être lu. Réessaie plus tard.",
  vide: "Le calendrier ne contient aucun cours."
};
const messageEdt = e => MSG_EDT[e] || (/^http-(401|403|404|410)$/.test(e) ? "Le lien ne marche plus : reprends le lien iCal dans l’ENT." : MSG_EDT.lecture);
function recevoirEdt(d) {
  const vus = D ? JSON.stringify(reglagesEdt().aVoir || []) : "";
  try { traiterEdt(d); } finally {
    if (D) actuFini("edt", {erreur: reglagesEdt().erreur, change: !!EDT.propose || JSON.stringify(reglagesEdt().aVoir || []) !== vus});
  }
}
function traiterEdt(d) {
  const manuel = EDT.manuel;
  EDT.etat = "";
  EDT.manuel = false;
  if (!D) return;
  let evs = null;
  if (d.ok) { try { evs = lireIcal(str(d.texte)); } catch (e) { evs = null; noterErreur("edt : " + (e && e.message)); } }
  const erreur = !d.ok ? (str(d.erreur) || "lecture") : !evs ? "pas-ical" : "";
  if (erreur) {
    majReglagesEdt({erreur});
    ecrire();
    if (manuel) toast(messageEdt(erreur));
    if (ST.route === "reglages") render();
    return;
  }
  const prop = comparerEdt(evs);
  majReglagesEdt({erreur: prop.nb ? "" : "vide", derniere: maintenantIso(), nb: prop.nb, inconnus: prop.inconnus, exemple: prop.exemple || undefined});
  if (!prop.nb) { ecrire(); if (manuel) toast(MSG_EDT.vide); if (ST.route === "reglages") render(); return; }
  const r = reglagesEdt();
  if (!prop.c.nodes.length && !prop.c.corbeille.length) {
    if (!r.relie) majReglagesEdt({relie: maintenantIso()});
    ecrire();
    if (manuel) toast(r.relie ? "Emploi du temps à jour : rien n’a changé" : "Emploi du temps relié : tout est déjà à jour");
    if (ST.route === "reglages") render();
    return;
  }
  // Seulement des cours reconnus (première fois) : rien de visible, on le note sans rien demander.
  if (!prop.lignes.length) { appliquerEdt(prop, true); if (manuel) toast(r.relie ? "Emploi du temps à jour : rien n’a changé" : "Emploi du temps relié : " + plural(prop.reconnus, "cours reconnu", "cours reconnus")); return; }
  if (!r.relie || prop.risque) {
    EDT.propose = prop;
    majReglagesEdt({verifie: ""}); // pas encore appliqué : on regardera de nouveau à la prochaine ouverture
    ecrire();
    if (manuel) feuilleEdt(prop);
    else if (ST.route === "accueil") { const hb = $("#home-body"); if (hb) hb.innerHTML = corpsAccueil(); }
    else if (ST.route === "reglages") render();
    return;
  }
  appliquerEdt(prop, true);
}
function appliquerEdt(prop, auto) {
  const avant = JSON.stringify(D), now = maintenantIso();
  for (const x of prop.c.nodes) {
    if (!x || !ID_RE.test(str(x.id))) continue;
    const prev = D.nodes[x.id], patch = {};
    for (const k of NODE_KEYS) if (k in x) patch[k] = coerce(k, x[k]);
    if (prev) D.nodes[x.id] = Object.assign({}, prev, patch, {maj: now, majPar: prev.majPar === "nathan" ? "nathan" : "edt"});
    else D.nodes[x.id] = Object.assign(blankNode(now), patch, {majPar: "edt"});
  }
  for (const id of prop.c.corbeille) {
    const prev = D.nodes[id];
    if (prev && !prev.corbeille) D.nodes[id] = Object.assign({}, prev, {corbeille: true, maj: now, majPar: "edt"});
  }
  const r = reglagesEdt();
  const vus = prop.lignes.length ? prop.lignes.slice(0, 40) : r.aVoir;
  majReglagesEdt({relie: r.relie || now, aVoir: vus,
    journal: prop.lignes.length ? [{date: now, lignes: prop.lignes.slice(0, 40)}].concat(Array.isArray(r.journal) ? r.journal : []).slice(0, 8) : r.journal});
  EDT.propose = null;
  if (!prop.lignes.length) { ecrire(); reindexer(); programmerRappels(); return; }
  fermerFeuille();
  sauver({text: (auto ? "Emploi du temps de la fac : " : "Appliqué : ") + resumeEdt(prop.compte), action: {label: "Annuler", fn: () => { D = JSON.parse(avant); sauver("Changements de l’emploi du temps annulés"); }}});
}
function enregistrerLienEdt(texte) {
  const lien = normaliserLienEdt(texte);
  if (!lien) { toast("Ce n’est pas un lien : copie le lien du bouton iCal, puis réessaie."); return false; }
  majReglagesEdt({lien, erreur: "", verifie: ""});
  fermerFeuille();
  sauver("Lien enregistré");
  verifierEdt(true);
  return true;
}
function collerLienEdt() {
  const t = str(natif("coller"));
  if (normaliserLienEdt(t)) { enregistrerLienEdt(t); return; }
  feuilleLienEdt(t);
}
function delierEdt() {
  majReglagesEdt({lien: "", erreur: "", verifie: "", derniere: "", nb: 0, aVoir: [], inconnus: []});
  const n = D.nodes["edt-lien"];
  if (n && !n.corbeille) D.nodes["edt-lien"] = Object.assign({}, n, {corbeille: true, maj: maintenantIso(), majPar: "nathan"});
  EDT.propose = null;
  sauver("Emploi du temps délié : tes cours restent dans le planning");
}
/** État pour l'export envoyé à Claude (sans le lien). */
function etatEdtExport() {
  const r = reglagesEdt();
  if (!lienEdt() && !r.derniere) return null;
  return {relie: !!lienEdt(), auto: r.auto, derniere: r.derniere || undefined, cours: r.nb || 0, erreur: r.erreur || undefined, inconnus: r.inconnus && r.inconnus.length ? r.inconnus : undefined, exemple: r.exemple || undefined};
}

/* ---------- affichage ---------- */
const LAB_EDT = {deplace: "Déplacé", salle: "Salle", nouveau: "Nouveau", annule: "Annulé"};
const listeEdt = l => `<ul class="apercu edt">${l.map(x => `<li><b class="k-${x.k}">${LAB_EDT[x.k] || x.k}</b><span>${esc(x.t)}</span></li>`).join("")}</ul>`;
function feuilleEdt(prop) {
  prop = prop || EDT.propose;
  if (!prop) return;
  EDT.propose = prop;
  const premier = !reglagesEdt().relie;
  ouvrirFeuille(`${tete("Emploi du temps de la fac")}<div class="sheet-body">
    <p class="muted" style="margin:0">${premier ? `Le calendrier de la fac compte ${plural(prop.nb, "cours", "cours")}. ${prop.reconnus ? plural(prop.reconnus, "cours de ton planning reconnu", "cours de ton planning reconnus") + ". " : ""}Voici ce qu’il change :` : prop.risque ? "Beaucoup de cours disparaîtraient d’un coup : vérifie avant d’appliquer." : "Voici ce qui a changé :"}</p>
    ${listeEdt(prop.lignes)}
    <p class="hint">${premier ? "Ensuite, l’appli fera ces changements toute seule à chaque ouverture. " : ""}Tu pourras annuler juste après.</p></div>
    <div class="sheet-actions"><button class="btn primary" type="button" data-act="edt-appliquer">Appliquer</button><button class="btn" type="button" data-act="fermer">Plus tard</button></div>`, "edt");
}
function feuilleLienEdt(colle) {
  ouvrirFeuille(formFeuille("f-edt-lien", "Lien de l’emploi du temps", `
    <ol class="etapes"><li>Dans l’ENT : vignette <b>Plateforme ROSE</b>.</li><li>Vignette <b>PROSE - Abonnement iCal à mon emploi du temps</b>.</li><li>Copie le lien (il est très long, c’est normal).</li></ol>
    <div class="field"><label for="edt-lien">Lien iCal</label><textarea id="edt-lien" rows="3" placeholder="https://…" autocomplete="off" spellcheck="false">${esc(str(colle).slice(0, 4000))}</textarea></div>
    <p class="hint">Le lien reste dans ton téléphone. Tu peux aussi l’envoyer à Claude dans le chat : il te le mettra dans l’appli.</p>`, "Enregistrer"), "edt-lien", "#edt-lien");
}
function carteEdt() {
  const r = reglagesEdt();
  if (EDT.propose && EDT.propose.lignes.length) {
    const p = EDT.propose;
    return `<div class="block"><div class="notice chaud edt-carte"><p class="notice-title">${ICON.agenda}${r.relie ? "Ton emploi du temps a beaucoup changé" : "Ton emploi du temps de la fac est prêt"}</p><p>${esc(cap(resumeEdt(p.compte)))}.</p><div class="btn-row"><button class="btn sm primary" type="button" data-act="edt-voir">Voir les changements</button></div></div></div>`;
  }
  const a = Array.isArray(r.aVoir) ? r.aVoir : [];
  if (!a.length) return "";
  return `<div class="block"><div class="notice edt-carte"><p class="notice-title">${ICON.agenda}Emploi du temps de la fac</p>${listeEdt(a.slice(0, 4))}${a.length > 4 ? `<p class="muted">et ${plural(a.length - 4, "autre changement", "autres changements")}</p>` : ""}<div class="btn-row"><button class="btn sm primary" type="button" data-act="edt-vu">C’est noté</button><button class="btn sm" type="button" data-act="edt-planning">Voir le planning</button></div></div></div>`;
}
function sectionEdt() {
  const r = reglagesEdt(), lien = lienEdt(), lecture = lectureEdt();
  if (!lien) return `<div class="card"><p>Relie l’emploi du temps de la fac : l’appli vérifiera tes cours à chaque ouverture (horaires, salles, cours annulés) et mettra le planning à jour.</p>
    <ol class="etapes"><li>Dans l’ENT : vignette <b>Plateforme ROSE</b>.</li><li>Vignette <b>PROSE - Abonnement iCal à mon emploi du temps</b>.</li><li>Copie le lien.</li></ol>
    <div class="btn-row"><button class="btn sm primary" type="button" data-act="edt-coller">${ICON.coller || ""}<span>Coller le lien</span></button><button class="btn sm" type="button" data-act="edt-saisir">Le taper</button></div>
    <p class="hint">Tu peux aussi l’envoyer à Claude dans le chat : il le mettra dans l’appli pour toi.</p></div>`;
  const etat = lecture ? "Lecture en cours…" : r.erreur ? messageEdt(r.erreur) : r.derniere && fmtStamp(r.derniere) ? `Vérifié ${fmtStamp(r.derniere)} · ${plural(r.nb, "cours", "cours")} dans le calendrier` : "Pas encore vérifié";
  const j = (Array.isArray(r.journal) ? r.journal : []).slice(0, 3);
  return `<div class="card"><p class="${r.erreur ? "err" : "muted"}" style="margin:0">${esc(etat)}</p>
    <label class="switch" for="r-edt-auto"><span>Vérifier à chaque ouverture<small>Au plus toutes les 3 heures</small></span><input type="checkbox" id="r-edt-auto"${r.auto ? " checked" : ""}></label>
    <div class="btn-row"><button class="btn sm primary" type="button" data-act="edt-verifier"${lecture ? " disabled" : ""}>Vérifier maintenant</button><button class="btn sm" type="button" data-act="edt-saisir">Changer le lien</button><button class="btn sm danger" type="button" data-act="edt-delier">Délier</button></div>
    ${j.length ? `<p class="lbl" style="margin:6px 0 0">Derniers changements</p>${j.map(x => `<p class="hint" style="margin:2px 0 0">${esc(fmtShort(x.date))}</p>${listeEdt(x.lignes.slice(0, 6))}`).join("")}` : ""}
    ${r.inconnus && r.inconnus.length ? `<p class="hint">Sans matière reconnue (rangés dans Planning › École) : ${esc(r.inconnus.slice(0, 4).join(" ; "))}.</p>` : ""}</div>`;
}

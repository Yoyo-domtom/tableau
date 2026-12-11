"use strict";
/* Vie privée : un code d'accès (ou l'empreinte) pour ouvrir l'appli, et les envois privés de Claude, chiffrés pour
   la clé du téléphone. Le code et la clé sont gardés par Android (Securite.java, Coffre.java), jamais dans le tableau. */

ICON.empreinte = svg('<path d="M12 11.2v2.6c0 1.9-.5 3.7-1.5 5.2"/><path d="M8.7 10.4a3.3 3.3 0 0 1 6.6.4v2.4c0 2.4-.6 4.6-1.7 6.5"/><path d="M5.8 15.6c.4-1 .6-2 .6-3.1v-1.6a5.6 5.6 0 0 1 9.6-3.9"/><path d="M18 9.6c.2.6.3 1.2.3 1.9v1.7c0 1.4-.2 2.8-.6 4.1"/><path d="M4.2 8.6A8.2 8.2 0 0 1 12 3.3c2.5 0 4.8 1.1 6.3 2.9"/>');
ICON.effacer = svg('<path d="M20 6.5H9.2L4 12l5.2 5.5H20c.6 0 1-.4 1-1v-9c0-.6-.4-1-1-1z"/><path d="M12 9.8l4.4 4.4M16.4 9.8L12 14.2"/>');
ICON.cadenas = svg('<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/><path d="M12 14.5v2.5"/>');

/* ---------- écran de verrouillage ---------- */
const VR = {etat: {}, actif: false, demarre: false, saisie: "", attente: 0, minuteur: null, file: []};
function etatVerrou() { try { return JSON.parse(natif("verrouEtat") || "{}") || {}; } catch (e) { return {}; } }
const verrouPossible = () => !!(A && typeof A.verrouEtat === "function");

/** Voile posé par Android quand l'appli passe en arrière-plan : rien de lisible pendant ce temps. */
window.tableauVoile = mettre => {
  const v = $("#voile");
  if (!v) return;
  v.hidden = !mettre;
};
function montrerVerrou(e) {
  VR.etat = e && typeof e === "object" && "actif" in e ? e : etatVerrou();
  VR.actif = true;
  VR.saisie = "";
  VR.attente = Number(VR.etat.attente) > 0 ? Date.now() + Number(VR.etat.attente) : 0;
  if (VR.demarre) { fermerFeuille(); fermerVisionneuse(); cacherToast(); }
  document.documentElement.classList.add("verrouille");
  const v = $("#verrou");
  v.innerHTML = htmlVerrou();
  v.hidden = false;
  $("#voile").hidden = true;
  majAttente();
  if (VR.etat.bio && !VR.attente) setTimeout(() => { if (VR.actif) natif("verrouBio"); }, 350);
}
function htmlVerrou() {
  const e = VR.etat, n = Math.min(8, Math.max(4, Number(e.longueur) || 4)), prenom = str(e.prenom).trim();
  return `<div class="vr-haut"><span class="vr-logo">${ICON.cadenas}</span><p class="vr-titre">${prenom ? "Bonjour " + esc(prenom) : "Tableau"}</p><p class="vr-sous" id="vr-msg" role="status" aria-live="polite">Tape ton code d’accès</p><div class="vr-points" id="vr-points" aria-hidden="true">${"<i></i>".repeat(n)}</div></div>
    <div class="vr-bas">${clavier("vr", {bio: !!e.bio})}${e.secours ? `<button class="link muted-link vr-oubli" type="button" data-act="vr-secours">Code oublié ?</button>` : ""}</div>`;
}
/** Pavé numérique, en bas de l'écran (sous le pouce). Sur l'écran de verrouillage, le code part tout seul au dernier chiffre. */
function clavier(p, o = {}) {
  const t = k => `<button class="cl-t" type="button" data-act="cl" data-p="${p}" data-v="${k}">${k}</button>`;
  const gauche = o.bio ? `<button class="cl-t cl-x" type="button" data-act="cl-bio" aria-label="Empreinte ou visage">${ICON.empreinte}</button>`
    : o.ok ? `<button class="cl-t cl-x" type="button" data-act="cl-eff" data-p="${p}" aria-label="Effacer">${ICON.effacer}</button>` : "<span></span>";
  const droite = o.ok ? `<button class="cl-t cl-ok" type="button" data-act="cl-ok" data-p="${p}">OK</button>` : `<button class="cl-t cl-x" type="button" data-act="cl-eff" data-p="${p}" aria-label="Effacer">${ICON.effacer}</button>`;
  return `<div class="clavier">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(t).join("")}${gauche}${t(0)}${droite}</div>`;
}
function msgVerrou(m) { const x = $("#vr-msg"); if (x) x.textContent = m; }
function majPoints() { $$("#vr-points i").forEach((x, i) => x.classList.toggle("on", i < VR.saisie.length)); }
function secouer(sel) {
  const p = $(sel);
  if (!p || mouvementReduit() || typeof p.animate !== "function") return;
  try { p.animate([{transform: "translateX(0)"}, {transform: "translateX(-12px)"}, {transform: "translateX(10px)"}, {transform: "translateX(-6px)"}, {transform: "translateX(0)"}], {duration: 320, easing: "ease-out"}); } catch (e) { /* rien */ }
}
const dureeTexte = ms => { const s = Math.ceil(ms / 1000); return s < 60 ? s + " s" : Math.ceil(s / 60) + " min"; };
function majAttente() {
  clearInterval(VR.minuteur);
  const v = $("#verrou");
  const tic = () => {
    const r = VR.attente - Date.now();
    if (r <= 0) { clearInterval(VR.minuteur); VR.attente = 0; if (v) v.classList.remove("attente"); msgVerrou("Tape ton code d’accès"); return; }
    if (v) v.classList.add("attente");
    msgVerrou("Trop d’essais · réessaie dans " + dureeTexte(r));
  };
  if (VR.attente > Date.now()) { tic(); VR.minuteur = setInterval(tic, 1000); }
}
function toucheVerrou(ch) {
  if (VR.attente > Date.now() || VR.saisie.length >= 8) return;
  VR.saisie += ch;
  vibrer();
  majPoints();
  const n = Number(VR.etat.longueur) || 0;
  if (n && VR.saisie.length >= n) setTimeout(essayerCode, 90);
}
function essayerCode() {
  const code = VR.saisie;
  VR.saisie = "";
  const r = str(natif("verrouEssayer", code));
  if (r === "ok") { finVerrou(); return; }
  vibrer("long");
  secouer("#vr-points");
  setTimeout(majPoints, 200);
  if (r.startsWith("attente:")) { VR.attente = Date.now() + (Number(r.slice(8)) || 30000); majAttente(); return; }
  const k = Number(r.slice(5)) || 0;
  msgVerrou(k > 0 && k <= 2 ? "Code incorrect · encore " + plural(k, "essai") + " avant une pause" : "Code incorrect");
}
/** Le bon code (ou l'empreinte) : l'appli s'ouvre ; au démarrage, le tableau est lu seulement maintenant. */
function finVerrou() {
  VR.actif = false;
  VR.saisie = "";
  clearInterval(VR.minuteur);
  document.documentElement.classList.remove("verrouille");
  const v = $("#verrou");
  v.hidden = true;
  v.innerHTML = "";
  $("#voile").hidden = true;
  if (!VR.demarre) demarrer();
  else render();
  const file = VR.file;
  VR.file = [];
  for (const [type, json] of file) window.Native.recevoir(type, json);
}
function recevoirBio(d) {
  if (!VR.actif) return;
  if (d.ok) { finVerrou(); return; }
  const r = str(d.raison);
  if (r && r !== "annule" && r !== "code" && r !== "indisponible") msgVerrou("Empreinte non reconnue : tape ton code");
}
function recevoirSecours(d) {
  if (!d.ok) {
    if (VR.actif) msgVerrou(d.possible === false ? "Ton téléphone n’a pas de verrouillage : pas de secours possible." : "Tape ton code d’accès");
    return;
  }
  if (VR.actif) finVerrou();
  setTimeout(() => feuilleCode("secours"), 450);
}

/* ---------- choisir, changer, retirer le code (Paramètres › Sécurité) ---------- */
const CD = {mode: "", etape: "", ancien: "", nouveau: "", saisie: ""};
const CONSIGNES = {ancien: "Tape ton code actuel", nouveau: "Choisis un code de 4 à 8 chiffres", confirmer: "Tape-le une deuxième fois"};
function feuilleCode(mode) {
  if (!verrouPossible()) { seulementAndroid(); return; }
  Object.assign(CD, {mode, ancien: "", nouveau: "", saisie: "", etape: mode === "changer" || mode === "desactiver" ? "ancien" : "nouveau"});
  const titre = {activer: "Code d’accès", changer: "Changer le code", desactiver: "Retirer le code", secours: "Choisis un nouveau code"}[mode];
  const e = etatVerrou();
  const note = mode === "activer" ? `<p class="hint">${e.secours ? "Si tu l’oublies, le verrouillage de ton téléphone (son code ou ton empreinte) permettra d’en choisir un autre." : "Ton téléphone n’a pas de verrouillage : si tu oublies ce code, il faudra réinstaller l’appli. Fais d’abord une sauvegarde."}</p>` : "";
  ouvrirFeuille(`${tete(titre)}<div class="sheet-body cd-body"><p class="cd-consigne" id="cd-consigne">${CONSIGNES[CD.etape]}</p><div class="cd-points" id="cd-points">${pointsCode()}</div><p class="err" id="sheet-err" hidden></p>${note}${clavier("cd", {ok: true})}</div>`, "code");
}
const pointsCode = () => Array.from({length: Math.max(4, CD.saisie.length)}, (_, i) => `<i class="${i < CD.saisie.length ? "on" : ""}"></i>`).join("");
function majFeuilleCode(err) {
  const c = $("#cd-consigne"), p = $("#cd-points"), e = $("#sheet-err");
  if (c) c.textContent = CONSIGNES[CD.etape];
  if (p) p.innerHTML = pointsCode();
  if (e) { e.textContent = err || ""; e.hidden = !err; }
}
function toucheCode(ch) {
  if (CD.saisie.length >= 8) return;
  CD.saisie += ch;
  vibrer();
  majFeuilleCode();
}
function texteRefus(r) {
  if (r.startsWith("attente:")) return "Trop d’essais : réessaie dans " + dureeTexte(Number(r.slice(8)) || 30000) + ".";
  if (r.startsWith("faux:")) return "Ce n’est pas ton code actuel.";
  if (r === "invalide") return "4 à 8 chiffres.";
  return "Ça n’a pas marché. Réessaie.";
}
const TROP_FACILE = /^(\d)\1+$/;
function validerFeuilleCode() {
  const s = CD.saisie;
  CD.saisie = "";
  if (CD.etape === "ancien") {
    if (CD.mode === "desactiver") {
      const r = str(natif("verrouDesactiver", s));
      if (r === "ok") { fermerFeuille(); render(); toast("Code d’accès retiré"); return; }
      secouer("#cd-points");
      return majFeuilleCode(texteRefus(r));
    }
    const r = str(natif("verrouEssayer", s));
    if (r !== "ok") { secouer("#cd-points"); return majFeuilleCode(texteRefus(r)); }
    CD.ancien = s;
    CD.etape = "nouveau";
    return majFeuilleCode();
  }
  if (CD.etape === "nouveau") {
    if (!/^\d{4,8}$/.test(s)) { secouer("#cd-points"); return majFeuilleCode("Le code doit avoir de 4 à 8 chiffres."); }
    if (TROP_FACILE.test(s) || "01234567890".includes(s) || "09876543210".includes(s)) { secouer("#cd-points"); return majFeuilleCode("Trop facile à deviner : évite 1234 ou 0000."); }
    CD.nouveau = s;
    CD.etape = "confirmer";
    return majFeuilleCode();
  }
  if (s !== CD.nouveau) {
    CD.nouveau = "";
    CD.etape = "nouveau";
    secouer("#cd-points");
    return majFeuilleCode("Les deux codes sont différents. Recommence.");
  }
  const r = CD.mode === "secours" ? str(natif("verrouRedefinir", s)) : str(natif("verrouDefinir", CD.ancien, s));
  if (r !== "ok") { CD.etape = CD.mode === "changer" ? "ancien" : "nouveau"; return majFeuilleCode(texteRefus(r)); }
  natif("verrouReglages", JSON.stringify({prenom: str(D.config.prenom)}));
  const premier = CD.mode === "activer";
  fermerFeuille();
  render();
  toast(premier ? "Code d’accès activé : il sera demandé à l’ouverture" : "Nouveau code enregistré");
}

/* ---------- Paramètres › Sécurité ---------- */
const DELAIS_VERROU = [[0, "Dès que tu quittes l’appli"], [1, "Après 1 min ailleurs"], [5, "Après 5 min"], [15, "Après 15 min"], [60, "Après 1 h"]];
function sectionSecurite() {
  if (!verrouPossible()) return `<div class="card"><p class="muted">Le code d’accès et les envois privés se règlent dans l’appli Android.</p></div>`;
  const e = etatVerrou();
  let h = `<div class="card">`;
  if (!e.actif) {
    h += `<p class="card-title sm">${ICON.cadenas}Code d’accès</p><p class="muted">Un code de 4 à 8 chiffres${e.bioDispo ? " (ou ton empreinte)" : ""} pour ouvrir le Tableau. Le contenu est aussi caché dans les applis récentes.</p><div><button class="btn sm primary" type="button" data-act="code-activer">Choisir un code</button></div>`;
  } else {
    h += `<p class="card-title sm">${ICON.cadenas}Code d’accès activé · ${plural(Number(e.longueur) || 4, "chiffre")}</p>`;
    if (e.bioDispo) h += `<label class="switch" for="r-bio"><span>Empreinte ou visage<small>À la place du code, à l’ouverture</small></span><input type="checkbox" id="r-bio"${e.bio ? " checked" : ""}></label>`;
    h += `<div class="field"><label for="r-delai">Redemander le code</label><select id="r-delai">${DELAIS_VERROU.map(([v, l]) => `<option value="${v}"${v === Number(e.delai) ? " selected" : ""}>${l}</option>`).join("")}</select></div>`;
    h += `<div class="btn-row"><button class="btn sm" type="button" data-act="code-changer">Changer le code</button><button class="btn sm danger" type="button" data-act="code-desactiver">Retirer le code</button></div>`;
    h += `<p class="hint">${e.secours ? "Code oublié : le verrouillage de ton téléphone permet d’en choisir un nouveau." : "Ton téléphone n’a pas de verrouillage : si tu oublies le code, il faudra réinstaller l’appli."}</p>`;
  }
  return h + `</div>` + carteCle();
}

/* ---------- clé du téléphone ---------- */
const ENV = {etat: "", manuel: false, cle: "", recus: [], creation: false};
function etatCle() { try { return JSON.parse(natif("cleEtat") || "{}") || {}; } catch (e) { return {}; } }
const idCle = id => (str(id).toUpperCase().match(/.{1,4}/g) || []).join("-");
function carteCle() {
  const c = etatCle(), r = reglagesEnvois();
  let h = `<div class="card" style="margin-top:12px"><p class="card-title sm">${ICON.envoyer}Envois privés de Claude</p>`;
  if (!c.possible) return h + `<p class="muted">Il faut Android 6 ou plus.</p></div>`;
  if (!c.existe) {
    return h + `<p class="muted">Ton téléphone crée une clé que lui seul peut utiliser. Claude s’en sert pour chiffrer ce qu’il t’envoie : ça passe par le site de l’appli, mais personne d’autre ne peut le lire, même pas GitHub. Plus besoin de copier-coller ses réponses.</p><div><button class="btn sm primary" type="button" data-act="cle-creer"${ENV.creation ? " disabled" : ""}>${ENV.creation ? "Création de la clé…" : "Créer ma clé"}</button></div></div>`;
  }
  const vus = Object.values(r.vus || {}), appliques = vus.filter(v => v === "applique").length;
  h += `<p class="muted">Clé <span class="cle-id">${esc(idCle(c.id))}</span>${c.cree && fmtStamp(c.cree) ? ", créée " + esc(fmtStamp(c.cree)) : ""}.${appliques ? " " + plural(appliques, "envoi appliqué", "envois appliqués") + "." : ""}</p>`;
  h += `<label class="switch" for="r-envois-auto"><span>Regarder s’il y a un envoi<small>À l’ouverture de l’appli</small></span><input type="checkbox" id="r-envois-auto"${r.auto ? " checked" : ""}></label>`;
  h += `<div class="btn-row"><button class="btn sm primary" type="button" data-act="cle-envoyer">${ICON.envoyer}<span>Envoyer ma clé à Claude</span></button><button class="btn sm" type="button" data-act="envois-verifier"${ENV.etat === "verif" ? " disabled" : ""}>${ENV.etat === "verif" ? "Vérification…" : "Vérifier"}</button></div>`;
  h += `<p class="hint">La clé est aussi jointe quand tu envoies ton tableau à Claude. Elle ne sert qu’à chiffrer : la donner ne permet pas de lire tes envois.</p>`;
  h += `<div class="sheet-foot"><button class="btn sm danger" type="button" data-act="cle-changer">Changer de clé</button></div>`;
  return h + `</div>`;
}
function creerCle() {
  if (!A || typeof A.cleCreer !== "function") { seulementAndroid(); return; }
  if (ENV.creation) return;
  ENV.creation = true;
  natif("cleCreer");
  if (ST.route === "reglages") render();
}
function recevoirCle(d) {
  ENV.creation = false;
  const relier = ENV.relier;
  ENV.relier = false;
  if (ST.route === "reglages" || ST.route === "accueil") render();
  if (!d.ok) { toast("La clé n’a pas pu être créée. Réessaie depuis Paramètres › Sécurité."); return; }
  if (relier) { envoyerClaude(); toast("Choisis Claude, puis ta conversation avec lui."); return; }
  toast("Clé créée. Envoie-la à Claude pour qu’il puisse t’écrire en privé.", {label: "Envoyer", fn: envoyerCle});
}
/** « Relier à Claude » : la clé est créée si besoin, puis le tableau part vers Claude avec elle (une seule fois). */
function relierClaude() {
  if (!A || typeof A.cleCreer !== "function") { seulementAndroid(); return; }
  if (etatCle().existe) { envoyerClaude(); toast("Choisis Claude, puis ta conversation avec lui."); return; }
  ENV.relier = true;
  creerCle();
}
/** La clé est partie vers Claude (dans le tableau envoyé ou seule) : la carte « Relier » disparaît. */
function noterCleEnvoyee() {
  const c = A && typeof A.cleEtat === "function" ? etatCle() : {};
  if (c.existe && D.config.cleEnvoyee !== c.id) { D.config.cleEnvoyee = c.id; ecrire(); }
}
function carteRelier() {
  if (!A || typeof A.cleEtat !== "function" || !baseSite()) return "";
  const c = etatCle();
  if (!c.possible || (c.existe && D.config.cleEnvoyee === c.id)) return "";
  const plusTard = Date.parse(str(D.config.relierPlusTard));
  if (plusTard && Date.now() - plusTard < 3 * 86400e3) return "";
  return `<div class="block"><div class="notice chaud"><p class="notice-title">${ICON.envoyer}Relier l’appli à Claude</p><p>Une seule fois. Ensuite, tout ce que vous décidez ensemble, Claude l’ajoute lui-même : ça arrive ici à l’ouverture, chiffré pour ton téléphone, sans copier-coller.</p><div class="btn-row"><button class="btn sm primary" type="button" data-act="relier-claude"${ENV.creation ? " disabled" : ""}>${ENV.creation ? "Création de la clé…" : "Relier à Claude"}</button><button class="btn sm" type="button" data-act="relier-plus-tard">Plus tard</button></div></div></div>`;
}
function envoyerCle() {
  const c = etatCle();
  if (!c.existe) { toast("Crée d’abord ta clé."); return; }
  const t = "Voici ma clé Tableau pour les envois privés (appli Android " + (INFOS.version || "") + ").\nClé " + idCle(c.id) + " :\n" + c.publique
    + "\n\nGarde-la pour chiffrer les changements de mon Tableau (outils/envoyer.py du dépôt) et publie-les : l’appli les récupère toute seule.";
  if (A) natif("partager", t, "[]"); else copierTexte(t, "Copié");
  noterCleEnvoyee();
}

/* ---------- envois privés : liste sur le site, téléchargement, ouverture avec la clé, aperçu, application ---------- */
const reglagesEnvois = () => Object.assign({auto: true, vus: {}, verifie: ""}, D && D.config.envois && typeof D.config.envois === "object" ? D.config.envois : {});
function enregistrerEnvois(c) {
  const ids = Object.keys(c.vus || {});
  if (ids.length > 60) { const garder = ids.sort().slice(-60); c.vus = Object.fromEntries(garder.map(k => [k, c.vus[k]])); }
  D.config.envois = c;
  ecrire();
}
const baseSite = () => { const u = adresseMaj(); return u ? u.slice(0, u.lastIndexOf("/") + 1) : ""; };
const envoisPossibles = () => !!(A && typeof A.envoisLire === "function" && baseSite());
const ID_ENVOI_RE = /^[A-Za-z0-9_-]{6,64}$/;
function noterEnvoi(id, statut) {
  const c = reglagesEnvois();
  c.vus = Object.assign({}, c.vus, {[id]: statut});
  enregistrerEnvois(c);
}
function verifierEnvois(manuel) {
  if (!envoisPossibles()) { if (manuel) seulementAndroid(); return; }
  const c = etatCle();
  if (!c.existe) { if (manuel) toast("Crée d’abord ta clé : Paramètres › Sécurité."); return; }
  if (ENV.etat === "verif") return;
  ENV.etat = "verif";
  ENV.manuel = !!manuel;
  ENV.cle = c.id;
  natif("envoisLire", baseSite() + "envois/index.json");
  if (ST.route === "reglages") render();
}
/** À chaque ouverture ou retour dans l'appli (au plus une fois par minute) : ce que Claude publie arrive tout de suite. */
function verifierEnvoisAuto() {
  if (VR.actif || !D || !envoisPossibles()) return;
  const r = reglagesEnvois();
  if (!r.auto) return;
  const t = Date.parse(r.verifie);
  if (t && Date.now() - t < 60e3) return;
  if (!etatCle().existe) return;
  verifierEnvois(false);
}
function recevoirEnvois(d) {
  const c = reglagesEnvois(), manuel = ENV.manuel;
  ENV.etat = "";
  ENV.manuel = false;
  c.verifie = maintenantIso();
  enregistrerEnvois(c);
  if (ST.route === "reglages") render();
  if (!d.ok) {
    // Tant que Claude n'a rien publié, la liste n'existe pas encore.
    if (manuel) toast(d.erreur === "introuvable" ? "Aucun envoi de Claude pour l’instant." : messageErreurMaj(str(d.erreur)));
    return;
  }
  let liste = [];
  try { const o = JSON.parse(str(d.texte)); liste = Array.isArray(o.envois) ? o.envois : []; } catch (e) { liste = []; }
  const nouveaux = liste.filter(e => e && ID_ENVOI_RE.test(str(e.id)) && str(e.cle) === ENV.cle && !c.vus[e.id]
    && /^envois\/[A-Za-z0-9_-]{6,64}\.json$/.test(str(e.fichier)) && !ENV.recus.some(x => x.id === e.id)).slice(0, 5);
  if (!nouveaux.length) { if (manuel) toast(ENV.recus.length ? "Un envoi de Claude attend sur l’accueil." : "Rien de nouveau de Claude."); return; }
  for (const e of nouveaux.reverse()) natif("envoiOuvrir", baseSite() + e.fichier, e.id);
}
function recevoirEnvoi(d) {
  const id = str(d.id);
  if (!ID_ENVOI_RE.test(id)) return;
  if (!d.ok) {
    const e = str(d.erreur);
    if (e === "autre-cle") noterEnvoi(id, "autre-cle");
    else if (e === "abime" || e === "format") { noterEnvoi(id, "illisible"); toast("Un envoi de Claude est illisible : demande-lui de le refaire."); }
    return;
  }
  let p = null;
  try { p = analyserCode(str(d.texte)); } catch (e) { p = null; }
  if (!p || p.kind !== "changes") { noterEnvoi(id, "illisible"); return; }
  ENV.recus = ENV.recus.filter(x => x.id !== id).concat([{id, p, n: apercuChangements(p.obj).length}]);
  if (ST.route === "accueil") { const hb = $("#home-body"); if (hb) hb.innerHTML = corpsAccueil(); }
  toast("Claude t’a envoyé une mise à jour", {label: "Mettre à jour", fn: () => appliquerEnvoi(id)});
}
function voirEnvoi(id) {
  const e = ENV.recus.find(x => x.id === id);
  if (!e) return;
  feuilleApercu(e.p, {envoi: id});
}
function appliquerEnvoi(id) {
  const e = ENV.recus.find(x => x.id === id);
  if (!e) return;
  ST.apercu = e.p;
  ST.envoi = id;
  appliquerCode();
}
function refuserEnvoi(id) {
  noterEnvoi(id, "refuse");
  ENV.recus = ENV.recus.filter(x => x.id !== id);
  fermerFeuille();
  sauver("Envoi refusé : rien n’a changé");
}
function carteEnvois() {
  if (!ENV.recus.length) return "";
  const l = ENV.recus.slice(-3);
  const e = l[0];
  return `<div class="block"><div class="notice chaud"><p class="notice-title">${ICON.envoyer}${l.length > 1 ? "Claude t’a envoyé " + plural(l.length, "mise à jour", "mises à jour") : "Claude t’a envoyé une mise à jour"}</p><p>${plural(e.n, "changement")}${l.length > 1 ? " dans la plus ancienne" : ""}. Tu pourras annuler juste après.</p><div class="btn-row"><button class="btn sm primary" type="button" data-act="envoi-appliquer" data-id="${esc(e.id)}">Mettre à jour</button><button class="btn sm" type="button" data-act="envoi-voir" data-id="${esc(e.id)}">Voir le détail</button></div></div></div>`;
}

"""Un téléphone simulé : l'appli tourne dans Chrome, servie comme par Android ; window.Android est imité en JavaScript,
le « disque » est localStorage, le « site » est donné par le test (version.json, envois/index.json, envois)."""
import json, os, mimetypes
from playwright.sync_api import sync_playwright
ICI=os.path.dirname(os.path.abspath(__file__))
ASSETS=os.path.join(ICI,"..","..","app","assets")
VUES=os.environ.get("VUES","/tmp/tableau-vues"); os.makedirs(VUES,exist_ok=True)
SITE="https://exemple.test/tableau/"
FAUX=r"""
(() => {
  const jrn = []; window.__jrn = jrn;
  const lire = k => localStorage.getItem("tel." + k), ecr = (k, v) => localStorage.setItem("tel." + k, v);
  const rep = (type, o, ms) => setTimeout(() => window.Native && Native.recevoir(type, JSON.stringify(o)), ms == null ? 30 : ms);
  const site = async (u) => { const r = await fetch(u.replace("https://exemple.test/", "/__site__/") + "?" + Math.random()); if (!r.ok) throw new Error(r.status === 404 ? "introuvable" : r.status === 503 ? "reseau" : "serveur"); return r.text(); };
  const O = __OPTIONS__;
  window.Android = {
    charger() { return lire("tableau") || O.tableau || ""; },
    enregistrer(j) { JSON.parse(j); ecr("tableau", j); window.__nbEcr = (window.__nbEcr || 0) + 1; return true; },
    pret() { window.__pret = Date.now(); },
    infos() { return JSON.stringify(Object.assign({version: "3.0", apk: "3.0", code: 12, maj: true, android: "16", sdk: 36, appareil: "Téléphone d'essai", page: Number(lire("page")) || 12, pageNom: lire("pageNom") || "3.0", pageSite: !!lire("page")}, O.infos || {})); },
    copier(t) { jrn.push(["copier", t]); }, coller() { return ""; },
    majVerifier(u) { jrn.push(["majVerifier"]); site(u).then(t => rep("maj", {ok: true, texte: t}), e => rep("maj", {ok: false, erreur: e.message})); },
    majTelecharger(u, s) { jrn.push(["majTelecharger", u, s]); rep("maj-pret", {ok: true}, 200); },
    majInstaller() { jrn.push(["majInstaller"]); return "ok"; }, majEtat() { return JSON.stringify({autorise: true, telecharge: false}); },
    pageInstaller(u, s, g) { jrn.push(["pageInstaller", u, s, g]); if (O.pageErreur) { rep("page-pret", {ok: false, erreur: O.pageErreur}, 150); return; } rep("maj-progres", {fait: 100000, total: 300000}, 60); site(SITE_V).then(t => { const w = JSON.parse(t).web; ecr("page", w.code); ecr("pageNom", w.nom); setTimeout(() => location.reload(), 150); }); },
    pageRetirer() { jrn.push(["pageRetirer"]); localStorage.removeItem("tel.page"); localStorage.removeItem("tel.pageNom"); location.reload(); },
    avantMaj() { return ""; }, lireAdresse() {},
    cleEtat() { return JSON.stringify({possible: true, existe: O.cle !== false, id: "0123456789abcdef", publique: "MII", cree: "2026-12-11T20:00:00"}); }, cleCreer() {},
    envoisLire(u) { jrn.push(["envoisLire"]); site(u).then(t => rep("envois", {ok: true, texte: t}), e => rep("envois", {ok: false, erreur: e.message})); },
    envoiOuvrir(u, id) { jrn.push(["envoiOuvrir", id]); site(u).then(t => rep("envoi", {ok: true, id, texte: t}, 20), e => rep("envoi", {ok: false, id, erreur: e.message}, 20)); },
    envoiFichier(n, t, c) { return JSON.stringify({id: "f" + Math.random().toString(36).slice(2, 8), fichier: "abc.pdf", nom: n, mime: t || "application/pdf", taille: 1000, pages: 1}); },
    edtLire() { jrn.push(["edtLire"]); rep("edt", O.edt || {ok: false, erreur: "reseau"}); },
    verrouEtat() { return JSON.stringify({actif: false, verrouille: false, bioDispo: true, secours: true}); }, verrouReglages() {},
    planifierRappels(j) { window.__rappels = JSON.parse(j); }, testerRappel() {}, vibrer(t) { jrn.push(["vibrer", t]); }, etatNotifications() { return "oui"; },
    demanderNotifications() {}, reglagesNotifications() {}, espace() { return '{"octets":0,"nombre":0}'; }, dernierPlantage() { return ""; }, effacerPlantage() {}, attendreClaude() {},
    partager(t) { jrn.push(["partager", t]); }, choisir() {}, supprimerFichiers() {}, ouvrirAvec() {}, ouvrirLien() {}, sauvegarder() {}, restaurer() {}
  };
  const SITE_V = "https://exemple.test/tableau/version.json";
})();
"""
class Tel:
    def __init__(self, tableau=None, quand="2026-12-30T19:55:00+01:00", site=None, theme="light", options=None, assets=ASSETS, largeur=412, haut=892, echelle=2.5):
        self.site=site or {}; self.assets=assets; self.erreurs=[]
        self.pw=sync_playwright().start()
        self.nav=self.pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox","--disable-gpu"])
        self.ctx=self.nav.new_context(viewport=dict(width=largeur,height=haut),device_scale_factor=echelle,is_mobile=True,has_touch=True,locale="fr-FR",timezone_id="Europe/Paris",color_scheme=theme)
        self.p=self.ctx.new_page()
        self.p.on("pageerror",lambda e:self.erreurs.append("pageerror: "+str(e)))
        self.p.on("console",lambda m:self.erreurs.append("console: "+m.text) if m.type=="error" and "404" not in m.text and "503" not in m.text else None)
        o=dict(options or {}); o["tableau"]=json.dumps(tableau,ensure_ascii=False) if tableau else ""
        self.p.add_init_script(FAUX.replace("__OPTIONS__",json.dumps(o,ensure_ascii=False)))
        self.p.route("**/*",self._servir)
        if quand: self.p.clock.install(time=quand)
        self.p.goto("https://appassets.androidplatform.net/assets/index.html")
        self.attendre(400)
    def _servir(self,route):
        u=route.request.url.split("?")[0].replace("https://appassets.androidplatform.net","")
        if u.startswith("/__site__/"):
            k=u[len("/__site__/tableau/"):]; v=self.site.get(k)
            if v is None: return route.fulfill(status=404,body="")
            if v=="reseau": return route.fulfill(status=503,body="")
            return route.fulfill(status=200,body=v if isinstance(v,str) else json.dumps(v,ensure_ascii=False),content_type="application/json; charset=utf-8")
        if u.startswith("/assets/"):
            f=os.path.join(self.assets,u[8:])
            if os.path.isfile(f):
                b=open(f,"rb").read()
                if u.endswith("maj.js"): b=b.replace(b'"__MAJ_SOURCE__"',json.dumps(SITE+"version.json").encode())
                return route.fulfill(status=200,body=b,content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")
        return route.fulfill(status=404,body="")
    def attendre(self,ms): self.p.clock.run_for(ms) if False else self.p.wait_for_timeout(ms)
    def js(self,c,*a): return self.p.evaluate(c,*a)
    def capture(self,nom,entier=False):
        self.p.screenshot(path=os.path.join(VUES,nom+".png"),full_page=entier)
    def taper(self,sel): self.p.locator(sel).first.tap(); self.attendre(350)
    def fermer(self): self.nav.close(); self.pw.stop()

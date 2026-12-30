import json,sys
exec(open("essai_garde.py").read().split("# A. page de garde")[0])
exec(open("essai_actualiser.py").read().split('A="2026')[0].split('exec(open("essai_garde.py")')[1].split("\n",1)[1])
def glisser(t,x0,y0,x1,y1,etapes=10,attente=0):
    c=t.ctx.new_cdp_session(t.p); c.send("Input.dispatchTouchEvent",dict(type="touchStart",touchPoints=[dict(x=x0,y=y0)]))
    if attente: t.attendre(attente)
    for k in range(1,etapes+1): c.send("Input.dispatchTouchEvent",dict(type="touchMove",touchPoints=[dict(x=x0+(x1-x0)*k/etapes,y=y0+(y1-y0)*k/etapes)])); t.attendre(16)
    c.send("Input.dispatchTouchEvent",dict(type="touchEnd",touchPoints=[])); t.attendre(450)
# écrans et feuilles : aucun ne casse
t=Tel(tableau(),quand="2027-01-05T10:10:00+01:00")
for r in ("planning","taches","fichiers","claude","reglages","corbeille","aide","n:master","n:asso-exposes","n:ctrl-thermique","n:atelier-mercredi@2027-01-06","n:projet-jeu-video","n:t-mairie","n:admin-inscription","n:cours-enr"):
    t.js("r => go(r)",r); t.attendre(120)
    v("écran "+r,not t.js("() => document.querySelector('#view').textContent.includes('n’a pas pu s’afficher')") and t.js("() => document.querySelector('#view').textContent.length")>40)
for vue in ("jour","semaine","mois","liste"):
    t.js("x => { PL.vue = x; allerOnglet('planning'); render(); }",vue); t.attendre(120); v("planning "+vue,not t.js("() => document.querySelector('#view').textContent.includes('n’a pas pu s’afficher')"))
t.js("() => { while (ST.pile.length) ST.pile.pop(); allerOnglet('accueil'); }"); t.attendre(300)
for a in ("feuilleAjout()","ouvrirEditeur({type:'evenement',parent:'planning-ecole',date:today(),heure:'10:00'})","ouvrirEditeur({type:'tache',parent:'autre'})","ouvrirEditeur({type:'note',parent:'autre'})","ouvrirEditeur({type:'dossier',parent:'root'})","ouvrirEditeur({id:'atelier-mercredi',occDate:'2027-01-06'})","feuilleTache({lie:'ctrl-thermique'})","feuillePreparer('ctrl-thermique')","feuillePlanExamen('ctrl-thermique')","feuilleRevision('cours-enr')","feuilleSemaine('2027-01-04')","feuilleQuand('expose')","feuilleNouveautes()","feuilleCode('activer')","feuilleTrajet('2027-01-05')","feuilleEval('s1-thermique')"):
    t.js("a => { fermerFeuille(); (0, eval)(a); }",a); t.attendre(260); v("feuille "+a[:28],t.js("() => !document.querySelector('#sheet').hidden && document.querySelector('#sheet-in').textContent.length > 20"),a)
t.js("() => fermerFeuille()"); t.attendre(300)
fin(t,"écrans")
# gestes : onglets, barre, planning
t=Tel(tableau(),quand="2027-01-05T10:10:00+01:00")
glisser(t,330,500,60,510); v("glisser : planning",t.js("() => ST.route")=="planning")
glisser(t,330,600,60,605); v("glisser la grille change de semaine",t.js("() => PL.jour")=="2027-01-12",t.js("() => PL.jour"))
glisser(t,330,865,80,867); v("glisser la barre change d'onglet",t.js("() => ST.route")=="taches",t.js("() => ST.route"))
glisser(t,80,500,340,505); v("retour planning",t.js("() => ST.route")=="planning")
t.js("() => { PL.vue = 'semaine'; PL.jour = today(); PL.defiler = false; render(); window.scrollTo(0, 0); }"); t.attendre(200)
b=t.js("() => { const c = document.querySelectorAll('.tg-col')[3].getBoundingClientRect(); return [c.left + c.width / 2, c.top]; }")
hh=t.js("() => Number(document.querySelector('.tg').dataset.hh)"); h0=t.js("() => Number(document.querySelector('.tg').dataset.h0)")
glisser(t,b[0],b[1]+(9-h0)*hh+4,b[0],b[1]+(11-h0)*hh+2,12,520)
v("appui long puis glisser : 9 h – 11 h",t.js("() => ST.feuille === 'editeur' && [document.querySelector('#e-heure').value, document.querySelector('#e-fin').value, document.querySelector('#e-date').value]")==["09:00","11:00","2027-01-07"],t.js("() => ST.feuille && [document.querySelector('#e-heure').value, document.querySelector('#e-fin').value, document.querySelector('#e-date').value]"))
# créer un contrôle : la feuille « en combien de fois » arrive
t.p.fill("#e-titre","Contrôle d’électrochimie"); t.js("() => { document.querySelector('#e-parent').value = 'planning-ecole'; }"); t.taper("#f-edit .primary"); t.attendre(700)
v("contrôle : préparation proposée",t.js("() => ST.feuille")=="preparer" and t.js("() => document.querySelector('.sheet-title').textContent")=="Préparer ce contrôle")
t.capture("controle")
t.taper("#f-preparer .primary"); t.attendre(400)
v("révision ajoutée",t.js("() => Object.values(D.nodes).filter(x => x.titre.startsWith('Réviser · ')).length")>=1)
# créer un cours : proposition de révision
t.js("() => { ouvrirEditeur({type: 'evenement', parent: 'planning-ecole', date: '2027-01-08', heure: '09:00', titre: 'Bioressources (CM)'}); }"); t.attendre(350); t.taper("#f-edit .primary"); t.attendre(700)
v("cours : révision proposée",t.js("() => ST.feuille")=="revision",t.js("() => ST.feuille")); t.js("() => fermerFeuille()"); t.attendre(300)
# recherche, corbeille, export, copie complète
t.js("() => allerOnglet('accueil')"); t.attendre(350); t.p.fill("#q","mairie"); t.attendre(200)
v("recherche",t.js("() => document.querySelector('#home-body').textContent.includes('1 résultat')"),t.js("() => document.querySelector('#home-body').textContent.slice(0, 200)")); t.p.fill("#q",""); t.attendre(150)
v("la page de garde revient",t.js("() => !!document.querySelector('.g-compteurs')"))
t.js("() => corbeilleNoeud('t-photo')"); t.attendre(200); t.taper("#toast-act"); v("corbeille annulée",t.js("() => !D.nodes['t-photo'].corbeille"))
e=t.js("() => { D.nodes.expose.preparer = {fois: 2, duree: 45, pour: ''}; reindexer(); return exportObjet(); }")
v("export : à préparer",{k:w for k,w in [x for x in e["nodes"] if x["id"]=="expose"][0]["preparer"].items() if w}==dict(fois=2,duree=45))
v("export relu",t.js("() => { const p = analyserCode(exportTexte([])); return p.kind; }")=="full")
v("restauration complète",t.js("() => { const o = exportObjet(); restaurerComplet(o); reindexer(); return S.N.get('expose').preparer.duree; }")==45)
fin(t,"gestes")
# main droite : la barre du pouce s'inverse
t=Tel(tableau(main="droite")); 
v("main droite",t.js("() => { const g = s => document.querySelector(s).getBoundingClientRect().left; return g('.dock-actu') < g('.dock-search') && g('.dock-search') < g('.dock-add'); }")); fin(t,"droite")
# petit écran
t=Tel(tableau(),largeur=340,haut=700,echelle=2); t.capture("petit"); v("rien ne déborde",t.js("() => document.documentElement.scrollWidth <= innerWidth"),t.js("() => document.documentElement.scrollWidth")); 
t.js("() => feuillePreparer('expose')"); t.attendre(400); t.capture("petit-prep"); v("feuille sans débordement",t.js("() => document.querySelector('#sheet-in').scrollWidth <= document.querySelector('#sheet-in').clientWidth")); fin(t,"petit écran")
# anciennes données (2.8) sans aucun champ nouveau, et tableau vide
d=tableau(); 
for x in d["nodes"].values():
    for k in ("lie","lieDate","edt"): x.pop(k,None)
for k in ("nouveautesVues",): d["config"][k]="2.8"
t=Tel(d); t.taper('[data-act="nouveautes-revoir"]'); v("détail des nouveautés",t.js("() => document.querySelectorAll('#sheet .nouv li').length")==4); t.taper('#sheet [data-act="fermer"]'); t.attendre(300)
v("nouveautés affichées",t.js("() => document.querySelector('.notice.chaud') && document.querySelector('.notice.chaud').textContent.toLowerCase().includes('page de garde')")); t.capture("premiere"); t.taper('[data-act="nouveautes-ok"]'); v("nouveautés rangées",t.js("() => !document.querySelector('.nouv')")); fin(t,"2.8")
t=Tel(None); v("premier lancement",t.js("() => !!document.querySelector('.g-compteurs')")); t.capture("vide"); fin(t,"vide")
print(ok,"ok",ko,"ko")

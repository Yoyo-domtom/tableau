import json,sys
from telephone import Tel; from donnees import tableau, n
ok=ko=0
def v(nom,cond,detail=""):
    global ok,ko
    if cond: ok+=1
    else: ko+=1; print("KO",nom,detail)
def code(nodes,**k): return json.dumps(dict(format="tableau-changes",version=2,nodes=nodes,**k),ensure_ascii=False)
CLE="0123456789abcdef"
def index(*ids): return dict(format="tableau-envois",version=1,envois=[dict(id=i,date="2026-12-30T18:00:00Z",cle=CLE,fichier=f"envois/{i}.json") for i in reversed(ids)])
def version(vc=12,web=12,nom="3.0",mini=12): return dict(app="fr.nathan.tableau",versionCode=vc,versionName=nom,date="2026-12-30",apk="https://exemple.test/tableau/Tableau.apk",sha256="a"*64,taille=400000,nouveautes=["Un","Deux"],page="https://exemple.test/tableau/",web=dict(code=web,nom=nom,apkMin=mini,fichier=f"https://exemple.test/tableau/page-{web}.zip",sha256="b"*64,signature="A"*344,taille=290000))
def fin(t,nom):
    e=t.erreurs+[x["m"] for x in t.js("() => ERREURS")]
    v(nom+" sans erreur",not e,e); t.fermer()

# A. page de garde
t=Tel(tableau())
g=t.js("() => { const g = contenuGarde(); const f = l => l.map(o => o.n.titre); return {retard: f(g.retard), auj: f(g.auj), soir: f(g.soir), semaine: f(g.semaine), mois: f(g.mois), suivant: g.suivant && [g.suivant.o.n.titre, g.suivant.p], courant: g.courant.length, sans: g.sansDate, plus: g.plusTard, faites: f(g.faites.auj)}; }")
v("retard",g["retard"]==["Récupérer le nouveau lien iCal de l’emploi du temps"],g)
v("suivant soir",g["suivant"]==["Atelier du mercredi","soir"],g["suivant"])
v("semaine sans cours",not any("CM" in x or "TD" in x or "Atelier ·" in x for x in g["semaine"]) and g["courant"]==2,g)
v("mois : contrôle et oral, pas de régulier",g["mois"]==["Contrôle de thermique","Demander une aide au logement","Oral du projet tutoré"],g["mois"])
v("vacances une fois",sum("Vacances" in x for x in g["auj"]+g["semaine"])==1,g)
v("faites",g["faites"]==["Commander le badge"],g["faites"])
v("compteurs",t.js("() => [...document.querySelectorAll('.g-dj-n')].map(x => x.textContent)")==["2","1","5","3"],t.js("() => [...document.querySelectorAll('.g-dj-n')].map(x => x.textContent)"))
# B. cocher depuis l'accueil, puis annuler
t.p.locator('.g-row:has-text("Renvoyer à la mairie") .check').tap(); t.attendre(600)
v("coché",t.js("() => D.nodes['t-mairie'].statut")=="fait")
v("reste barré",t.js("() => !![...document.querySelectorAll('.g-auj .g-row.is-done')].find(x => x.textContent.includes('mairie'))"))
v("avancement",t.js("() => document.querySelector('.g-auj .zone-sub').textContent")=="1 en retard")
t.taper("#toast-act"); v("annulé",t.js("() => D.nodes['t-mairie'].statut")=="a-faire")
# aller à une période
t.taper('[data-act="g-aller"][data-v="mois"]'); t.attendre(700)
v("descend au mois",t.js("() => Math.abs(document.querySelector('#g-mois').getBoundingClientRect().top - 10) < 4 || window.scrollY + innerHeight >= document.documentElement.scrollHeight - 4"))
fin(t,"accueil")

# C. préparer un sujet venu d'un envoi, posé tout seul
sujet=dict(id="sujet",parent="asso-exposes",type="tache",titre="Exposé d’histoire",statut="a-faire",preparer=dict(pour="atelier-mercredi"))
A,B="20261230-190000-aaaaaa","20261230-190500-bbbbbb"
site={"envois/index.json":index(A,B),f"envois/{A}.json":code([sujet]),f"envois/{B}.json":code([dict(id="sujet",texte="Chapitre à voir")]),"version.json":version()}
t=Tel(tableau(),site=site); t.attendre(2600)
v("appliqué dans l'ordre",t.js("() => D.nodes.sujet && D.nodes.sujet.texte")=="Chapitre à voir",t.js("() => D.nodes.sujet"))
v("ordre d'ouverture",[x[1] for x in t.js("() => __jrn") if x[0]=="envoiOuvrir"]==[A,B])
v("question posée",t.js("() => ST.feuille")=="preparer")
v("proposé au départ : 3 fois 30 min",t.js("() => [ST.prep.choix.length, ST.prep.duree]")==[3,30],t.js("() => [ST.prep.choix.length, ST.prep.duree]"))
v("valeurs relues sans dériver",t.js("() => JSON.stringify([cleanPreparer(cleanPreparer(true)), cleanPreparer(cleanPreparer({fois: 9, duree: 15}))])")=='[{"fois":0,"duree":0,"pour":""},{"fois":6,"duree":15,"pour":""}]')
v("journal",[len(x["lignes"]) for x in t.js("() => reglagesEnvois().journal")]==[1,1])
v("vus",t.js("() => reglagesEnvois().vus")=={A:"applique",B:"applique"})
t.p.locator('[data-act="pr-date"]').first.tap(); t.attendre(250)
v("échéance proposée",t.js("() => ST.prep.date")=="2027-01-06")
t.p.locator('input[name="pr-fois"][value="2"]').check(force=True); t.attendre(200)
v("2 fois",t.js("() => ST.prep.choix.length")==2)
t.p.locator('input[name="pr-jour"][value="2027-01-04"]').check(force=True); t.attendre(200)
v("3e jour à la main",t.js("() => ST.prep.choix.map(x => x.date)")==sorted(t.js("() => ST.prep.choix.map(x => x.date)")) and t.js("() => ST.prep.choix.length")==3 and t.js("() => document.querySelector('input[name=\"pr-fois\"]:checked').value")=="3")
t.js("() => { const i = document.querySelector('[data-seance=\"0\"]'); i.value = '20:00'; i.dispatchEvent(new Event('change', {bubbles: true})); }")
t.p.locator('input[name="pr-duree"][value="45"]').check(force=True); t.attendre(200)
v("heure à la main gardée",t.js("() => ST.prep.choix[0].heure")=="20:00",t.js("() => ST.prep.choix"))
v("bouton",t.js("() => document.querySelector('#f-preparer .primary').textContent")=="Ajouter 3 séances")
t.taper("#f-preparer .primary"); t.attendre(500)
s=t.js("() => Object.entries(D.nodes).filter(([i, x]) => x.lie === 'sujet').map(([i, x]) => x).sort((a, b) => a.date < b.date ? -1 : 1)")
v("3 séances",len(s)==3 and all(x["type"]=="tache" and x["titre"]=="Préparer · Exposé d’histoire" and x["lieDate"]=="2027-01-06" and x["heure"] and x["fin"] and x["rappel"]==10 for x in s),s)
v("45 min",s[0]["heure"]=="20:00" and s[0]["fin"]=="20:45",s[0])
v("sujet daté",t.js("() => D.nodes.sujet.date")=="2027-01-06")
v("plus à organiser",t.js("() => sujetsAOrganiser().length")==0)
v("séances sur l'accueil",t.js("() => document.querySelector('#g-semaine').textContent.includes('Séance 1/3')"),t.js("() => document.querySelector('#g-semaine').textContent"))
t.attendre(900)
r=t.js("() => window.__rappels.filter(x => x.titre.startsWith('Préparer'))")
v("rappels des séances",len(r)==3 and "20 h – 20 h 45" in r[0]["texte"].replace("\u00a0"," "),r)
v("rappel 10 min avant",t.js("x => new Date(x).toTimeString().slice(0, 5)",r[0]["at"])=="19:50",r[0])
t.attendre(200); t.capture("apres-prep",True)
t.js("() => go('n:sujet')"); t.attendre(400); t.capture("sujet")
v("page du sujet",t.js("() => document.querySelector('.t-liees h2').textContent")=="Pour le préparer · 0/3",t.js("() => document.querySelector('.t-liees') && document.querySelector('.t-liees').textContent"))
t.js("() => { PL.jour = '2027-01-04'; PL.vue = 'semaine'; allerOnglet('planning'); }"); t.attendre(400); t.capture("planning-sem")
v("séance dans la grille",t.js("() => document.querySelectorAll('.tg .ev.tache').length")>=1)
# annuler l'envoi : le sujet a été modifié depuis (date), il reste
t.js("() => allerOnglet('accueil')"); t.attendre(300)
t.taper('[data-act="envois-annuler"]'); t.attendre(400)
v("modifié depuis : gardé",t.js("() => !!D.nodes.sujet"))
fin(t,"préparer")

# D. envoi appliqué seul puis annulé depuis la carte
site={"envois/index.json":index(A),f"envois/{A}.json":code([dict(id="tx",parent="planning-taches",type="tache",titre="Appeler Camille",date="2026-12-31"),dict(id="t-photo",date="2027-01-03")],corbeille=["t-appel"],semaines={"2027-01-18":"ecole"}),"version.json":version()}
t=Tel(tableau(),site=site); t.attendre(1700)
v("tout appliqué",t.js("() => [!!D.nodes.tx, D.nodes['t-photo'].date, D.nodes['t-appel'].corbeille, D.semaines['2027-01-18']]")==[True,"2027-01-03",True,"ecole"])
v("message",t.js("() => document.querySelector('#toast-msg').textContent")=="Claude a mis à jour ton Tableau : 4 changements",t.js("() => document.querySelector('#toast-msg').textContent"))
t.capture("journal")
t.taper('[data-act="envois-annuler"]'); t.attendre(400)
v("tout remis",t.js("() => [!!D.nodes.tx, D.nodes['t-photo'].date, !!D.nodes['t-appel'].corbeille, D.semaines['2027-01-18'] || '']")==[False,"2027-01-02",False,""],t.js("() => [!!D.nodes.tx, D.nodes['t-photo'].date, !!D.nodes['t-appel'].corbeille, D.semaines['2027-01-18'] || '']"))
v("carte partie",t.js("() => !document.querySelector('[data-act=\"envois-annuler\"]')"))
v("pas reproposé",t.js("() => reglagesEnvois().vus")=={A:"annule"})
fin(t,"envoi direct")

# E. gros envoi, ou réglage coupé : le bouton
for nom,c,o in (("demander",code([dict(id="ty",parent="autre",type="note",titre="Y")],demander=True),{}),("corbeille",code([],corbeille=["admin-inscription","admin-attestation","admin-transport","admin-impots","expose","t-photo"]),{}),("réglage",code([dict(id="ty",parent="autre",type="note",titre="Y")]),dict(envois=dict(direct=False)))):
    site={"envois/index.json":index(A,B),f"envois/{A}.json":c,f"envois/{B}.json":code([dict(id="tz",parent="autre",type="note",titre="Z")]),"version.json":version()}
    t=Tel(tableau(**o),site=site); t.attendre(1700)
    v(nom+" : attend",t.js("() => [!!D.nodes.ty, !!D.nodes.tz, ENV.recus.length]")==[False,False,2],t.js("() => [!!D.nodes.ty, !!D.nodes.tz, ENV.recus.length]"))
    t.taper('[data-act="envoi-appliquer"]'); t.attendre(400)
    v(nom+" : appliqué",t.js("() => reglagesEnvois().vus[%s]"%json.dumps(A))=="applique")
    fin(t,nom)

# F. réseau coupé au milieu : la suite est gardée pour plus tard, dans l'ordre
site={"envois/index.json":index(A,B),f"envois/{A}.json":"reseau",f"envois/{B}.json":code([dict(id="tz",parent="autre",type="note",titre="Z")]),"version.json":version()}
t=Tel(tableau(),site=site); t.attendre(1700)
v("rien appliqué",t.js("() => [!!D.nodes.tz, Object.keys(reglagesEnvois().vus).length]")==[False,0])
t.site[f"envois/{A}.json"]=code([dict(id="ty",parent="autre",type="note",titre="Y")])
t.taper('[data-act="actualiser"]'); t.attendre(1200)
v("repris",t.js("() => [!!D.nodes.ty, !!D.nodes.tz]")==[True,True],t.js("() => ENV"))
fin(t,"réseau")
# envoi qui demande une page plus récente : il attend, et la suite aussi
i=index(A,B); 
for e in i["envois"]:
    if e["id"]==A: e["page"]=99; e["chemin"]=e.pop("fichier")
site={"envois/index.json":i,f"envois/{A}.json":code([dict(id="ty",parent="autre",type="note",titre="Y")]),f"envois/{B}.json":code([dict(id="tz",parent="autre",type="note",titre="Z")]),"version.json":version()}
t=Tel(tableau(),site=site); t.attendre(1700)
v("attend la mise à jour",t.js("() => [!!D.nodes.ty, !!D.nodes.tz]")==[False,False]); i["envois"][1]["page"]=12
t.taper('[data-act="actualiser"]'); t.attendre(1200); v("pris une fois à jour",t.js("() => [!!D.nodes.ty, !!D.nodes.tz]")==[True,True]); fin(t,"page minimum")
print(ok,"ok",ko,"ko")

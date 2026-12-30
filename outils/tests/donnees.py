"""Un tableau proche de celui d'un étudiant en alternance (mêmes sections, mêmes réguliers), avec des textes courts."""
import json
def n(id,parent,type,titre,**k):
    d=dict(parent=parent,type=type,titre=titre,texte="",info="",date="",heure="",fin="",dateFin="",lieu="",statut="",couleur="",ordre=0,corbeille=False,epingle=False,rappel=None,repete=None,evaluations=[],lie="",lieDate="",edt="",cree="2026-12-01T10:00:00.000Z",maj="2026-12-12T18:10:00.000Z",majPar="claude")
    d.update(k); return id,d
sem=lambda *j,**k: dict(freq="semaine",intervalle=1,jours=list(j),jusqua="",sauf=[],semaines=k.get("semaines",""))
L=[
n("master","root","dossier","Études",couleur="marron",ordre=1), n("master-cours","master","dossier","Cours",ordre=1), n("master-oraux","master","dossier","Oraux",ordre=2), n("master-rapport","master","dossier","Rapport",ordre=3),
n("s1-thermique","master-cours","dossier","Thermique",info="2 ECTS · 18 h · ABC716P"), n("s1-enr","master-cours","dossier","Énergies renouvelables",info="3 ECTS · 21 h · ABC709E"),
n("planning","root","dossier","Planning",couleur="bleu",ordre=2), n("planning-ecole","planning","dossier","École",couleur="bleu",ordre=1), n("planning-entreprise","planning","dossier","Entreprise",couleur="noir",ordre=2),
n("planning-sport","planning","dossier","Sport",couleur="vertjaune",ordre=3), n("planning-taches","planning","dossier","À faire",ordre=4,info="Tâches sans matière"),
n("travail-matin","planning-entreprise","evenement","Atelier",date="2026-12-14",heure="08:00",fin="12:00",lieu="Atelier · 1 rue des Lilas, Ville",repete=sem(1,2,3,4,5,semaines="entreprise")),
n("travail-apres-midi","planning-entreprise","evenement","Atelier",date="2026-12-14",heure="13:00",fin="16:45",lieu="Atelier · 1 rue des Lilas, Ville",repete=sem(1,2,3,4,semaines="entreprise")),
n("sport-basket","planning-sport","evenement","Basket",date="2026-11-05",heure="19:00",fin="20:30",repete=sem(4),rappel=60,texte="Créneau proposé.\n- [ ] Trouver un club\n- [ ] Sac prêt : chaussures, gourde"),
n("sport-rando","planning-sport","evenement","Randonnée",date="2026-11-08",heure="09:30",fin="12:30",repete=sem(7),rappel=60),
n("asso","root","dossier","Association",couleur="violet",ordre=3,info="Ateliers et rendez-vous"),
n("asso-rdv","asso","dossier","Rendez-vous",ordre=0), n("asso-exposes","asso","dossier","Exposés",ordre=1),
n("atelier-mercredi","asso","evenement","Atelier du mercredi",date="2026-11-04",heure="19:30",fin="21:15",repete=sem(3),rappel=60),
n("atelier-samedi","asso","evenement","Atelier du samedi",date="2026-11-07",heure="18:30",fin="20:15",repete=sem(6),rappel=60),
n("autre","root","dossier","Autre",couleur="gris",ordre=4), n("administratif","autre","dossier","Administratif"),
n("admin-inscription","administratif","tache","Inscription : vérifier que tout est bouclé",statut="a-faire",texte="- [x] Inscription à la fac\n- [ ] CVEC payée\n- [ ] Carte étudiante récupérée"),
n("admin-attestation","administratif","tache","Récupérer l’attestation de réussite",statut="a-faire"),
n("admin-transport","administratif","tache","Faire rembourser 50 % de l’abonnement transport",statut="a-faire"),
n("admin-logement","administratif","tache","Demander une aide au logement",statut="a-faire",date="2027-01-15",rappel=0),
n("admin-impots","administratif","tache","Déclaration de revenus",statut="a-faire",date="2027-04-15",rappel=0),
n("tache-lien-ical","planning-ecole","tache","Récupérer le nouveau lien iCal de l’emploi du temps",statut="a-faire",date="2026-12-15",rappel=0),
n("expose","autre","tache","Exposé : les énergies marines",statut="a-faire"),
n("moi","root","dossier","Moi",couleur="noir",ordre=5,info="Mon topo, mes projets, mes envies"), n("moi-projets","moi","dossier","Projets perso"),
n("projet-pc","moi-projets","note","PC",texte="# À faire\n- [ ] Réactiver l’EXPO de la RAM\n- [ ] Régler le PBO Curve Optimizer"),
n("projet-jeu-video","moi-projets","note","Jeu vidéo",texte="# Pour démarrer\n- [ ] Écrire le pitch et la liste des chapitres\n- [x] Choisir le moteur\n- [ ] Premier essai jouable"),
n("moi-a-donner","moi","note","Ce que Claude doit encore savoir",epingle=True,texte="- [ ] Lien iCal\n- [ ] Calendrier d’alternance\n- [x] Horaires\n- [ ] Lieu des réunions"),
n("moi-cuisine","moi","note","Cuisine : mon répertoire",texte="- [ ] Poulet curry coco et riz\n- [ ] Chili con carne\n- [ ] Dahl de lentilles corail"),
]
EN_PLUS=[ # pour tester le plein : contrôle, plusieurs jours, tâches datées
n("t-mairie","administratif","tache","Renvoyer à la mairie les documents signés",statut="a-faire",date="2026-12-30"),
n("t-appel","planning-taches","tache","Appeler l’école pour le calendrier",statut="a-faire",date="2026-12-31",heure="10:00"),
n("t-photo","master-rapport","tache","Trier les photos de chantier",statut="a-faire",date="2027-01-02"),
n("t-fait","planning-taches","tache","Commander le badge",statut="fait",date="2026-12-30"),
n("ctrl-thermique","s1-thermique","evenement","Contrôle de thermique",date="2027-01-11",heure="09:00",fin="11:00",lieu="Amphi 6"),
n("oral-green","master-oraux","evenement","Oral du projet tutoré",date="2027-01-19",heure="14:00",fin="15:00"),
n("vacances","moi","evenement","Vacances de Noël",date="2026-12-21",dateFin="2027-01-03"),
n("cours-enr","s1-enr","evenement","Énergies renouvelables (CM)",date="2027-01-04",heure="09:45",fin="11:15",lieu="Salle 5.02 · bât. 5",edt="x1"),
n("cours-enr2","s1-enr","evenement","Énergies renouvelables (TD)",date="2027-01-05",heure="13:15",fin="14:45",lieu="Salle 5.02 · bât. 5",edt="x2"),
]
def tableau(plus=True,**config):
    nodes=dict(L+(EN_PLUS if plus else []))
    c=dict(prenom="Alex",main="gauche",nouveautesVues="3.0",vu={"glisser":True,"grille-glisser":True,"mois-bande":True},cleEnvoyee="0123456789abcdef",rappels=True,
      rappelDefaut=dict(mode="sonnerie",duree=0,fois=1,ecart=10),trajets=dict(actif=True,aller=65,retour=65,rappel=True,ville="Ville",domicile="Bourg",lieux=["atelier"],description="train puis tram"),propositions={},claudePasse="2026-12-12T18:10:00.000Z")
    c.update(config)
    return dict(v=4,nodes=nodes,remarques={},fichiers={},semaines={"2026-12-14":"ecole","2026-12-21":"conges","2026-12-28":"conges","2027-01-04":"ecole","2027-01-11":"entreprise"},config=c)
if __name__=="__main__": print(len(tableau()["nodes"]))

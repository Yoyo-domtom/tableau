# Tableau

Appli Android hors ligne pour ranger ses cours, son planning, ses notes, ses photos et ses PDF.

**Télécharger :** voir la page du site (GitHub Pages de ce dépôt). Une fois installée, l’appli se met à jour depuis ce site : elle lit `version.json`, prend la nouvelle page (signée avec la clé de l’appli), la vérifie et se recharge. Un nouvel APK n’est proposé que si le code Android a changé. Les données restent dans le téléphone ; rien n’est envoyé au site.

## Organisation

- `app/` : sources de l’appli (WebView + pont Java, aucune dépendance). `app/assets/` est la page : tout l’affichage et presque toute la logique.
- `app/stubs/` : signatures d’API Android récentes (empreinte), seulement pour compiler avec android.jar 23 ; jamais dans l’APK.
- `site/modele.html` : page de téléchargement.
- `outils/publier.py` : compile, signe et prépare le site (téléchargement, `version.json`, APK, paquet de la page, `envois/`).
- `outils/tests/` : essais sans téléphone (`bash outils/tests/lancer.sh`).
- `outils/envoyer.py` : prépare un envoi privé (voir plus bas).
- `envois/` : envois privés, chiffrés ; publiés tels quels sur le site.
- `.github/workflows/publier.yml` : publication automatique à chaque modification sur `main`.

## Publier une version

Presque toujours, seule la page change (`app/assets/`) : l’appli la prend sur le site en un bouton, sans installateur.

1. Monter `code` et `nom` dans `app/assets/version.json` ; mettre le même nom dans `VERSION_NOUVEAUTES` (et `NOUVEAUTES`, `NOUVEAUTES_COURT`) dans `app/assets/js/vues.js`. `publier.py` refuse de publier si les numéros ne vont pas ensemble.
2. Seulement si `app/src`, `app/res` ou le manifeste changent : mettre aussi `android:versionCode` au même numéro que `code` (et `versionName`), et `apkMin` à ce numéro si la page en a besoin. L’appli proposera alors l’APK.
3. `bash outils/tests/lancer.sh`, puis pousser sur `main`. Le workflow compile, signe avec la clé (secrets `TABLEAU_CLE` en base64 et `TABLEAU_CLE_MDP`) et met le site à jour.

### Comment la page se met à jour (3.0)

- `publier.py` met `assets/` dans `page-<code>.zip` et le signe avec la clé de l’appli (`SignerPage.java`, SHA256withRSA sur tout le fichier). `version.json` donne l’adresse, l’empreinte, la signature et `apkMin` (champ `web`).
- L’appli (`PageSite.java`, `Paquet.java`) vérifie l’empreinte, la signature avec le certificat de l’APK installé, le numéro (jamais en arrière) et les noms de fichiers, puis range la page dans son stockage privé et se recharge.
- Si la page ne répond pas en 15 s, ou deux ouvertures de suite, celle de l’APK revient et cette version n’est plus proposée toute seule (Paramètres › Mises à jour le dit). Le tableau est copié juste avant chaque changement de page (`tableau.avant-maj.json`).

La clé de signature ne doit jamais être dans le dépôt : sans elle, une nouvelle version ne s’installe pas par-dessus l’ancienne.

## Code d’accès

Paramètres › Sécurité : un code de 4 à 8 chiffres (ou l’empreinte, Android 11+) est demandé pour ouvrir l’appli. Seule une empreinte salée du code (PBKDF2) est gardée, dans les préférences privées de l’appli ; tant que le code n’est pas donné, Android ne remet pas le tableau à la page. Code oublié : le verrouillage du téléphone permet d’en choisir un nouveau.

## Envois privés

Le dépôt et le site sont publics : rien de personnel n’y est jamais écrit en clair. Pour qu’un changement personnel arrive tout seul dans l’appli :

1. Dans l’appli, Paramètres › Sécurité › Créer ma clé. La clé privée est créée par le Keystore d’Android et ne quitte jamais le téléphone ; la clé publique (qui ne sert qu’à chiffrer) est donnée à Claude.
2. `python3 outils/envoyer.py --cle CLE_PUBLIQUE code.json` chiffre un code `tableau-changes` (RSA-OAEP SHA-256 / MGF1 SHA-1 pour une clé AES-256, AES-GCM pour le contenu) et met à jour `envois/index.json`.
3. Pousser sur `main` : le site est republié avec `envois/`. L’appli regarde la liste à l’ouverture et quand on l’actualise, et ouvre les envois avec sa clé, du plus ancien au plus récent.
   - Petit envoi (3.0) : appliqué tout seul. L’accueil dit ce qui a changé ; « Annuler » remet comme avant, sauf ce qui a été modifié depuis (Paramètres › Sécurité garde les derniers).
   - Plus de 60 changements, plus de 5 éléments à la corbeille, ou `"demander": true` dans le code : l’appli attend le bouton « Mettre à jour ».
   - Un envoi qui utilise un champ récent indique la page qu’il lui faut (`page` et `chemin` dans l’index) : une appli plus ancienne le garde pour après sa mise à jour.

4. Fichiers (2.7) : un envoi peut contenir des PDF ou des photos (`nouveauxFichiers`, avec `chemin` vers le fichier : le script le met en base64). L’appli les range là où dit `parent`, comme un fichier choisi à la main. 12 Mo au plus par envoi.

## Emploi du temps de la fac (2.7)

L’appli peut suivre un calendrier iCal (le lien « iCal » du planning de l’université). Le lien se colle dans Paramètres › Emploi du temps de la fac, ou arrive dans un envoi privé (note d’id `edt-lien` dont le texte contient le lien) : il ne vit que dans le téléphone.

- Android lit le calendrier (`Edt.java`, https seulement, 8 Mo au plus) ; la page le compare aux cours du tableau (`js/edt.js`).
- Sont tenus à jour : les événements créés par la synchro (champ `edt`, identifiant du cours dans le calendrier) et ceux d’id `edt-AAAAMMJJ-HHMM`, d’aujourd’hui à la fin du calendrier. Le passé et les événements créés à la main ne bougent jamais.
- Un cours est reconnu par son identifiant, sinon par son code d’UE et son type (CM, TD, TP) à la même heure, le même jour, puis la même semaine. Le code d’UE mène au dossier de la matière : son info ou son titre le cite, ou des cours déjà rangés dedans commencent par lui.
- Changements appliqués : horaires, salle, nouveaux cours, cours annulés (à la corbeille). La première fois, et si plus d’un quart des cours (et plus de 3) disparaîtraient d’un coup, l’appli montre les changements avant. Sinon elle les fait, le dit sur l’accueil, et « Annuler » remet tout.
- Format reconnu (2.7.1) : celui d’ADE/PROSE (titre = code d’UE, nom du cours ou les deux ; description avec le type, la salle, le chemin « Ville / Campus / Bâtiment / Étage », l’enseignant en capitales et les groupes). Si le code d’UE manque, la matière est retrouvée par son nom. L’export envoyé à Claude contient un exemple brut du prochain cours (`edt.exemple`) pour vérifier le format.

## Travail et jours fériés (2.8)

- Un créneau de travail est un événement à heure fixe d’un agenda Planning › Entreprise (ou Travail, Alternance, Stage). Il ne s’affiche pas les jours fériés (France métropolitaine, Pâques calculé) ni quand un cours, un examen ou un oral (Master › Cours ou Oraux, agendas École…) le chevauche ce jour-là : utile pour les semaines mixtes. Le filtre est dans `occurrences()`, donc le planning, l’accueil, les trajets et les rappels le suivent.
- Les jours fériés sont marqués dans le planning (titre du jour, en-tête de la semaine, case du mois).

## Page de garde, périodes et préparation (3.0)

- `js/garde.js` : l’accueil range tout par période : aujourd’hui, ce soir (à partir de 17 h 30), dans la semaine (les 6 jours suivants), dans le mois (jusqu’à 30 jours). Les cours et le travail ordinaires sont résumés en une ligne ; un rendez-vous régulier n’apparaît pas dans « le mois ». L’onglet À faire utilise les mêmes périodes et ajoute plus tard, sans date et les listes à cocher des notes.
- Une tâche peut avoir une `heure` (et une `fin`) : elle a sa place dans le planning, et son rappel se compte depuis cette heure.
- `preparer` sur une tâche ou un événement (`true`, ou `{fois, duree, pour}`) : l’appli demande pour quand (si la date manque ; `pour` = id d’un rendez-vous régulier dont les prochaines dates sont proposées), en combien de fois, combien de temps et quels jours, puis crée une tâche par séance, liée au sujet (`lie`, `lieDate`). La question s’ouvre une fois à l’arrivée du sujet, puis reste dans « À organiser ».

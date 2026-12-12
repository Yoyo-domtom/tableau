# Tableau

Appli Android hors ligne pour ranger ses cours, son planning, ses notes, ses photos et ses PDF.

**Télécharger :** voir la page du site (GitHub Pages de ce dépôt). Une fois installée, l’appli se met à jour toute seule : elle lit `version.json` sur le site, télécharge le nouvel APK, vérifie son empreinte SHA-256 et sa signature, puis ouvre l’installateur d’Android. Les données restent dans le téléphone ; rien n’est envoyé au site.

## Organisation

- `app/` : sources de l’appli (WebView + pont Java, aucune dépendance).
- `app/stubs/` : signatures d’API Android récentes (empreinte), seulement pour compiler avec android.jar 23 ; jamais dans l’APK.
- `site/modele.html` : page de téléchargement.
- `outils/publier.py` : compile, signe et prépare le site (page, `version.json`, APK, `envois/`).
- `outils/envoyer.py` : prépare un envoi privé (voir plus bas).
- `envois/` : envois privés, chiffrés ; publiés tels quels sur le site.
- `.github/workflows/publier.yml` : publication automatique à chaque modification sur `main`.

## Publier une version

1. Monter `android:versionCode` (et `versionName`) dans `app/AndroidManifest.xml`, mettre à jour `VERSION_NOUVEAUTES` / `NOUVEAUTES` dans `app/assets/js/vues.js`.
2. Pousser sur `main`. Le workflow compile, signe avec la clé (secrets `TABLEAU_CLE` en base64 et `TABLEAU_CLE_MDP`) et met le site à jour.

La clé de signature ne doit jamais être dans le dépôt : sans elle, une nouvelle version ne s’installe pas par-dessus l’ancienne.

## Code d’accès

Paramètres › Sécurité : un code de 4 à 8 chiffres (ou l’empreinte, Android 11+) est demandé pour ouvrir l’appli. Seule une empreinte salée du code (PBKDF2) est gardée, dans les préférences privées de l’appli ; tant que le code n’est pas donné, Android ne remet pas le tableau à la page. Code oublié : le verrouillage du téléphone permet d’en choisir un nouveau.

## Envois privés

Le dépôt et le site sont publics : rien de personnel n’y est jamais écrit en clair. Pour qu’un changement personnel arrive tout seul dans l’appli :

1. Dans l’appli, Paramètres › Sécurité › Créer ma clé. La clé privée est créée par le Keystore d’Android et ne quitte jamais le téléphone ; la clé publique (qui ne sert qu’à chiffrer) est donnée à Claude.
2. `python3 outils/envoyer.py --cle CLE_PUBLIQUE code.json` chiffre un code `tableau-changes` (RSA-OAEP SHA-256 / MGF1 SHA-1 pour une clé AES-256, AES-GCM pour le contenu) et met à jour `envois/index.json`.
3. Pousser sur `main` : le site est republié avec `envois/`. L’appli regarde la liste à l’ouverture, ouvre l’envoi avec sa clé, montre les changements, et ils ne s’appliquent que si on le confirme.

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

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


#!/bin/bash
# Essais de l'appli, sans téléphone. Depuis la racine du dépôt : bash outils/tests/lancer.sh
# 1) La page dans Chrome avec un faux window.Android (telephone.py) : captures dans $VUES (défaut /tmp/tableau-vues).
# 2) L'installation d'une page venue du site (PageSite, Paquet) sur la JVM, avec de fausses classes Android, une clé d'essai
#    et le vrai paquet fabriqué par publier.py.
# Il faut : python3 avec playwright, google-chrome, un JDK, et
#   sudo apt-get install -y aapt dalvik-exchange zipalign apksigner android-sdk-platform-23 libandroid-json-java
set -e
RACINE="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$RACINE/outils/tests"
for f in essai_garde essai_actualiser essai_ecrans; do echo "== $f"; python3 $f.py; done
echo "== page venue du site (JVM)"
unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
printf 'mot-de-passe-essai' > "$W/essai.pass"
keytool -genkeypair -keystore "$W/essai.jks" -storepass mot-de-passe-essai -alias tableau -keyalg RSA -keysize 2048 -validity 100 -dname "CN=Essai" 2>/dev/null
python3 "$RACINE/outils/publier.py" --cle "$W/essai.jks" --mdp-fichier "$W/essai.pass" --source https://exemple.test/tableau/version.json --sortie "$W/site" --travail "$W/build"
J=/usr/share/java/com.android.json.jar; A=/usr/lib/android-sdk/platforms/android-23/android.jar; O="$W/build/obj"
mkdir "$W/faux" "$W/test"
javac -nowarn -d "$W/faux" $(find jvm/faux -name '*.java')
javac -nowarn -d "$W/test" -cp "$W/faux:$O:$J" jvm/test/fr/nathan/tableau/EssaiPage.java
SIG="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['web']['signature'])" "$W/site/version.json")"
java -cp "$W/test:$W/faux:$O:$J:$A" fr.nathan.tableau.EssaiPage "$W/essai.jks" mot-de-passe-essai "$W"/site/page-*.zip "$SIG"

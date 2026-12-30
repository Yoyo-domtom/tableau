#!/usr/bin/env python3
"""Compile et signe l'APK du Tableau et le paquet de la page, puis prépare le site (téléchargement, version.json, APK, paquet).

    python3 outils/publier.py --cle chemin/tableau.jks --source https://<pseudo>.github.io/tableau/version.json

Mot de passe de la clé : variable d'environnement TABLEAU_CLE_MDP, ou --mdp-fichier.
Outils Android : ANDROID_HOME (build-tools + platforms, comme sur GitHub Actions) ou ceux du système
(aapt, dalvik-exchange, zipalign, apksigner, /usr/lib/android-sdk). La clé ne doit jamais être dans le dépôt.

Deux numéros (3.0) :
- app/assets/version.json : la page (« code » monte à chaque version, « nom » est celui que Nathan voit, « apkMin » est le
  plus petit versionCode d'APK qui sait l'afficher). L'appli prend cette page sur le site, sans réinstaller d'APK.
- AndroidManifest.xml : l'APK. versionCode ne monte (jusqu'au « code » de la page) que si app/src, app/res ou le manifeste changent.
"""
import argparse, datetime, glob, hashlib, html, json, os, re, shutil, subprocess, sys, zipfile

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RACINE, "app")


def outils():
    """Chemins de aapt, du dexeur, de zipalign, d'apksigner et d'android.jar."""
    home = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if home and os.path.isdir(os.path.join(home, "build-tools")):
        cle = lambda p: [int(x) if x.isdigit() else 0 for x in re.split(r"[.-]", os.path.basename(p))]
        dossiers = sorted(glob.glob(os.path.join(home, "build-tools", "*")), key=cle, reverse=True)
        # La version la plus récente qui a encore tous les outils (aapt a disparu de certaines).
        bt = next((d for d in dossiers if all(os.path.exists(os.path.join(d, x)) for x in ("aapt", "d8", "zipalign", "apksigner"))), dossiers[0] if dossiers else home)
        plats = sorted(glob.glob(os.path.join(home, "platforms", "android-*", "android.jar")), key=lambda p: int(re.sub(r"\D", "", p.split("android-")[-1]) or 0))
        jar = next((p for p in plats if "android-34" in p), plats[-1])
        return {"aapt": os.path.join(bt, "aapt"), "d8": os.path.join(bt, "d8"), "dx": None,
                "zipalign": os.path.join(bt, "zipalign"), "apksigner": os.path.join(bt, "apksigner"), "jar": jar}
    return {"aapt": shutil.which("aapt"), "d8": shutil.which("d8"), "dx": shutil.which("dalvik-exchange"),
            "zipalign": shutil.which("zipalign"), "apksigner": shutil.which("apksigner"),
            "jar": "/usr/lib/android-sdk/platforms/android-23/android.jar"}


def lancer(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    sortie = "\n".join(l for l in (r.stdout + r.stderr).splitlines() if "JAVA_TOOL_OPTIONS" not in l)
    if r.returncode:
        sys.exit("Échec : " + " ".join(cmd[:2]) + "\n" + sortie)
    return sortie


def version():
    m = open(os.path.join(APP, "AndroidManifest.xml"), encoding="utf-8").read()
    code = int(re.search(r'android:versionCode="(\d+)"', m).group(1))
    nom = re.search(r'android:versionName="([^"]+)"', m).group(1)
    return code, nom


def fiche_page():
    """app/assets/version.json, vérifiée avec le manifeste et vues.js : un numéro oublié arrête la publication."""
    f = json.load(open(os.path.join(APP, "assets", "version.json"), encoding="utf-8"))
    code_apk, _ = version()
    v = open(os.path.join(APP, "assets", "js", "vues.js"), encoding="utf-8").read()
    vu = re.search(r'const VERSION_NOUVEAUTES = "([^"]+)"', v).group(1)
    if f.get("app") != "fr.nathan.tableau" or not isinstance(f.get("code"), int) or not isinstance(f.get("apkMin"), int):
        sys.exit("app/assets/version.json : champs app, code, nom, apkMin attendus")
    if not f["apkMin"] <= code_apk <= f["code"]:
        sys.exit(f"Numéros incohérents : il faut apkMin ({f['apkMin']}) <= versionCode ({code_apk}) <= code de la page ({f['code']})")
    if vu != f["nom"]:
        sys.exit(f"VERSION_NOUVEAUTES ({vu}) et le nom de la page ({f['nom']}) doivent être les mêmes")
    return f


def paquet_page(assets, cle, mdp_fichier, travail):
    """Le contenu d'assets/ dans un .zip (toujours les mêmes octets pour les mêmes fichiers), et sa signature en base64."""
    chemin = os.path.join(travail, "page.zip")
    noms = sorted(os.path.relpath(os.path.join(r, f), assets).replace(os.sep, "/") for r, _, fs in os.walk(assets) for f in fs)
    with zipfile.ZipFile(chemin, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n in noms:
            i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0))
            i.compress_type, i.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
            z.writestr(i, open(os.path.join(assets, n), "rb").read())
    env = {k: v for k, v in os.environ.items() if k not in ("JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS")}
    cmd = ["java", os.path.join(RACINE, "outils", "SignerPage.java"), cle, "tableau", chemin] + ([mdp_fichier] if mdp_fichier else [])
    r = subprocess.run(cmd, capture_output=True, text=True, env=env)
    if r.returncode or not re.fullmatch(r"[A-Za-z0-9+/=]{60,}", r.stdout.strip()):
        sys.exit("Signature de la page impossible\n" + r.stderr)
    return chemin, r.stdout.strip()


def nouveautes():
    """Les nouveautés affichées dans l'appli (vues.js) servent aussi pour le site."""
    v = open(os.path.join(APP, "assets", "js", "vues.js"), encoding="utf-8").read()
    m = re.search(r"const NOUVEAUTES = \[(.*?)\n\];", v, re.S)
    return json.loads("[" + m.group(1).strip().rstrip(",") + "]") if m else []


def compiler(source, cle, mdp_fichier, travail):
    t = outils()
    manquants = [k for k in ("aapt", "zipalign", "apksigner") if not t[k] or not os.path.exists(t[k])]
    if manquants or not os.path.exists(t["jar"]):
        sys.exit("Outils Android introuvables : " + ", ".join(manquants or ["android.jar"]))
    shutil.rmtree(travail, ignore_errors=True)
    src = os.path.join(travail, "app")
    shutil.copytree(APP, src)
    # L'adresse du site est mise dans l'appli seulement à la compilation.
    maj = os.path.join(src, "assets", "js", "maj.js")
    js = open(maj, encoding="utf-8").read()
    assert "__MAJ_SOURCE__" in js
    open(maj, "w", encoding="utf-8").write(js.replace('"__MAJ_SOURCE__"', json.dumps(source)))
    # Chaque version de la page a ses propres adresses de scripts : le navigateur ne peut pas ressortir une ancienne copie.
    accueil = os.path.join(src, "assets", "index.html")
    page = open(accueil, encoding="utf-8").read()
    code_page = fiche_page()["code"]
    page, n = re.subn(r'(src|href)="((?:js/)?[A-Za-z0-9_-]+\.(?:js|css))"', rf'\1="\2?v={code_page}"', page)
    assert n > 10, "index.html : scripts introuvables"
    open(accueil, "w", encoding="utf-8").write(page)
    gen, obj, dex = (os.path.join(travail, d) for d in ("gen", "obj", "dex"))
    for d in (gen, obj, dex):
        os.makedirs(d)
    man, res, assets = (os.path.join(src, x) for x in ("AndroidManifest.xml", "res", "assets"))
    lancer([t["aapt"], "package", "-f", "-m", "-J", gen, "-M", man, "-S", res, "-I", t["jar"]])
    # app/stubs : signatures d'API plus récentes qu'android.jar 23 (empreinte, Android 11). Seulement pour compiler, jamais dans l'APK.
    cp, stubs = t["jar"], os.path.join(src, "stubs")
    if os.path.isdir(stubs):
        sobj, sjar = os.path.join(travail, "stubs-obj"), os.path.join(travail, "stubs.jar")
        os.makedirs(sobj)
        sjavas = [os.path.join(r, f) for r, _, fs in os.walk(stubs) for f in fs if f.endswith(".java")]
        lancer(["javac", "-source", "8", "-target", "8", "-Xlint:-options", "-encoding", "UTF-8", "-bootclasspath", t["jar"], "-classpath", t["jar"], "-d", sobj] + sjavas)
        lancer(["jar", "cf", sjar, "-C", sobj, "."])
        cp = t["jar"] + os.pathsep + sjar
    javas = [os.path.join(r, f) for base in (os.path.join(src, "src"), gen) for r, _, fs in os.walk(base) for f in fs if f.endswith(".java")]
    lancer(["javac", "-source", "8", "-target", "8", "-Xlint:-options", "-encoding", "UTF-8", "-bootclasspath", t["jar"], "-classpath", cp, "-d", obj] + javas)
    classes = [os.path.join(r, f) for r, _, fs in os.walk(obj) for f in fs if f.endswith(".class")]
    if t["d8"] and os.path.exists(t["d8"]):
        extra = ["--classpath", cp.split(os.pathsep)[1]] if os.pathsep in cp else []
        lancer([t["d8"], "--release", "--min-api", "21", "--lib", t["jar"]] + extra + ["--output", dex] + classes)
    else:
        lancer([t["dx"], "--dex", "--output=" + os.path.join(dex, "classes.dex"), obj])
    brut, aligne, signe = (os.path.join(travail, x) for x in ("brut.apk", "aligne.apk", "signe.apk"))
    lancer([t["aapt"], "package", "-f", "-M", man, "-S", res, "-A", assets, "-I", t["jar"], "-F", brut])
    lancer([t["aapt"], "add", brut, "classes.dex"], cwd=dex)
    lancer([t["zipalign"], "-f", "-p", "4", brut, aligne])
    mdp = "file:" + mdp_fichier if mdp_fichier else "env:TABLEAU_CLE_MDP"
    lancer([t["apksigner"], "sign", "--ks", cle, "--ks-key-alias", "tableau", "--ks-pass", mdp, "--out", signe, aligne])
    lancer([t["apksigner"], "verify", signe])
    return signe, paquet_page(assets, cle, mdp_fichier, travail)


def site(apk, page_signee, sortie, source):
    code, _ = version()
    fiche = fiche_page()
    nom = fiche["nom"]
    base = source.rsplit("/", 1)[0] + "/"
    donnees = open(apk, "rb").read()
    sha, taille = hashlib.sha256(donnees).hexdigest(), len(donnees)
    nom_apk = f"Tableau-{nom}.apk"
    jour = datetime.date.today().isoformat()
    nouv = nouveautes()
    shutil.rmtree(sortie, ignore_errors=True)
    os.makedirs(sortie)
    shutil.copy(apk, os.path.join(sortie, nom_apk))
    info = {"app": "fr.nathan.tableau", "versionCode": code, "versionName": nom, "date": jour, "apk": base + nom_apk,
            "sha256": sha, "taille": taille, "nouveautes": nouv, "page": base}
    zip_page, signature = page_signee
    octets = open(zip_page, "rb").read()
    nom_zip = f"page-{fiche['code']}.zip"
    shutil.copy(zip_page, os.path.join(sortie, nom_zip))
    info["web"] = {"code": fiche["code"], "nom": nom, "apkMin": fiche["apkMin"], "fichier": base + nom_zip,
                   "sha256": hashlib.sha256(octets).hexdigest(), "signature": signature, "taille": len(octets)}
    json.dump(info, open(os.path.join(sortie, "version.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    modele = open(os.path.join(RACINE, "site", "modele.html"), encoding="utf-8").read()
    mois = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
    d = datetime.date.fromisoformat(jour)
    valeurs = {"VERSION": nom, "DATE": f"{d.day} {mois[d.month - 1]} {d.year}", "TAILLE": f"{taille / 1024:.0f} Ko" if taille < 1024 * 1024 else f"{taille / 1048576:.1f} Mo".replace(".", ","),
               "APK": nom_apk, "SHA256": sha}
    page = modele
    for k, v in valeurs.items():
        page = page.replace("{{" + k + "}}", html.escape(v))
    page = page.replace("{{NOUVEAUTES}}", "\n".join(f"<li>{html.escape(x)}</li>" for x in nouv))
    assert "{{" not in page, "modèle : une valeur manque"
    open(os.path.join(sortie, "index.html"), "w", encoding="utf-8").write(page)
    shutil.copy(os.path.join(APP, "res", "mipmap-xxxhdpi", "ic_launcher.png"), os.path.join(sortie, "icone.png"))
    for f in ("archivo-latin-wdth-normal.woff2", "source-sans-3-latin-wght-normal.woff2"):
        shutil.copy(os.path.join(APP, "assets", "fonts", f), os.path.join(sortie, f))
    open(os.path.join(sortie, ".nojekyll"), "w").close()
    # Le site n'a rien à faire dans les moteurs de recherche.
    open(os.path.join(sortie, "robots.txt"), "w").write("User-agent: *\nDisallow: /\n")
    # Envois privés de Claude : chiffrés pour la clé du téléphone (outils/envoyer.py), illisibles pour tout le monde d'autre.
    envois = os.path.join(RACINE, "envois")
    if os.path.isdir(envois):
        shutil.copytree(envois, os.path.join(sortie, "envois"))
    return info


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--cle", required=True, help="fichier .jks (alias « tableau »)")
    p.add_argument("--mdp-fichier", help="fichier contenant le mot de passe (sinon TABLEAU_CLE_MDP)")
    p.add_argument("--source", required=True, help="adresse publique de version.json")
    p.add_argument("--sortie", default=os.path.join(RACINE, "_site"))
    p.add_argument("--travail", default=os.path.join(RACINE, "build"))
    a = p.parse_args()
    if not re.match(r"^https://[^\s\"'<>]+/version\.json$", a.source):
        sys.exit("--source doit être une adresse https qui finit par /version.json")
    if not a.mdp_fichier and not os.environ.get("TABLEAU_CLE_MDP"):
        sys.exit("Mot de passe de la clé manquant (TABLEAU_CLE_MDP ou --mdp-fichier)")
    fiche_page()
    apk, page_signee = compiler(a.source, a.cle, a.mdp_fichier, a.travail)
    info = site(apk, page_signee, a.sortie, a.source)
    print(f"Tableau {info['versionName']} (code {info['versionCode']}) · {info['taille']} octets · sha256 {info['sha256']}")
    print(f"Page {info['web']['nom']} (code {info['web']['code']}, APK {info['web']['apkMin']} au moins) · {info['web']['taille']} octets")
    print("Site prêt dans", a.sortie)


if __name__ == "__main__":
    main()

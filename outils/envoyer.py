#!/usr/bin/env python3
"""Envoi privé : chiffre un code du Tableau (tableau-changes) pour la clé du téléphone et le range dans envois/.

    python3 outils/envoyer.py --cle CLE_PUBLIQUE code.json

Fichiers (2.7) : dans le code, "nouveauxFichiers": [{"chemin": "/chemin/vers/programme.pdf", "parent": "id-du-dossier", "nom": "Programme.pdf"}]
(nom facultatif). Le script lit chaque fichier, le met en base64 dans « contenu » et retire « chemin » : l'appli range le fichier
là où dit « parent ». 12 Mo de fichiers au plus par envoi.

CLE_PUBLIQUE : la clé que l'appli donne dans Paramètres › Sécurité (ou dans l'export envoyé à Claude, champ « cle »),
en base64 (X.509), ou un fichier qui la contient. Seul le téléphone qui a la clé privée (Keystore d'Android) peut lire
l'envoi : RSA-OAEP (SHA-256, MGF1 SHA-1) pour une clé AES-256 tirée au hasard, AES-GCM pour le code, l'identifiant
de l'envoi en données associées. Rien de lisible n'est écrit dans le dépôt : ni le code, ni un résumé.

Ensuite : pousser sur main. La publication copie envois/ sur le site ; l'appli y regarde à l'ouverture ou quand on
l'actualise. Depuis la 3.0, un petit envoi s'applique tout seul (l'accueil dit ce qui a changé, « Annuler » remet comme avant) ;
un gros envoi (plus de 60 changements, plus de 5 éléments à la corbeille) ou un envoi avec "demander": true attend le bouton
« Mettre à jour ».

Champs récents : un envoi qui utilise « preparer » ou une tâche avec une heure a besoin de la page 3.0 (code 12). Le script le
note dans l'index : une appli plus ancienne attend d'être à jour avant de le prendre. --page N force un autre minimum.
"""
import argparse, base64, datetime, hashlib, json, mimetypes, os, secrets, sys, time

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIER = os.path.join(RACINE, "envois")
GARDER = 40
PAGE_30 = 12  # app/assets/version.json : première page qui connaît « preparer » et l'heure des tâches
MAX_FICHIERS = 12 * 1024 * 1024


def joindre_fichiers(code):
    """Remplace « chemin » par « contenu » (base64) dans nouveauxFichiers ; renvoie le nombre de fichiers."""
    liste = code.get("nouveauxFichiers") or []
    if not isinstance(liste, list):
        sys.exit("nouveauxFichiers doit être une liste.")
    total = 0
    for f in liste:
        if not isinstance(f, dict):
            sys.exit("Chaque entrée de nouveauxFichiers doit être un objet.")
        chemin = f.pop("chemin", None)
        if chemin:
            data = open(chemin, "rb").read()
            total += len(data)
            f["contenu"] = base64.b64encode(data).decode("ascii")
            f.setdefault("nom", os.path.basename(chemin))
            f.setdefault("type", mimetypes.guess_type(chemin)[0] or "application/octet-stream")
        elif not f.get("contenu"):
            sys.exit("Fichier sans « chemin » ni « contenu ».")
        else:
            total += len(f["contenu"]) * 3 // 4
    if total > MAX_FICHIERS:
        sys.exit(f"Trop de fichiers pour un envoi ({total // 1024} Ko, 12 Mo au plus) : fais plusieurs envois.")
    return len(liste)


def lire_cle(valeur):
    """Clé publique RSA (X.509 SubjectPublicKeyInfo, base64) et son identifiant (16 premiers caractères hexa du SHA-256)."""
    texte = open(valeur, encoding="utf-8").read() if os.path.isfile(valeur) else valeur
    der = base64.b64decode("".join(texte.split()))
    cle = serialization.load_der_public_key(der)
    if not isinstance(cle, rsa.RSAPublicKey) or cle.key_size < 2048:
        sys.exit("Ce n'est pas une clé du Tableau (RSA de 2048 bits au moins).")
    return cle, hashlib.sha256(der).hexdigest()[:16]


def chiffrer(cle, cle_id, envoi_id, clair):
    k = AESGCM.generate_key(bit_length=256)
    iv = secrets.token_bytes(12)
    donnees = AESGCM(k).encrypt(iv, clair, envoi_id.encode("utf-8"))
    kc = cle.encrypt(k, padding.OAEP(mgf=padding.MGF1(hashes.SHA1()), algorithm=hashes.SHA256(), label=None))
    b64 = lambda b: base64.b64encode(b).decode("ascii")
    return {"format": "tableau-envoi", "version": 1, "cle": cle_id, "id": envoi_id,
            "date": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "k": b64(kc), "iv": b64(iv), "donnees": b64(donnees)}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--cle", required=True, help="clé publique du téléphone (base64) ou fichier qui la contient")
    p.add_argument("--page", type=int, default=0, help="code de page minimum (app/assets/version.json) ; calculé tout seul sinon")
    p.add_argument("code", help="fichier JSON du code (format tableau-changes)")
    a = p.parse_args()
    brut = open(a.code, encoding="utf-8").read()
    try:
        code = json.loads(brut)
    except ValueError as e:
        sys.exit(f"Le code n'est pas du JSON valide : {e}")
    if not isinstance(code, dict) or code.get("format") != "tableau-changes":
        sys.exit("Le code doit commencer par {\"format\":\"tableau-changes\", …}")
    nb_fichiers = joindre_fichiers(code)
    recents = any(isinstance(n, dict) and (n.get("preparer") or (n.get("type") == "tache" and n.get("heure"))) for n in code.get("nodes") or [])
    page = max(a.page, PAGE_30 if recents else 0)
    cle, cle_id = lire_cle(a.cle)
    # L'identifiant donne l'ordre des envois : deux dans la même seconde seraient mélangés.
    deja = {f[:15] for f in os.listdir(DOSSIER)} if os.path.isdir(DOSSIER) else set()
    while datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d-%H%M%S") in deja:
        time.sleep(0.2)
    maintenant = datetime.datetime.now(datetime.timezone.utc)
    envoi_id = maintenant.strftime("%Y%m%d-%H%M%S") + "-" + secrets.token_hex(3)
    env = chiffrer(cle, cle_id, envoi_id, json.dumps(code, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    os.makedirs(DOSSIER, exist_ok=True)
    nom = envoi_id + ".json"
    with open(os.path.join(DOSSIER, nom), "w", encoding="utf-8") as f:
        json.dump(env, f, separators=(",", ":"))
    chemin_index = os.path.join(DOSSIER, "index.json")
    try:
        index = json.load(open(chemin_index, encoding="utf-8"))
    except (OSError, ValueError):
        index = {"envois": []}
    liste = [e for e in index.get("envois", []) if isinstance(e, dict) and e.get("id") != envoi_id]
    entree = {"id": envoi_id, "date": env["date"], "cle": cle_id}
    entree.update({"page": page, "chemin": "envois/" + nom} if page else {"fichier": "envois/" + nom})
    liste.insert(0, entree)
    for vieux in liste[GARDER:]:
        try:
            os.remove(os.path.join(RACINE, vieux.get("chemin") or vieux["fichier"]))
        except (OSError, KeyError):
            pass
    index = {"format": "tableau-envois", "version": 1, "envois": liste[:GARDER]}
    with open(chemin_index, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
    print(f"Envoi {envoi_id} pour la clé {cle_id} : envois/{nom} ({len(code.get('nodes', []))} éléments{f", {nb_fichiers} fichier(s)" if nb_fichiers else ""}{f", page {page} au moins" if page else ""}). Pousser sur main pour le publier.")


if __name__ == "__main__":
    main()

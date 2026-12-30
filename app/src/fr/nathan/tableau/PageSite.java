package fr.nathan.tableau;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.ArrayList;
import java.util.List;

/**
 * 3.0 : la page de l'appli (tout ce qui est dans assets/) peut être mise à jour depuis le site, sans repasser par
 * l'installateur d'Android. Le paquet est signé avec la clé de l'appli, comme un APK : sans cette signature, il est refusé.
 * Il est rangé dans le stockage privé ; la page livrée avec l'APK reste là, et revient toute seule si la nouvelle ne
 * démarre pas. Un nouvel APK n'est nécessaire que quand le code Java change (« apkMin » dans version.json).
 */
final class PageSite {
    static final String APPLI = "fr.nathan.tableau";
    static final int MAX = 16 * 1024 * 1024;
    private static final String CODE = "page.code", ESSAIS = "page.essais", REFUS = "page.refus";

    private PageSite() { }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("page", Context.MODE_PRIVATE); }

    /** Hors des sauvegardes automatiques d'Android : la page se retrouve toujours sur le site. */
    private static File racine(Context c) { return new File(c.getNoBackupFilesDir(), "page"); }

    private static File dossier(Context c, int code) { return new File(racine(c), "v" + code); }

    /** version.json d'une page : {"app", "code", "nom", "apkMin"}. */
    private static JSONObject fiche(String json) {
        try {
            JSONObject o = new JSONObject(json);
            return APPLI.equals(o.optString("app")) && o.optInt("code", 0) > 0 ? o : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** La page livrée avec l'APK. */
    static JSONObject embarquee(Context c) {
        InputStream in = null;
        try {
            in = c.getAssets().open("version.json");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return fiche(out.toString("UTF-8"));
        } catch (Exception e) {
            return null;
        } finally {
            if (in != null) {
                try { in.close(); } catch (Exception ignored) { }
            }
        }
    }

    private static JSONObject fiche(File d) {
        String s = d == null ? null : Stockage.lire(new File(d, "version.json"));
        JSONObject o = s == null ? null : fiche(s);
        return o != null && new File(d, "index.html").isFile() ? o : null;
    }

    static int codeApk(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * À l'ouverture : le dossier de la page venue du site, ou null pour celle de l'APK. Une page qui n'a pas démarré
     * deux fois de suite est retirée. Compte un essai ; demarree() le remet à zéro.
     */
    static synchronized File ouvrir(Context c) {
        SharedPreferences p = prefs(c);
        int code = p.getInt(CODE, 0);
        if (code == 0) return null;
        JSONObject apk = embarquee(c);
        File d = dossier(c, code);
        JSONObject f = fiche(d);
        // Un APK plus récent contient déjà cette page (ou une plus récente).
        if (f == null || f.optInt("code") != code || (apk != null && apk.optInt("code") >= code) || f.optInt("apkMin", 1) > codeApk(c)) {
            oublier(c, 0);
            return null;
        }
        int essais = p.getInt(ESSAIS, 0);
        if (essais >= 2) {
            oublier(c, code);
            return null;
        }
        p.edit().putInt(ESSAIS, essais + 1).commit();
        return d;
    }

    /** La page a répondu : elle marche. */
    static void demarree(Context c) {
        SharedPreferences p = prefs(c);
        if (p.getInt(ESSAIS, 0) != 0) p.edit().putInt(ESSAIS, 0).apply();
    }

    /** Appli quittée avant la fin du démarrage : ça ne compte pas comme un échec. */
    static void essaiInterrompu(Context c) {
        SharedPreferences p = prefs(c);
        int e = p.getInt(ESSAIS, 0);
        if (e > 0) p.edit().putInt(ESSAIS, e - 1).commit();
    }

    /** Retour à la page de l'APK ; refus : code à ne plus proposer (0 : aucun). */
    static synchronized void oublier(Context c, int refus) {
        SharedPreferences.Editor e = prefs(c).edit().remove(CODE).remove(ESSAIS);
        if (refus > 0) e.putInt(REFUS, refus);
        e.commit();
        Paquet.effacer(racine(c));
    }

    /** Ce que la page doit savoir : numéro et nom de la page affichée, venue du site ou de l'APK, version refusée. */
    static void decrire(Context c, File active, JSONObject o) {
        try {
            JSONObject f = active == null ? embarquee(c) : fiche(active);
            if (f == null) f = embarquee(c);
            if (f != null) {
                o.put("page", f.optInt("code"));
                o.put("pageNom", f.optString("nom"));
            }
            o.put("pageSite", active != null);
            int r = prefs(c).getInt(REFUS, 0);
            if (r > 0) o.put("pageRefusee", r);
        } catch (Exception ignored) { }
    }

    /** Clés publiques des certificats de l'appli installée. */
    @SuppressWarnings("deprecation")
    static List<PublicKey> cles(Context c) throws Exception {
        PackageInfo i = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES);
        List<PublicKey> l = new ArrayList<PublicKey>();
        if (i.signatures == null) return l;
        CertificateFactory f = CertificateFactory.getInstance("X.509");
        for (android.content.pm.Signature s : i.signatures) {
            l.add(f.generateCertificate(new ByteArrayInputStream(s.toByteArray())).getPublicKey());
        }
        return l;
    }

    /** Télécharge, contrôle (empreinte, signature, version) et range la page ; elle servira à la prochaine ouverture. */
    static int installer(Context c, String adresse, String sha256, String signature, MiseAJour.Suivi suivi) throws Exception {
        byte[] zip = MiseAJour.lireOctets(adresse, MAX, suivi);
        return installer(c, zip, sha256, signature);
    }

    static synchronized int installer(Context c, byte[] zip, String sha256, String signature) throws Exception {
        if (!MiseAJour.hex(Paquet.sha256(zip)).equalsIgnoreCase(sha256 == null ? "" : sha256.trim())) throw new SecurityException("empreinte");
        byte[] sig;
        try {
            sig = Base64.decode(signature == null ? "" : signature, Base64.DEFAULT);
        } catch (Exception e) {
            throw new SecurityException("signature");
        }
        boolean bonne = false;
        for (PublicKey k : cles(c)) if (Paquet.signatureValide(zip, sig, k)) bonne = true;
        if (!bonne) throw new SecurityException("signature");
        File neuf = new File(racine(c), "neuf");
        Paquet.effacer(neuf);
        try {
            Paquet.deballer(zip, neuf);
            JSONObject f = fiche(neuf);
            if (f == null) throw new IOException("format");
            int code = f.optInt("code");
            if (f.optInt("apkMin", 1) > codeApk(c)) throw new IOException("apk");
            JSONObject apk = embarquee(c);
            SharedPreferences p = prefs(c);
            int actuel = Math.max(p.getInt(CODE, 0), apk == null ? 0 : apk.optInt("code"));
            if (code <= actuel) throw new IOException("ancienne");
            Stockage.copierAvantMaj(c);
            File dest = dossier(c, code);
            Paquet.effacer(dest);
            if (!neuf.renameTo(dest)) throw new IOException("renommage");
            p.edit().putInt(CODE, code).putInt(ESSAIS, 0).remove(REFUS).commit();
            File[] l = racine(c).listFiles();
            if (l != null) for (File x : l) if (!x.equals(dest)) Paquet.effacer(x);
            return code;
        } finally {
            Paquet.effacer(neuf);
        }
    }
}

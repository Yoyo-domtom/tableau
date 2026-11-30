package fr.nathan.tableau;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Base64;

import org.json.JSONObject;

import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/**
 * Code d'accès de l'appli (4 à 8 chiffres). Le code lui-même n'est jamais gardé : seulement une
 * empreinte salée et lente à calculer (PBKDF2), dans les préférences privées de l'appli.
 * Après 5 essais faux, il faut attendre 30 s, puis deux fois plus à chaque nouvel échec (15 min au plus).
 */
final class Securite {
    private static final String PREFS = "securite";
    private static final int ITERATIONS = 120000;
    private static final int ESSAIS_LIBRES = 5;
    static final int[] DELAIS = {0, 1, 5, 15, 60};

    private Securite() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static boolean actif(Context c) {
        SharedPreferences p = prefs(c);
        return p.getBoolean("actif", false) && p.getString("hash", "").length() > 0;
    }

    static int delai(Context c) { return prefs(c).getInt("delai", 1); }

    static boolean biometrie(Context c) { return prefs(c).getBoolean("bio", false); }

    static boolean codeValide(String code) { return code != null && code.matches("[0-9]{4,8}"); }

    private static String algorithme() {
        try {
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            return "PBKDF2WithHmacSHA256";
        } catch (Exception e) {
            return "PBKDF2WithHmacSHA1";
        }
    }

    private static byte[] deriver(String code, byte[] sel, int iterations, String algo) throws Exception {
        PBEKeySpec spec = new PBEKeySpec(code.toCharArray(), sel, iterations, 256);
        try {
            return SecretKeyFactory.getInstance(algo).generateSecret(spec).getEncoded();
        } finally {
            spec.clearPassword();
        }
    }

    /** Enregistre un nouveau code et active le verrouillage. */
    static boolean definir(Context c, String code) {
        if (!codeValide(code)) return false;
        try {
            byte[] sel = new byte[16];
            new SecureRandom().nextBytes(sel);
            String algo = algorithme();
            byte[] h = deriver(code, sel, ITERATIONS, algo);
            return prefs(c).edit()
                    .putBoolean("actif", true)
                    .putString("sel", Base64.encodeToString(sel, Base64.NO_WRAP))
                    .putString("hash", Base64.encodeToString(h, Base64.NO_WRAP))
                    .putString("algo", algo)
                    .putInt("iterations", ITERATIONS)
                    .putInt("longueur", code.length())
                    .putInt("echecs", 0)
                    .putLong("attente", 0)
                    .commit();
        } catch (Exception e) {
            return false;
        }
    }

    static void desactiver(Context c) {
        prefs(c).edit().putBoolean("actif", false).remove("sel").remove("hash").remove("longueur")
                .putInt("echecs", 0).putLong("attente", 0).putBoolean("bio", false).commit();
    }

    /** "ok", "faux:<essais avant la pause>" ou "attente:<millisecondes>". */
    static String verifier(Context c, String code) {
        SharedPreferences p = prefs(c);
        long maintenant = System.currentTimeMillis();
        long attente = p.getLong("attente", 0);
        if (attente > maintenant) return "attente:" + (attente - maintenant);
        boolean ok = false;
        try {
            byte[] sel = Base64.decode(p.getString("sel", ""), Base64.NO_WRAP);
            byte[] attendu = Base64.decode(p.getString("hash", ""), Base64.NO_WRAP);
            if (attendu.length > 0 && codeValide(code)) {
                byte[] h = deriver(code, sel, p.getInt("iterations", ITERATIONS), p.getString("algo", "PBKDF2WithHmacSHA1"));
                ok = MessageDigest.isEqual(h, attendu);
            }
        } catch (Exception ignored) { }
        if (ok) {
            p.edit().putInt("echecs", 0).putLong("attente", 0).commit();
            return "ok";
        }
        int echecs = p.getInt("echecs", 0) + 1;
        SharedPreferences.Editor e = p.edit().putInt("echecs", echecs);
        if (echecs >= ESSAIS_LIBRES) {
            long d = Math.min(15 * 60 * 1000L, 30000L << Math.min(5, echecs - ESSAIS_LIBRES));
            e.putLong("attente", maintenant + d).commit();
            return "attente:" + d;
        }
        e.commit();
        return "faux:" + (ESSAIS_LIBRES - echecs);
    }

    /** Le téléphone a-t-il un verrouillage (code, schéma, empreinte) ? Il sert de secours si le code est oublié. */
    static boolean telephoneProtege(Context c) {
        try {
            KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
            if (km == null) return false;
            return Build.VERSION.SDK_INT >= 23 ? km.isDeviceSecure() : km.isKeyguardSecure();
        } catch (Throwable t) {
            return false;
        }
    }

    static JSONObject etat(Context c, boolean verrouille, boolean bioDispo) {
        JSONObject o = new JSONObject();
        SharedPreferences p = prefs(c);
        try {
            o.put("actif", actif(c));
            o.put("verrouille", verrouille);
            o.put("longueur", p.getInt("longueur", 0));
            o.put("delai", delai(c));
            o.put("bio", biometrie(c) && bioDispo);
            o.put("bioDispo", bioDispo);
            o.put("secours", telephoneProtege(c));
            o.put("prenom", p.getString("prenom", ""));
            long attente = p.getLong("attente", 0) - System.currentTimeMillis();
            o.put("attente", attente > 0 ? attente : 0);
        } catch (Exception ignored) { }
        return o;
    }
}

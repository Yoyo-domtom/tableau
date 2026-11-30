package fr.nathan.tableau;

import android.content.Context;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.security.Key;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.cert.Certificate;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Clé du téléphone pour les envois privés de Claude. La partie privée est créée et gardée par le
 * Keystore d'Android : elle ne sort jamais du téléphone, même pour l'appli. La partie publique,
 * qui ne sert qu'à chiffrer, est donnée à Claude ; les envois chiffrés peuvent alors passer par le
 * site public de l'appli sans que personne d'autre puisse les lire.
 */
final class Coffre {
    static final String ALIAS = "tableau-envois";
    private static final int MAX_ENVOI = 2 * 1024 * 1024;

    private Coffre() { }

    static boolean possible() { return Build.VERSION.SDK_INT >= 23; }

    private static KeyStore magasin() throws Exception {
        KeyStore k = KeyStore.getInstance("AndroidKeyStore");
        k.load(null);
        return k;
    }

    static PublicKey publique() throws Exception {
        if (!possible()) return null;
        KeyStore k = magasin();
        if (!k.containsAlias(ALIAS)) return null;
        Certificate c = k.getCertificate(ALIAS);
        return c == null ? null : c.getPublicKey();
    }

    /** Identifiant court de la clé : les 8 premiers octets du SHA-256 de la clé publique (X.509). */
    static String id(byte[] spki) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-256").digest(spki);
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 8; i++) s.append(String.format(Locale.ROOT, "%02x", h[i] & 0xff));
        return s.toString();
    }

    static JSONObject etat(Context c) {
        JSONObject o = new JSONObject();
        try {
            o.put("possible", possible());
            PublicKey p = publique();
            o.put("existe", p != null);
            if (p != null) {
                byte[] spki = p.getEncoded();
                o.put("id", id(spki));
                o.put("publique", Base64.encodeToString(spki, Base64.NO_WRAP));
                o.put("cree", Securite.prefs(c).getString("cle.cree", ""));
            }
        } catch (Throwable t) {
            try { o.put("erreur", "keystore"); } catch (Exception ignored) { }
        }
        return o;
    }

    /** Crée (ou remplace) la clé : RSA 3072 bits, seulement pour déchiffrer. Quelques secondes : hors du fil de l'écran. */
    static void creer(Context c) throws Exception {
        supprimer();
        KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore");
        g.initialize(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(3072)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
                .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1)
                .build());
        g.generateKeyPair();
        String quand = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT).format(new Date());
        Securite.prefs(c).edit().putString("cle.cree", quand).commit();
    }

    static void supprimer() throws Exception {
        if (!possible()) return;
        KeyStore k = magasin();
        if (k.containsAlias(ALIAS)) k.deleteEntry(ALIAS);
    }

    /**
     * Ouvre un envoi : {format:"tableau-envoi", version:1, cle, id, k, iv, donnees} (base64).
     * Renvoie le code du Tableau en clair. Erreurs : "sans-cle", "autre-cle", "format", "abime".
     */
    static String ouvrir(String json) throws Exception {
        if (json == null || json.length() > MAX_ENVOI) throw new IllegalArgumentException("format");
        JSONObject o;
        try {
            o = new JSONObject(json);
        } catch (Exception e) {
            throw new IllegalArgumentException("format");
        }
        if (!"tableau-envoi".equals(o.optString("format")) || o.optInt("version", 0) != 1) throw new IllegalArgumentException("format");
        PublicKey p = publique();
        if (p == null) throw new IllegalStateException("sans-cle");
        if (!id(p.getEncoded()).equals(o.optString("cle"))) throw new IllegalStateException("autre-cle");
        String envoi = o.optString("id");
        Key k = magasin().getKey(ALIAS, null);
        if (!(k instanceof PrivateKey)) throw new IllegalStateException("sans-cle");
        byte[] clair;
        try {
            clair = Enveloppe.ouvrir((PrivateKey) k,
                    Base64.decode(o.getString("k"), Base64.DEFAULT),
                    Base64.decode(o.getString("iv"), Base64.DEFAULT),
                    Base64.decode(o.getString("donnees"), Base64.DEFAULT),
                    envoi.getBytes("UTF-8"));
        } catch (Exception e) {
            throw new SecurityException("abime");
        }
        return new String(clair, "UTF-8");
    }

    static String raison(Throwable e) {
        String m = e.getMessage() == null ? "" : e.getMessage();
        if (m.equals("sans-cle") || m.equals("autre-cle") || m.equals("format") || m.equals("abime")) return m;
        return MiseAJour.raison(e);
    }
}

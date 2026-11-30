package fr.nathan.tableau;

import java.security.PrivateKey;
import java.security.spec.MGF1ParameterSpec;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import javax.crypto.spec.SecretKeySpec;

/**
 * Ouvre un envoi privé de Claude. Une clé AES-256 tirée au hasard est chiffrée pour le téléphone
 * (RSA-OAEP, SHA-256, MGF1 SHA-1 : la combinaison que le Keystore d'Android accepte partout),
 * et le code du Tableau est chiffré avec elle (AES-GCM, étiquette de 128 bits, identifiant de l'envoi
 * en données associées : un envoi ne peut pas être échangé contre un autre).
 * Sans dépendance à Android : testable sur un ordinateur (voir outils/envoyer.py pour l'autre côté).
 */
final class Enveloppe {
    static final OAEPParameterSpec OAEP = new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT);

    private Enveloppe() { }

    static byte[] ouvrir(PrivateKey cle, byte[] cleChiffree, byte[] iv, byte[] donnees, byte[] associees) throws Exception {
        Cipher rsa = Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding");
        rsa.init(Cipher.DECRYPT_MODE, cle, OAEP);
        byte[] k = rsa.doFinal(cleChiffree);
        if (k.length != 32 || iv.length != 12) throw new SecurityException("abime");
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.DECRYPT_MODE, new SecretKeySpec(k, "AES"), new GCMParameterSpec(128, iv));
        if (associees != null) aes.updateAAD(associees);
        return aes.doFinal(donnees);
    }
}

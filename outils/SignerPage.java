import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.util.Base64;

/**
 * Signe le paquet de la page avec la clé de l'appli et écrit la signature (base64) sur la sortie standard.
 *
 *   java outils/SignerPage.java cle.jks tableau paquet.zip [fichier-du-mot-de-passe]
 *
 * Sans fichier, le mot de passe vient de TABLEAU_CLE_MDP. L'appli refait la vérification avec le certificat de l'APK
 * installé (Paquet.java) : seul ce que cette clé a signé peut remplacer sa page.
 */
public class SignerPage {
    public static void main(String[] a) throws Exception {
        String mdp = a.length > 3 ? new String(Files.readAllBytes(new File(a[3]).toPath()), StandardCharsets.UTF_8).trim() : System.getenv("TABLEAU_CLE_MDP");
        if (mdp == null || mdp.isEmpty()) throw new IllegalArgumentException("mot de passe manquant");
        KeyStore ks = KeyStore.getInstance(new File(a[0]), mdp.toCharArray());
        PrivateKey k = (PrivateKey) ks.getKey(a[1], mdp.toCharArray());
        Signature s = Signature.getInstance("EC".equals(k.getAlgorithm()) ? "SHA256withECDSA" : "SHA256with" + k.getAlgorithm());
        s.initSign(k);
        s.update(Files.readAllBytes(new File(a[2]).toPath()));
        byte[] signature = s.sign();
        // Relue avec le certificat de l'appli : c'est ce que fera le téléphone.
        s.initVerify(ks.getCertificate(a[1]).getPublicKey());
        s.update(Files.readAllBytes(new File(a[2]).toPath()));
        if (!s.verify(signature)) throw new IllegalStateException("la clé et le certificat ne vont pas ensemble");
        System.out.println(Base64.getEncoder().encodeToString(signature));
    }
}

package fr.nathan.tableau;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Paquet de la page (3.0) : le contenu d'assets/ dans un .zip, signé avec la clé de l'appli. Ici, seulement le contrôle
 * de la signature et le déballage : rien d'Android, pour pouvoir le tester sur un ordinateur (outils/tests).
 */
final class Paquet {
    static final int MAX_ENTREES = 300;
    static final long MAX_DEBALLE = 40L * 1024 * 1024;

    private Paquet() { }

    static byte[] sha256(byte[] b) throws Exception { return MessageDigest.getInstance("SHA-256").digest(b); }

    /** Nom de l'algorithme de signature qui va avec la clé de l'appli. */
    static String algorithme(String cle) {
        if ("EC".equals(cle)) return "SHA256withECDSA";
        return "SHA256with" + cle;
    }

    /** La signature porte sur tous les octets du .zip : un seul octet changé et elle ne vaut plus rien. */
    static boolean signatureValide(byte[] zip, byte[] signature, PublicKey cle) {
        if (zip == null || signature == null || signature.length == 0 || cle == null) return false;
        try {
            Signature s = Signature.getInstance(algorithme(cle.getAlgorithm()));
            s.initVerify(cle);
            s.update(zip);
            return s.verify(signature);
        } catch (Exception e) {
            return false;
        }
    }

    /** Chemin simple et relatif : lettres, chiffres, « _ - . » et sous-dossiers ; jamais « .. » ni de fichier caché. */
    static boolean nomValide(String n) {
        if (n == null || n.length() == 0 || n.length() > 160) return false;
        String[] morceaux = n.split("/", -1);
        if (morceaux.length > 5) return false;
        for (String m : morceaux) if (!m.matches("[A-Za-z0-9_-][A-Za-z0-9_.-]*") || m.contains("..")) return false;
        return true;
    }

    /** Déballe dans un dossier vide ; s'arrête au premier nom suspect, à la première entrée en double ou si c'est trop gros. */
    static int deballer(byte[] zip, File dossier) throws IOException {
        if (!dossier.isDirectory() && !dossier.mkdirs()) throw new IOException("dossier");
        String racine = dossier.getCanonicalPath() + File.separator;
        Set<String> vus = new HashSet<String>();
        long total = 0;
        ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(zip));
        try {
            ZipEntry e;
            byte[] b = new byte[32768];
            while ((e = z.getNextEntry()) != null) {
                String nom = e.getName();
                if (e.isDirectory()) continue;
                if (!nomValide(nom) || !vus.add(nom)) throw new IOException("format");
                if (vus.size() > MAX_ENTREES) throw new IOException("trop gros");
                File f = new File(dossier, nom);
                if (!f.getCanonicalPath().startsWith(racine)) throw new IOException("format");
                File parent = f.getParentFile();
                if (!parent.isDirectory() && !parent.mkdirs()) throw new IOException("dossier");
                FileOutputStream out = new FileOutputStream(f);
                try {
                    int n;
                    while ((n = z.read(b)) > 0) {
                        total += n;
                        if (total > MAX_DEBALLE) throw new IOException("trop gros");
                        out.write(b, 0, n);
                    }
                } finally {
                    out.close();
                }
            }
        } finally {
            z.close();
        }
        if (vus.isEmpty()) throw new IOException("format");
        return vus.size();
    }

    static void effacer(File f) {
        if (f == null || !f.exists()) return;
        File[] l = f.isDirectory() ? f.listFiles() : null;
        if (l != null) for (File x : l) effacer(x);
        f.delete();
    }
}

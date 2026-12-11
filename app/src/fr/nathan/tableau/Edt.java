package fr.nathan.tableau;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.Locale;

import javax.net.ssl.SSLException;

/**
 * Emploi du temps de la fac (2.7) : lit le calendrier iCal dont Nathan a collé le lien (ENT › Planning › iCal).
 * Le lien n'est jamais écrit ailleurs que dans le tableau du téléphone ; la page compare et applique les changements.
 */
final class Edt {
    private Edt() { }

    static final int MAX = 8 * 1024 * 1024;

    /** webcal:// et http:// deviennent https:// (Android refuse le http en clair). */
    static String normaliser(String u) {
        if (u == null) return null;
        String s = u.trim();
        if (s.regionMatches(true, 0, "webcal://", 0, 9)) s = "https://" + s.substring(9);
        else if (s.regionMatches(true, 0, "http://", 0, 7)) s = "https://" + s.substring(7);
        return s;
    }

    static boolean valide(String u) {
        if (u == null || u.length() > 4000) return false;
        try {
            URL x = new URL(u);
            return "https".equals(x.getProtocol()) && x.getHost() != null && x.getHost().indexOf('.') > 0;
        } catch (Exception e) {
            return false;
        }
    }

    /** Télécharge le calendrier ; refuse ce qui n'est pas un fichier iCal (page de connexion, erreur). */
    static String lire(String adresse) throws IOException {
        String u = normaliser(adresse);
        if (!valide(u)) throw new IOException("adresse");
        HttpURLConnection c;
        int sauts = 0;
        while (true) {
            c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) Tableau/2.7");
            c.setRequestProperty("Accept", "text/calendar, text/plain;q=0.9, */*;q=0.5");
            c.setRequestProperty("Cache-Control", "no-cache");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null || ++sauts > 5) throw new IOException("http-" + code);
                URL suite = new URL(new URL(u), loc);
                u = normaliser(suite.toString());
                if (!valide(u)) throw new IOException("adresse");
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new IOException("http-" + code);
            }
            break;
        }
        try {
            String type = c.getContentType();
            String charset = "UTF-8";
            if (type != null) {
                int i = type.toLowerCase(Locale.ROOT).indexOf("charset=");
                if (i >= 0) {
                    String cs = type.substring(i + 8).trim().replace("\"", "");
                    int j = cs.indexOf(';');
                    if (j >= 0) cs = cs.substring(0, j).trim();
                    if (cs.length() > 0) charset = cs;
                }
            }
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try {
                byte[] b = new byte[16384];
                int n, total = 0;
                while ((n = in.read(b)) > 0) {
                    total += n;
                    if (total > MAX) throw new IOException("trop-gros");
                    out.write(b, 0, n);
                }
            } finally {
                in.close();
            }
            String texte;
            try {
                texte = out.toString(charset);
            } catch (Exception e) {
                texte = out.toString("UTF-8");
            }
            String debut = texte.length() > 600 ? texte.substring(0, 600) : texte;
            if (debut.toUpperCase(Locale.ROOT).indexOf("BEGIN:VCALENDAR") < 0) throw new IOException("pas-ical");
            return texte;
        } finally {
            c.disconnect();
        }
    }

    /** Raison courte pour la page : adresse, http-404, pas-ical, trop-gros, reseau, securite, lecture. */
    static String raison(Throwable e) {
        if (e instanceof UnknownHostException || e instanceof ConnectException || e instanceof SocketTimeoutException) return "reseau";
        if (e instanceof SSLException) return "securite";
        String m = e.getMessage();
        if (m != null && (m.equals("adresse") || m.equals("pas-ical") || m.equals("trop-gros") || m.startsWith("http-"))) return m;
        return "lecture";
    }
}

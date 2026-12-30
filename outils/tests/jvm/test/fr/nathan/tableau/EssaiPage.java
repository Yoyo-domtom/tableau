package fr.nathan.tableau;
import java.io.*; import java.nio.file.*; import java.security.*; import java.util.*; import java.util.zip.*; import android.content.Context;
public class EssaiPage {
    static int ok = 0, ko = 0;
    static void v(String n, boolean c) { if (c) ok++; else { ko++; System.out.println("KO " + n); } }
    static PrivateKey cle, autre;
    static byte[] zip(Object... a) throws Exception { ByteArrayOutputStream o = new ByteArrayOutputStream(); ZipOutputStream z = new ZipOutputStream(o); for (int i = 0; i < a.length; i += 2) { z.putNextEntry(new ZipEntry((String) a[i])); z.write(a[i + 1] instanceof byte[] ? (byte[]) a[i + 1] : ((String) a[i + 1]).getBytes("UTF-8")); z.closeEntry(); } z.close(); return o.toByteArray(); }
    static String signer(byte[] b, PrivateKey k) throws Exception { Signature s = Signature.getInstance("SHA256withRSA"); s.initSign(k); s.update(b); return Base64.getEncoder().encodeToString(s.sign()); }
    static String sha(byte[] b) throws Exception { return MiseAJour.hex(Paquet.sha256(b)); }
    static String fiche(int code, int min) { return "{\"app\":\"fr.nathan.tableau\",\"code\":" + code + ",\"nom\":\"3." + (code - 12) + "\",\"apkMin\":" + min + "}"; }
    static byte[] page(int code, int min) throws Exception { return zip("index.html", "<html>" + code, "version.json", fiche(code, min), "js/app.js", "1", "fonts/a.woff2", new byte[]{1, 2, 3}); }
    static String refus(Context c, byte[] z, String sha, String sig) { try { PageSite.installer(c, z, sha, sig); return "accepté"; } catch (Throwable e) { return MiseAJour.raison(e); } }
    static Context tel(File base, String nom, byte[] cert) { Context c = new Context(); c.racine = new File(base, nom); c.cert = cert; c.assets = new android.content.res.AssetManager(fiche(12, 12)); return c; }
    public static void main(String[] a) throws Exception {
        KeyStore ks = KeyStore.getInstance(new File(a[0]), a[1].toCharArray()); cle = (PrivateKey) ks.getKey("tableau", a[1].toCharArray()); byte[] cert = ks.getCertificate("tableau").getEncoded();
        KeyPairGenerator g = KeyPairGenerator.getInstance("RSA"); g.initialize(2048); autre = g.generateKeyPair().getPrivate();
        File base = Files.createTempDirectory("page").toFile();
        // le vrai paquet fabriqué par publier.py
        byte[] vrai = Files.readAllBytes(Paths.get(a[2])); String sigVraie = a[3];
        Context c0 = tel(base, "vrai", cert); c0.assets = new android.content.res.AssetManager(fiche(11, 11)); c0.codeApk = 12;
        v("paquet de publier.py accepté", refus(c0, vrai, sha(vrai), sigVraie).equals("accepté"));
        File d0 = PageSite.ouvrir(c0); v("page complète", d0 != null && new File(d0, "js/app.js").length() > 1000 && new File(d0, "fonts/archivo-latin-wdth-normal.woff2").length() > 50000 && new File(d0, "index.html").isFile());
        // parcours normal
        Context c = tel(base, "a", cert); v("au départ : page de l'APK", PageSite.ouvrir(c) == null);
        Files.write(new File(c.getFilesDir(), "tableau.json").toPath(), "{\"nodes\":{}}".getBytes());
        byte[] p13 = page(13, 12); v("installée", refus(c, p13, sha(p13), signer(p13, cle)).equals("accepté"));
        v("copie d'avant mise à jour", "{\"nodes\":{}}".equals(Stockage.lire(Stockage.avantMaj(c))));
        File d = PageSite.ouvrir(c); v("ouverte", d != null && d.getName().equals("v13")); PageSite.demarree(c);
        org.json.JSONObject o = new org.json.JSONObject(); PageSite.decrire(c, d, o); v("décrite", o.optInt("page") == 13 && o.optBoolean("pageSite") && o.optString("pageNom").equals("3.1"));
        v("même version : refusée", refus(c, p13, sha(p13), signer(p13, cle)).equals("ancienne"));
        byte[] p14 = page(14, 12); v("suivante", refus(c, p14, sha(p14), signer(p14, cle)).equals("accepté")); d = PageSite.ouvrir(c); v("ancienne effacée", d.getName().equals("v14") && d.getParentFile().list().length == 1); PageSite.demarree(c);
        // contrôles
        byte[] p15 = page(15, 12); String s15 = signer(p15, cle);
        v("mauvaise empreinte", refus(c, p15, sha(p14), s15).equals("empreinte")); v("autre clé", refus(c, p15, sha(p15), signer(p15, autre)).equals("signature")); v("signature d'un autre paquet", refus(c, p15, sha(p15), signer(p14, cle)).equals("signature"));
        v("sans signature", refus(c, p15, sha(p15), "").equals("signature")); v("signature illisible", refus(c, p15, sha(p15), "%%%").equals("signature")); byte[] abime = p15.clone(); abime[60] ^= 1; v("un octet changé", refus(c, abime, sha(abime), s15).equals("signature"));
        byte[] p99 = page(16, 13); v("demande un APK plus récent", refus(c, p99, sha(p99), signer(p99, cle)).equals("apk"));
        byte[] sale = zip("index.html", "x", "version.json", fiche(17, 12), "../../files/tableau.json", "vol"); v("chemin qui sort", refus(c, sale, sha(sale), signer(sale, cle)).equals("format") && "{\"nodes\":{}}".equals(Stockage.lire(Stockage.principal(c))));
        for (String n : new String[]{"/etc/x", "a//b", "a/../b", ".cache", "a/.b", "a\\b", "a b", "", "a/b/c/d/e/f"}) v("nom refusé " + n, !Paquet.nomValide(n)); for (String n : new String[]{"index.html", "js/app.js", "fonts/a-b_c.woff2"}) v("nom accepté " + n, Paquet.nomValide(n));
        byte[] sans = zip("index.html", "x"); v("sans version.json", refus(c, sans, sha(sans), signer(sans, cle)).equals("format")); byte[] pasHtml = zip("version.json", fiche(18, 12)); v("sans index.html", refus(c, pasHtml, sha(pasHtml), signer(pasHtml, cle)).equals("format"));
        v("toujours la 14 après tout ça", PageSite.ouvrir(c).getName().equals("v14") && new File(PageSite.ouvrir(c), "index.html").isFile()); PageSite.demarree(c);
        // une page qui ne démarre pas : deux essais, puis retour à l'APK, et version refusée
        v("essai 1", PageSite.ouvrir(c) != null); PageSite.essaiInterrompu(c); v("quittée avant la fin : ne compte pas", PageSite.ouvrir(c) != null && PageSite.ouvrir(c) != null); v("puis abandonnée", PageSite.ouvrir(c) == null);
        o = new org.json.JSONObject(); PageSite.decrire(c, null, o); v("refus noté", o.optInt("pageRefusee") == 14 && o.optInt("page") == 12 && !o.optBoolean("pageSite"));
        v("réessayer reste possible", refus(c, p14, sha(p14), signer(p14, cle)).equals("accepté") && PageSite.ouvrir(c) != null); PageSite.demarree(c);
        // un APK plus récent arrive : sa page remplace celle du site
        c.codeApk = 15; c.assets = new android.content.res.AssetManager(fiche(15, 15)); v("APK plus récent", PageSite.ouvrir(c) == null && PageSite.ouvrir(c) == null);
        System.out.println(ok + " ok " + ko + " ko"); System.exit(ko == 0 ? 0 : 1);
    }
}

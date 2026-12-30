package android.content;
import java.io.File; import java.util.*;
public class Context {
    public static final int MODE_PRIVATE = 0;
    public File racine; public int codeApk = 12; public byte[] cert; public Map<String, Map<String, Object>> prefs = new HashMap<>(); public android.content.res.AssetManager assets;
    public String getPackageName() { return "fr.nathan.tableau"; }
    private File d(String n) { File f = new File(racine, n); f.mkdirs(); return f; }
    public File getFilesDir() { return d("files"); } public File getNoBackupFilesDir() { return d("no_backup"); } public File getCacheDir() { return d("cache"); } public File getExternalCacheDir() { return d("ext"); }
    public android.content.res.AssetManager getAssets() { return assets; }
    public android.content.pm.PackageManager getPackageManager() { return new android.content.pm.PackageManager(this); }
    public SharedPreferences getSharedPreferences(String n, int m) {
        Map<String, Object> t = prefs.computeIfAbsent(n, k -> new HashMap<>());
        return new SharedPreferences() {
            public int getInt(String k, int d) { return t.containsKey(k) ? (Integer) t.get(k) : d; } public String getString(String k, String d) { return t.containsKey(k) ? (String) t.get(k) : d; } public boolean contains(String k) { return t.containsKey(k); }
            public Editor edit() { return new Editor() {
                public Editor putInt(String k, int v) { t.put(k, v); return this; } public Editor putString(String k, String v) { t.put(k, v); return this; } public Editor remove(String k) { t.remove(k); return this; }
                public boolean commit() { return true; } public void apply() { } }; }
        };
    }
}

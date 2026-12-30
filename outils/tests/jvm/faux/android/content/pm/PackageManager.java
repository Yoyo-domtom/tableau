package android.content.pm;
public class PackageManager { public static final int GET_SIGNATURES = 64; final android.content.Context c; public PackageManager(android.content.Context c) { this.c = c; } public static class NameNotFoundException extends Exception { }
    public PackageInfo getPackageInfo(String n, int f) throws NameNotFoundException { PackageInfo i = new PackageInfo(); i.packageName = n; i.versionCode = c.codeApk; i.signatures = new Signature[]{new Signature(c.cert)}; return i; } public PackageInfo getPackageArchiveInfo(String p, int f) { return null; } }

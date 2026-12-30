package android.content.res;
import java.io.*;
public final class AssetManager { public String version; public AssetManager(String v) { version = v; } public InputStream open(String n) throws IOException { if (!n.equals("version.json") || version == null) throw new FileNotFoundException(n); return new ByteArrayInputStream(version.getBytes("UTF-8")); } }

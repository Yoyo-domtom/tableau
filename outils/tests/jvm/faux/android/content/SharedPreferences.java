package android.content;
public interface SharedPreferences {
    int getInt(String k, int d); String getString(String k, String d); boolean contains(String k); Editor edit();
    interface Editor { Editor putInt(String k, int v); Editor putString(String k, String v); Editor remove(String k); boolean commit(); void apply(); }
}

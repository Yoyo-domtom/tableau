package android.hardware.biometrics;

import android.content.Context;
import android.content.DialogInterface;
import android.os.CancellationSignal;

import java.util.concurrent.Executor;

/**
 * Signatures publiques d'Android 11 (API 30), seulement pour compiler avec android.jar 23.
 * Jamais mis dans l'APK : sur le téléphone, c'est la vraie classe d'Android qui sert.
 */
public class BiometricPrompt {
    public void authenticate(CancellationSignal cancel, Executor executor, AuthenticationCallback callback) { throw new RuntimeException("Stub!"); }

    public static class Builder {
        public Builder(Context context) { throw new RuntimeException("Stub!"); }
        public Builder setTitle(CharSequence title) { throw new RuntimeException("Stub!"); }
        public Builder setSubtitle(CharSequence subtitle) { throw new RuntimeException("Stub!"); }
        public Builder setDescription(CharSequence description) { throw new RuntimeException("Stub!"); }
        public Builder setNegativeButton(CharSequence text, Executor executor, DialogInterface.OnClickListener listener) { throw new RuntimeException("Stub!"); }
        public Builder setConfirmationRequired(boolean requireConfirmation) { throw new RuntimeException("Stub!"); }
        public Builder setAllowedAuthenticators(int authenticators) { throw new RuntimeException("Stub!"); }
        public BiometricPrompt build() { throw new RuntimeException("Stub!"); }
    }

    public static class AuthenticationResult {
        public AuthenticationResult() { throw new RuntimeException("Stub!"); }
    }

    public abstract static class AuthenticationCallback {
        public AuthenticationCallback() { }
        public void onAuthenticationError(int errorCode, CharSequence errString) { }
        public void onAuthenticationHelp(int helpCode, CharSequence helpString) { }
        public void onAuthenticationSucceeded(AuthenticationResult result) { }
        public void onAuthenticationFailed() { }
    }
}

package fr.nathan.tableau;

import android.app.Activity;
import android.content.DialogInterface;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

import java.util.concurrent.Executor;

/**
 * Empreinte ou visage (Android 11 et plus) pour ouvrir l'appli, et secours par le verrouillage du
 * téléphone. Compilé avec les signatures d'app/stubs (android.jar 23 ne les a pas) : n'appeler
 * qu'après avoir vérifié la version d'Android.
 */
final class Biometrie {
    static final int FAIBLE = 0x00FF;          // BiometricManager.Authenticators.BIOMETRIC_WEAK (empreinte ou visage)
    static final int CODE_TELEPHONE = 0x8000;  // BiometricManager.Authenticators.DEVICE_CREDENTIAL

    interface Resultat { void fini(boolean ok, String raison); }

    private Biometrie() { }

    static boolean disponible(Activity a) {
        if (Build.VERSION.SDK_INT < 30) return false;
        try {
            BiometricManager m = a.getSystemService(BiometricManager.class);
            return m != null && m.canAuthenticate(FAIBLE) == 0;
        } catch (Throwable t) {
            return false;
        }
    }

    /** telephone : code, schéma ou empreinte du téléphone (secours) ; sinon empreinte ou visage, avec « Mon code » pour revenir au clavier. */
    static void demander(final Activity a, boolean telephone, String titre, String sousTitre, final Resultat r) {
        final boolean[] fait = {false};
        final Resultat une = new Resultat() {
            @Override
            public void fini(boolean ok, String raison) {
                if (fait[0]) return;
                fait[0] = true;
                r.fini(ok, raison);
            }
        };
        Executor ecran = new Executor() {
            @Override
            public void execute(Runnable x) { a.runOnUiThread(x); }
        };
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(a).setTitle(titre);
        if (sousTitre != null && sousTitre.length() > 0) b.setSubtitle(sousTitre);
        if (telephone) {
            b.setAllowedAuthenticators(CODE_TELEPHONE);
        } else {
            b.setAllowedAuthenticators(FAIBLE);
            b.setNegativeButton("Mon code", ecran, new DialogInterface.OnClickListener() {
                @Override
                public void onClick(DialogInterface d, int which) { une.fini(false, "code"); }
            });
        }
        b.setConfirmationRequired(false);
        b.build().authenticate(new CancellationSignal(), ecran, new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult res) { une.fini(true, ""); }

            @Override
            public void onAuthenticationError(int code, CharSequence msg) {
                // 5 : annulé par le système, 10 : par l'utilisateur, 13 : bouton « Mon code ».
                une.fini(false, code == 5 || code == 10 || code == 13 ? "annule" : (msg == null ? "erreur" : msg.toString()));
            }
        });
    }
}

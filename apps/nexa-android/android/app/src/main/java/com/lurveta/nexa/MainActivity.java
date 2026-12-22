package com.lurveta.nexa;

import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

// Nexa para Android: la interfaz (www/) corre en el WebView de Capacitor y habla con api.lurveta.com.
// Lo único nativo es la voz (window.NexaNativo): leer en voz alta y dictado.
public class MainActivity extends BridgeActivity {
    private VozNexa voz;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView web = getBridge().getWebView();
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.getSettings().setMediaPlaybackRequiresUserGesture(true);
        voz = new VozNexa(this, web);
        web.addJavascriptInterface(voz, "NexaNativo");
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == VozNexa.PERMISO_MIC && voz != null) {
            voz.permisoResuelto(grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED);
        }
    }

    @Override
    public void onPause() {
        // Al salir de la app no queda el micrófono abierto ni Nexa hablando
        if (voz != null) voz.pausar();
        super.onPause();
    }

    @Override
    public void onDestroy() {
        if (voz != null) voz.cerrar();
        super.onDestroy();
    }
}

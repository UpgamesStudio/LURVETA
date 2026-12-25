package com.lurveta.nexa;

import android.app.Application;
import android.content.pm.ApplicationInfo;

// Lo primero que corre en el proceso de Nexa, antes que cualquier pantalla o servicio. Solo decide una cosa:
// si esta compilación es la de prueba (depurable) o la que se reparte, para que el registro sepa cuánto contar.
public class NexaApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        Registro.detalle = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }
}

package com.lurveta.nexa;

import android.app.job.JobParameters;
import android.app.job.JobService;

// La revisión periódica de avisos (la programa AvisosNexa). Corre aunque la app esté cerrada.
public class AvisosJob extends JobService {
    @Override
    public boolean onStartJob(final JobParameters p) {
        new Thread(() -> {
            boolean bien = true;
            try { bien = AvisosNexa.revisar(getApplicationContext()); } catch (Exception ignorada) { /* la próxima pasada lo intenta otra vez */ }
            jobFinished(p, !bien);
        }, "nexa-avisos").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        return true;
    }
}

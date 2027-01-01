package control.visor;
/** Solo prueba: una app mínima con el visor web de Android y nada más. Sirve para saber si el visor se cae solo. */
public class Visor extends android.app.Activity {
  @Override protected void onCreate(android.os.Bundle b) {
    super.onCreate(b);
    android.webkit.WebView w = new android.webkit.WebView(this);
    w.getSettings().setJavaScriptEnabled(true); w.getSettings().setDomStorageEnabled(true);
    setContentView(w);
    w.loadDataWithBaseURL("https://localhost/", "<h1>Visor</h1><script>let n=0;setInterval(()=>{document.title=++n;const d=document.createElement('p');d.textContent='linea '+n;document.body.appendChild(d)},200)</script>", "text/html", "utf-8", null);
  }
}

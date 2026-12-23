package com.islaritos.trading;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Muestra la app publicada en GitHub Pages, así los cambios fusionados llegan sin reinstalar. */
public class MainActivity extends Activity {
    private static final String HOST = "pgop83-cell.github.io";
    private static final String PATH = "/Trading-Islaritos/";
    private static final String HOME = "https://" + HOST + PATH;
    private static final long REFRESH_AFTER_MS = 5 * 60 * 1000;

    // El WebView no guarda descargas blob: y puede negar el portapapeles; ambos pasan por Android.
    private static final String BRIDGE_JS =
        "(function(){if(window.__islaritos)return;window.__islaritos=true;"
        + "var click=HTMLAnchorElement.prototype.click;"
        + "HTMLAnchorElement.prototype.click=function(){var a=this;"
        + "if(a.download&&a.href.indexOf('blob:')===0){"
        + "fetch(a.href).then(function(r){return r.text();}).then(function(t){IslaritosAndroid.saveFile(a.download,t);});"
        + "}else{click.call(a);}};"
        + "if(navigator.clipboard){navigator.clipboard.writeText=function(t){"
        + "IslaritosAndroid.copy(String(t));return Promise.resolve();};}"
        + "})();";

    private WebView web;
    private View offline;
    private boolean failed;
    private long pausedAt;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "IslaritosAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Client());
        root.addView(web);
        offline = buildOfflineView();
        root.addView(offline);
        setContentView(root);
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(HOME);
    }

    private View buildOfflineView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(getColor(R.color.bg));
        TextView text = new TextView(this);
        text.setText("No se ha podido cargar la app.\nComprueba la conexión a internet.");
        text.setTextColor(Color.WHITE);
        text.setTextSize(17);
        text.setGravity(Gravity.CENTER);
        text.setPadding(48, 0, 48, 48);
        Button retry = new Button(this);
        retry.setText("Reintentar");
        retry.setOnClickListener(v -> web.loadUrl(HOME));
        box.addView(text);
        box.addView(retry, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        box.setVisibility(View.GONE);
        return box;
    }

    @Override
    protected void onPause() {
        super.onPause();
        pausedAt = SystemClock.elapsedRealtime();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        // Al volver tras un rato, recarga para no enseñar una cartera antigua.
        if (pausedAt > 0 && SystemClock.elapsedRealtime() - pausedAt > REFRESH_AFTER_MS) web.reload();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            boolean own = "https".equals(u.getScheme()) && HOST.equals(u.getHost())
                && u.getPath() != null && u.getPath().startsWith(PATH);
            if (own) return false;
            // Noticias y demás enlaces externos se abren en el navegador.
            if ("https".equals(u.getScheme()) || "http".equals(u.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (ActivityNotFoundException e) {
                    toast("No hay ningún navegador instalado");
                }
            }
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
            failed = false;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (req.isForMainFrame()) {
                failed = true;
                offline.setVisibility(View.VISIBLE);
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (failed) return;
            offline.setVisibility(View.GONE);
            view.evaluateJavascript(BRIDGE_JS, null);
        }
    }

    private class Bridge {
        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class)
                .setPrimaryClip(ClipData.newPlainText("Trading Islaritos", text)));
        }

        @JavascriptInterface
        public void saveFile(String name, String text) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, name.endsWith(".json") ? "application/json" : "text/plain");
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            try {
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                }
                toast("Guardado en Descargas: " + name);
            } catch (Exception e) {
                toast("No se ha podido guardar " + name);
            }
        }
    }

    private void toast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }
}

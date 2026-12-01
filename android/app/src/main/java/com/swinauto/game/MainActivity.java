package com.swinauto.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.provider.Settings;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Обёртка: показывает веб-версию $winAuto из assets на весь экран. */
public class MainActivity extends Activity {
    private static final String RELEASES_PAGE = "https://github.com/MotyaSolik/swin-auto/releases/latest";
    private static final String RELEASES_DOWNLOAD = "https://github.com/MotyaSolik/swin-auto/releases/download/";
    private WebView web;
    private boolean pendingInstall = false;
    private volatile boolean downloading = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(17, 16, 24));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // localStorage для сохранений
        s.setAllowFileAccess(true);                // загрузка из file:///android_asset
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("file".equals(u.getScheme())) return false;
                openExternal(u.toString());   // внешние ссылки — в браузер
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebChromeClient(new WebChromeClient());
        setContentView(web);

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl("file:///android_asset/index.html");
        hideSystemBars();
    }

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) { /* нет браузера */ }
    }

    /** Мост для игры: версия приложения и открытие ссылок в браузере. */
    private class Bridge {
        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "?";
            }
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public int versionCode() {
            try {
                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? (int) pi.getLongVersionCode() : pi.versionCode;
            } catch (Exception e) {
                return 0;
            }
        }

        @JavascriptInterface
        public void checkUpdate() {
            new Thread(MainActivity.this::doCheckUpdate).start();
        }

        @JavascriptInterface
        public void downloadUpdate(String url) {
            if (downloading || url == null || !url.startsWith("https://")) return;
            downloading = true;
            new Thread(() -> doDownload(url)).start();
        }

        @JavascriptInterface
        public void showKeyboard() {
            runOnUiThread(() -> {
                web.requestFocus();
                android.view.inputmethod.InputMethodManager imm =
                        (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (imm != null) imm.showSoftInput(web, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
            });
        }

        @JavascriptInterface
        public void hideKeyboard() {
            runOnUiThread(() -> {
                android.view.inputmethod.InputMethodManager imm =
                        (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (imm != null) imm.hideSoftInputFromWindow(web.getWindowToken(), 0);
                hideSystemBars();
            });
        }

        @JavascriptInterface
        public void openUrl(String url) {
            if (url == null || !url.startsWith("https://")) return;
            runOnUiThread(() -> openExternal(url));
        }
    }

    // ---------- Обновление из игры ----------
    private void js(String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    private static String q(String s) { return JSONObject.quote(s == null ? "" : s); }

    // Номер последней версии берём из перенаправления github.com/.../releases/latest → .../tag/apk-N.
    // Это обычная страница, а не GitHub API: у API лимит 60 запросов в час на IP,
    // и на мобильном интернете (один IP на тысячи людей) он часто исчерпан → ошибка 403.
    private void doCheckUpdate() {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(RELEASES_PAGE).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setRequestMethod("HEAD");
            c.setRequestProperty("User-Agent", "SwinAuto-Android");
            int code = c.getResponseCode();
            String loc = c.getHeaderField("Location");
            if (code < 300 || code >= 400 || loc == null) throw new Exception("GitHub ответил " + code);
            String tag = loc.substring(loc.lastIndexOf('/') + 1);          // apk-24
            String digits = tag.replaceAll("\\D", "");
            int latest = digits.isEmpty() ? 0 : Integer.parseInt(digits);
            String url = RELEASES_DOWNLOAD + tag + "/SwinAuto.apk";
            int current = new Bridge().versionCode();
            js("window.onUpdateInfo && window.onUpdateInfo({current:" + current + ",latest:" + latest
                    + ",url:" + q(url) + ",page:" + q(loc) + "})");
        } catch (Exception e) {
            js("window.onUpdateInfo && window.onUpdateInfo({error:" + q(e.getMessage()) + "})");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void doDownload(String url) {
        HttpURLConnection c = null;
        File out = ApkProvider.updateFile(this);
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "SwinAuto-Android");
            int code = c.getResponseCode();
            // GitHub отдаёт файл через редирект на другой хост — проходим его вручную при необходимости
            for (int hop = 0; hop < 5 && code >= 300 && code < 400; hop++) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                c = (HttpURLConnection) new URL(new URL(url), loc).openConnection();
                c.setRequestProperty("User-Agent", "SwinAuto-Android");
                code = c.getResponseCode();
            }
            if (code != 200) throw new Exception("Скачивание: код " + code);
            long total = c.getContentLengthLong();
            try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(out)) {
                byte[] b = new byte[16384];
                long done = 0;
                int n, lastPct = -1;
                while ((n = in.read(b)) > 0) {
                    os.write(b, 0, n);
                    done += n;
                    if (total > 0) {
                        int pct = (int) (done * 100 / total);
                        if (pct != lastPct) { lastPct = pct; js("window.onUpdateProgress && window.onUpdateProgress(" + pct + ")"); }
                    }
                }
            }
            runOnUiThread(this::installApk);
        } catch (Exception e) {
            js("window.onUpdateState && window.onUpdateState('error', " + q(e.getMessage()) + ")");
        } finally {
            downloading = false;
            if (c != null) c.disconnect();
        }
    }

    private void installApk() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            pendingInstall = true;
            js("window.onUpdateState && window.onUpdateState('permission')");
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) { /* нет экрана настроек */ }
            return;
        }
        pendingInstall = false;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(Uri.parse("content://" + ApkProvider.AUTHORITY + "/" + ApkProvider.FILE_NAME),
                    "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            js("window.onUpdateState && window.onUpdateState('installing')");
        } catch (Exception e) {
            js("window.onUpdateState && window.onUpdateState('error', " + q(e.getMessage()) + ")");
        }
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** Кнопка «Назад» ставит игру на паузу (или закрывает карту/диалог). */
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.androidBack && window.androidBack()) ? 1 : 0", value -> {
            if (!"1".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.androidPause && window.androidPause()", null);
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        hideSystemBars();
        if (pendingInstall && (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls())) {
            installApk();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}

package io.github.anaslakhani.saltandsolder;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.graphics.Insets;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/**
 * Salt &amp; Solder for Android: the game's own files, shown full screen in the phone's web view.
 * Nothing here goes online. The app does not even hold the permission to.
 */
public final class MainActivity extends Activity {

    /** A name Google keeps for pages that live inside an app. It never leaves the phone. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";

    private FrameLayout root;
    private WebView web;
    private long openedAt;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.sea));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            // On big screens the app may sit in a window with a title bar. Stay below it.
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bar = insets.getInsets(WindowInsets.Type.captionBar());
                view.setPadding(bar.left, bar.top, bar.right, bar.bottom);
                return insets;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        open();
    }

    @SuppressLint("SetJavaScriptEnabled") // it is a game, and only the app's own files are ever loaded
    private void open() {
        openedAt = SystemClock.elapsedRealtime();
        try {
            web = new WebView(this);
        } catch (RuntimeException missing) { // switched off, or being updated right now
            web = null;
            say(R.string.no_web_view);
            return;
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setTextZoom(100); // the menus are laid out to fit, so the phone's font size must not stretch them
        web.setBackgroundColor(getColor(R.color.sea));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        // Holding a finger down walks Pim. On Help it can copy the contact address.
        web.setOnLongClickListener(view -> HOME.equals(web.getUrl()));
        web.addJavascriptInterface(new Shelf(getSharedPreferences("shop", MODE_PRIVATE)), "SSApp");
        web.setWebViewClient(new Pages());
        root.addView(web);
        web.loadUrl(HOME);
    }

    private void say(int text) {
        TextView words = new TextView(this);
        words.setText(text);
        words.setTextColor(getColor(R.color.paper));
        words.setTextSize(18);
        words.setGravity(Gravity.CENTER);
        int edge = Math.round(32 * getResources().getDisplayMetrics().density);
        words.setPadding(edge, edge, edge, edge);
        root.addView(words);
    }

    /** Back closes whatever is open in the game. With nothing open, the game steps aside and keeps its place. */
    private void back() {
        if (web == null) {
            finish();
            return;
        }
        String page = web.getUrl();
        if (page != null && !page.startsWith(HOME) && web.canGoBack()) {
            web.goBack();
            return;
        }
        web.evaluateJavascript("!!(window.SS && SS.back && SS.back())", closed -> {
            if (!"true".equals(closed)) moveTaskToBack(true);
        });
    }

    @Override
    @SuppressLint({"GestureBackNavigation", "MissingSuperCall"}) // Android 12 and older only. Newer phones call back() directly
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        back();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) fillScreen();
    }

    @SuppressWarnings("deprecation")
    private void fillScreen() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = window.getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
        } else {
            window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    // The page saves, stops and falls silent when it is told that it is hidden.

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** Hands the page the files inside the app, and sends links to anywhere else to the player's browser. */
    private final class Pages extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (HOST.equals(url.getHost()) && path != null && path.length() > 1) {
                try {
                    String file = path.substring(1);
                    return new WebResourceResponse(type(file), "utf-8", getAssets().open(file));
                } catch (IOException missing) {
                    // answered below
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not here",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equals(url.getHost())) return false;
            boolean email = "mailto".equals(url.getScheme()) && request.hasGesture();
            if (email || "https".equals(url.getScheme())) {
                try {
                    startActivity(new Intent(email ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException noHandler) {
                    // The address stays visible on Help if there is no email app.
                }
            }
            return true;
        }

        /** Android took the page's memory back while the game was away. The shop is saved, so open it again. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            root.removeView(view);
            view.destroy();
            if (view != web) return true;
            web = null;
            if (SystemClock.elapsedRealtime() - openedAt > 10_000) open();
            else finish(); // it fell over right after opening: do not try for ever
            return true;
        }

        private String type(String file) {
            switch (file.substring(file.lastIndexOf('.') + 1)) {
                case "html": return "text/html";
                case "js": return "text/javascript";
                case "css": return "text/css";
                case "woff2": return "font/woff2";
                case "svg": return "image/svg+xml";
                case "png": return "image/png";
                case "jpg": return "image/jpeg";
                default: return "application/octet-stream";
            }
        }
    }

    /**
     * The page's save, kept a second time outside the web view. Android may tidy up what a web view stores,
     * and this is also the copy that goes into the player's own phone backup. Used by web/js/save.js.
     */
    private static final class Shelf {
        private final SharedPreferences shop;

        Shelf(SharedPreferences shop) {
            this.shop = shop;
        }

        @JavascriptInterface
        public String load() {
            return shop.getString("save", "");
        }

        @JavascriptInterface
        public void save(String text) {
            shop.edit().putString("save", text).apply();
        }
    }
}

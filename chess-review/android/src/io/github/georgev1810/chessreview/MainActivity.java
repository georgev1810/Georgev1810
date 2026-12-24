package io.github.georgev1810.chessreview;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;

/** Shows the bundled index.html full screen. */
public class MainActivity extends Activity {
    // Reserved by Android for bundled pages. An https address, unlike file://, gives
    // the page a normal origin, so its engine workers and saved settings work.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";

    private static final String API_HOST = "api.chess.com";

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new PageClient());
        setContentView(web);
        web.loadUrl(HOME);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private class PageClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (API_HOST.equals(request.getUrl().getHost())) return fetchGames(request.getUrl().toString());
            if (!HOST.equals(request.getUrl().getHost())) return null;
            if ("/index.html".equals(request.getUrl().getPath())) {
                try {
                    return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
                } catch (IOException e) {
                    throw new IllegalStateException("index.html is missing from the app", e);
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null,
                    new ByteArrayInputStream(new byte[0]));
        }

        // chess.com can answer browser-like requests with a "verify you are human" page,
        // which breaks loading games. So the app asks for them itself, under its own name.
        // Android calls this on a background thread.
        private WebResourceResponse fetchGames(String url) {
            try {
                HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setRequestProperty("User-Agent", "ChessGameReview/1.1 (Android)");
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(30000);
                int status = connection.getResponseCode();
                InputStream body = status < 400 ? connection.getInputStream() : connection.getErrorStream();
                if (body == null) body = new ByteArrayInputStream(new byte[0]);
                return new WebResourceResponse("application/json", "utf-8", status, "chess.com",
                        Collections.singletonMap("Access-Control-Allow-Origin", "*"), body);
            } catch (IOException e) {
                return null; // Let the page try, and show its own message if that fails too.
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (HOST.equals(request.getUrl().getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            } catch (ActivityNotFoundException e) {
                // No browser installed: stay in the app.
            }
            return true;
        }
    }
}

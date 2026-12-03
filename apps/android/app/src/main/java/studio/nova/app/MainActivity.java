package studio.nova.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.net.URL;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String PREFS = "nova";
    private static final String KEY_SERVER = "server";
    private static final int REQ_FILE = 4201;
    private static final int REQ_STORAGE = 4202;
    private static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT;
    private static final int WRAP = ViewGroup.LayoutParams.WRAP_CONTENT;
    private static final String BG = "#080B11";
    private static final String SURFACE = "#111722";
    private static final String OUTLINE = "#263248";
    private static final String BLUE = "#4C8DFF";
    private static final String MUTED = "#8A97AD";

    private FrameLayout root;
    private WebView webView;
    private SharedPreferences prefs;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingDownloadUrl;
    private AlertDialog errorDialog;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(Color.parseColor(BG));
        window.setNavigationBarColor(Color.parseColor(BG));

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(BG));
        root.setFitsSystemWindows(true);
        setContentView(root);

        String saved = prefs.getString(KEY_SERVER, null);
        if (saved == null) {
            showSetup(null);
        } else {
            loadStudio(saved);
        }
    }

    private void showSetup(String message) {
        destroyWebView();
        root.removeAllViews();

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(dp(28), dp(56), dp(28), dp(32));
        scroll.addView(column, new ScrollView.LayoutParams(MATCH, WRAP));
        root.addView(scroll, new FrameLayout.LayoutParams(MATCH, MATCH));

        TextView brand = text("NOVA STUDIO", 12, BLUE, true);
        brand.setLetterSpacing(0.22f);
        column.addView(brand);

        TextView title = text("Connect to your workspace.", 30, "#F2F6FF", true);
        title.setPadding(0, dp(14), 0, dp(10));
        column.addView(title);

        TextView body = text(
            "Nova Studio is a visual UI creation studio. Run the Nova server with npm run dev, "
                + "or deploy it, then enter its address. The app opens the full editor, device "
                + "preview, interactive test mode and collaboration.",
            15, MUTED, false);
        body.setLineSpacing(dp(4), 1f);
        column.addView(body);

        TextView label = text("Server address", 12, "#B8C4D8", true);
        label.setPadding(0, dp(28), 0, dp(8));
        column.addView(label);

        EditText input = new EditText(this);
        input.setHint("http://192.168.1.20:12001");
        input.setHintTextColor(Color.parseColor("#5C6980"));
        input.setTextColor(Color.parseColor("#F2F6FF"));
        input.setTextSize(15);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setBackground(rounded(SURFACE, 12, OUTLINE));
        input.setPadding(dp(14), dp(12), dp(14), dp(12));
        if (message != null) input.setText(message);
        column.addView(input, new LinearLayout.LayoutParams(MATCH, WRAP));

        TextView error = text("", 13, "#FF7A90", false);
        error.setPadding(0, dp(10), 0, 0);
        error.setVisibility(View.GONE);
        column.addView(error);

        Button connect = new Button(this);
        connect.setText("Connect");
        connect.setAllCaps(false);
        connect.setTextColor(Color.WHITE);
        connect.setTextSize(16);
        connect.setTypeface(Typeface.DEFAULT_BOLD);
        connect.setBackground(rounded(BLUE, 12, null));
        LinearLayout.LayoutParams connectParams = new LinearLayout.LayoutParams(MATCH, dp(52));
        connectParams.topMargin = dp(18);
        column.addView(connect, connectParams);

        TextView browser = text("Open in browser instead", 13, "#8FB4FF", false);
        browser.setGravity(Gravity.CENTER);
        browser.setPadding(0, dp(18), 0, 0);
        column.addView(browser);

        TextView footer = text(
            "Projects and collaboration live on your Nova server. Nothing is uploaded anywhere else.",
            12, "#5C6980", false);
        footer.setLineSpacing(dp(3), 1f);
        footer.setPadding(0, dp(34), 0, 0);
        column.addView(footer);

        Runnable submit = () -> {
            String server = normalizeServer(input.getText().toString());
            if (server == null) {
                error.setText("Enter a valid http:// or https:// address.");
                error.setVisibility(View.VISIBLE);
                return;
            }
            prefs.edit().putString(KEY_SERVER, server).apply();
            loadStudio(server);
        };
        connect.setOnClickListener(v -> submit.run());
        input.setOnEditorActionListener((v, actionId, event) -> {
            submit.run();
            return true;
        });
        browser.setOnClickListener(v -> {
            String server = normalizeServer(input.getText().toString());
            if (server == null) {
                error.setText("Enter a valid http:// or https:// address.");
                error.setVisibility(View.VISIBLE);
                return;
            }
            openExternal(server);
        });
        input.requestFocus();
    }

    private void loadStudio(String server) {
        destroyWebView();
        root.removeAllViews();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor(BG));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setUserAgentString(settings.getUserAgentString() + " NovaStudioAndroid/" + BuildConfig.VERSION_NAME);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        final String serverHost = hostOf(server);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
                String host = uri.getHost() == null ? "" : uri.getHost();
                if (("http".equals(scheme) || "https".equals(scheme)) && host.equals(serverHost)) {
                    return false;
                }
                if ("http".equals(scheme) || "https".equals(scheme) || "mailto".equals(scheme) || "tel".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                    }
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    showConnectionError(server, String.valueOf(error.getDescription()));
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(intent, "Select file"), REQ_FILE);
                } catch (Exception exception) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (!url.startsWith("http://") && !url.startsWith("https://")) {
                Toast.makeText(this,
                    "This file is generated in the page. Open Nova Studio in a browser to save it.",
                    Toast.LENGTH_LONG).show();
                return;
            }
            if (Build.VERSION.SDK_INT <= 28
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                pendingDownloadUrl = url;
                requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
                return;
            }
            enqueueDownload(url, contentDisposition, mimeType);
        });

        FrameLayout.LayoutParams webParams = new FrameLayout.LayoutParams(MATCH, MATCH);
        root.addView(webView, webParams);

        TextView menu = new TextView(this);
        menu.setText("⋮");
        menu.setTextSize(22);
        menu.setTextColor(Color.WHITE);
        menu.setGravity(Gravity.CENTER);
        menu.setBackground(roundedWithStroke("#D9111722", 21, BLUE));
        menu.setElevation(dp(6));
        menu.setOnClickListener(v -> showOptions(server));
        FrameLayout.LayoutParams menuParams = new FrameLayout.LayoutParams(dp(42), dp(42), Gravity.TOP | Gravity.END);
        menuParams.setMargins(0, dp(12), dp(12), 0);
        root.addView(menu, menuParams);

        webView.loadUrl(server + "/");
    }

    private void showOptions(String server) {
        new AlertDialog.Builder(this)
            .setTitle("Nova Studio")
            .setItems(new String[]{"Reload", "Server settings", "Open in browser"}, (dialog, which) -> {
                if (which == 0 && webView != null) {
                    webView.reload();
                } else if (which == 1) {
                    prefs.edit().remove(KEY_SERVER).apply();
                    showSetup(server);
                } else if (which == 2) {
                    openExternal(server);
                }
            })
            .show();
    }

    private void showConnectionError(String server, String detail) {
        if (errorDialog != null && errorDialog.isShowing()) {
            return;
        }
        errorDialog = new AlertDialog.Builder(this)
            .setTitle("Cannot reach Nova Studio")
            .setMessage("The app could not reach " + server + ".\n\n" + detail
                + "\n\nCheck that the Nova server is running and that the phone can reach this address.")
            .setPositiveButton("Retry", (dialog, which) -> loadStudio(server))
            .setNeutralButton("Server settings", (dialog, which) -> {
                prefs.edit().remove(KEY_SERVER).apply();
                showSetup(server);
            })
            .setNegativeButton("Open in browser", (dialog, which) -> openExternal(server))
            .create();
        errorDialog.setOnDismissListener(dialog -> errorDialog = null);
        errorDialog.show();
    }

    private void enqueueDownload(String url, String contentDisposition, String mimeType) {
        try {
            String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            if (mimeType != null) request.setMimeType(mimeType);
            request.setTitle(fileName);
            request.setDescription("Downloaded by Nova Studio");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
            DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            manager.enqueue(request);
            Toast.makeText(this, "Downloading " + fileName, Toast.LENGTH_SHORT).show();
        } catch (Exception exception) {
            Toast.makeText(this, "Download failed: " + exception.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void openExternal(String server) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(server + "/")));
        } catch (Exception exception) {
            Toast.makeText(this, "No browser available.", Toast.LENGTH_SHORT).show();
        }
    }

    private String normalizeServer(String raw) {
        if (raw == null) return null;
        String value = raw.trim();
        if (value.isEmpty() || value.contains(" ")) return null;
        if (!value.startsWith("http://") && !value.startsWith("https://")) {
            value = "http://" + value;
        }
        try {
            URL url = new URL(value);
            String protocol = url.getProtocol().toLowerCase(Locale.ROOT);
            if (!protocol.equals("http") && !protocol.equals("https")) return null;
            if (url.getHost() == null || url.getHost().isEmpty()) return null;
        } catch (Exception exception) {
            return null;
        }
        while (value.endsWith("/")) {
            value = value.substring(0, value.length() - 1);
        }
        return value;
    }

    private String hostOf(String server) {
        try {
            String host = new URL(server).getHost();
            return host == null ? "" : host;
        } catch (Exception exception) {
            return "";
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILE) return;
        Uri[] results = null;
        if (resultCode == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                int count = data.getClipData().getItemCount();
                results = new Uri[count];
                for (int index = 0; index < count; index++) {
                    results[index] = data.getClipData().getItemAt(index).getUri();
                }
            } else if (data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
        }
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_STORAGE && pendingDownloadUrl != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                enqueueDownload(pendingDownloadUrl, null, null);
            } else {
                Toast.makeText(this, "Storage permission is required to save downloads.", Toast.LENGTH_LONG).show();
            }
            pendingDownloadUrl = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private void destroyWebView() {
        if (webView != null) {
            root.removeView(webView);
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
    }

    @Override
    protected void onDestroy() {
        destroyWebView();
        super.onDestroy();
    }

    private TextView text(String value, int sizeSp, String color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(sizeSp);
        view.setTextColor(Color.parseColor(color));
        if (bold) view.setTypeface(Typeface.DEFAULT_BOLD);
        return view;
    }

    private GradientDrawable rounded(String fill, int radiusDp, String stroke) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(Color.parseColor(fill));
        drawable.setCornerRadius(dp(radiusDp));
        if (stroke != null) drawable.setStroke(dp(1), Color.parseColor(stroke));
        return drawable;
    }

    private GradientDrawable roundedWithStroke(String fill, int radiusDp, String stroke) {
        return rounded(fill, radiusDp, stroke);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}

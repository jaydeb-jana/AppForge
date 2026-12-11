package com.weptonative.app;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Parcelable;
import android.provider.MediaStore;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.io.File;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {

    // Configurable website target replaced by builder
    public static final String TARGET_URL = "https://example.com";
    public static final boolean ENABLE_PULL_TO_REFRESH = true;
    public static final boolean ENABLE_STATUS_BAR_COLOR = true;
    public static final boolean ENABLE_DOUBLE_BACK_EXIT = true;
    public static final String EXIT_TOAST_MESSAGE = "Press back again to exit";

    private WebView webView;
    private PullToRefreshView pullToRefresh;
    private ProgressBar pageProgress;
    private LinearLayout layoutOffline;
    private Button btnRetry;
    private FrameLayout customViewContainer;

    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;

    private ValueCallback<Uri[]> fileUploadCallback;
    private String cameraPhotoPath;
    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;
    private static final int PERMISSION_REQUEST_CODE = 2002;

    private long backPressedTime = 0;
    private Toast exitToast;
    private boolean isPageError = false;

    private BroadcastReceiver networkReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (NetworkUtils.isNetworkAvailable(context)) {
                if (isPageError || layoutOffline.getVisibility() == View.VISIBLE) {
                    retryLoading();
                }
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        pullToRefresh = findViewById(R.id.pullToRefresh);
        webView = findViewById(R.id.webView);
        pageProgress = findViewById(R.id.pageProgress);
        layoutOffline = findViewById(R.id.layoutOffline);
        btnRetry = findViewById(R.id.btnRetry);
        customViewContainer = findViewById(R.id.customViewContainer);

        NotificationHelper.initNotificationChannel(this);

        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3003);
            }
        }

        setupWindowAppearance();
        setupWebView();
        setupPullToRefresh();
        setupOfflineHandling();

        String launchUrl = TARGET_URL;
        String notificationUrl = getIntent() != null ? getIntent().getStringExtra("notification_url") : null;
        if (notificationUrl != null && !notificationUrl.isEmpty()) {
            launchUrl = resolveNotificationUrl(notificationUrl);
        }

        if (!NotificationHelper.getUserId(this).isEmpty()) {
            NotificationHelper.schedulePeriodicCheck(this);
            NotificationService.enqueueWork(this);
        }

        if (NetworkUtils.isNetworkAvailable(this)) {
            webView.loadUrl(launchUrl);
        } else {
            showOfflineScreen(true);
        }

        registerReceiver(networkReceiver, new IntentFilter(ConnectivityManager.CONNECTIVITY_ACTION));
    }

    private void setupWindowAppearance() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Window window = getWindow();
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.setStatusBarColor(getResources().getColor(R.color.statusBarColor));
        }
    }

    private void setupPullToRefresh() {
        pullToRefresh.setPullToRefreshEnabled(ENABLE_PULL_TO_REFRESH);
        pullToRefresh.setOnRefreshListener(new PullToRefreshView.OnRefreshListener() {
            @Override
            public void onRefresh() {
                if (NetworkUtils.isNetworkAvailable(MainActivity.this)) {
                    webView.reload();
                } else {
                    pullToRefresh.setRefreshing(false);
                    showOfflineScreen(true);
                }
            }
        });
    }

    private void setupWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setGeolocationEnabled(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        }
        CookieManager.getInstance().setAcceptCookie(true);

        // Hardware acceleration & native feel
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);

        // AppForge Native JavaScript Interface for Browser <-> Native App communication
        webView.addJavascriptInterface(new AppForgeNativeBridge(), "AppForgeNative");

        // Download Manager Listener
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                try {
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    request.setMimeType(mimeType);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    request.addRequestHeader("cookie", cookies);
                    request.addRequestHeader("User-Agent", userAgent);
                    request.setDescription("Downloading file...");
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    request.setTitle(fileName);
                    request.allowScanningByMediaScanner();
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);
                        Toast.makeText(MainActivity.this, "Downloading " + fileName, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    // Fallback to opening in external browser
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(intent);
                }
            }
        });

        // WebViewClient
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrlScheme(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                isPageError = false;
                pageProgress.setVisibility(View.VISIBLE);
                pageProgress.setProgress(10);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageProgress.setVisibility(View.GONE);
                pullToRefresh.setRefreshing(false);
                if (!isPageError) {
                    showOfflineScreen(false);
                }
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (errorCode == ERROR_HOST_LOOKUP || errorCode == ERROR_CONNECT || errorCode == ERROR_TIMEOUT) {
                    isPageError = true;
                    showOfflineScreen(true);
                }
            }
        });

        // WebChromeClient
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                super.onProgressChanged(view, newProgress);
                pageProgress.setProgress(newProgress);
                if (newProgress >= 100) {
                    pageProgress.setVisibility(View.GONE);
                }
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION}, PERMISSION_REQUEST_CODE);
                    }
                }
                callback.invoke(origin, true, false);
            }

            // HTML file upload & camera support (<input type="file">)
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (fileUploadCallback != null) {
                    fileUploadCallback.onReceiveValue(null);
                }
                fileUploadCallback = filePathCallback;

                Intent takePictureIntent = null;
                File photoFile = null;
                try {
                    photoFile = createImageFile();
                    if (photoFile != null) {
                        cameraPhotoPath = "file:" + photoFile.getAbsolutePath();
                        takePictureIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        takePictureIntent.putExtra(MediaStore.EXTRA_OUTPUT, Uri.fromFile(photoFile));
                    }
                } catch (Exception ex) {
                    ex.printStackTrace();
                }

                Intent contentSelectionIntent = new Intent(Intent.ACTION_GET_CONTENT);
                contentSelectionIntent.addCategory(Intent.CATEGORY_OPENABLE);
                contentSelectionIntent.setType("*/*");

                Intent[] intentArray;
                if (takePictureIntent != null) {
                    intentArray = new Intent[]{takePictureIntent};
                } else {
                    intentArray = new Intent[0];
                }

                Intent chooserIntent = new Intent(Intent.ACTION_CHOOSER);
                chooserIntent.putExtra(Intent.EXTRA_INTENT, contentSelectionIntent);
                chooserIntent.putExtra(Intent.EXTRA_TITLE, "Select File or Camera");
                chooserIntent.putExtra(Intent.EXTRA_INITIAL_INTENTS, intentArray);

                startActivityForResult(chooserIntent, FILE_CHOOSER_REQUEST_CODE);
                return true;
            }

            // Fullscreen video
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                customViewContainer.addView(view);
                customViewContainer.setVisibility(View.VISIBLE);
                webView.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                customViewContainer.removeView(customView);
                customView = null;
                customViewContainer.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
                if (customViewCallback != null) {
                    customViewCallback.onCustomViewHidden();
                }
            }
        });
    }

    private boolean handleUrlScheme(String url) {
        if (url == null) return false;
        if (url.startsWith("http://") || url.startsWith("https://")) {
            return false; // let webView load normal web pages
        }

        try {
            if (url.startsWith("tel:")) {
                Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse(url));
                startActivity(intent);
                return true;
            } else if (url.startsWith("mailto:")) {
                Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse(url));
                startActivity(intent);
                return true;
            } else if (url.startsWith("sms:")) {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(intent);
                return true;
            } else if (url.startsWith("whatsapp://") || url.contains("wa.me")) {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(intent);
                return true;
            } else if (url.startsWith("intent://")) {
                Intent intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                if (intent != null) {
                    if (getPackageManager().resolveActivity(intent, 0) != null) {
                        startActivity(intent);
                        return true;
                    }
                    String fallbackUrl = intent.getStringExtra("browser_fallback_url");
                    if (fallbackUrl != null) {
                        webView.loadUrl(fallbackUrl);
                        return true;
                    }
                }
            } else {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(intent);
                return true;
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        return true;
    }

    private File createImageFile() throws IOException {
        String timeStamp = new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.getDefault()).format(new Date());
        String imageFileName = "IMG_" + timeStamp + "_";
        File storageDir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        return File.createTempFile(imageFileName, ".jpg", storageDir);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST_CODE) {
            if (fileUploadCallback == null) return;
            Uri[] results = null;

            if (resultCode == Activity.RESULT_OK) {
                if (data == null || data.getData() == null) {
                    if (cameraPhotoPath != null) {
                        results = new Uri[]{Uri.parse(cameraPhotoPath)};
                    }
                } else {
                    String dataString = data.getDataString();
                    if (dataString != null) {
                        results = new Uri[]{Uri.parse(dataString)};
                    }
                }
            }
            fileUploadCallback.onReceiveValue(results);
            fileUploadCallback = null;
        } else {
            super.onActivityResult(requestCode, resultCode, data);
        }
    }

    private void setupOfflineHandling() {
        btnRetry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                retryLoading();
            }
        });
    }

    private void retryLoading() {
        if (NetworkUtils.isNetworkAvailable(this)) {
            showOfflineScreen(false);
            if (webView.getUrl() != null && !webView.getUrl().isEmpty()) {
                webView.reload();
            } else {
                webView.loadUrl(TARGET_URL);
            }
        } else {
            Toast.makeText(this, "Still offline. Please check your internet connection.", Toast.LENGTH_SHORT).show();
        }
    }

    private void showOfflineScreen(boolean show) {
        if (show) {
            layoutOffline.setVisibility(View.VISIBLE);
            webView.setVisibility(View.GONE);
        } else {
            layoutOffline.setVisibility(View.GONE);
            webView.setVisibility(View.VISIBLE);
        }
    }

    // Smart Hardware Back Navigation - 100% Native Feel
    @Override
    public void onBackPressed() {
        if (customView != null) {
            // Exit fullscreen video
            if (webView.getWebChromeClient() != null) {
                webView.getWebChromeClient().onHideCustomView();
            }
            return;
        }

        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            if (!ENABLE_DOUBLE_BACK_EXIT) {
                super.onBackPressed();
                return;
            }

            if (backPressedTime + 2000 > System.currentTimeMillis()) {
                if (exitToast != null) exitToast.cancel();
                super.onBackPressed();
            } else {
                exitToast = Toast.makeText(this, EXIT_TOAST_MESSAGE, Toast.LENGTH_SHORT);
                exitToast.show();
                backPressedTime = System.currentTimeMillis();
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null) {
            String notificationUrl = intent.getStringExtra("notification_url");
            if (notificationUrl != null && !notificationUrl.isEmpty() && webView != null) {
                webView.loadUrl(resolveNotificationUrl(notificationUrl));
            }
        }
    }

    private String resolveNotificationUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) return TARGET_URL;
        if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
            return rawUrl;
        }
        try {
            Uri base = Uri.parse(TARGET_URL);
            String origin = base.getScheme() + "://" + base.getAuthority();
            if (!rawUrl.startsWith("/")) rawUrl = "/" + rawUrl;
            return origin + rawUrl;
        } catch (Exception e) {
            return TARGET_URL;
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        try {
            unregisterReceiver(networkReceiver);
        } catch (Exception ignored) {}
        if (webView != null) {
            webView.destroy();
        }
    }

    /**
     * JavaScript Bridge exposed to WebView as window.AppForgeNative
     */
    public class AppForgeNativeBridge {
        @android.webkit.JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @android.webkit.JavascriptInterface
        public void registerUser(final String userId) {
            registerUser(userId, "");
        }

        @android.webkit.JavascriptInterface
        public void registerUser(final String userId, final String endpoint) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    NotificationHelper.registerUser(MainActivity.this, userId, endpoint);
                    // Trigger immediate check
                    NotificationService.enqueueWork(MainActivity.this);
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void logoutUser() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    NotificationHelper.logoutUser(MainActivity.this);
                }
            });
        }

        @android.webkit.JavascriptInterface
        public String getUserId() {
            return NotificationHelper.getUserId(MainActivity.this);
        }

        @android.webkit.JavascriptInterface
        public void postNotification(final String title, final String message, final String clickUrl) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    NotificationHelper.showNotification(MainActivity.this, title, message, clickUrl, (int) (System.currentTimeMillis() % 100000));
                }
            });
        }
    }
}

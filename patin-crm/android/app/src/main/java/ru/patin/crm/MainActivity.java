package ru.patin.crm;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import com.journeyapps.barcodescanner.ScanContract;
import com.journeyapps.barcodescanner.ScanOptions;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Оболочка приложения: показывает веб-часть из assets и даёт ей то, чего нет в браузере, —
 * сканер штрихкодов, камеру, отпечаток пальца, печать и сохранение файлов.
 * Данные магазина хранятся внутри WebView (IndexedDB) и наружу не передаются.
 */
public class MainActivity extends AppCompatActivity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/index.html";

    private LinearLayout root;
    private View topBar;
    private View bottomBar;
    private WebView web;
    private WebView printView;

    /* сканер */
    private String scanCb;
    private ActivityResultLauncher<ScanOptions> scanLauncher;

    /* выбор файла или фото для <input type="file"> */
    private ValueCallback<Uri[]> fileCb;
    private boolean chooserImage;
    private boolean chooserMulti;
    private File cameraFile;
    private Uri cameraUri;
    private ActivityResultLauncher<Intent> chooserLauncher;
    private ActivityResultLauncher<String> cameraPermLauncher;

    /* сохранение файла, собранного веб-частью по кускам */
    private static final class SaveJob {
        File file;
        FileOutputStream out;
        String name;
        String mime;
        boolean failed;
    }

    private final Map<String, SaveJob> saveJobs = new HashMap<>();
    private int saveSeq;
    private SaveJob pendingSave;
    private String pendingSaveCb;
    private ActivityResultLauncher<Intent> saveLauncher;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        scanLauncher = registerForActivityResult(new ScanContract(), result -> {
            String cb = scanCb;
            scanCb = null;
            String code = result == null || result.getContents() == null ? "" : result.getContents();
            resolve(cb, JSONObject.quote(code));
        });
        chooserLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::onChooserResult);
        cameraPermLauncher = registerForActivityResult(new ActivityResultContracts.RequestPermission(), this::openChooser);
        saveLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::onSaveResult);

        buildLayout();
        setupWebView();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                web.evaluateJavascript(
                        "(function(){try{return !!(window.PatinBridge&&PatinBridge.back())}catch(e){return false}})()",
                        handled -> {
                            if (!"true".equals(handled)) moveTaskToBack(true);
                        });
            }
        });

        web.loadUrl(START);
    }

    /* ---------- окно: цветные полосы под системными панелями и клавиатурой ---------- */

    private void buildLayout() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 26) getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);

        int bg = Color.parseColor("#12201A");
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(bg);

        topBar = new View(this);
        topBar.setBackgroundColor(bg);
        root.addView(topBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));

        web = new WebView(this);
        web.setBackgroundColor(bg);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        bottomBar = new View(this);
        bottomBar.setBackgroundColor(bg);
        root.addView(bottomBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));

        setContentView(root);

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            setHeight(topBar, bars.top);
            setHeight(bottomBar, Math.max(bars.bottom, ime.bottom));
            root.setPadding(bars.left, 0, bars.right, 0);
            return WindowInsetsCompat.CONSUMED;
        });
    }

    private static void setHeight(View v, int px) {
        ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp.height != px) {
            lp.height = px;
            v.setLayoutParams(lp);
        }
    }

    private static boolean isLight(int color) {
        double l = (0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color)) / 255.0;
        return l > 0.6;
    }

    private void applyBars(int status, int nav) {
        topBar.setBackgroundColor(status);
        bottomBar.setBackgroundColor(nav);
        root.setBackgroundColor(nav);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
        c.setAppearanceLightStatusBars(isLight(status));
        c.setAppearanceLightNavigationBars(isLight(nav));
    }

    /* ---------- WebView ---------- */

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setGeolocationEnabled(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setSaveFormData(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);

        final WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.addJavascriptInterface(new Bridge(), "PatinNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assets.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost())) return false;
                /* всё постороннее открывается не внутри приложения, а в браузере или звонилке */
                String scheme = u.getScheme() == null ? "" : u.getScheme();
                if (scheme.equals("https") || scheme.equals("http") || scheme.equals("tel") || scheme.equals("mailto")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, u));
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, R.string.no_app, Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                /* системе не хватило памяти и она выгрузила страницу: пересоздаём экран, данные в базе целы */
                if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                recreate();
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = callback;
                chooserImage = false;
                String[] types = params.getAcceptTypes();
                if (types != null) {
                    for (String t : types) {
                        if (t != null && t.startsWith("image/")) chooserImage = true;
                    }
                }
                chooserMulti = params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                boolean hasCamera = getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY);
                if (chooserImage && hasCamera
                        && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    /* разрешение на камеру объявлено в манифесте, поэтому без него съёмка не запустится */
                    cameraPermLauncher.launch(Manifest.permission.CAMERA);
                } else {
                    openChooser(chooserImage && hasCamera);
                }
                return true;
            }
        });
    }

    /* ---------- выбор файла или фото ---------- */

    private void openChooser(boolean withCamera) {
        if (fileCb == null) return;
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType(chooserImage ? "image/*" : "*/*");
        if (chooserMulti) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        Intent chooser = Intent.createChooser(pick, getString(chooserImage ? R.string.pick_photo : R.string.pick_file));

        cameraFile = null;
        cameraUri = null;
        if (chooserImage && withCamera) {
            try {
                File dir = new File(getCacheDir(), "camera");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                File[] old = dir.listFiles();
                long hourAgo = System.currentTimeMillis() - 3600_000L;
                if (old != null) {
                    for (File f : old) {
                        //noinspection ResultOfMethodCallIgnored
                        if (f.lastModified() < hourAgo) f.delete();
                    }
                }
                cameraFile = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
                cameraUri = FileProvider.getUriForFile(this, getPackageName() + ".files", cameraFile);
                Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                cam.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                cam.setClipData(ClipData.newRawUri("", cameraUri));
                cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
            } catch (Exception e) {
                cameraFile = null;
                cameraUri = null;
            }
        }
        try {
            chooserLauncher.launch(chooser);
        } catch (ActivityNotFoundException e) {
            finishChooser(null);
            Toast.makeText(this, R.string.no_app, Toast.LENGTH_SHORT).show();
        }
    }

    private void onChooserResult(ActivityResult result) {
        Uri[] uris = null;
        if (result.getResultCode() == Activity.RESULT_OK) {
            Intent data = result.getData();
            ClipData clip = data == null ? null : data.getClipData();
            if (data != null && data.getData() != null) {
                uris = new Uri[]{data.getData()};
            } else if (clip != null && clip.getItemCount() > 0
                    && !(clip.getItemCount() == 1 && clip.getItemAt(0).getUri() != null && clip.getItemAt(0).getUri().equals(cameraUri))) {
                uris = new Uri[clip.getItemCount()];
                for (int i = 0; i < uris.length; i++) uris[i] = clip.getItemAt(i).getUri();
            } else if (cameraFile != null && cameraFile.length() > 0) {
                uris = new Uri[]{cameraUri};
            }
        }
        finishChooser(uris);
    }

    private void finishChooser(@Nullable Uri[] uris) {
        if (fileCb != null) fileCb.onReceiveValue(uris);
        fileCb = null;
    }

    /* ---------- сохранение файла через системное окно «Сохранить как» ---------- */

    private void onSaveResult(ActivityResult result) {
        final SaveJob job = pendingSave;
        final String cb = pendingSaveCb;
        pendingSave = null;
        pendingSaveCb = null;
        if (job == null) return;
        Intent data = result.getData();
        final Uri uri = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
        if (uri == null) {
            //noinspection ResultOfMethodCallIgnored
            job.file.delete();
            resolve(cb, "\"\"");
            return;
        }
        new Thread(() -> {
            boolean ok = false;
            try (InputStream in = new FileInputStream(job.file);
                 OutputStream out = getContentResolver().openOutputStream(uri, "w")) {
                if (out != null) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    out.flush();
                    ok = true;
                }
            } catch (Exception e) {
                ok = false;
            }
            //noinspection ResultOfMethodCallIgnored
            job.file.delete();
            resolve(cb, ok ? "\"ok\"" : "\"\"");
        }).start();
    }

    /* ---------- ответы веб-части ---------- */

    private void resolve(@Nullable String cb, String jsonValue) {
        if (cb == null || !cb.matches("cb[0-9]{1,9}")) return;
        final String js = "window.PatinBridge&&PatinBridge.resolve('" + cb + "'," + jsonValue + ")";
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    private boolean systemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    @Override
    public void onConfigurationChanged(@NonNull Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean dark = (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        if (web != null) web.evaluateJavascript("window.PatinBridge&&PatinBridge.setSystemDark(" + dark + ")", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (fileCb != null) {
            fileCb.onReceiveValue(null);
            fileCb = null;
        }
        if (printView != null) {
            printView.destroy();
            printView = null;
        }
        if (web != null) {
            if (web.getParent() instanceof ViewGroup) ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /* ---------- мост: методы, которые вызывает веб-часть (window.PatinNative) ---------- */

    public final class Bridge {

        /** Сканер штрихкода: возвращает прочитанный код или пустую строку. */
        @JavascriptInterface
        public void scan(final String cb) {
            runOnUiThread(() -> {
                if (scanCb != null) resolve(scanCb, "\"\"");
                scanCb = cb;
                try {
                    ScanOptions o = new ScanOptions();
                    o.setDesiredBarcodeFormats(ScanOptions.ALL_CODE_TYPES);
                    o.setPrompt(getString(R.string.scan_prompt));
                    o.setBeepEnabled(true);
                    o.setBarcodeImageEnabled(false);
                    o.setOrientationLocked(true);
                    scanLauncher.launch(o);
                } catch (Exception e) {
                    scanCb = null;
                    resolve(cb, "\"\"");
                }
            });
        }

        @JavascriptInterface
        public void biometricAvailable(String cb) {
            boolean ok;
            try {
                ok = BiometricManager.from(MainActivity.this)
                        .canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS;
            } catch (Exception e) {
                ok = false;
            }
            resolve(cb, ok ? "true" : "false");
        }

        @JavascriptInterface
        public void biometric(final String cb, final String title) {
            runOnUiThread(() -> {
                try {
                    BiometricPrompt prompt = new BiometricPrompt(MainActivity.this, ContextCompat.getMainExecutor(MainActivity.this),
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult r) {
                                    resolve(cb, "true");
                                }

                                @Override
                                public void onAuthenticationError(int code, @NonNull CharSequence msg) {
                                    resolve(cb, "false");
                                }
                            });
                    BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                            .setTitle(title == null || title.isEmpty() ? getString(R.string.app_name) : title)
                            .setNegativeButtonText(getString(R.string.cancel))
                            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                            .build();
                    prompt.authenticate(info);
                } catch (Exception e) {
                    resolve(cb, "false");
                }
            });
        }

        /** Начало сохранения файла: возвращает метку, по которой передаются куски. */
        @JavascriptInterface
        public void fileBegin(String cb, String name, String mime) {
            String token = "";
            try {
                File dir = new File(getCacheDir(), "out");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                SaveJob job = new SaveJob();
                synchronized (saveJobs) {
                    token = "f" + (++saveSeq);
                    job.file = new File(dir, token + ".tmp");
                    job.out = new FileOutputStream(job.file, false);
                    job.name = name == null || name.isEmpty() ? "patin.txt" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
                    job.mime = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
                    saveJobs.put(token, job);
                }
            } catch (Exception e) {
                token = "";
            }
            resolve(cb, JSONObject.quote(token));
        }

        @JavascriptInterface
        public void fileChunk(String token, String base64) {
            SaveJob job;
            synchronized (saveJobs) {
                job = saveJobs.get(token);
            }
            if (job == null || job.failed) return;
            try {
                job.out.write(Base64.decode(base64, Base64.DEFAULT));
            } catch (Exception e) {
                job.failed = true;
            }
        }

        /** Конец файла: показывает окно выбора места и отвечает "ok" либо пустой строкой. */
        @JavascriptInterface
        public void fileEnd(final String cb, String token) {
            final SaveJob job;
            synchronized (saveJobs) {
                job = saveJobs.remove(token);
            }
            if (job == null) {
                resolve(cb, "\"\"");
                return;
            }
            try {
                job.out.flush();
                job.out.close();
            } catch (Exception e) {
                job.failed = true;
            }
            runOnUiThread(() -> {
                if (job.failed || pendingSave != null) {
                    //noinspection ResultOfMethodCallIgnored
                    job.file.delete();
                    resolve(cb, "\"\"");
                    return;
                }
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(job.mime);
                i.putExtra(Intent.EXTRA_TITLE, job.name);
                pendingSave = job;
                pendingSaveCb = cb;
                try {
                    saveLauncher.launch(i);
                } catch (ActivityNotFoundException e) {
                    pendingSave = null;
                    pendingSaveCb = null;
                    //noinspection ResultOfMethodCallIgnored
                    job.file.delete();
                    resolve(cb, "\"\"");
                    Toast.makeText(MainActivity.this, R.string.no_app, Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void share(final String title, final String text) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                if (title != null && !title.isEmpty()) i.putExtra(Intent.EXTRA_SUBJECT, title);
                i.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                try {
                    startActivity(Intent.createChooser(i, getString(R.string.share)));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, R.string.no_app, Toast.LENGTH_SHORT).show();
                }
            });
        }

        /** Печать готовой страницы документа (договор, чек, бирки) через системную печать. */
        @JavascriptInterface
        public void print(final String title, final String html) {
            runOnUiThread(() -> {
                try {
                    if (printView != null) printView.destroy();
                    final String jobName = getString(R.string.app_name) + " — " + (title == null || title.isEmpty() ? "документ" : title);
                    final WebView pv = new WebView(MainActivity.this);
                    printView = pv;
                    pv.getSettings().setJavaScriptEnabled(false);
                    pv.getSettings().setAllowFileAccess(false);
                    pv.getSettings().setAllowContentAccess(false);
                    pv.getSettings().setBlockNetworkLoads(true);
                    pv.setWebViewClient(new WebViewClient() {
                        private boolean done;

                        @Override
                        public void onPageFinished(WebView view, String url) {
                            if (done) return;
                            done = true;
                            try {
                                PrintManager pm = (PrintManager) MainActivity.this.getSystemService(Context.PRINT_SERVICE);
                                pm.print(jobName, view.createPrintDocumentAdapter(jobName), new PrintAttributes.Builder().build());
                            } catch (Exception e) {
                                Toast.makeText(MainActivity.this, R.string.print_failed, Toast.LENGTH_LONG).show();
                            }
                        }
                    });
                    pv.loadDataWithBaseURL(null, html == null ? "" : html, "text/html", "UTF-8", null);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, R.string.print_failed, Toast.LENGTH_LONG).show();
                }
            });
        }

        /** Цвета системных панелей под текущую тему оформления. */
        @JavascriptInterface
        public void setBars(String statusColor, String navColor, boolean dark) {
            final int status;
            final int nav;
            try {
                status = Color.parseColor(statusColor);
                nav = Color.parseColor(navColor);
            } catch (Exception e) {
                return;
            }
            runOnUiThread(() -> applyBars(status, nav));
        }

        @JavascriptInterface
        public boolean isSystemDark() {
            return systemDark();
        }
    }
}

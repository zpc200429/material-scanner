package app.materialscanner.pdf;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class ScannerActivity extends Activity {
      private static final String ORIGIN = "https://appassets.androidplatform.net";
      private static final String HOME = ORIGIN + "/app/index.html";
      private static final int PICK_IMAGES = 1;
      private static final int CREATE_PDF = 2;
      private static final int CAMERA_PERMISSION = 3;
      private static final Map<String, String> ASSETS = new HashMap<>();

    static {
              ASSETS.put("index.html", "text/html");
              ASSETS.put("style.css", "text/css");
              ASSETS.put("scan.js", "text/javascript");
              ASSETS.put("app.js", "text/javascript");
              ASSETS.put("install.js", "text/javascript");
              ASSETS.put("app.webmanifest", "application/manifest+json");
              ASSETS.put("icon.svg", "image/svg+xml");
    }

    private final ExecutorService files = Executors.newSingleThreadExecutor();
      private WebView web;
      private ValueCallback<Uri[]> imageCallback;
      private PermissionRequest cameraRequest;
      private byte[] pendingSave;

    @Override
      public void onCreate(Bundle state) {
                super.onCreate(state);
                getWindow().setStatusBarColor(Color.rgb(53, 36, 56));
                getWindow().setNavigationBarColor(Color.rgb(53, 36, 56));
                web = new WebView(this);
                web.setBackgroundColor(Color.rgb(247, 244, 239));
                web.getSettings().setJavaScriptEnabled(true);
                web.getSettings().setAllowFileAccess(false);
                web.getSettings().setAllowContentAccess(true);
                web.getSettings().setSupportMultipleWindows(false);
                web.addJavascriptInterface(new PdfBridge(), "MaterialScannerAndroid");
                web.setWebViewClient(new WebViewClient() {
                              @Override
                              public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                                                return !HOME.equals(request.getUrl().toString());
                              }

                                                 @Override
                              public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                                                Uri uri = request.getUrl();
                                                String path = uri.getPath();
                                                if (isLocal(uri) && path != null && path.startsWith("/app/")) {
                                                                      String file = path.substring("/app/".length());
                                                                      String mime = ASSETS.get(file);
                                                                      if (mime != null) {
                                                                                                try {
                                                                                                                              return new WebResourceResponse(mime, mime.equals("image/png") ? null : "UTF-8",
                                                                                                                                                                                             200, "OK", Collections.singletonMap("Content-Security-Policy",
                                                                                                                                                                                                                                                                     "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src blob:; manifest-src 'self'"),
                                                                                                                                  getAssets().open("web/" + file));
                                                                                                  } catch (IOException ignored) { }
                                                                      }
                                                }
                                                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                                                                                                   Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
                              }
                });
                web.setWebChromeClient(new WebChromeClient() {
                              @Override
                              public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams options) {
                                                if (imageCallback != null) imageCallback.onReceiveValue(null);
                                                imageCallback = callback;
                                                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                                                intent.addCategory(Intent.CATEGORY_OPENABLE);
                                                intent.setType("image/*");
                                                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, options.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                                                try {
                                                                      startActivityForResult(intent, PICK_IMAGES);
                                                } catch (ActivityNotFoundException error) {
                                                                      imageCallback = null;
                                                                      callback.onReceiveValue(null);
                                                                      toast("此设备无法打开图片选择器。");
                                                }
                                                return true;
                              }

                                                   @Override
                              public void onPermissionRequest(PermissionRequest request) {
                                                runOnUiThread(() -> requestCamera(request));
                              }

                                                   @Override
                              public void onPermissionRequestCanceled(PermissionRequest request) {
                                                runOnUiThread(() -> {
                                                                      if (cameraRequest == request) cameraRequest = null;
                                                });
                              }
                });
                setContentView(web);
                web.loadUrl(HOME);
      }

    private static boolean isLocal(Uri origin) {
              return "https".equals(origin.getScheme()) && "appassets.androidplatform.net".equals(origin.getAuthority());
    }

    private void requestCamera(PermissionRequest request) {
              String[] resources = request.getResources();
              if (!isLocal(request.getOrigin()) || resources.length != 1 ||
                              !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]) || cameraRequest != null) {
                            request.deny();
              } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                            request.grant(resources);
              } else {
                            cameraRequest = request;
                            requestPermissions(new String[] { Manifest.permission.CAMERA }, CAMERA_PERMISSION);
              }
    }

    @Override
      public void onRequestPermissionsResult(int code, String[] permissions, int[] grants) {
                super.onRequestPermissionsResult(code, permissions, grants);
                if (code != CAMERA_PERMISSION || cameraRequest == null) return;
                PermissionRequest request = cameraRequest;
                cameraRequest = null;
                if (grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED) {
                              request.grant(request.getResources());
                } else {
                              request.deny();
                }
      }

    @Override
      protected void onActivityResult(int code, int result, Intent data) {
                super.onActivityResult(code, result, data);
                if (code == PICK_IMAGES && imageCallback != null) {
                              ValueCallback<Uri[]> callback = imageCallback;
                              imageCallback = null;
                              callback.onReceiveValue(result == RESULT_OK ? selectedImages(data) : null);
                } else if (code == CREATE_PDF) {
                              byte[] pdf = pendingSave;
                              pendingSave = null;
                              if (result == RESULT_OK && data != null && data.getData() != null && pdf != null) {
                                                Uri target = data.getData();
                                                files.execute(() -> {
                                                                      try (OutputStream out = getContentResolver().openOutputStream(target, "wt")) {
                                                                                                if (out == null) throw new IOException("Missing output stream");
                                                                                                out.write(pdf);
                                                                      } catch (IOException | SecurityException error) {
                                                                                                toast("保存失败，请重新选择保存位置。");
                                                                                                return;
                                                                      }
                                                                      toast("PDF 已保存。");
                                                });
                              }
                }
      }

    private static Uri[] selectedImages(Intent intent) {
              if (intent == null) return null;
              ClipData clip = intent.getClipData();
              if (clip == null) {
                            Uri image = intent.getData();
                            return isContentUri(image) ? new Uri[] { image } : null;
              }
              List<Uri> images = new ArrayList<>();
              for (int i = 0; i < clip.getItemCount(); i++) {
                            Uri image = clip.getItemAt(i).getUri();
                            if (isContentUri(image)) images.add(image);
              }
              return images.isEmpty() ? null : images.toArray(new Uri[0]);
    }

    private static boolean isContentUri(Uri uri) {
              return uri != null && "content".equals(uri.getScheme());
    }

    private void openSaveDialog(String name, byte[] pdf) {
              if (isFinishing() || isDestroyed() || pendingSave != null) return;
              pendingSave = pdf;
              Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
              intent.addCategory(Intent.CATEGORY_OPENABLE);
              intent.setType("application/pdf");
              intent.putExtra(Intent.EXTRA_TITLE, name);
              try {
                            startActivityForResult(intent, CREATE_PDF);
              } catch (ActivityNotFoundException error) {
                            pendingSave = null;
                            toast("此设备无法打开文件保存器。");
              }
    }

    private void openShareDialog(Uri uri) {
              if (isFinishing() || isDestroyed()) return;
              Intent intent = new Intent(Intent.ACTION_SEND);
              intent.setType("application/pdf");
              intent.putExtra(Intent.EXTRA_STREAM, uri);
              intent.setClipData(ClipData.newRawUri("PDF", uri));
              intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
              try {
                            startActivity(Intent.createChooser(intent, "分享 PDF"));
              } catch (ActivityNotFoundException error) {
                            toast("无法打开分享菜单，请先保存 PDF。");
              }
    }

    private void toast(String text) {
              runOnUiThread(() -> {
                            if (!isFinishing() && !isDestroyed()) Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
              });
    }

    public final class PdfBridge {
              @JavascriptInterface
              public void exportPdf(String action, String name, String encoded) {
                            if (isFinishing() || isDestroyed() || encoded == null ||
                                                (!"save".equals(action) && !"share".equals(action))) return;
                            if (encoded.length() > 140_000_000) {
                                              toast("文件过大，请降低导出大小上限后重试。");
                                              return;
                            }
                            String safeName = name == null ? "扫描材料.pdf" :
                                              name.replace('/', '_').replace((char) 92, '_').replaceAll("\\p{Cntrl}", "_");
                            files.execute(() -> {
                                              try {
                                                                    byte[] pdf = Base64.decode(encoded, Base64.DEFAULT);
                                                                    if (pdf.length < 5 || pdf[0] != '%' || pdf[1] != 'P' ||
                                                                                                pdf[2] != 'D' || pdf[3] != 'F' || pdf[4] != '-') throw new IOException("Invalid PDF");
                                                                    if ("save".equals(action)) {
                                                                                              runOnUiThread(() -> openSaveDialog(safeName, pdf));
                                                                    } else {
                                                                                              Uri uri = PdfShareProvider.stage(ScannerActivity.this, safeName, pdf);
                                                                                              runOnUiThread(() -> openShareDialog(uri));
                                                                    }
                                              } catch (IllegalArgumentException | IOException error) {
                                                                    toast("PDF 导出失败，请重试。");
                                              }
                            });
              }
    }

    @Override
      public void onBackPressed() {
                web.evaluateJavascript("(() => { const dialog = document.querySelector('dialog[open]'); if (!dialog) return false; dialog.close(); return true; })()",
                                                   (handled) -> { if (!"true".equals(handled)) finish(); });
      }

    @Override
      protected void onDestroy() {
                if (imageCallback != null) imageCallback.onReceiveValue(null);
                if (cameraRequest != null) cameraRequest.deny();
                files.shutdown();
                if (web != null) {
                              setContentView(new android.widget.FrameLayout(this));
                              web.destroy();
                }
                super.onDestroy();
      }
}

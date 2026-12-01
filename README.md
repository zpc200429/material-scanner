# 材料扫描器 · 星球版 v1.2.2

一款**纯本地运行**的材料整理工具：拍照 / 导入图片 → 裁边、旋转、排序 → 按要求压缩并导出 PDF。所有图像处理都在浏览器里完成，文件不上传服务器。

## 功能

- 图片导入（拍照、拖拽、选择文件），实时预览页面清单
- - 页面编辑：裁边、旋转、排序、删除
  - - 按提交要求压缩并导出 PDF
    - - PWA：可添加到手机主屏幕，支持离线打开界面
      - - 深色霓虹绿早期版本 → 治愈星球蓝 v1.2.2（当前版本）
       
        - ## 在线体验
       
        - 访问地址：`https://zpc200429.github.io/material-scanner/`
       
        - 若使用独立仓库托管，需在 **Settings → Pages → Build and deployment** 中把 Source 设为 **Deploy from a branch**、Branch 选 `main`、目录选 `/ (root)`；若作为 `zpc200429.github.io` 站点的子目录发布，则无需额外设置，推送后自动上线。
       
        - ## 本地运行
       
        - ```bash
          python3 -m http.server 8000
          ```

          浏览器打开 `http://localhost:8000`。不要直接用 `file://` 打开——Service Worker 需要 http(s) 环境。

          ## 目录结构

          - `index.html` / `style.css` / `app.js` / `scan.js`：Web 应用主体
          - - `install.js` / `service-worker.js`：PWA 安装与界面离线缓存（用户图片与 PDF 从不进缓存）
            - - `app.webmanifest` / `icon.svg`：PWA 清单与矢量图标
              - - `android/`：Android WebView 壳源码（`AndroidManifest.xml`、`ScannerActivity.java`、`PdfShareProvider.java`、`build.ps1`）
               
                - ## Android 打包说明
               
                - `android/build.ps1` 使用本机 Android SDK 的 `aapt2` / `zipalign` / `apksigner` 构建。签名密钥不随仓库分发；首次构建会生成新密钥，若在已有设备上覆盖安装，需要沿用原签名证书。
               
                - ## 隐私
               
                - 无后端、无账号、无统计。图片与生成的 PDF 只留在你的设备上。
               
                - ---

                小小怪下士 🎖️ · 为大大怪将军整理
                

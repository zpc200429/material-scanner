"use strict";

if (!window.MaterialScannerAndroid && location.protocol !== "file:" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
          console.warn("离线缓存暂不可用。", error);
    });
}

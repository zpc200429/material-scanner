"use strict";

const $ = (id) => document.getElementById(id);
const pages = [];
let busy = false;
let result;
let previewIndex = 0;
let previewUrl;
let crop;
let dragged;
let cameraStream;
let cameraCount = 0;

function message(value) { $("status").textContent = value; }

function button(text, click, label = text, disabled = false) {
    const element = document.createElement("button");
    element.textContent = text;
    element.setAttribute("aria-label", label);
    element.disabled = disabled;
    element.addEventListener("click", click);
    return element;
}

function invalidate() {
    result = undefined;
    $("result").hidden = true;
    if ($("preview-dialog").open) $("preview-dialog").close();
}

function refresh() {
    $("count").textContent = pages.length + " 页";
    $("hero-count").textContent = pages.length;
    $("page-list").hidden = !pages.length;
    $("drop").hidden = !!pages.length;
    $("generate").disabled = busy || !pages.length;
    for (const id of ["choose", "camera", "sample", "limit", "custom", "uniform-size", "paper-size", "paper-orientation", "paper-width", "paper-height"]) $(id).disabled = busy;
    $("page-list").replaceChildren(...pages.map((page, index) => {
          const row = document.createElement("li");
          row.className = "page-row";
          row.draggable = !busy;
          const thumbnail = document.createElement("img");
          thumbnail.src = page.thumbnail;
          thumbnail.alt = "";
          thumbnail.draggable = false;
          const body = document.createElement("div");
          const title = document.createElement("strong");
          title.textContent = (index + 1) + ". " + page.name;
          title.title = page.name;
          const actions = document.createElement("div");
          actions.className = "page-controls";
          actions.append(
                  button("裁边", () => openCrop(page), "调整第 " + (index + 1) + " 页裁边", busy),
                  button("旋转", () => {
                            page.rotation = (page.rotation + 1) % 4;
                            updateThumbnail(page);
                            invalidate();
                            refresh();
                  }, "旋转第 " + (index + 1) + " 页", busy),
                  button("上移", () => move(page, index - 1), "上移第 " + (index + 1) + " 页", busy || index === 0),
                  button("下移", () => move(page, index + 1), "下移第 " + (index + 1) + " 页", busy || index === pages.length - 1),
                  button("删除", () => {
                            pages.splice(index, 1);
                            invalidate();
                            refresh();
                            message("已移除 " + page.name + "。");
                  }, "删除第 " + (index + 1) + " 页", busy)
                );
          row.addEventListener("dragstart", (event) => {
                  dragged = page;
                  event.dataTransfer.setData("text/plain", String(index));
                  event.dataTransfer.effectAllowed = "move";
          });
          row.addEventListener("dragend", () => { dragged = undefined; row.classList.remove("drag-over"); });
          row.addEventListener("dragover", (event) => {
                  if (!dragged || busy || dragged === page) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  row.classList.add("drag-over");
          });
          row.addEventListener("dragleave", (event) => {
                  if (!row.contains(event.relatedTarget)) row.classList.remove("drag-over");
          });
          row.addEventListener("drop", (event) => {
                  if (!dragged) return;
                  event.preventDefault();
                  event.stopPropagation();
                  move(dragged, index);
                  dragged = undefined;
          });
          body.append(title, actions);
          row.append(thumbnail, body);
          return row;
    }));
}

function move(page, target) {
    const index = pages.indexOf(page);
    if (busy || index < 0 || index === target || target < 0 || target >= pages.length) return;
    pages.splice(index, 1);
    pages.splice(target, 0, page);
    invalidate();
    refresh();
    message("已移到第 " + (target + 1) + " 页。");
}

function updateThumbnail(page) {
    page.thumbnail = renderPage(page.corrected, page.rotation, 128).toDataURL("image/jpeg", 0.8);
}

function addPage(source, name) {
    const image = renderPage(source, 0, 2400);
    const points = findPage(image);
    const page = { image, name, points, corrected: correctedPage(image, points), rotation: 0 };
    updateThumbnail(page);
    pages.push(page);
}

async function openImage(file) {
    const url = URL.createObjectURL(file);
    try {
          const image = new Image();
          image.src = url;
          await image.decode();
          return image;
    } finally {
          URL.revokeObjectURL(url);
    }
}

async function importFiles(files) {
    if (busy || !files.length) return;
    const previous = pages.length;
    let failed = 0;
    busy = true;
    refresh();
    message("正在导入并查找纸张边缘…");
    try {
          for (const file of files) {
                  try { addPage(await openImage(file), file.name); }
                  catch { failed++; }
          }
          const added = pages.length - previous;
          if (added) invalidate();
          message((added ? "已导入 " + added + " 页。" : "") + (failed ? failed + " 个文件无法读取，请尝试 JPG、PNG 或 WebP。" : ""));
    } finally {
          busy = false;
          refresh();
    }
}

function examplePage(index) {
    const canvas = surface(900, 1150);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#536477";
    ctx.fillRect(0, 0, 900, 1150);
    ctx.translate(450, 575);
    ctx.rotate(index ? -.035 : .045);
    ctx.fillStyle = "#faf9f3";
    ctx.fillRect(-315, -440, 630, 880);
    ctx.fillStyle = "#273654";
    ctx.font = "bold 36px sans-serif";
    ctx.fillText(index ? "提交材料清单" : "报名资料确认页", -255, -345);
    ctx.font = "20px sans-serif";
    ctx.fillText("示例材料  /  SAMPLE DOCUMENT", -255, -295);
    const rows = index ? ["报名表", "资格证明", "其他附件"] : ["报名人", "报名项目", "提交日期"];
    rows.forEach((label, row) => {
          const y = -160 + 100 * row;
          ctx.fillText(label, -250, y);
          ctx.strokeStyle = "#b1b9c8";
          ctx.beginPath();
          ctx.moveTo(-250, y + 23);
          ctx.lineTo(250, y + 23);
          ctx.stroke();
    });
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#9a4145";
    ctx.beginPath();
    ctx.arc(147, 215, 61, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = "#9a4145";
    ctx.fillText("示例印章", 106, 222);
    return canvas;
}

function openCrop(page) {
    const canvas = $("crop-canvas");
    const scale = Math.min(1, 620 / Math.max(page.image.width, page.image.height));
    canvas.width = Math.max(1, Math.round(page.image.width * scale));
    canvas.height = Math.max(1, Math.round(page.image.height * scale));
    crop = { page, points: page.points.map((point) => [...point]), active: -1, selected: 0 };
    paintCrop();
    $("crop-dialog").showModal();
}

function paintCrop() {
    const canvas = $("crop-canvas");
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    ctx.drawImage(crop.page.image, 0, 0, width, height);
    const points = crop.points.map(([x, y]) => [x * (width - 1), y * (height - 1)]);
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#2f79d6";
    ctx.stroke();
    points.forEach(([x, y], index) => {
          ctx.beginPath();
          ctx.arc(x, y, index === crop.selected ? 9 : 7, 0, Math.PI * 2);
          ctx.fillStyle = "#2f79d6";
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.stroke();
    });
}

function cropPointer(event) {
    const rect = $("crop-canvas").getBoundingClientRect();
    const clamp = (value) => Math.max(0, Math.min(1, value));
    return [clamp((event.clientX - rect.left) / rect.width), clamp((event.clientY - rect.top) / rect.height)];
}

function setCorner(index, point) {
    const next = [...crop.points];
    next[index] = point;
    if (validQuad(next)) crop.points = next;
    paintCrop();
}

const cropCanvas = $("crop-canvas");
cropCanvas.addEventListener("pointerdown", (event) => {
    const [x, y] = cropPointer(event);
    const { width, height } = cropCanvas.getBoundingClientRect();
    const distances = crop.points.map(([u, v]) => Math.hypot((x - u) * width, (y - v) * height));
    if (Math.min(...distances) > 36) return;
    crop.selected = crop.active = distances.indexOf(Math.min(...distances));
    cropCanvas.setPointerCapture(event.pointerId);
    paintCrop();
});
cropCanvas.addEventListener("pointermove", (event) => {
    if (crop.active >= 0) setCorner(crop.active, cropPointer(event));
});
cropCanvas.addEventListener("lostpointercapture", () => { if (crop) crop.active = -1; });
cropCanvas.addEventListener("keydown", (event) => {
    if (/^[1-4]$/.test(event.key)) {
          crop.selected = Number(event.key) - 1;
          paintCrop();
          return;
    }
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.025 : 0.005;
    setCorner(crop.selected, crop.points[crop.selected].map((v, i) => Math.max(0, Math.min(1, v + direction[i] * step))));
});
$("reset-crop").onclick = () => { crop.points = wholePage(); paintCrop(); };
$("auto-crop").onclick = () => { crop.points = findPage(crop.page.image); paintCrop(); };
$("cancel-crop").onclick = () => $("crop-dialog").close();
$("apply-crop").onclick = () => {
    crop.page.points = crop.points;
    crop.page.corrected = correctedPage(crop.page.image, crop.points);
    updateThumbnail(crop.page);
    invalidate();
    refresh();
    $("crop-dialog").close();
};

async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
          $("capture").click();
          return;
    }
    cameraCount = 0;
    $("camera-meta").textContent = "将纸张四角对准取景框内。";
    $("take-photo").disabled = true;
    $("camera-dialog").showModal();
    try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
          if (!$("camera-dialog").open) {
                  stream.getTracks().forEach((track) => track.stop());
                  return;
          }
          cameraStream = stream;
          $("camera-video").srcObject = stream;
          await $("camera-video").play();
          $("take-photo").disabled = false;
    } catch {
          if ($("camera-dialog").open) {
                  $("camera-dialog").close();
                  message("无法打开摄像头。可以从相册导入，也可以尝试系统相机。");
                  $("capture").click();
          }
    }
}

$("take-photo").onclick = () => {
    const video = $("camera-video");
    if (!video.videoWidth) return;
    try {
          addPage(video, "扫描照片 " + (cameraCount + 1));
          cameraCount++;
          invalidate();
          refresh();
          $("camera-meta").textContent = "已拍 " + cameraCount + " 页，可以继续拍摄。";
    } catch {
          $("camera-meta").textContent = "未能读取照片，请再拍一次。";
    }
};
$("close-camera").onclick = () => $("camera-dialog").close();
$("camera-dialog").addEventListener("close", () => {
    cameraStream?.getTracks().forEach((track) => track.stop());
    cameraStream = undefined;
    $("camera-video").srcObject = null;
    if (cameraCount) message("已扫描 " + cameraCount + " 页。");
});

function fileSize(bytes) {
    return bytes >= 1000000 ? (bytes / 1000000).toFixed(2) + " MB" : (bytes / 1000).toFixed(1) + " KB";
}
function outputName() {
    const name = $("filename").value.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/\.pdf$/i, "").trim();
    return (name || "扫描材料") + ".pdf";
}

function updatePaperSettings() {
    const enabled = $("uniform-size").checked;
    const size = $("paper-size").value;
    $("paper-settings").hidden = !enabled;
    $("paper-orientation-setting").hidden = !enabled || !size || size === "custom";
    $("custom-paper").hidden = !enabled || size !== "custom";
    invalidate();
}

function readPaper() {
    const size = $("paper-size");
    if (!size.reportValidity()) return null;
    let dimensions;
    let name;
    if (size.value === "custom") {
          const width = $("paper-width"), height = $("paper-height");
          if (!width.reportValidity() || !height.reportValidity()) return null;
          dimensions = [width.valueAsNumber, height.valueAsNumber];
          name = dimensions.join(" × ") + " mm";
    } else {
          const landscape = $("paper-orientation").value === "landscape";
          dimensions = size.value.split(",").map(Number);
          if (landscape) dimensions.reverse();
          name = size.selectedOptions[0].dataset.name + (landscape ? " 横版" : " 竖版");
    }
    const points = dimensions.map((mm) => Number((mm * 72 / 25.4).toFixed(2)));
    return { points, name };
}

function showPreview() {
    if (!result) return;
    previewIndex = 0;
    updatePreview();
    if (!$("preview-dialog").open) $("preview-dialog").showModal();
}

function updatePreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(result.images[previewIndex].blob);
    $("preview-image").src = previewUrl;
    $("preview-image").alt = "压缩后的第 " + (previewIndex + 1) + " 页";
    const stage = $("pdf-preview-stage");
    stage.classList.toggle("fixed-paper", !!result.paper);
    if (result.paper) {
          const [width, height] = result.paper.points;
          stage.style.setProperty("--preview-paper-ratio", width + " / " + height);
          stage.style.setProperty("--preview-paper-vh", (57 * width / height) + "dvh");
          stage.style.setProperty("--preview-paper-px", (520 * width / height) + "px");
    }
    $("preview-meta").textContent = "第 " + (previewIndex + 1) + " / " + result.images.length + " 页 · " + fileSize(result.pdf.size) + (result.paper ? " · " + result.paper.name : "") + (result.strongCompression ? " · 请检查小字清晰度" : "");
    $("prev").disabled = previewIndex === 0;
    $("next").disabled = previewIndex === result.images.length - 1;
}

function savePdf() {
    if (!result?.meetsCap) return;
    if (window.MaterialScannerAndroid) {
          sendAndroidPdf("save");
          return;
    }
    const url = URL.createObjectURL(result.pdf);
    const link = document.createElement("a");
    link.href = url;
    link.download = outputName();
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function sendAndroidPdf(action) {
    const filename = outputName();
    const reader = new FileReader();
    reader.addEventListener("load", () => {
          const encoded = String(reader.result).split(",", 2)[1];
          window.MaterialScannerAndroid.exportPdf(action, filename, encoded);
    });
    reader.addEventListener("error", () => message("无法读取生成的 PDF，请重试。"));
    reader.readAsDataURL(result.pdf);
}

$("generate").onclick = async () => {
    const selected = $("limit").value;
    if (selected === "custom" && (!$("custom").value || !$("custom").reportValidity())) {
          message("请输入 1 到 100000 之间的整数 KB。");
          return;
    }
    const cap = 1000 * Number(selected === "custom" ? $("custom").value : selected);
    const paper = $("uniform-size").checked ? readPaper() : undefined;
    if (paper === null) {
          message("请选择纸张尺寸，或输入有效的自定义宽度和高度。");
          return;
    }
    busy = true;
    invalidate();
    refresh();
    $("generate").textContent = "正在生成…";
    message("正在本机生成 PDF…");
    try {
          result = await exportPages(pages, cap, paper);
          $("summary").textContent = result.images.length + " 页 · " + fileSize(result.pdf.size) +
                  (result.meetsCap ? (cap ? " · 符合大小上限" : "") : " · 超出上限，请调高上限或减少页面");
          $("result").hidden = false;
          $("save").disabled = $("preview-save").disabled = !result.meetsCap;
          $("share").hidden = !result.meetsCap || (!window.MaterialScannerAndroid &&
                                                         !navigator.canShare?.({ files: [new File([result.pdf], outputName(), { type: result.pdf.type })] }));
          message(result.meetsCap ? "PDF 已生成。" : "在当前页数下无法达到目标大小。");
          showPreview();
    } catch {
          invalidate();
          message("PDF 生成失败，请减少页面后重试。");
    } finally {
          busy = false;
          $("generate").textContent = "生成 PDF 并预览";
          refresh();
    }
};

$("prev").onclick = () => { previewIndex--; updatePreview(); };
$("next").onclick = () => { previewIndex++; updatePreview(); };
$("close-preview").onclick = () => $("preview-dialog").close();
$("preview-dialog").addEventListener("close", () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
    $("preview-image").removeAttribute("src");
});
$("preview").onclick = showPreview;
$("save").onclick = $("preview-save").onclick = savePdf;
$("share").onclick = async () => {
    if (!result?.meetsCap) return;
    if (window.MaterialScannerAndroid) {
          sendAndroidPdf("share");
          return;
    }
    const file = new File([result.pdf], outputName(), { type: result.pdf.type });
    try { await navigator.share({ files: [file] }); }
    catch (error) { if (error.name !== "AbortError") message("分享失败，可以先保存 PDF。"); }
};
$("limit").onchange = () => {
    $("custom-label").hidden = $("limit").value !== "custom";
    invalidate();
};
$("custom").oninput = invalidate;
$("uniform-size").onchange = $("paper-size").onchange = updatePaperSettings;
$("paper-orientation").onchange = invalidate;
$("paper-width").oninput = $("paper-height").oninput = invalidate;
$("choose").onclick = () => $("files").click();
$("camera").onclick = openCamera;
for (const id of ["files", "capture"]) {
    $(id).onchange = () => {
          importFiles([...$(id).files]);
          $(id).value = "";
    };
}
const isFileDrag = (event) => event.dataTransfer.types.includes("Files");
document.addEventListener("dragover", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    $("drop").classList.add("over");
});
document.addEventListener("dragleave", (event) => {
    if (!event.relatedTarget) $("drop").classList.remove("over");
});
document.addEventListener("drop", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    $("drop").classList.remove("over");
    importFiles([...event.dataTransfer.files]);
});
$("sample").onclick = () => {
    for (let i = 0; i < 2; i++) addPage(examplePage(i), i ? "示例 · 材料清单" : "示例 · 报名确认页");
    invalidate();
    refresh();
    message("已添加两页示例材料。");
};

// 底部胶囊导航高亮
for (const tab of document.querySelectorAll(".tab")) {
    tab.addEventListener("click", () => {
          for (const item of document.querySelectorAll(".tab")) item.classList.toggle("active", item === tab);
    });
}

// 顶部铃铛：显示当前处理状态
$("notify").onclick = () => {
    message(pages.length
                ? "当前有 " + pages.length + " 页材料待导出。"
                : "暂无材料，导入图片即可开始扫描。");
};

refresh();

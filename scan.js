"use strict";

const wholePage = () => [[0, 0], [1, 0], [1, 1], [0, 1]];

function surface(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
}

function validQuad(points) {
    return points.every(([x, y], i) => {
          const [a, b] = points[(i + 1) % 4];
          const [c, d] = points[(i + 2) % 4];
          return (a - x) * (d - b) - (b - y) * (c - a) > 0.005;
    });
}

function findPage(image) {
    const ratio = 180 / Math.max(image.width, image.height);
    const canvas = surface(image.width * ratio, image.height * ratio);
    const { width, height } = canvas;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const luminance = (i) => 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    const border = [];
    for (let x = 0; x < width; x++) {
          border.push(luminance(4 * x), luminance(4 * ((height - 1) * width + x)));
    }
    for (let y = 0; y < height; y++) {
          border.push(luminance(4 * y * width), luminance(4 * (y * width + width - 1)));
    }
    border.sort((a, b) => a - b);
    const background = border[Math.floor(border.length / 2)];
    if (background > 200) return wholePage();
    const threshold = Math.max(145, background + 45);
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < mask.length; i++) mask[i] = Number(luminance(i * 4) >= threshold);
    const queue = new Int32Array(mask.length);
    let best = [];
    let bestCount = 0;
    for (let start = 0; start < mask.length; start++) {
          if (!mask[start]) continue;
          queue[0] = start;
          mask[start] = 0;
          const corners = [];
          const scores = [Infinity, Infinity, Infinity, Infinity];
          let end = 1;
          for (let i = 0; i < end; i++) {
                  const index = queue[i];
                  const x = index % width;
                  const y = Math.floor(index / width);
                  const nextScores = [x + y, y - x, -x - y, x - y];
                  for (let c = 0; c < 4; c++) {
                            if (nextScores[c] < scores[c]) {
                                        scores[c] = nextScores[c];
                                        corners[c] = [x / Math.max(1, width - 1), y / Math.max(1, height - 1)];
                            }
                  }
                  const neighbors = [x > 0 ? index - 1 : -1, x + 1 < width ? index + 1 : -1, index - width, index + width];
                  for (const neighbor of neighbors) {
                            if (mask[neighbor]) {
                                        mask[neighbor] = 0;
                                        queue[end++] = neighbor;
                            }
                  }
          }
          if (end > bestCount) {
                  bestCount = end;
                  best = corners;
          }
    }
    return bestCount > mask.length * 0.18 && bestCount < mask.length * 0.96 && validQuad(best) ? best : wholePage();
}

function correctedPage(image, points) {
    const uncropped = wholePage();
    if (points.every(([x, y], i) => x === uncropped[i][0] && y === uncropped[i][1])) return image;
    const [a, b, c, d] = points.map(([x, y]) => [x * (image.width - 1), y * (image.height - 1)]);
    const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);
    const width = Math.max(distance(a, b), distance(c, d)) + 1;
    const height = Math.max(distance(a, d), distance(b, c)) + 1;
    const scale = Math.min(1, 2000 / Math.max(width, height));
    const canvas = surface(width * scale, height * scale);
    const input = image.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, image.width, image.height).data;
    const ctx = canvas.getContext("2d");
    const output = ctx.createImageData(canvas.width, canvas.height);
    // Map the output rectangle back onto the four corners of the source photo.
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dx3 = a[0] - b[0] + c[0] - d[0];
    const dy1 = b[1] - c[1], dy2 = d[1] - c[1], dy3 = a[1] - b[1] + c[1] - d[1];
    const determinant = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(determinant) < 0.001) return image;
    const g = (dx3 * dy2 - dx2 * dy3) / determinant;
    const h = (dx1 * dy3 - dx3 * dy1) / determinant;
    const m = b[0] - a[0] + g * b[0], n = d[0] - a[0] + h * d[0];
    const p = b[1] - a[1] + g * b[1], q = d[1] - a[1] + h * d[1];
    for (let y = 0; y < canvas.height; y++) {
          const v = y / Math.max(1, canvas.height - 1);
          for (let x = 0; x < canvas.width; x++) {
                  const u = x / Math.max(1, canvas.width - 1);
                  const divisor = 1 + g * u + h * v;
                  const sx = Math.max(0, Math.min(image.width - 1, (a[0] + m * u + n * v) / divisor));
                  const sy = Math.max(0, Math.min(image.height - 1, (a[1] + p * u + q * v) / divisor));
                  const left = Math.floor(sx), top = Math.floor(sy);
                  const right = Math.min(image.width - 1, left + 1), bottom = Math.min(image.height - 1, top + 1);
                  const fx = sx - left, fy = sy - top;
                  const target = (y * canvas.width + x) * 4;
                  for (let channel = 0; channel < 3; channel++) {
                            const upper = input[(top * image.width + left) * 4 + channel] * (1 - fx) + input[(top * image.width + right) * 4 + channel] * fx;
                            const lower = input[(bottom * image.width + left) * 4 + channel] * (1 - fx) + input[(bottom * image.width + right) * 4 + channel] * fx;
                            output.data[target + channel] = upper * (1 - fy) + lower * fy;
                  }
                  output.data[target + 3] = 255;
          }
    }
    ctx.putImageData(output, 0, 0);
    return canvas;
}

function renderPage(image, rotation, longEdge) {
    const sourceWidth = image.videoWidth || image.naturalWidth || image.width;
    const sourceHeight = image.videoHeight || image.naturalHeight || image.height;
    const scale = Math.min(1, longEdge / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const sideways = rotation % 2 === 1;
    const canvas = surface(sideways ? height : width, sideways ? width : height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rotation * Math.PI / 2);
    ctx.drawImage(image, -width / 2, -height / 2, width, height);
    return canvas;
}

function makePdf(images, paper) {
    const chunks = [];
    const offsets = [0];
    const encoder = new TextEncoder();
    let bytes = 0;
    function write(value) {
          const part = typeof value === "string" ? encoder.encode(value) : value;
          chunks.push(part);
          bytes += part.byteLength ?? part.size;
    }
    function object(id, ...parts) {
          offsets[id] = bytes;
          write(id + " 0 obj\n");
          parts.forEach(write);
          write("\nendobj\n");
    }
    write("%PDF-1.4\n");
    write(new Uint8Array([37, 226, 227, 207, 211, 10]));
    object(1, "<< /Type /Catalog /Pages 2 0 R >>");
    const children = images.map((_, i) => (3 + i * 3) + " 0 R").join(" ");
    object(2, "<< /Type /Pages /Count " + images.length + " /Kids [" + children + "] >>");
    images.forEach(({ blob, width, height }, i) => {
          const page = 3 + i * 3;
          const [pageWidth, pageHeight] = paper ? paper.points : [
                  Number((595 * Math.min(1, width / height)).toFixed(2)),
                  Number((595 * Math.min(1, height / width)).toFixed(2)),
                ];
          const scale = Math.min(pageWidth / width, pageHeight / height);
          const imageWidth = paper ? width * scale : pageWidth;
          const imageHeight = paper ? height * scale : pageHeight;
          const x = (pageWidth - imageWidth) / 2;
          const y = (pageHeight - imageHeight) / 2;
          const contents = "q\n" + imageWidth.toFixed(2) + " 0 0 " + imageHeight.toFixed(2) + " " + x.toFixed(2) + " " + y.toFixed(2) + " cm\n/Scan Do\nQ\n";
          object(page, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageWidth + " " + pageHeight + "] /Resources << /XObject << /Scan " + (page + 1) + " 0 R >> >> /Contents " + (page + 2) + " 0 R >>");
          object(page + 1, "<< /Type /XObject /Subtype /Image /Width " + width + " /Height " + height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + blob.size + " >>\nstream\n", blob, "\nendstream");
          object(page + 2, "<< /Length " + contents.length + " >>\nstream\n", contents, "endstream");
    });
    const xref = bytes;
    write("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
    offsets.slice(1).forEach((offset) => write(String(offset).padStart(10, "0") + " 00000 n \n"));
    write("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(chunks, { type: "application/pdf" });
}

async function exportPages(pages, cap, paper) {
    const profiles = [[2200, .92], [2000, .81], [1700, .76], [1450, .68], [1200, .59], [1000, .50], [800, .42], [630, .37], [490, .31], [360, .26]];
    let smallest;
    for (const [edge, quality] of profiles) {
          const images = [];
          for (const page of pages) {
                  const canvas = renderPage(page.corrected, page.rotation, edge);
                  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
                  if (!blob) throw new Error("无法编码图片。");
                  images.push({ blob, width: canvas.width, height: canvas.height });
          }
          const pdf = makePdf(images, paper);
          const attempt = { pdf, images, paper, meetsCap: !cap || pdf.size <= cap, strongCompression: edge <= 1200 };
          if (attempt.meetsCap) return attempt;
          if (!smallest || pdf.size < smallest.pdf.size) smallest = attempt;
    }
    return smallest;
}

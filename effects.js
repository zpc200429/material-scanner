"use strict";

/* 材料扫描器 · 轻量交互层
   原则：只增强观感，不接管业务逻辑；所有原有 onclick / onchange 保持有效。 */
(function () {
  const root = document.documentElement;
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const desktop = window.matchMedia && window.matchMedia("(min-width: 900px)").matches;
  const $ = (id) => document.getElementById(id);
  root.classList.add("fx-ready");

  function pop(el) {
    if (!el || reduced) return;
    el.classList.remove("fx-pop");
    void el.offsetWidth;
    el.classList.add("fx-pop");
    window.setTimeout(() => el.classList.remove("fx-pop"), 500);
  }

  function observeText(el) {
    if (!el || typeof MutationObserver === "undefined") return;
    new MutationObserver(() => pop(el)).observe(el, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  /* ---------- 滚动淡入 ---------- */
  const revealSelectors = [".hero", ".quick-grid", ".rail", ".section", ".privacy-note"];
  const revealItems = [];
  revealSelectors.forEach((selector) => {
    document.querySelectorAll(selector).forEach((el, index) => {
      el.classList.add("fx-reveal");
      el.style.setProperty("--fx-delay", Math.min(index * 60, 240) + "ms");
      revealItems.push(el);
    });
  });

  if (!reduced && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in-view");
        io.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    revealItems.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) el.classList.add("in-view");
      else io.observe(el);
    });
  } else {
    revealItems.forEach((el) => el.classList.add("in-view"));
  }

  /* ---------- 按钮点击涟漪 ---------- */
  if (!reduced) {
    const rippleTargets = document.querySelectorAll(".hero-cta, .quick, .rail-card, .mobile-btn, .tab-cta");
    rippleTargets.forEach((target) => {
      target.classList.add("fx-ripple-target");
      target.addEventListener("click", (event) => {
        if (target.disabled || target.getAttribute("aria-disabled") === "true") return;
        const rect = target.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height) * 2.2;
        const ripple = document.createElement("span");
        ripple.className = "fx-ripple";
        ripple.style.width = ripple.style.height = size + "px";
        ripple.style.left = (event.clientX - rect.left - size / 2) + "px";
        ripple.style.top = (event.clientY - rect.top - size / 2) + "px";
        target.appendChild(ripple);
        ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
        window.setTimeout(() => ripple.remove(), 700);
      });
    });
  }

  /* ---------- 主视觉：鼠标光晕 / 星球视差 / 扫描光束 / 星尘 ---------- */
  const heroCard = document.querySelector(".hero-card");

  function sparkles(count, area) {
    if (!heroCard || reduced) return;
    for (let i = 0; i < count; i++) {
      const spark = document.createElement("span");
      spark.className = "fx-spark";
      const x = area ? area.x + (Math.random() - 0.5) * area.w : 12 + Math.random() * 76;
      const y = area ? area.y + (Math.random() - 0.5) * area.h : 18 + Math.random() * 58;
      spark.style.left = Math.max(4, Math.min(96, x)) + "%";
      spark.style.top = Math.max(6, Math.min(92, y)) + "%";
      spark.style.animationDelay = (Math.random() * 0.35) + "s";
      heroCard.appendChild(spark);
      window.setTimeout(() => spark.remove(), 1900);
    }
  }

  function fireBeam() {
    if (!heroCard || reduced) return;
    const beam = document.createElement("span");
    beam.className = "fx-beam";
    heroCard.appendChild(beam);
    beam.addEventListener("animationend", () => beam.remove(), { once: true });
    window.setTimeout(() => beam.remove(), 1000);
    sparkles(6, { x: 58, y: 50, w: 36, h: 48 });
  }

  if (heroCard && desktop && !reduced) {
    heroCard.addEventListener("pointermove", (event) => {
      const rect = heroCard.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      heroCard.style.setProperty("--fx-mx", (x * 100).toFixed(1) + "%");
      heroCard.style.setProperty("--fx-my", (y * 100).toFixed(1) + "%");
      heroCard.style.setProperty("--fx-tx", ((0.5 - x) * 12).toFixed(1) + "px");
      heroCard.style.setProperty("--fx-ty", ((0.5 - y) * 8).toFixed(1) + "px");
    }, { passive: true });
    heroCard.addEventListener("pointerleave", () => {
      heroCard.style.setProperty("--fx-mx", "50%");
      heroCard.style.setProperty("--fx-my", "50%");
      heroCard.style.setProperty("--fx-tx", "0px");
      heroCard.style.setProperty("--fx-ty", "0px");
    }, { passive: true });
    sparkles(4, { x: 72, y: 46, w: 30, h: 40 });
  }

  ["camera", "choose"].forEach((id) => {
    const button = $(id);
    if (button) button.addEventListener("click", fireBeam);
  });
  const sample = $("sample");
  if (sample) sample.addEventListener("click", () => sparkles(4, { x: 70, y: 48, w: 34, h: 42 }));

  /* ---------- 桌面侧栏：点击高亮 + 滚动跟随 ---------- */
  const sideLinks = Array.from(document.querySelectorAll(".side-link"));
  if (sideLinks.length) {
    const sections = [
      { link: sideLinks[0], el: document.body },
      { link: sideLinks[1], el: $("pages-panel") },
      { link: sideLinks[2], el: $("export-panel") },
      { link: sideLinks[3], el: $("about") }
    ].filter((item) => item.link && item.el);

    let manualLock = false;
    function setActive(link, manual) {
      sideLinks.forEach((item) => item.classList.toggle("active", item === link));
      if (manual) manualLock = true;
    }
    function syncOnScroll() {
      if (manualLock) return;
      const marker = window.scrollY + 150;
      let active = sections[0].link;
      sections.forEach((item) => {
        const top = item.el.getBoundingClientRect().top + window.scrollY;
        if (top <= marker) active = item.link;
      });
      setActive(active, false);
    }
    function releaseManual() {
      if (!manualLock) return;
      manualLock = false;
      syncOnScroll();
    }
    let ticking = false;
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        syncOnScroll();
        ticking = false;
      });
    }, { passive: true });
    window.addEventListener("wheel", releaseManual, { passive: true });
    window.addEventListener("touchstart", releaseManual, { passive: true });
    window.addEventListener("keydown", (event) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) releaseManual();
    }, { passive: true });
    sideLinks.forEach((link) => link.addEventListener("click", () => setActive(link, true)));
    syncOnScroll();
  }

  /* ---------- 数字 / 状态 / 结果出现时的轻反馈 ---------- */
  ["hero-count", "count", "status"].forEach((id) => observeText($(id)));
  const result = $("result");
  if (result && typeof MutationObserver !== "undefined") {
    new MutationObserver(() => {
      if (!result.hidden) pop(result);
    }).observe(result, { attributes: true, attributeFilter: ["hidden"] });
  }
})();

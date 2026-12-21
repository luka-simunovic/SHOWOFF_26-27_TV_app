(() => {
  "use strict";

  const works = window.WORKS || [];
  const $ = (id) => document.getElementById(id);
  const folder = $("folder"), shade = $("shade"), stage = $("stage"), workEl = $("work"), sheet = $("sheet");
  const tabsEl = $("tabs"), infoText = $("infoText"), arrow = $("arrow");
  const body = document.body;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let active = -1;
  let ticket = 0; // goes up on every card change, so a late load can't touch a newer card

  // ── Tabs ──────────────────────────────────────────────────────────────────
  const tabs = works.map((work, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tab";
    const label = document.createElement("span");
    label.textContent = work.tab;
    button.append(label);
    button.addEventListener("click", () => (i === active ? setText(!isTextOpen()) : openCard(i)));
    tabsEl.append(button);
    return button;
  });

  // ── Folder shape ──────────────────────────────────────────────────────────
  // One outline for card + tabs. The open tab flows into the card through two small
  // concave corners; closed tabs have radius 0 there, so CSS can animate between them.
  function drawFolder() {
    const u = Math.min(innerWidth / 2000, innerHeight / 1125);
    const box = folder.getBoundingClientRect();
    const W = box.width, H = box.height, S = H - 79 * u, R = 28 * u;
    let d = `M0 0H${W}V${S}`;
    for (let i = tabs.length - 1; i >= 0; i--) {
      const t = tabs[i].getBoundingClientRect();
      const left = t.left - box.left, right = t.right - box.left;
      const r = i === active ? 14 * u : 0;
      const rr = i === tabs.length - 1 ? 0 : r, rl = i === 0 ? 0 : r;
      d += `L${right + rr} ${S}A${rr} ${rr} 0 0 0 ${right} ${S + rr}`
        + `L${right} ${H - R}A${R} ${R} 0 0 1 ${right - R} ${H}`
        + `L${left + R} ${H}A${R} ${R} 0 0 1 ${left} ${H - R}`
        + `L${left} ${S + rl}A${rl} ${rl} 0 0 0 ${left - rl} ${S}`;
      // White label wherever the dark gradient is still strong behind it
      tabs[i].classList.toggle("on-dark", (left + right) / 2 < 420 * u);
    }
    folder.style.clipPath = shade.style.clipPath = `path("${d}Z")`;

    for (const tab of tabs) { // shrink long names instead of cutting them off
      const label = tab.firstChild;
      tab.style.fontSize = "";
      const room = tab.clientWidth - 36 * u;
      if (label.offsetWidth > room) tab.style.fontSize = `${(22.9 * u * room) / label.offsetWidth}px`;
    }
    markOverflow();
  }

  // ── Links ─────────────────────────────────────────────────────────────────
  const VIDEO = /\.(mp4|webm|mov|m4v|ogv)$/i;
  const IMAGE = /\.(png|jpe?g|webp|gif|svg|avif)$/i;

  function resolveLink(raw) {
    let link = (raw || "").trim();
    if (!link) return null;
    if (/^(www\.|[\w-]+(\.[\w-]+)*\.(com|hr|app|dev|io|net|org|site|me|art|design|co|eu|be)(\/|$))/i.test(link)) link = "https://" + link;
    const url = new URL(link, location.href);
    const host = url.hostname.replace(/^(www|m)\./, "");
    const id = (re) => (url.pathname.match(re) || [])[1];

    if (host === "youtu.be" || host === "youtube.com") {
      const video = host === "youtu.be" ? id(/^\/([\w-]+)/) : url.searchParams.get("v") || id(/^\/(?:embed|shorts|live)\/([\w-]+)/);
      if (video) return { kind: "web", src: `https://www.youtube-nocookie.com/embed/${video}?autoplay=1&loop=1&playlist=${video}&rel=0&playsinline=1&fs=0` };
    }
    if (host === "vimeo.com") {
      const [, video, hash] = url.pathname.match(/(\d+)(?:\/(\w+))?\/?$/) || [];
      if (video) return { kind: "web", src: `https://player.vimeo.com/video/${video}?autoplay=1&loop=1${hash ? `&h=${hash}` : ""}` };
    }
    if (host === "drive.google.com") {
      const file = id(/\/file\/d\/([\w-]+)/) || url.searchParams.get("id");
      if (file) return { kind: "web", src: `https://drive.google.com/file/d/${file}/preview` };
    }
    if (host === "figma.com" && /^\/(proto|design|file|board|slides|deck)\//.test(url.pathname)) {
      url.hostname = "embed.figma.com";
      url.searchParams.set("embed-host", "showoff");
    }
    if (host === "dropbox.com") { url.searchParams.delete("dl"); url.searchParams.set("raw", "1"); }

    return { kind: VIDEO.test(url.pathname) ? "video" : IMAGE.test(url.pathname) ? "image" : "web", src: url.href };
  }

  // Everything a site could ask for in its own tab, passed on to the embedded page.
  const PERMISSIONS = [
    "accelerometer", "autoplay", "bluetooth", "camera", "clipboard-read", "clipboard-write", "display-capture",
    "encrypted-media", "fullscreen", "gamepad", "geolocation", "gyroscope", "hid", "magnetometer", "microphone",
    "midi", "picture-in-picture", "screen-wake-lock", "serial", "storage-access", "usb", "web-share",
    "window-management", "xr-spatial-tracking",
  ].map((name) => `${name} *`).join("; ");

  // Puts the work in the card and resolves once it has something to show.
  function mountWork(work) {
    const link = resolveLink(work.link);
    if (!link) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Rad uskoro";
      workEl.replaceChildren(empty);
      return Promise.resolve();
    }
    return new Promise((ready) => {
      setTimeout(ready, 8000); // never keep a slow work hidden
      if (link.kind === "video") {
        const video = document.createElement("video");
        Object.assign(video, { src: link.src, loop: true, controls: true, playsInline: true, disablePictureInPicture: true });
        video.setAttribute("controlslist", "nodownload nofullscreen noremoteplayback noplaybackrate");
        video.addEventListener("loadeddata", ready, { once: true });
        video.addEventListener("error", ready, { once: true });
        workEl.replaceChildren(video);
        workEl.classList.add("is-video");
        video.play().catch((error) => {
          if (error.name !== "NotAllowedError") return;
          // Browsers refuse sound before the first touch: start silent, unmute on that touch.
          video.muted = true;
          video.play().catch(() => {});
          addEventListener("pointerdown", () => { video.muted = false; }, { once: true, capture: true });
        });
        return;
      }
      if (link.kind === "image") {
        const image = new Image();
        image.onload = image.onerror = ready;
        image.alt = work.tab;
        image.draggable = false;
        image.src = link.src;
        workEl.replaceChildren(image);
        return;
      }
      const frame = document.createElement("iframe");
      frame.allow = PERMISSIONS;
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.title = work.tab;
      frame.addEventListener("load", () => { frame.focus(); ready(); }, { once: true });
      frame.src = link.src;
      workEl.replaceChildren(frame);
    });
  }

  // Emptying the card stops its sound, camera and graphics.
  function unmountWork() {
    const video = workEl.querySelector("video");
    if (video) { video.pause(); video.removeAttribute("src"); video.load(); }
    workEl.replaceChildren();
    workEl.classList.remove("is-video");
  }

  // ── Text ──────────────────────────────────────────────────────────────────
  const isTextOpen = () => body.classList.contains("text-open");

  function setText(open) {
    open = open && !body.classList.contains("no-text");
    body.classList.toggle("text-open", open);
    arrow.setAttribute("aria-expanded", open);
    arrow.setAttribute("aria-label", open ? "Zatvori tekst" : "Otvori tekst");
  }

  function fillText(work) {
    const rows = (work.info || []).filter(([, value]) => value);
    const paragraphs = (work.text || "").trim().split(/\n\s*\n/).filter(Boolean);
    infoText.replaceChildren(
      ...rows.map(([label, value]) => {
        const row = document.createElement("div");
        if (!label) { row.textContent = value; return row; } // a plain line, no bold label
        const bold = document.createElement("b");
        bold.textContent = `${label}:`;
        row.append(bold, ` ${value}`);
        return row;
      }),
      ...paragraphs.map((text) => Object.assign(document.createElement("p"), { textContent: text })),
    );
    infoText.scrollTop = 0;
    body.classList.toggle("no-text", !rows.length && !paragraphs.length);
    markOverflow();
  }

  function markOverflow() {
    infoText.classList.toggle("more", infoText.scrollHeight - infoText.scrollTop - infoText.clientHeight > 4);
  }
  infoText.addEventListener("scroll", markOverflow, { passive: true });
  arrow.addEventListener("click", () => setText(!isTextOpen()));

  // ── Opening a card ────────────────────────────────────────────────────────
  const slide = (frames, duration) =>
    sheet.animate(frames, { duration: reducedMotion.matches ? 0 : duration, easing: "cubic-bezier(.22,.8,.24,1)", fill: "forwards" }).finished.catch(() => {});

  async function openCard(i) {
    const mine = ++ticket;
    const first = active < 0;
    active = i;
    tabs.forEach((tab, n) => (n === i ? tab.setAttribute("aria-current", "true") : tab.removeAttribute("aria-current")));
    drawFolder();
    setText(false);

    // A fresh sheet rises out of the tab, then the work appears on it.
    sheet.getAnimations().forEach((animation) => animation.cancel());
    if (!first) await slide([{ transform: "translateY(100%)" }, { transform: "none" }], 420);
    if (mine !== ticket) return;

    unmountWork();
    fillText(works[i]);
    setText(true);
    await mountWork(works[i]);
    if (mine !== ticket) return;
    slide([{ opacity: 1 }, { opacity: 0 }], 400);
  }

  // ── Fullscreen ────────────────────────────────────────────────────────────
  const kiosk = new URLSearchParams(location.search).has("kiosk");
  const displayFullscreen = matchMedia("(display-mode: fullscreen)"); // also true after F11
  const syncFullscreen = () =>
    body.classList.toggle("is-fullscreen", kiosk || !!document.fullscreenElement || displayFullscreen.matches);

  // Only a press that began on the button counts. After a hold-to-exit (below) the button reappears
  // under the finger, and lifting it would otherwise go straight back into fullscreen.
  let pressedButton = false;
  addEventListener("pointerdown", (event) => { pressedButton = !!event.target.closest?.("#fullscreen"); }, true);
  $("fullscreen").addEventListener("click", (event) => {
    if (event.detail > 0 && !pressedButton) return; // detail 0 = keyboard
    document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch((error) => console.warn("Fullscreen:", error));
  });
  document.addEventListener("fullscreenchange", syncFullscreen);
  displayFullscreen.addEventListener("change", syncFullscreen);

  // For staff without a keyboard: hold the top right corner for 3 seconds to leave fullscreen.
  let hold;
  $("exitCorner").addEventListener("pointerdown", () => {
    hold = setTimeout(() => document.fullscreenElement && document.exitFullscreen(), 3000);
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) $("exitCorner").addEventListener(type, () => clearTimeout(hold));

  // ── Touchscreen manners ───────────────────────────────────────────────────
  addEventListener("contextmenu", (event) => event.preventDefault());
  addEventListener("dragstart", (event) => event.preventDefault());
  addEventListener("wheel", (event) => event.ctrlKey && event.preventDefault(), { passive: false });
  addEventListener("touchmove", (event) => event.touches.length > 1 && event.preventDefault(), { passive: false });

  async function stayAwake() {
    if (document.visibilityState !== "visible" || !navigator.wakeLock) return;
    try { await navigator.wakeLock.request("screen"); } catch { /* not allowed here; the screen follows system settings */ }
  }
  document.addEventListener("visibilitychange", stayAwake);

  // ── Start ─────────────────────────────────────────────────────────────────
  addEventListener("resize", drawFolder);
  document.fonts.ready.then(drawFolder);
  syncFullscreen();
  stayAwake();
  if (works.length) openCard(0);
})();

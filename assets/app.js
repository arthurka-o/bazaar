/* A tiny static catalogue. */
(() => {
  "use strict";

  const seller = window.SELLER || {};
  const I18N = window.I18N || {};
  const uiDict = I18N.ui || {};
  const SUPPORTED = Object.keys(uiDict);
  const FALLBACK = I18N.default && uiDict[I18N.default] ? I18N.default : (SUPPORTED[0] || "en");

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));

  const PLACEHOLDER = "images/placeholder.svg";

  /* ---------- language ---------- */

  let lang = FALLBACK;
  let ui = uiDict[FALLBACK] || {};
  let items = [];
  let indexById = new Map();

  const t = (key, vars) => {
    const value = ui[key] != null ? ui[key] : (uiDict[FALLBACK] && uiDict[FALLBACK][key]);
    if (Array.isArray(value)) return value;
    if (typeof value !== "string") return "";
    if (!vars) return value;
    return value.replace(/\{(\w+)\}/g, (match, name) => (vars[name] != null ? String(vars[name]) : match));
  };

  function resolveLang() {
    try {
      const requested = new URLSearchParams(location.search).get("lang");
      if (requested && SUPPORTED.includes(requested)) return requested;
    } catch { /* no query string */ }
    try {
      const stored = localStorage.getItem("bazaar-lang");
      if (stored && SUPPORTED.includes(stored)) return stored;
    } catch { /* storage blocked */ }
    const nav = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    return nav.some((entry) => /^pl\b/i.test(entry)) ? "pl" : FALLBACK;
  }

  function localizedItems() {
    const overrides = (I18N.items && I18N.items[lang]) || {};
    return (Array.isArray(window.ITEMS) ? window.ITEMS : [])
      .filter((item) => item && item.id && item.title && !item.hidden)
      .map((item) => {
        const override = overrides[item.id];
        if (!override) return item;
        const merged = Object.assign({}, item, override);
        if (override.details) merged.details = override.details;
        return merged;
      });
  }

  function loadCatalogue() {
    items = localizedItems();
    indexById = new Map(items.map((item, i) => [item.id, i]));
  }

  /* ---------- money ---------- */

  const priceFormat = (() => {
    try {
      return new Intl.NumberFormat(seller.locale || "pl-PL", {
        style: "currency",
        currency: seller.currency || "PLN",
        maximumFractionDigits: 0,
      });
    } catch {
      return null;
    }
  })();

  const money = (value) => {
    if (value === null || value === undefined || value === "") return t("priceOnRequest");
    const price = Number(value);
    if (!Number.isFinite(price)) return t("priceOnRequest");
    if (price <= 0) return t("free");
    return priceFormat ? priceFormat.format(price) : `${price} zł`;
  };

  const itemNo = (item) => t("itemNo", { n: String((indexById.get(item.id) ?? 0) + 1).padStart(3, "0") });
  const photosOf = (item) => (Array.isArray(item.photos) ? item.photos.filter(Boolean) : []);
  const statusOf = (item) => (["reserved", "sold"].includes(item.status) ? item.status : "available");
  const statusLabel = (status) => t(status === "reserved" ? "reserved" : "sold");

  function wireImageFallbacks(root) {
    $$("img", root).forEach((img) => {
      img.addEventListener("error", () => { img.src = PLACEHOLDER; }, { once: true });
    });
  }

  /* ---------- static text ---------- */

  function applyStatic() {
    document.documentElement.lang = lang;
    document.title = t("siteTitle");
    const setMeta = (selector, value) => { const el = $(selector); if (el) el.setAttribute("content", value); };
    setMeta('meta[name="description"]', t("metaDescription"));
    setMeta('meta[property="og:title"]', t("ogTitle"));
    setMeta('meta[property="og:description"]', t("ogDescription"));
    setMeta('meta[name="twitter:title"]', t("ogTitle"));
    setMeta('meta[name="twitter:description"]', t("ogDescription"));
    $$("[data-i18n]").forEach((el) => {
      const value = ui[el.dataset.i18n];
      if (typeof value === "string") el.innerHTML = value;
    });
    $$("[data-i18n-aria]").forEach((el) => {
      const value = ui[el.dataset.i18nAria];
      if (typeof value === "string") el.setAttribute("aria-label", value);
    });
    $$(".lang-switch [data-lang]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
    });
  }

  /* ---------- the seller bits ---------- */

  function renderCountdown() {
    const card = $("#stamp-card");
    const el = $("#countdown");
    if (!card || !el) return;
    if (!seller.movingDate) { card.remove(); return; }
    const end = new Date(`${seller.movingDate}T23:59:59`);
    if (Number.isNaN(end.getTime())) { card.remove(); return; }
    const days = Math.ceil((end.getTime() - Date.now()) / 86400000);
    if (days > 1) el.textContent = t("days", { n: days });
    else if (days === 1) el.textContent = t("oneDay");
    else if (days === 0) el.textContent = t("today");
    else el.textContent = t("moved");
    if (days < 0) {
      const label = card.querySelector(".label");
      if (label) label.textContent = t("saleClosed");
    }
  }

  function tickerPhrases() {
    const translated = t("ticker");
    if (Array.isArray(translated) && translated.length) return translated;
    if (Array.isArray(seller.ticker) && seller.ticker.length) return seller.ticker;
    return ["Everything must go", "Pickup only", "Prices are negotiable"];
  }

  function renderTicker() {
    const el = $("#ticker-track");
    if (!el) return;
    const phrases = tickerPhrases();
    const unit = phrases.map((phrase) => `<span>${escapeHTML(phrase)}</span><i aria-hidden="true">✳</i>`).join("");
    // Repeat the phrases until one half of the track is wider than the screen,
    // so a wide monitor never shows a gap at the end of the strip.
    let reps = 1;
    let half = unit;
    let width = 0;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      el.innerHTML = `<div class="ticker-half">${half}</div><div class="ticker-half">${half}</div>`;
      width = el.firstElementChild ? el.firstElementChild.offsetWidth : 0;
      if (width >= window.innerWidth * 1.05) break;
      reps += 1;
      half = unit.repeat(reps);
    }
    el.style.animationDuration = `${Math.max(18, Math.round(width / 55))}s`;
  }

  function renderContact() {
    const section = $("#contact");
    const contact = seller.contact || {};
    const links = [];
    if (contact.whatsapp) links.push({ label: "WhatsApp", href: contact.whatsapp, external: true });
    if (contact.telegram) links.push({ label: "Telegram", href: contact.telegram, external: true });
    if (contact.instagram) links.push({ label: "Instagram", href: contact.instagram, external: true });
    if (contact.email) links.push({ label: t("contactEmail"), href: `mailto:${contact.email}` });
    if (!links.length) return;
    $("#contact-links").innerHTML = links
      .map((link) => `<a class="contact-link" href="${escapeHTML(link.href)}"${link.external ? ' target="_blank" rel="noopener"' : ""}><span>${escapeHTML(link.label)}</span><span aria-hidden="true">↗</span></a>`)
      .join("");
    section.hidden = false;
  }

  /* ---------- catalogue ---------- */

  /* The price we first asked, struck through next to the current one. */
  function wasPriceHTML(item) {
    const was = Number(item.wasPrice);
    const now = Number(item.price);
    if (!Number.isFinite(was) || was <= 0 || !Number.isFinite(now) || was <= now) return "";
    return `<del class="was-price" title="${escapeHTML(t("wasPrice"))}">${escapeHTML(money(was))}</del>`;
  }

  function cardHTML(item) {
    const status = statusOf(item);
    const photos = photosOf(item);
    const media = photos.length
      ? `<img src="${escapeHTML(photos[0])}" alt="${escapeHTML(item.title)}" loading="lazy">`
      : `<div class="ph" aria-hidden="true"><span class="ph-cat">${escapeHTML(item.category || t("thing"))}</span><span class="ph-note">${escapeHTML(t("photoSoon"))}</span></div>`;
    return `
      <a class="card${status !== "available" ? ` is-${status}` : ""}" href="#item/${encodeURIComponent(item.id)}">
        <div class="card-media">
          ${media}
          <span class="card-no">${itemNo(item)}</span>
          <span class="price-tag">${wasPriceHTML(item)}<span class="price-now">${escapeHTML(money(item.price))}</span></span>
          ${status !== "available" ? `<span class="stamp">${escapeHTML(statusLabel(status))}</span>` : ""}
        </div>
        <div class="card-body">
          <p class="card-meta">${escapeHTML(item.category || t("misc"))}${item.condition ? ` · ${escapeHTML(item.condition)}` : ""}</p>
          <h3 class="card-title">${escapeHTML(item.title)}</h3>
          ${item.description ? `<p class="card-desc">${escapeHTML(item.description)}</p>` : ""}
        </div>
      </a>`;
  }

  const grid = $("#grid");
  const empty = $("#empty");
  const resultCount = $("#result-count");

  function renderGrid() {
    grid.innerHTML = items.map(cardHTML).join("");
    wireImageFallbacks(grid);
    empty.hidden = items.length > 0;
    empty.innerHTML = `<strong>${escapeHTML(t("emptyTitle"))}</strong><p>${escapeHTML(t("emptyBody"))}</p>`;
    resultCount.textContent = t(items.length === 1 ? "countOne" : "count", { n: items.length });
  }

  /* ---------- item dialog + share links ---------- */

  const dialog = $("#item-dialog");
  const detailBody = $("#detail-body");
  const baseTitle = () => t("siteTitle");

  function currentItemId() {
    const match = location.hash.match(/^#item\/(.+)$/);
    if (!match) return null;
    try { return decodeURIComponent(match[1]); } catch { return null; }
  }

  function contactCTA(item) {
    const status = statusOf(item);
    if (status === "sold") return `<span class="btn btn-disabled" aria-disabled="true">${escapeHTML(t("sold"))} <span aria-hidden="true">×</span></span>`;
    const contact = seller.contact || {};
    const price = Number(item.price) > 0 ? ` (${money(item.price)})` : "";
    const subject = t("emailSubject", { title: item.title });
    const body = t("emailBody", { title: item.title, price, url: location.href });
    const dm = t("dmText", { title: item.title, price, url: location.href });
    const buttons = [];
    if (contact.whatsapp) {
      let href = contact.whatsapp;
      try {
        const url = new URL(href);
        url.searchParams.set("text", dm);
        href = url.toString();
      } catch { /* keep the raw link */ }
      buttons.push(`<a class="btn" href="${escapeHTML(href)}" target="_blank" rel="noopener">WhatsApp <span aria-hidden="true">→</span></a>`);
    }
    if (contact.email) {
      buttons.push(`<a class="btn" href="mailto:${escapeHTML(contact.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">${escapeHTML(t("emailCta"))} <span aria-hidden="true">→</span></a>`);
    }
    if (contact.telegram) {
      const join = contact.telegram.includes("?") ? "&" : "?";
      buttons.push(`<a class="btn btn-outline" href="${escapeHTML(contact.telegram)}${join}text=${encodeURIComponent(dm)}" target="_blank" rel="noopener">Telegram <span aria-hidden="true">→</span></a>`);
    }
    if (contact.instagram) {
      buttons.push(`<a class="btn btn-outline" href="${escapeHTML(contact.instagram)}" target="_blank" rel="noopener">${escapeHTML(t("instagramCta"))} <span aria-hidden="true">→</span></a>`);
    }
    return buttons.length ? `<div class="detail-cta">${buttons.join("")}</div>` : "";
  }

  const marketLabel = (basis) => {
    const key = { new: "marketNew", used: "marketUsed", last: "marketLast", typical: "marketTypical" }[basis] || "marketDefault";
    return t(key);
  };

  function marketHTML(item) {
    const value = Number(item && item.marketPrice);
    if (!Number.isFinite(value) || value <= 0) return "";
    const label = marketLabel(item.marketBasis);
    let host = "";
    try { host = new URL(item.marketSource).hostname.replace(/^www\./, ""); } catch { host = ""; }
    const euro = Number(item.marketEuro) > 0 ? ` <span class="detail-market-euro">(€${escapeHTML(item.marketEuro)})</span>` : "";
    const source = item.marketSource && host
      ? `<a class="detail-market-source" href="${escapeHTML(item.marketSource)}" target="_blank" rel="noopener">${escapeHTML(host)}</a>`
      : "";
    const note = item.marketNote ? `<span class="detail-market-note"> · ${escapeHTML(item.marketNote)}</span>` : "";
    return `<p class="detail-market"><span class="detail-market-main">${escapeHTML(label)} ${escapeHTML(money(value))}${euro}${note}</span>${source}</p>`;
  }

  function detailHTML(item) {
    const photos = photosOf(item);
    const status = statusOf(item);
    const specs = Array.isArray(item.details) ? item.details.filter((entry) => entry && entry.label) : [];
    return `
      <div class="detail-grid">
        <div class="detail-media">
          <div class="detail-main">
            ${photos.length
              ? `<img id="detail-photo" src="${escapeHTML(photos[0])}" alt="${escapeHTML(item.title)}">`
              : `<div class="ph" aria-hidden="true"><span class="ph-cat">${escapeHTML(item.category || t("thing"))}</span><span class="ph-note">${escapeHTML(t("photoSoon"))}</span></div>`}
            ${status !== "available" ? `<span class="stamp">${escapeHTML(statusLabel(status))}</span>` : ""}
          </div>
          ${photos.length > 1 ? `<div class="thumbs">${photos.map((photo, i) => `<button type="button" class="thumb" data-src="${escapeHTML(photo)}" aria-label="${escapeHTML(t("photoOf", { i: i + 1, n: photos.length }))}" aria-pressed="${i === 0}"><img src="${escapeHTML(photo)}" alt=""></button>`).join("")}</div>` : ""}
        </div>
        <div class="detail-info">
          <p class="detail-no">${itemNo(item)} · ${escapeHTML(item.category || t("misc"))}</p>
          <h2 class="detail-title" id="detail-title">${escapeHTML(item.title)}</h2>
          <div class="detail-price-row">
            <span class="detail-price">${escapeHTML(money(item.price))}</span>
            ${wasPriceHTML(item)}
            ${item.condition ? `<span class="detail-cond">${escapeHTML(item.condition)}</span>` : ""}
          </div>
          ${marketHTML(item)}
          ${item.description ? `<p class="detail-desc">${escapeHTML(item.description)}</p>` : ""}
          ${specs.length ? `<dl class="specs">${specs.map((entry) => `<div><dt>${escapeHTML(entry.label)}</dt><dd>${escapeHTML(entry.value ?? "")}</dd></div>`).join("")}</dl>` : ""}
          ${item.productUrl ? `<p class="detail-source"><a href="${escapeHTML(item.productUrl)}" target="_blank" rel="noopener">${escapeHTML(t("productPage"))} <span aria-hidden="true">↗</span></a></p>` : ""}
          ${contactCTA(item)}
          <p class="fine">${escapeHTML(t("pickup", { city: t("pickupCity") || seller.city || "" }))}</p>
        </div>
      </div>`;
  }

  function syncRoute() {
    const id = currentItemId();
    const item = id ? items.find((entry) => entry.id === id) : null;
    if (!item) {
      if (dialog.open) dialog.close();
      document.title = baseTitle();
      return;
    }
    detailBody.innerHTML = detailHTML(item);
    wireImageFallbacks(detailBody);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.title = t("itemTitle", { item: item.title, site: baseTitle() });
  }

  /* ---------- wiring ---------- */

  function setLang(next) {
    if (!SUPPORTED.includes(next) || next === lang) return;
    lang = next;
    ui = uiDict[lang] || {};
    try { localStorage.setItem("bazaar-lang", lang); } catch { /* storage blocked */ }
    try {
      const url = new URL(location.href);
      url.searchParams.set("lang", lang);
      history.replaceState(null, "", url.toString());
    } catch { /* ignore */ }
    loadCatalogue();
    applyStatic();
    renderCountdown();
    renderTicker();
    renderGrid();
    syncRoute();
  }

  window.addEventListener("hashchange", syncRoute);

  dialog.addEventListener("close", () => {
    document.title = baseTitle();
    if (currentItemId()) history.replaceState(null, "", location.pathname + location.search);
  });

  $("#dialog-close").addEventListener("click", () => dialog.close());

  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) dialog.close();
  });

  detailBody.addEventListener("click", (event) => {
    const thumb = event.target.closest(".thumb");
    if (thumb) {
      const photo = $("#detail-photo");
      if (photo) photo.src = thumb.dataset.src;
      $$(".thumb", detailBody).forEach((button) => button.setAttribute("aria-pressed", String(button === thumb)));
      return;
    }
    if (event.target.closest("[data-go-contact]")) {
      event.preventDefault();
      dialog.close();
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      $("#contact").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
  });

  $$(".lang-switch [data-lang]").forEach((button) => {
    button.addEventListener("click", () => setLang(button.dataset.lang));
  });

  let tickerTimer;
  window.addEventListener("resize", () => {
    clearTimeout(tickerTimer);
    tickerTimer = setTimeout(renderTicker, 200);
  });

  /* ---------- boot ---------- */

  lang = resolveLang();
  ui = uiDict[lang] || {};
  loadCatalogue();
  applyStatic();
  renderCountdown();
  renderTicker();
  renderContact();
  renderGrid();
  $("#year").textContent = String(seller.movingDate ? new Date(seller.movingDate).getFullYear() : new Date().getFullYear());
  if (items.some((item) => item.sample)) $("#sample-note").hidden = false;
  syncRoute();
})();
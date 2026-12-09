/* A tiny static catalogue. */
(() => {
  "use strict";

  const seller = window.SELLER || {};
  const items = (Array.isArray(window.ITEMS) ? window.ITEMS : []).filter((item) => item && item.id && item.title && !item.hidden);
  const indexById = new Map(items.map((item, i) => [item.id, i]));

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

  const priceFormat = (() => {
    try {
      return new Intl.NumberFormat(seller.locale || "en-US", {
        style: "currency",
        currency: seller.currency || "USD",
        maximumFractionDigits: 0,
      });
    } catch {
      return null;
    }
  })();

  const money = (value) => {
    if (value === null || value === undefined || value === "") return "Price on request";
    const price = Number(value);
    if (!Number.isFinite(price)) return "Price on request";
    if (price <= 0) return "Free";
    return priceFormat ? priceFormat.format(price) : `$${price}`;
  };

  const itemNo = (item) => `No. ${String((indexById.get(item.id) ?? 0) + 1).padStart(3, "0")}`;
  const photosOf = (item) => (Array.isArray(item.photos) ? item.photos.filter(Boolean) : []);
  const statusOf = (item) => (["reserved", "sold"].includes(item.status) ? item.status : "available");

  function wireImageFallbacks(root) {
    $$("img", root).forEach((img) => {
      img.addEventListener("error", () => { img.src = PLACEHOLDER; }, { once: true });
    });
  }

  /* ---------- the seller bits ---------- */

  const city = seller.city || "";

  (function renderCountdown() {
    const card = $("#stamp-card");
    const el = $("#countdown");
    if (!seller.movingDate || !card || !el) { if (card) card.remove(); return; }
    const end = new Date(`${seller.movingDate}T23:59:59`);
    if (Number.isNaN(end.getTime())) { card.remove(); return; }
    const days = Math.ceil((end.getTime() - Date.now()) / 86400000);
    if (days > 1) el.textContent = `${days} days`;
    else if (days === 1) el.textContent = "1 day";
    else if (days === 0) el.textContent = "today";
    else el.textContent = "moved";
    if (days < 0) card.querySelector(".label").textContent = "Sale closed";
  })();

  (function renderTicker() {
    const phrases = Array.isArray(seller.ticker) && seller.ticker.length
      ? seller.ticker
      : ["Everything must go", "Pickup only", "Prices are final"];
    const half = phrases.map((phrase) => `<span>${escapeHTML(phrase)}</span><i aria-hidden="true">✳</i>`).join("");
    $("#ticker-track").innerHTML = `<div class="ticker-half">${half}</div><div class="ticker-half">${half}</div>`;
  })();

  (function renderContact() {
    const section = $("#contact");
    const contact = seller.contact || {};
    const links = [];
    if (contact.whatsapp) links.push({ label: "WhatsApp", href: contact.whatsapp, external: true });
    if (contact.telegram) links.push({ label: "Telegram", href: contact.telegram, external: true });
    if (contact.instagram) links.push({ label: "Instagram", href: contact.instagram, external: true });
    if (contact.email) links.push({ label: "Email", href: `mailto:${contact.email}` });
    if (!links.length) return;
    $("#contact-links").innerHTML = links
      .map((link) => `<a class="contact-link" href="${escapeHTML(link.href)}"${link.external ? ' target="_blank" rel="noopener"' : ""}><span>${escapeHTML(link.label)}</span><span aria-hidden="true">↗</span></a>`)
      .join("");
    section.hidden = false;
  })();

  const movingYear = seller.movingDate ? new Date(seller.movingDate).getFullYear() : NaN;
  $("#year").textContent = Number.isFinite(movingYear) ? movingYear : new Date().getFullYear();

  if (items.some((item) => item.sample)) $("#sample-note").hidden = false;

  /* ---------- catalogue ---------- */

  function cardHTML(item) {
    const status = statusOf(item);
    const photos = photosOf(item);
    const media = photos.length
      ? `<img src="${escapeHTML(photos[0])}" alt="${escapeHTML(item.title)}" loading="lazy">`
      : `<div class="ph" aria-hidden="true"><span class="ph-cat">${escapeHTML(item.category || "Thing")}</span><span class="ph-note">photo soon</span></div>`;
    return `
      <a class="card${status !== "available" ? ` is-${status}` : ""}" href="#item/${encodeURIComponent(item.id)}">
        <div class="card-media">
          ${media}
          <span class="card-no">${itemNo(item)}</span>
          <span class="price-tag">${escapeHTML(money(item.price))}</span>
          ${status !== "available" ? `<span class="stamp">${status}</span>` : ""}
        </div>
        <div class="card-body">
          <p class="card-meta">${escapeHTML(item.category || "Misc")}${item.condition ? ` · ${escapeHTML(item.condition)}` : ""}</p>
          <h3 class="card-title">${escapeHTML(item.title)}</h3>
          ${item.description ? `<p class="card-desc">${escapeHTML(item.description)}</p>` : ""}
        </div>
      </a>`;
  }

  const grid = $("#grid");
  const empty = $("#empty");
  const resultCount = $("#result-count");

  function renderGrid() {
    const list = items;
    grid.innerHTML = list.map(cardHTML).join("");
    wireImageFallbacks(grid);
    empty.hidden = list.length > 0;
    empty.innerHTML = `<strong>The pile is still being packed.</strong><p>Things go up as I sort through the flat, so check back soon.</p>`;
    resultCount.textContent = `${list.length} ${list.length === 1 ? "thing" : "things"}`;
  }

  renderGrid();

  /* ---------- item dialog + share links ---------- */

  const dialog = $("#item-dialog");
  const detailBody = $("#detail-body");
  const baseTitle = `I got banned on OLX${city ? ` - moving sale in ${city}` : ""}`;
  document.title = baseTitle;

  function currentItemId() {
    const match = location.hash.match(/^#item\/(.+)$/);
    if (!match) return null;
    try { return decodeURIComponent(match[1]); } catch { return null; }
  }

  function contactCTA(item) {
    const status = statusOf(item);
    if (status === "sold") return `<span class="btn btn-disabled" aria-disabled="true">Sold <span aria-hidden="true">×</span></span>`;
    const contact = seller.contact || {};
    const price = Number(item.price) > 0 ? ` (${money(item.price)})` : "";
    const subject = `Buying: ${item.title}`;
    const body = `Hi! I'd like to take "${item.title}"${price}. Is it still available?\n\n${location.href}`;
    const dm = `Hi! Is "${item.title}"${price} still available? ${location.href}`;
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
      buttons.push(`<a class="btn" href="mailto:${escapeHTML(contact.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Email about this <span aria-hidden="true">→</span></a>`);
    }
    if (contact.telegram) {
      const join = contact.telegram.includes("?") ? "&" : "?";
      buttons.push(`<a class="btn btn-outline" href="${escapeHTML(contact.telegram)}${join}text=${encodeURIComponent(dm)}" target="_blank" rel="noopener">Telegram <span aria-hidden="true">→</span></a>`);
    }
    if (contact.instagram) {
      buttons.push(`<a class="btn btn-outline" href="${escapeHTML(contact.instagram)}" target="_blank" rel="noopener">DM me on Instagram <span aria-hidden="true">→</span></a>`);
    }
    return buttons.length ? `<div class="detail-cta">${buttons.join("")}</div>` : "";
  }


  const MARKET_LABEL = {
    new: "New price",
    used: "Used ones go for",
    last: "Last retail price",
    typical: "Typical price",
  };

  function marketHTML(item) {
    const value = Number(item && item.marketPrice);
    if (!Number.isFinite(value) || value <= 0) return "";
    const label = MARKET_LABEL[item.marketBasis] || "Market price";
    let host = "";
    try { host = new URL(item.marketSource).hostname.replace(/^www\./, ""); } catch { host = ""; }
    const source = item.marketSource && host
      ? ` <a href="${escapeHTML(item.marketSource)}" target="_blank" rel="noopener">${escapeHTML(host)}</a>`
      : "";
    const note = item.marketNote ? `<span class="detail-market-note"> · ${escapeHTML(item.marketNote)}</span>` : "";
    return `<p class="detail-market">${escapeHTML(label)} ${escapeHTML(money(value))}${source}${note}</p>`;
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
              : `<div class="ph" aria-hidden="true"><span class="ph-cat">${escapeHTML(item.category || "Thing")}</span><span class="ph-note">photo soon</span></div>`}
            ${status !== "available" ? `<span class="stamp">${status}</span>` : ""}
          </div>
          ${photos.length > 1 ? `<div class="thumbs">${photos.map((photo, i) => `<button type="button" class="thumb" data-src="${escapeHTML(photo)}" aria-label="Photo ${i + 1} of ${photos.length}" aria-pressed="${i === 0}"><img src="${escapeHTML(photo)}" alt=""></button>`).join("")}</div>` : ""}
        </div>
        <div class="detail-info">
          <p class="detail-no">${itemNo(item)} · ${escapeHTML(item.category || "Misc")}</p>
          <h2 class="detail-title" id="detail-title">${escapeHTML(item.title)}</h2>
          <div class="detail-price-row">
            <span class="detail-price">${escapeHTML(money(item.price))}</span>
            ${item.condition ? `<span class="detail-cond">${escapeHTML(item.condition)}</span>` : ""}
          </div>
          ${marketHTML(item)}
          ${item.description ? `<p class="detail-desc">${escapeHTML(item.description)}</p>` : ""}
          ${specs.length ? `<dl class="specs">${specs.map((entry) => `<div><dt>${escapeHTML(entry.label)}</dt><dd>${escapeHTML(entry.value ?? "")}</dd></div>`).join("")}</dl>` : ""}
          ${item.productUrl ? `<p class="detail-source"><a href="${escapeHTML(item.productUrl)}" target="_blank" rel="noopener">Product page <span aria-hidden="true">↗</span></a></p>` : ""}
          ${contactCTA(item)}
          <p class="fine">Pickup only${city ? ` in ${city}` : ""}</p>
        </div>
      </div>`;
  }

  function syncRoute() {
    const id = currentItemId();
    const item = id ? items.find((entry) => entry.id === id) : null;
    if (!item) {
      if (dialog.open) dialog.close();
      document.title = baseTitle;
      return;
    }
    detailBody.innerHTML = detailHTML(item);
    wireImageFallbacks(detailBody);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.title = `${item.title} - ${baseTitle}`;
  }

  window.addEventListener("hashchange", syncRoute);

  dialog.addEventListener("close", () => {
    document.title = baseTitle;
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

  syncRoute();
})();
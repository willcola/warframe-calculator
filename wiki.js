const DAMAGE_FIELDS = [
  "impact", "puncture", "slash", "heat", "cold", "electricity", "toxin", "tau",
  "blast", "radiation", "gas", "magnetic", "viral", "corrosive"
];

function pageNameFromWikiUrl(raw) {
  const url = new URL(raw.trim());
  if (url.hostname !== "wiki.warframe.com") {
    throw new Error("Use a wiki.warframe.com weapon link.");
  }
  const parts = url.pathname.split("/").filter(Boolean);
  const marker = parts.findIndex(function (part) { return part === "w" || part === "wiki"; });
  const name = marker >= 0 ? parts.slice(marker + 1).join("/") : parts[parts.length - 1];
  if (!name) throw new Error("That link has no weapon page.");
  return decodeURIComponent(name);
}

function extractInfobox(html) {
  const marker = "Update Infobox Data";
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const jsonStart = html.indexOf("{", start);
  if (jsonStart < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = jsonStart; i < html.length; i++) {
    const char = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === "\"") inString = false;
      continue;
    }
    if (char === "\"") inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return JSON.parse(html.slice(jsonStart, i + 1));
    }
  }
  return null;
}

function damageAmount(damage, key) {
  const names = Object.keys(damage || {});
  const match = names.filter(function (name) { return name.toLowerCase() === key; })[0];
  return match ? Number(damage[match]) || 0 : 0;
}

function percentStat(value) {
  const number = Number(value) || 0;
  return number <= 1 ? number * 100 : number;
}

function listedStat(attack, key) {
  return attack && Object.prototype.hasOwnProperty.call(attack, key) && attack[key] != null && attack[key] !== "";
}

function statsFromAttack(attack) {
  const stats = {};
  DAMAGE_FIELDS.forEach(function (key) {
    stats[key] = damageAmount(attack.Damage, key);
  });
  if (listedStat(attack, "CritChance")) stats.critChance = percentStat(attack.CritChance);
  if (listedStat(attack, "CritMultiplier")) stats.critMultiplier = Number(attack.CritMultiplier) || 0;
  if (listedStat(attack, "StatusChance")) stats.statusChance = percentStat(attack.StatusChance);
  if (listedStat(attack, "Multishot")) stats.multishot = Number(attack.Multishot) || 0;
  if (listedStat(attack, "FireRate")) stats.fireRate = Number(attack.FireRate) || 0;
  if (listedStat(attack, "Trigger")) stats.trigger = triggerFromAttack(attack.Trigger);
  if (listedStat(attack, "BurstCount")) stats.burstCount = Number(attack.BurstCount) || 0;
  if (listedStat(attack, "BurstDelay")) stats.burstDelay = Number(attack.BurstDelay) || 0;
  return stats;
}

function triggerFromAttack(value) {
  const text = String(value || "").toLowerCase();
  if (text.indexOf("burst") >= 0) return "burst";
  if (text.indexOf("semi") >= 0) return "semi";
  if (text.indexOf("charge") >= 0) return "charge";
  if (text.indexOf("held") >= 0) return "held";
  if (text.indexOf("spool") >= 0) return "spool";
  return "auto";
}

function applyWeaponStats(stats, attackName) {
  const form = document.querySelector("#build-form");
  if (attackName && form.elements.baseName) form.elements.baseName.value = attackName;
  Object.keys(stats).forEach(function (name) {
    if (form.elements[name]) form.elements[name].value = stats[name];
  });
  form.dispatchEvent(new Event("input", { bubbles: true }));
}

function initWikiDrawer() {
  const drawer = document.querySelector("#wiki-drawer");
  const toggle = document.querySelector("#wiki-toggle");
  const backdrop = document.querySelector("#wiki-backdrop");

  function setOpen(open) {
    drawer.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close wiki" : "Open wiki");
    backdrop.hidden = !open;
  }

  window.closeWikiDrawer = function () { setOpen(false); };

  toggle.addEventListener("click", function () {
    setOpen(!drawer.classList.contains("open"));
  });
  backdrop.addEventListener("click", function () {
    setOpen(false);
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setOpen(false);
  });
}

function initWikiLoader() {
  initWikiDrawer();
  const wikiForm = document.querySelector("#wiki-form");
  const message = document.querySelector("#wiki-message");
  const choice = document.querySelector("#attack-choice");
  const attackSelect = wikiForm.elements.attack;
  let attacks = [];
  let loadedPage = "";

  function selectedAttack() {
    return attacks[Number(attackSelect.value)] || attacks[0] || null;
  }

  function loadSelectedAttack() {
    const attack = selectedAttack();
    if (!attack) return "";
    applyWeaponStats(statsFromAttack(attack), attack.AttackName || "");
    return attack.AttackName || "attack";
  }

  function showAttacks(list) {
    attacks = list;
    attackSelect.innerHTML = "";
    list.forEach(function (attack, index) {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = attack.AttackName || ("Attack " + (index + 1));
      attackSelect.appendChild(option);
    });
    choice.hidden = list.length < 2;
  }

  function showWikiError(error) {
    choice.hidden = true;
    const blocked = /failed to fetch|networkerror/i.test(error && error.message || "");
    message.textContent = blocked
      ? "The browser blocked the wiki request from this file."
      : ((error && error.message) || "Could not load that page.");
  }

  wikiForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const raw = wikiForm.elements.wikiUrl.value;
    let page = "";
    try {
      page = pageNameFromWikiUrl(raw);
    } catch (error) {
      message.textContent = error.message;
      return;
    }

    if (loadedPage === page && attacks.length) {
      const name = loadSelectedAttack();
      message.textContent = "Loaded " + name + " onto the active projectile.";
      return;
    }

    message.textContent = "Loading " + page.replace(/_/g, " ") + "...";
    const api = "https://wiki.warframe.com/api.php?action=parse&page="
      + encodeURIComponent(page)
      + "&prop=text&format=json&origin=*";

    const response = await fetch(api).catch(function (error) {
      showWikiError(error);
      return null;
    });
    if (!response) return;

    const payload = await response.json().catch(function (error) {
      showWikiError(error);
      return null;
    });
    if (!payload) return;

    if (payload.error) {
      showWikiError(new Error(payload.error.info || "Wiki page not found."));
      return;
    }
    const html = payload.parse && payload.parse.text && payload.parse.text["*"];
    const info = extractInfobox(html || "");
    const found = info && info.Attacks;
    if (!found || !found.length) {
      showWikiError(new Error("No weapon stat blocks on that page."));
      return;
    }
    showAttacks(found);
    loadedPage = page;
    const name = loadSelectedAttack();
    const title = (info.Name || payload.parse.title || page).replace(/_/g, " ");
    message.textContent = found.length > 1
      ? title + " has " + found.length + " attacks. Loaded " + name + " onto the active projectile."
      : "Loaded " + name + " onto the active projectile.";
  });
}

function initInfoIndex() {
  const drawer = document.querySelector("#info-drawer");
  const toggle = document.querySelector("#info-toggle");

  function setOpen(open) {
    drawer.classList.toggle("open", open);
    document.body.classList.toggle("info-index-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close index" : "Open index");
  }

  window.closeInfoIndex = function () { setOpen(false); };

  toggle.addEventListener("click", function () {
    setOpen(!drawer.classList.contains("open"));
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setOpen(false);
  });
}

function initPages() {
  const calculator = document.querySelector("#page-calculator");
  const weapons = document.querySelector("#page-weapons");
  const info = document.querySelector("#page-info");
  const tabs = document.querySelectorAll(".page-tab");

  function pageFromHash() {
    const hash = (location.hash || "").replace(/^#/, "");
    if (hash === "weapons") return "weapons";
    return hash === "info" || hash.indexOf("info-") === 0 ? "info" : "calculator";
  }

  function showPage() {
    const page = pageFromHash();
    calculator.hidden = page !== "calculator";
    if (weapons) weapons.hidden = page !== "weapons";
    info.hidden = page !== "info";
    tabs.forEach(function (tab) {
      if (tab.getAttribute("data-page") === page) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
    document.title = page === "info" ? "Damage calculation" : page === "weapons" ? "Weapons" : "Warframe Damage";
    document.body.classList.toggle("on-info", page === "info");
    if (page !== "calculator" && window.closeWikiDrawer) window.closeWikiDrawer();
    if (page !== "info" && window.closeInfoIndex) window.closeInfoIndex();
    const hash = (location.hash || "").replace(/^#/, "");
    if (page === "info" && hash.indexOf("info-") === 0) {
      const target = document.getElementById(hash);
      if (target) target.scrollIntoView();
    }
  }

  window.addEventListener("hashchange", showPage);
  showPage();
}

if (typeof document !== "undefined") {
  initWikiLoader();
  initInfoIndex();
  initPages();
}

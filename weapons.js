const weaponCatalog = [];
let selectedWeaponName = "";
const weaponSettings = {};
let weaponTip = null;

function weaponState(name) {
  if (!weaponSettings[name]) {
    weaponSettings[name] = { fireMode: "normal", evolutions: {} };
  }
  return weaponSettings[name];
}

function weaponDamageTotal(damage) {
  return Object.keys(damage || {}).reduce(function (sum, type) {
    return sum + (Number(damage[type]) || 0);
  }, 0);
}

function scaledWeaponDamage(damage, add) {
  const next = blankDamage();
  const total = weaponDamageTotal(damage);
  const scale = total > 0 && add ? (total + add) / total : 1;
  BASE_DAMAGE_FIELDS.forEach(function (type) {
    const value = Number(damage && damage[type]) || 0;
    next[type] = value ? String(Math.round(value * scale * 1000) / 1000) : "0";
  });
  return next;
}

function selectedEvolutions(weapon, state) {
  return (weapon.evolutions || []).filter(function (evo) {
    return evo.tier > 1 && state.evolutions[evo.tier] === evo.id;
  });
}

function applyWeaponToCalculator(weapon) {
  if (!weapon) return;
  const state = weaponState(weapon.name);
  const mode = weapon.modes[state.fireMode] || weapon.modes.normal;
  const evos = selectedEvolutions(weapon, state);
  const baseDamage = evos.reduce(function (sum, evo) {
    return sum + (Number(evo.effects && evo.effects.baseDamage) || 0);
  }, 0);
  const critAdd = evos.reduce(function (sum, evo) {
    return sum + (Number(evo.effects && evo.effects.baseCritChance) || 0);
  }, 0);

  projectileOrder = mode.projectileOrder === "simultaneous" ? "simultaneous" : "sequential";
  baseProfiles = mode.projectiles.map(function (shot) {
    const stats = blankStats();
    stats.headshotMultiplier = String(shot.headshotMultiplier);
    stats.critChance = String((Number(shot.critChance) || 0) + critAdd);
    stats.critMultiplier = String(shot.critMultiplier);
    stats.statusChance = String(shot.statusChance);
    stats.multishot = String(shot.multishot);
    return {
      name: shot.name,
      damage: scaledWeaponDamage(shot.damage, baseDamage),
      stats: stats
    };
  });
  activeBase = 0;
  loadActiveBase();
  form.elements.fireRate.value = String(mode.fireRate);
  form.elements.trigger.value = mode.trigger;
  form.elements.burstCount.value = String(mode.burstCount || 1);
  form.elements.burstDelay.value = String(mode.burstDelay || 0);
  renderBaseTabs();
  render();
}

function clearWeaponFromCalculator() {
  projectileOrder = "sequential";
  baseProfiles = [{
    name: "Projectile",
    damage: blankDamage(),
    stats: blankStats()
  }];
  activeBase = 0;
  loadActiveBase();
  form.elements.fireRate.value = "1";
  form.elements.trigger.value = "auto";
  form.elements.burstCount.value = "3";
  form.elements.burstDelay.value = "0";
  renderBaseTabs();
  render();
}

function hideWeaponTip() {
  if (weaponTip) weaponTip.hidden = true;
}

function placeWeaponTip(anchor) {
  const box = anchor.getBoundingClientRect();
  weaponTip.hidden = false;
  weaponTip.style.left = Math.min(window.innerWidth - 280, Math.max(8, box.left)) + "px";
  weaponTip.style.top = (box.bottom + 6) + "px";
}

function ensureWeaponTip() {
  if (!weaponTip) {
    weaponTip = document.createElement("div");
    weaponTip.className = "weapon-tip";
    weaponTip.hidden = true;
    document.body.appendChild(weaponTip);
  }
  weaponTip.textContent = "";
}

function showWeaponInfoTip(anchor, evo) {
  ensureWeaponTip();
  const title = document.createElement("strong");
  title.textContent = evo.name;
  const description = document.createElement("p");
  description.textContent = evo.description;
  const stats = document.createElement("p");
  stats.textContent = evo.statChanges;
  weaponTip.appendChild(title);
  weaponTip.appendChild(description);
  weaponTip.appendChild(stats);
  placeWeaponTip(anchor);
}

function showWeaponWarningTip(anchor, evo) {
  ensureWeaponTip();
  const warning = document.createElement("p");
  warning.className = "weapon-tip-warning";
  warning.textContent = evo.warning || "This evolution is not fully handled in the damage model.";
  weaponTip.appendChild(warning);
  placeWeaponTip(anchor);
}

function evolutionSelect(weapon, tier, choices) {
  const state = weaponState(weapon.name);
  const label = document.createElement("div");
  label.className = "weapon-setting";
  const caption = document.createElement("span");
  caption.textContent = "Evolution " + tier;
  const note = document.createElement("span");
  note.className = "weapon-evo-note";
  note.hidden = true;
  const wrap = document.createElement("div");
  wrap.className = "weapon-drop-wrap";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "weapon-drop";
  const list = document.createElement("div");
  list.className = "weapon-drop-list";
  list.hidden = true;

  function currentEvo() {
    return choices.filter(function (evo) { return evo.id === state.evolutions[tier]; })[0] || null;
  }

  function evoSummary(evo) {
    return (evo && (evo.summary || evo.statChanges)) || "";
  }

  function refresh() {
    const evo = currentEvo();
    button.textContent = evo ? evo.name : "None";
    note.textContent = evoSummary(evo);
    note.hidden = !note.textContent;
  }

  function addChoice(evo) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "weapon-drop-option";
    const copy = document.createElement("span");
    copy.className = "weapon-drop-copy";
    const row = document.createElement("span");
    row.className = "weapon-drop-row";
    if (evo) {
      const help = document.createElement("span");
      help.className = "weapon-help";
      help.textContent = "?";
      help.setAttribute("aria-label", evo.name + " details");
      help.addEventListener("mouseenter", function () { showWeaponInfoTip(help, evo); });
      help.addEventListener("mouseleave", hideWeaponTip);
      help.addEventListener("click", function (event) {
        event.stopPropagation();
      });
      row.appendChild(help);
    }
    const name = document.createElement("span");
    name.className = "weapon-drop-name";
    name.textContent = evo ? evo.name : "None";
    row.appendChild(name);
    if (evo && !evo.handled) {
      const mark = document.createElement("span");
      mark.className = "weapon-warning";
      mark.textContent = "⚠";
      mark.setAttribute("aria-label", evo.warning || "This evolution is not fully handled in the damage model.");
      mark.addEventListener("mouseenter", function () { showWeaponWarningTip(mark, evo); });
      mark.addEventListener("mouseleave", hideWeaponTip);
      row.appendChild(mark);
    }
    copy.appendChild(row);
    if (evoSummary(evo)) {
      const summary = document.createElement("span");
      summary.className = "weapon-drop-note";
      summary.textContent = evoSummary(evo);
      copy.appendChild(summary);
    }
    option.appendChild(copy);
    option.addEventListener("click", function (event) {
      event.stopPropagation();
      state.evolutions[tier] = evo ? evo.id : "";
      list.hidden = true;
      hideWeaponTip();
      refresh();
      if (selectedWeaponName === weapon.name) applyWeaponToCalculator(weapon);
    });
    list.appendChild(option);
  }

  addChoice(null);
  choices.forEach(addChoice);
  button.addEventListener("click", function (event) {
    event.stopPropagation();
    const open = list.hidden;
    document.querySelectorAll(".weapon-drop-list").forEach(function (other) { other.hidden = true; });
    hideWeaponTip();
    list.hidden = !open;
  });
  refresh();
  wrap.appendChild(button);
  wrap.appendChild(list);
  label.appendChild(caption);
  label.appendChild(note);
  label.appendChild(wrap);
  return label;
}

function weaponSettingsMenu(weapon) {
  const state = weaponState(weapon.name);
  const menu = document.createElement("div");
  menu.className = "weapon-settings";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "weapon-settings-toggle";
  button.setAttribute("aria-label", weapon.name + " settings");
  button.textContent = "⚙";
  const panel = document.createElement("div");
  panel.className = "weapon-settings-panel";
  panel.hidden = true;

  if (weapon.modes && weapon.modes.incarnon) {
    const modeLabel = document.createElement("label");
    modeLabel.className = "weapon-setting";
    modeLabel.appendChild(document.createTextNode("Fire mode"));
    const mode = document.createElement("select");
    Object.keys(weapon.modes).forEach(function (key) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = weapon.modes[key].label;
      mode.appendChild(option);
    });
    mode.value = state.fireMode;
    modeLabel.appendChild(mode);
    panel.appendChild(modeLabel);
  }

  const evoBox = document.createElement("fieldset");
  evoBox.className = "weapon-evo-settings";
  const evoLegend = document.createElement("legend");
  evoLegend.textContent = "Evolutions";
  evoBox.appendChild(evoLegend);
  const tiers = [];
  (weapon.evolutions || []).forEach(function (evo) {
    if (evo.tier > 1 && tiers.indexOf(evo.tier) < 0) tiers.push(evo.tier);
  });
  tiers.sort(function (a, b) { return a - b; });
  tiers.forEach(function (tier) {
    const choices = (weapon.evolutions || []).filter(function (evo) { return evo.tier === tier; });
    if (choices.length) evoBox.appendChild(evolutionSelect(weapon, tier, choices));
  });
  if (tiers.length) panel.appendChild(evoBox);

  const mode = panel.querySelector(".weapon-setting select");
  if (mode) {
    mode.addEventListener("change", function () {
      state.fireMode = mode.value;
      if (selectedWeaponName === weapon.name) applyWeaponToCalculator(weapon);
    });
  }

  button.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
    const open = panel.hidden;
    document.querySelectorAll(".weapon-settings-panel").forEach(function (other) {
      other.hidden = true;
    });
    panel.hidden = !open;
  });
  panel.addEventListener("click", function (event) {
    event.stopPropagation();
    if (event.target.closest && event.target.closest(".weapon-drop-wrap")) return;
    panel.querySelectorAll(".weapon-drop-list").forEach(function (list) {
      list.hidden = true;
    });
    hideWeaponTip();
  });

  menu.appendChild(button);
  menu.appendChild(panel);
  return menu;
}

function renderWeaponGrid() {
  const grid = document.querySelector("#weapon-grid");
  const search = document.querySelector("#weapon-search");
  if (!grid) return;
  const query = (search && search.value || "").trim().toLowerCase();
  grid.textContent = "";
  weaponCatalog.filter(function (weapon) {
    return !query || weapon.name.toLowerCase().indexOf(query) >= 0;
  }).forEach(function (weapon) {
    const card = document.createElement("article");
    card.className = "weapon-card" + (selectedWeaponName === weapon.name ? " selected" : "");
    const pick = document.createElement("button");
    pick.type = "button";
    pick.className = "weapon-pick";
    pick.setAttribute("aria-pressed", selectedWeaponName === weapon.name ? "true" : "false");
    const image = document.createElement("img");
    image.src = weapon.image;
    image.alt = weapon.name;
    const name = document.createElement("span");
    name.textContent = weapon.name;
    pick.appendChild(image);
    pick.appendChild(name);
    pick.addEventListener("click", function () {
      if (selectedWeaponName === weapon.name) {
        selectedWeaponName = "";
        clearWeaponFromCalculator();
      } else {
        selectedWeaponName = weapon.name;
        applyWeaponToCalculator(weapon);
      }
      renderWeaponGrid();
    });
    card.appendChild(pick);
    card.appendChild(weaponSettingsMenu(weapon));
    grid.appendChild(card);
  });
}

function loadWeaponScript(src) {
  return new Promise(function (resolve, reject) {
    const script = document.createElement("script");
    script.src = src;
    script.onload = function () { resolve(); };
    script.onerror = function () { reject(new Error("Could not load " + src)); };
    document.head.appendChild(script);
  });
}

async function readWeaponFile(path) {
  await loadWeaponScript(encodeURI(path)).catch(function () { return null; });
  return (window.weaponCatalogFiles && window.weaponCatalogFiles[path]) || null;
}

async function loadWeaponCatalog() {
  const grid = document.querySelector("#weapon-grid");
  const catalog = await readWeaponFile("weapons/catalog.js");
  if (!catalog) {
    if (grid) grid.textContent = "Could not load the weapon catalog.";
    return;
  }

  const entries = catalog.weapons || [];
  const weapons = await Promise.all(entries.map(async function (entry) {
    const weapon = await readWeaponFile(entry.file);
    if (!weapon) throw new Error("Could not load " + entry.file);
    return weapon;
  })).catch(function () { return null; });
  if (!weapons) {
    if (grid) grid.textContent = "Could not load the weapon catalog.";
    return;
  }

  weaponCatalog.length = 0;
  weapons.forEach(function (weapon) { weaponCatalog.push(weapon); });
  renderWeaponGrid();
}

if (typeof document !== "undefined") {
  const search = document.querySelector("#weapon-search");
  if (search) search.addEventListener("input", renderWeaponGrid);
  document.addEventListener("click", function (event) {
    if (event.target.closest && event.target.closest(".weapon-settings")) return;
    document.querySelectorAll(".weapon-settings-panel").forEach(function (panel) {
      panel.hidden = true;
    });
    document.querySelectorAll(".weapon-drop-list").forEach(function (list) {
      list.hidden = true;
    });
    hideWeaponTip();
  });
  loadWeaponCatalog();
}

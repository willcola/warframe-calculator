const form = document.querySelector("#build-form");
const summaryEl = document.querySelector("#calc-summary");
const inputEl = document.querySelector("#calc-input");
const outputEl = document.querySelector("#calc-output");

function parseArithmetic(raw) {
  const text = String(raw == null ? "" : raw).replace(/[\s,]/g, "");
  if (!text) return null;
  let index = 0;

  function primary() {
    let sign = 1;
    if (text[index] === "+") index += 1;
    else if (text[index] === "-") {
      sign = -1;
      index += 1;
    }
    if (text[index] === "(") {
      index += 1;
      const nested = sum();
      if (nested == null || text[index] !== ")") return null;
      index += 1;
      return sign * nested;
    }
    const start = index;
    if (text[index] === ".") index += 1;
    let digits = false;
    while (index < text.length && text[index] >= "0" && text[index] <= "9") {
      digits = true;
      index += 1;
    }
    if (text[index] === ".") {
      index += 1;
      while (index < text.length && text[index] >= "0" && text[index] <= "9") {
        digits = true;
        index += 1;
      }
    }
    if (!digits) return null;
    const value = Number(text.slice(start, index));
    return Number.isFinite(value) ? sign * value : null;
  }

  function product() {
    let value = primary();
    if (value == null) return null;
    while (text[index] === "*" || text[index] === "/") {
      const operator = text[index];
      index += 1;
      const right = primary();
      if (right == null) return null;
      if (operator === "/") {
        if (right === 0) return null;
        value /= right;
      } else {
        value *= right;
      }
    }
    return value;
  }

  function sum() {
    let value = product();
    if (value == null) return null;
    while (text[index] === "+" || text[index] === "-") {
      const operator = text[index];
      index += 1;
      const right = product();
      if (right == null) return null;
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  const value = sum();
  return value == null || index !== text.length ? null : value;
}

function evaluateArithmetic(raw) {
  const text = String(raw == null ? "" : raw).trim();
  if (!text) return 0;
  const value = parseArithmetic(text);
  if (value != null) return value;
  const shortened = text.replace(/[\s,+\-*/.(]+$/, "");
  if (!shortened || shortened === text) return 0;
  const partial = parseArithmetic(shortened);
  return partial == null ? 0 : partial;
}

function readFinalMultipliers() {
  return form.elements.finalMultipliers.value.split(/\n/).map(function (line) {
    return parseArithmetic(line.trim());
  }).filter(function (value) {
    return value != null;
  });
}

function readNumber(name) {
  return evaluateArithmetic(form.elements[name].value);
}

const BASE_DAMAGE_FIELDS = [
  "impact", "puncture", "slash", "heat", "cold", "electricity", "toxin", "tau",
  "blast", "radiation", "gas", "magnetic", "viral", "corrosive"
];
const PROFILE_STAT_FIELDS = [
  "headshotMultiplier",
  "critChance",
  "critMultiplier",
  "statusChance",
  "multishot"
];
let baseProfiles = [];
let activeBase = 0;
let projectileOrder = "sequential";

function blankDamage() {
  const damage = {};
  BASE_DAMAGE_FIELDS.forEach(function (type) { damage[type] = "0"; });
  return damage;
}

function blankStats() {
  return {
    headshotMultiplier: "3",
    critChance: "0",
    critMultiplier: "1",
    statusChance: "0",
    multishot: "1"
  };
}

function readDamageFields() {
  const damage = {};
  BASE_DAMAGE_FIELDS.forEach(function (type) { damage[type] = form.elements[type].value; });
  return damage;
}

function readStatFields() {
  const stats = {};
  PROFILE_STAT_FIELDS.forEach(function (name) { stats[name] = form.elements[name].value; });
  return stats;
}

function damageValues(damage) {
  const values = {};
  BASE_DAMAGE_FIELDS.forEach(function (type) {
    values[type] = evaluateArithmetic(damage && damage[type]);
  });
  return values;
}

function statValues(stats) {
  const source = stats || blankStats();
  const values = {};
  PROFILE_STAT_FIELDS.forEach(function (name) {
    values[name] = evaluateArithmetic(source[name]);
  });
  return values;
}

function saveActiveBase() {
  const profile = baseProfiles[activeBase];
  if (!profile) return;
  profile.damage = readDamageFields();
  profile.stats = readStatFields();
  profile.name = form.elements.baseName.value;
}

function loadActiveBase() {
  const profile = baseProfiles[activeBase];
  const stats = profile.stats || blankStats();
  BASE_DAMAGE_FIELDS.forEach(function (type) {
    form.elements[type].value = profile.damage[type];
  });
  PROFILE_STAT_FIELDS.forEach(function (name) {
    form.elements[name].value = stats[name];
  });
  form.elements.baseName.value = profile.name;
}

function tabLabel(profile, index) {
  const name = profile.name && profile.name.trim();
  return name || ("Projectile " + (index + 1));
}

function renderBaseTabs() {
  const bar = document.querySelector("#base-tabs");
  if (!bar) return;
  bar.textContent = "";
  baseProfiles.forEach(function (profile, index) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tab" + (index === activeBase ? " active" : "");
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", index === activeBase ? "true" : "false");
    button.textContent = tabLabel(profile, index);
    button.addEventListener("click", function () {
      if (index === activeBase) return;
      saveActiveBase();
      activeBase = index;
      loadActiveBase();
      render();
    });
    bar.appendChild(button);
  });

  const add = document.createElement("button");
  add.type = "button";
  add.className = "add";
  add.textContent = "Add";
  add.addEventListener("click", function () {
    saveActiveBase();
    baseProfiles.push({
      name: "Projectile " + (baseProfiles.length + 1),
      damage: blankDamage(),
      stats: blankStats()
    });
    activeBase = baseProfiles.length - 1;
    loadActiveBase();
    render();
    form.elements.baseName.focus();
    form.elements.baseName.select();
  });
  bar.appendChild(add);

  if (baseProfiles.length > 1) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "Remove";
    remove.addEventListener("click", function () {
      baseProfiles.splice(activeBase, 1);
      activeBase = Math.min(activeBase, baseProfiles.length - 1);
      loadActiveBase();
      render();
    });
    bar.appendChild(remove);
  }
}

function readBuild() {
  const n = readNumber;
  const active = baseProfiles[activeBase] || {
    name: "Projectile",
    damage: readDamageFields(),
    stats: readStatFields()
  };
  const activeStats = statValues(active.stats);
  return {
    base: damageValues(active.damage),
    bases: baseProfiles.map(function (profile) { return damageValues(profile.damage); }),
    baseNames: baseProfiles.map(function (profile, index) { return tabLabel(profile, index); }),
    profileStats: baseProfiles.map(function (profile) { return statValues(profile.stats); }),
    projectileOrder: projectileOrder,
    progenitor: {
      element: form.elements.progenitorElement.value,
      percent: n("progenitorPercent")
    },
    physicalCombo: form.elements.physicalCombo.value,
    elementalCombos: readElementalCombos(),
    critChance: activeStats.critChance,
    critMultiplier: activeStats.critMultiplier,
    statusChance: activeStats.statusChance,
    multishot: activeStats.multishot,
    fireRate: n("fireRate"),
    trigger: form.elements.trigger.value,
    burstCount: n("burstCount"),
    burstDelay: n("burstDelay"),
    headshotMultiplier: activeStats.headshotMultiplier,
    hit: {
      location: form.elements.hitLocation.value
    },
    finalMultipliers: readFinalMultipliers(),
    quantize: form.elements.quantize.checked,
    graphSeconds: readGraphSeconds(),
    enemyArmor: readEnemyArmor(),
    bonuses: {
      baseDamage: n("bonusBaseDamage"),
      faction: n("bonusFaction"),
      multishot: n("bonusMultishot"),
      critChance: n("bonusCritChance"),
      critDamage: n("bonusCritDamage"),
      statusChance: n("bonusStatusChance"),
      statusDamage: n("bonusStatusDamage"),
      fireRate: n("bonusFireRate"),
      weakPoint: n("bonusWeakPoint"),
      headshot: n("bonusHeadshot"),
      damage: {
        impact: n("bonusImpact"),
        puncture: n("bonusPuncture"),
        slash: n("bonusSlash"),
        heat: n("bonusHeat"),
        cold: n("bonusCold"),
        electricity: n("bonusElectricity"),
        toxin: n("bonusToxin"),
        tau: n("bonusTau"),
        blast: n("bonusBlast"),
        radiation: n("bonusRadiation"),
        gas: n("bonusGas"),
        magnetic: n("bonusMagnetic"),
        viral: n("bonusViral"),
        corrosive: n("bonusCorrosive")
      },
      uncombined: {
        heat: n("uncombinedHeat"),
        cold: n("uncombinedCold"),
        electricity: n("uncombinedElectricity"),
        toxin: n("uncombinedToxin")
      }
    }
  };
}

function readGraphSeconds() {
  const text = form.elements.graphSeconds.value.trim();
  if (!text) return 10;
  const value = evaluateArithmetic(text);
  return value >= 0 ? value : 10;
}

function readEnemyArmor() {
  const field = form.elements.enemyArmor;
  const text = field && field.value.trim();
  if (!text) return 2700;
  const value = evaluateArithmetic(text);
  if (value == null) return 2700;
  return Math.min(2700, Math.max(0, value));
}

function clampEnemyArmorField() {
  const field = form.elements.enemyArmor;
  if (!field) return;
  const text = field.value.trim();
  if (/^[-+]?\d*\.?\d+$/.test(text) && Number(text) > 2700) field.value = "2700";
  if (/^[-+]?\d*\.?\d+$/.test(text) && Number(text) < 0) field.value = "0";
}

function clampProgenitorPercent() {
  const field = form.elements.progenitorPercent;
  const text = field.value.trim();
  if (/^[-+]?\d*\.?\d+$/.test(text) && Number(text) > 60) field.value = "60";
}

const ELEMENTAL_COMBO_FIELDS = [
  "comboBlast",
  "comboRadiation",
  "comboGas",
  "comboMagnetic",
  "comboViral",
  "comboCorrosive"
];

function readElementalCombos() {
  return ELEMENTAL_COMBO_FIELDS.filter(function (name) {
    return form.elements[name].checked;
  }).map(function (name) {
    return form.elements[name].value;
  });
}

function syncElementalCombos(combos) {
  const used = {};

  combos.forEach(function (combo) {
    const fieldName = "combo" + combo.combo.charAt(0).toUpperCase() + combo.combo.slice(1);
    const box = form.elements[fieldName];
    const elementsFree = combo.types.every(function (type) { return !used[type]; });
    const enabled = combo.available && elementsFree;

    if (!enabled) box.checked = false;
    box.disabled = !enabled;
    if (box.checked) {
      combo.types.forEach(function (type) { used[type] = true; });
    }
  });
}

function syncPhysicalCombo(combos) {
  const select = form.elements.physicalCombo;
  const choiceNeeded = combos.length > 1;
  select.disabled = !choiceNeeded;

  if (!choiceNeeded) {
    select.value = combos.length === 1 ? combos[0].combo : "";
    return;
  }

  const stillValid = combos.some(function (combo) { return combo.combo === select.value; });
  if (!stillValid) select.value = combos[0].combo;
}

function syncBurstFields() {
  const burst = form.elements.trigger.value === "burst";
  document.querySelector("#burst-stats").hidden = !burst;
  form.elements.burstDelay.disabled = !burst;
}

function render() {
  clampProgenitorPercent();
  clampEnemyArmorField();
  syncBurstFields();
  saveActiveBase();
  const build = readBuild();
  syncPhysicalCombo(listPhysicalCombos(build));
  syncElementalCombos(listElementalCombos(build));
  build.physicalCombo = form.elements.physicalCombo.value;
  build.elementalCombos = readElementalCombos();
  build.primed = readPrimed();
  build.debuffs = {};
  let result = calculateDamage(build);
  syncDebuffDefaults(result);
  build.debuffs = {
    puncture: debuffOn(result, "puncture"),
    cold: debuffOn(result, "cold"),
    tau: debuffOn(result, "tau"),
    heat: debuffOn(result, "heat"),
    corrosive: debuffOn(result, "corrosive"),
    viral: debuffOn(result, "viral"),
    magnetic: debuffOn(result, "magnetic")
  };
  result = calculateDamage(build);

  summaryEl.textContent = result.summary || "";
  inputEl.textContent = JSON.stringify(build, null, 2);
  outputEl.textContent = JSON.stringify(result, null, 2);
  renderBaseTabs();
  renderResults(result, build);
}

const DAMAGE_NAMES = {
  impact: "Impact",
  puncture: "Puncture",
  slash: "Slash",
  heat: "Heat",
  cold: "Cold",
  electricity: "Electricity",
  toxin: "Toxin",
  tau: "Tau",
  blast: "Blast",
  radiation: "Radiation",
  gas: "Gas",
  magnetic: "Magnetic",
  viral: "Viral",
  corrosive: "Corrosive",
  hit: "Bullets",
  sum: "Sum",
  bind: "Bind",
  marrow: "Marrow",
  rend: "Rend"
};

const DAMAGE_ORDER = Object.keys(DAMAGE_NAMES);
DAMAGE_NAMES.armor = "Damage reduction";
const DOT_COLORS = {
  slash: "#e15b64",
  heat: "#f08a2c",
  toxin: "#7dce6a",
  electricity: "#6cb6ff",
  impact: "#d7d7d7",
  puncture: "#e6c15a",
  cold: "#8fd4ff",
  gas: "#c9c14a",
  corrosive: "#b6e36a",
  magnetic: "#7aa2ff",
  radiation: "#d4f25a",
  viral: "#5dcaa5",
  tau: "#e07ad4",
  armor: "#c4a46a",
  bind: "#b48cff",
  marrow: "#d98b6a",
  rend: "#c45c8a",
  blast: "#f4e27a",
  hit: "#ff9a3a",
  sum: "#f4e6d6",
  total: "#f4e6d6"
};
const resultsBody = document.querySelector("#results-body");
const breakdownBody = document.querySelector("#breakdown-body");
const bucketBody = document.querySelector("#bucket-body");
const debuffMax = {
  impact: false, puncture: false, slash: false, heat: false, cold: false, electricity: false, toxin: false, tau: false,
  blast: false, radiation: false, gas: false, magnetic: false, viral: false, corrosive: false, bind: false, marrow: false, rend: false
};
const debuffSeen = {};

function primeField(type) {
  return "prime" + type.charAt(0).toUpperCase() + type.slice(1);
}

function readPrimed() {
  const primed = {};
  PRIME_TYPES.forEach(function (type) {
    const field = form.elements[primeField(type)];
    primed[type] = !!(field && field.checked);
  });
  return primed;
}

function setPrimed(type, checked) {
  const field = form.elements[primeField(type)];
  if (field) field.checked = !!checked;
}
const reportOpen = {
  raw: true,
  health: false,
  armor: false,
  shield: false
};
let statsMenuOpen = false;
let resultsMenuOpen = false;
const stackHidden = {};

function bulletAxis(timeline) {
  let lowest = Infinity;
  let highest = 0;
  timeline.forEach(function (point) {
    const value = point.types[0] ? Number(point.types[0].dps) || 0 : 0;
    if (value < lowest) lowest = value;
    if (value > highest) highest = value;
  });
  if (!Number.isFinite(lowest)) lowest = 0;
  return {
    min: lowest,
    max: highest || lowest || 1
  };
}

function weaponAppliesStatus(result, type) {
  return (result.profiles || []).some(function (profile) {
    const damage = profile.perProjectile || {};
    return (Number(profile.statusChance) || 0) > 0 && (Number(damage[type]) || 0) > 0;
  });
}

function debuffAvailable(result, type) {
  const primed = (result && result.primed) || readPrimed();
  return !!(primed && primed[type]) || weaponAppliesStatus(result || {}, type);
}

function syncDebuffDefaults(result) {
  PRIME_TYPES.forEach(function (type) {
    const available = debuffAvailable(result, type);
    if (available && !debuffSeen[type]) {
      debuffMax[type] = true;
      debuffSeen[type] = true;
    }
    if (!available) debuffSeen[type] = false;
  });
}

function debuffOn(result, type) {
  return debuffAvailable(result, type) && !!debuffMax[type];
}

function debuffOptions(result) {
  const details = {
    puncture: "5 stacks, +25% crit chance",
    heat: "50% armor strip",
    cold: "10 stacks, +1.0 crit multiplier",
    tau: "10 stacks, +100% status chance",
    magnetic: "10 stacks, +325% damage to shields and Overguard",
    viral: "10 stacks, +325% damage to health",
    corrosive: "10 stacks, 80% armor strip"
  };
  return PRIME_TYPES.filter(function (type) {
    return debuffAvailable(result, type);
  }).map(function (type) {
    return { id: type, label: DAMAGE_NAMES[type] || type, detail: details[type] || "" };
  });
}

function settingsChoice(box, labelText, detail) {
  const label = document.createElement("label");
  label.className = "check";
  const text = document.createElement("span");
  text.textContent = labelText;
  if (detail) {
    const note = document.createElement("small");
    note.textContent = detail;
    text.appendChild(note);
  }
  label.appendChild(box);
  label.appendChild(text);
  return label;
}

function settingsMenu(config) {
  const quantize = form.elements.quantize;
  const wrap = document.createElement("div");
  wrap.className = "debuff-menu" + (config.menuClass ? " " + config.menuClass : "");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "debuff-toggle";
  button.textContent = "Settings";
  const panel = document.createElement("div");
  panel.className = "debuff-panel";
  panel.hidden = !config.isOpen();

  const quantizeBox = document.createElement("input");
  quantizeBox.type = "checkbox";
  quantizeBox.checked = quantize.checked;
  quantizeBox.addEventListener("change", function () {
    quantize.checked = quantizeBox.checked;
    config.keepOpen();
    render();
  });
  panel.appendChild(settingsChoice(quantizeBox, "Quantize damage"));

  if (config.seconds) panel.appendChild(config.seconds);

  if (config.armor) {
    const armorField = form.elements.enemyArmor;
    const armorLabel = document.createElement("label");
    armorLabel.className = "graph-seconds";
    armorLabel.appendChild(document.createTextNode("Enemy Armor"));
    const armorInput = document.createElement("input");
    armorInput.type = "text";
    armorInput.inputMode = "decimal";
    armorInput.className = "enemy-armor-input";
    armorInput.value = armorField.value;
    armorInput.disabled = !config.armorEnabled;
    armorInput.addEventListener("input", function () {
      armorField.value = armorInput.value;
      config.keepOpen();
      render();
    });
    armorLabel.appendChild(armorInput);
    panel.appendChild(armorLabel);
  }

  (config.options || []).forEach(function (option) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !!debuffMax[option.id];
    box.addEventListener("change", function () {
      debuffMax[option.id] = box.checked;
      config.keepOpen();
      render();
    });
    panel.appendChild(settingsChoice(box, option.label, option.detail));
  });

  button.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
    config.toggle();
    panel.hidden = !config.isOpen();
  });
  panel.addEventListener("click", function (event) {
    event.stopPropagation();
  });
  wrap.addEventListener("click", function (event) {
    event.stopPropagation();
  });
  wrap.appendChild(button);
  wrap.appendChild(panel);
  return wrap;
}

function visibleStackSeries(stacks) {
  const points = stacks.map(function (point) {
    return {
      time: point.time,
      shots: point.shots,
      types: point.types.filter(function (type) { return !stackHidden[type.type]; })
    };
  });
  points.span = stacks.span;
  points.yMax = points.reduce(function (max, point) {
    return point.types.reduce(function (peak, type) {
      return Math.max(peak, type.cap || 0, type.stacks || 0);
    }, max);
  }, 0) || 1;
  return points;
}

function axisSeconds(span) {
  if (!(span > 0)) return [0];
  const rough = span / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const candidates = [1, 2, 2.5, 5, 10];
  let step = candidates[0] * pow;
  candidates.forEach(function (factor) {
    const candidate = factor * pow;
    if (Math.abs(span / candidate - 4) < Math.abs(span / step - 4)) step = candidate;
  });
  const count = Math.floor(span / step + 1e-9);
  const labels = [];
  for (let index = 0; index <= count; index++) {
    labels.push(Math.round(index * step * 1e10) / 1e10);
  }
  const last = labels[labels.length - 1];
  if (span - last > step * 0.2) labels.push(span);
  else labels[labels.length - 1] = Math.round(span * 1e10) / 1e10;
  return labels;
}

function axisValue(value) {
  const absolute = Math.abs(value);
  if (absolute >= 1000000000) return formatNumber(value / 1000000000) + "B";
  if (absolute >= 1000000) return formatNumber(value / 1000000) + "M";
  if (absolute >= 1000) return formatNumber(value / 1000) + "k";
  return formatNumber(value);
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function damageRows(damage) {
  const rows = [];
  DAMAGE_ORDER.forEach(function (type) {
    const amount = damage && Number(damage[type]);
    if (amount > 0) rows.push({ name: DAMAGE_NAMES[type], amount: amount });
  });
  return rows;
}

function addRow(parent, cells) {
  const row = document.createElement("div");
  row.className = cells.length > 2 ? "tier-row" : "stat-row";
  cells.forEach(function (cell, index) {
    const el = document.createElement(index === cells.length - 1 ? "strong" : "span");
    el.textContent = cell;
    row.appendChild(el);
  });
  parent.appendChild(row);
}

function addBlock(title, note, parent) {
  const block = document.createElement("section");
  block.className = "block";
  const head = document.createElement("div");
  head.className = "block-head";
  const heading = document.createElement("h3");
  heading.textContent = title;
  head.appendChild(heading);
  if (note) {
    const line = document.createElement("p");
    line.className = "block-note";
    line.textContent = note;
    head.appendChild(line);
  }
  block.appendChild(head);
  (parent || resultsBody).appendChild(block);
  return block;
}

function bonusTotal(source, keys) {
  return keys.reduce(function (total, key) {
    return total + (Number(source[key]) || 0);
  }, 0);
}

function bucketRows(build) {
  const bonuses = build.bonuses || {};
  const damage = bonuses.damage || {};
  const rows = [
    ["Modded base", bonuses.baseDamage],
    ["Modded faction", bonuses.faction],
    ["Modded CHC", bonuses.critChance],
    ["Modded CHD", bonuses.critDamage],
    ["Modded status", bonuses.statusChance],
    ["Modded status damage", bonuses.statusDamage],
    ["Modded multishot", bonuses.multishot],
    ["Modded fire rate", bonuses.fireRate],
    ["Modded weakpoint", bonuses.weakPoint],
    ["Modded headshot", bonuses.headshot],
    ["Modded IPS", bonusTotal(damage, ["impact", "puncture", "slash"])],
    ["Modded elemental", bonusTotal(damage, [
      "heat", "cold", "electricity", "toxin", "tau",
      "blast", "radiation", "gas", "magnetic", "viral", "corrosive"
    ])],
    ["Uncombined elemental", bonusTotal(bonuses.uncombined || {}, ["heat", "cold", "electricity", "toxin"])]
  ];
  return rows.filter(function (row) { return row[1]; }).sort(function (a, b) {
    return b[1] - a[1];
  });
}

function meanOf(points, read) {
  if (!points || !points.length) return 0;
  const total = points.reduce(function (sum, point) {
    return sum + (Number(read(point)) || 0);
  }, 0);
  return total / points.length;
}

function nearestAt(points, time) {
  return points.reduce(function (best, point) {
    return Math.abs(point.time - time) < Math.abs(best.time - time) ? point : best;
  });
}

function graphTotals(result) {
  const bullets = result.bulletDps || [];
  const dots = result.dotDps || [];
  const gun = bullets.length
    ? meanOf(bullets, function (point) {
      return point.types && point.types[0] ? point.types[0].dps : 0;
    })
    : Number(result.dps) || 0;
  const dot = meanOf(dots, function (point) { return point.total; });
  return { gun: gun, dot: dot, sum: gun + dot };
}

function averageShot(crit, fallback) {
  const tiers = crit.tiers || [];
  if (!tiers.length) return { total: fallback.total, damage: fallback.damage };
  const damage = {};
  let total = 0;
  tiers.forEach(function (tier) {
    const weight = (Number(tier.chance) || 0) / 100;
    total += (Number(tier.total) || 0) * weight;
    Object.keys(tier.damage || {}).forEach(function (type) {
      damage[type] = (damage[type] || 0) + (Number(tier.damage[type]) || 0) * weight;
    });
  });
  return { total: total, damage: damage };
}

function combinedAverage(profiles) {
  const damage = {};
  let total = 0;
  profiles.forEach(function (profile) {
    const part = averageShot(profile.crit || { tiers: [] }, { total: profile.average || 0, damage: {} });
    total += part.total;
    Object.keys(part.damage || {}).forEach(function (type) {
      damage[type] = (damage[type] || 0) + part.damage[type];
    });
  });
  return { total: total, damage: damage };
}

function armorPointAt(armor, series, index, time) {
  if (!armor || !armor.length) return null;
  if (armor.length === series.length) return armor[index];
  return nearestAt(armor, time);
}

function scaleDpsSeries(series, stacks, type, armor, shotArmor) {
  if (!series || !series.length) return [];
  const points = series.map(function (point, index) {
    const sample = stacks && stacks.length
      ? (stacks.length === series.length ? stacks[index] : nearestAt(stacks, point.time))
      : null;
    const armorSample = armorPointAt(armor, series, index, point.time);
    const viral = type ? stackedDamageMultiplier(stackAmount(sample, type)) : 1;
    const armorScale = armorSample
      ? (shotArmor ? armorSample.shotMultiplier : armorSample.multiplier)
      : 1;
    const scale = viral * armorScale;
    const types = (point.types || []).map(function (entry) {
      const next = Object.assign({}, entry);
      if (next.dps != null) next.dps = next.dps * scale;
      return next;
    });
    return Object.assign({}, point, {
      types: types,
      total: (Number(point.total) || 0) * scale
    });
  });
  points.span = series.span;
  return points;
}

function flatGunSeries(dps, stacks, type, armor) {
  if (!stacks || !stacks.length) return [];
  const points = stacks.map(function (point, index) {
    const armorSample = armorPointAt(armor, stacks, index, point.time);
    const armorScale = armorSample ? armorSample.shotMultiplier : 1;
    const viral = type ? stackedDamageMultiplier(stackAmount(point, type)) : 1;
    const value = (Number(dps) || 0) * viral * armorScale;
    return {
      time: point.time,
      shots: point.shots,
      total: value,
      types: [{ type: "hit", dps: value }]
    };
  });
  points.span = stacks.span;
  return points;
}

function seriesMean(series, read) {
  if (!series || !series.length) return 0;
  return meanOf(series, read);
}

function scaledTotals(bullets, dots, flatGun) {
  const gun = bullets.length
    ? seriesMean(bullets, function (point) {
      return point.types && point.types[0] ? point.types[0].dps : 0;
    })
    : flatGun;
  const dot = seriesMean(dots, function (point) { return point.total; });
  return { gun: gun, dot: dot, sum: gun + dot };
}

function appendDpsTotals(parent, totals) {
  const totalsRow = document.createElement("div");
  totalsRow.className = "graph-totals";
  [
    ["Gun DPS", totals.gun],
    ["DoT DPS", totals.dot],
    ["Sum DPS", totals.sum]
  ].forEach(function (entry) {
    const figure = document.createElement("p");
    const value = document.createElement("strong");
    value.textContent = formatNumber(entry[1]);
    const label = document.createElement("span");
    label.textContent = entry[0];
    figure.appendChild(value);
    figure.appendChild(label);
    totalsRow.appendChild(figure);
  });
  parent.appendChild(totalsRow);
}

function blastOverflowDiscarded(overflow, stacks, scaleType, armor) {
  if (!overflow) return 0;
  if (!scaleType && !(armor && armor.active)) return Number(overflow.discarded) || 0;
  let discarded = 0;
  const discardedAtShot = overflow.discardedAtShot || [];
  const fireRate = Number(overflow.fireRate) || 0;
  for (let shot = 0; shot < discardedAtShot.length; shot++) {
    const time = fireRate > 0 ? shot / fireRate : 0;
    const sample = stacks && stacks.length && fireRate > 0
      ? nearestAt(stacks, time)
      : null;
    const armorSample = armor && armor.length && fireRate > 0
      ? nearestAt(armor, time)
      : null;
    const viral = scaleType ? stackedDamageMultiplier(stackAmount(sample, scaleType)) : 1;
    const armorScale = !overflow.armored && armorSample && armor.active ? armorSample.multiplier : 1;
    discarded += (Number(discardedAtShot[shot]) || 0) * viral * armorScale;
  }
  return discarded;
}

function blastOverflowLosses(overflow, stacks, scaleType, dots, blastSeries, armor) {
  const discarded = blastOverflowDiscarded(overflow, stacks, scaleType, armor);
  if (!(discarded > 0)) return { blast: 0, dot: 0 };
  const span = dots && Number(dots.span) > 0 ? Number(dots.span) : 0;
  if (!(span > 0)) {
    const blast = Number(overflow.lossPercent) || 0;
    return { blast: blast, dot: blast };
  }
  const lost = discarded / span;
  const actualBlast = meanOf(blastSeries || [], function (point) {
    return point.types && point.types[0] ? point.types[0].dps : 0;
  });
  const actualDot = meanOf(dots || [], function (point) { return point.total; });
  const blastPotential = actualBlast + lost;
  const dotPotential = actualDot + lost;
  return {
    blast: blastPotential > 0 ? lost / blastPotential * 100 : 0,
    dot: dotPotential > 0 ? lost / dotPotential * 100 : 0
  };
}

function renderChartFold(parent, key, bullets, dots, stacks, overflow, scaleType, armor) {
  if (!(bullets && bullets.length) && !(dots && dots.length) && !(stacks && stacks.length) && !(armor && armor.length)) return;
  renderDpsGraphs(parent, bullets, dots, stacks, key, overflow, scaleType, armor);
}

function renderDpsReport(parent, title, totals, chartKey, bullets, dots, stacks, foldKey, overflow, scaleType, armor) {
  const report = document.createElement("section");
  report.className = "dps-report";
  const body = foldKey ? sectionFold(report, title, foldKey, foldKey === "rawDps") : report;
  if (!foldKey) {
    const heading = document.createElement("h3");
    heading.textContent = title;
    report.appendChild(heading);
  }
  appendDpsTotals(body, totals);
  renderChartFold(body, chartKey, bullets, dots, stacks, overflow, scaleType, armor);
  parent.appendChild(report);
}

function chartFold(parent, title, key, help, defaultOpen) {
  const details = document.createElement("details");
  details.className = "chart-fold";
  details.open = reportOpen[key] == null ? defaultOpen !== false : reportOpen[key];
  const summary = document.createElement("summary");
  summary.textContent = title;
  if (help) summary.appendChild(help);
  details.appendChild(summary);
  const body = document.createElement("div");
  body.className = "chart-fold-body";
  details.appendChild(body);
  details.addEventListener("toggle", function () {
    reportOpen[key] = details.open;
  });
  parent.appendChild(details);
  return body;
}

function seriesWithout(dots, name) {
  const points = dots.map(function (point) {
    const types = (point.types || []).filter(function (type) { return type.type !== name; });
    const total = types.reduce(function (sum, type) { return sum + (Number(type.dps) || 0); }, 0);
    return {
      time: point.time,
      shots: point.shots,
      types: types,
      total: total
    };
  });
  points.span = dots.span;
  return points;
}

function seriesOnly(dots, name) {
  const points = dots.map(function (point) {
    const types = (point.types || []).filter(function (type) { return type.type === name; });
    const total = types.reduce(function (sum, type) { return sum + (Number(type.dps) || 0); }, 0);
    return {
      time: point.time,
      shots: point.shots,
      types: types,
      total: total
    };
  });
  points.span = dots.span;
  return points;
}

function hasTauComboStacks(stacks) {
  return !!(stacks && stacks.length && stacks[0].types.some(function (type) {
    return type.type === "bind" || type.type === "marrow" || type.type === "rend";
  }));
}

function tauComboStackHelp() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "help";
  button.setAttribute("aria-label", "Bind, Marrow, and Rend duration");
  button.textContent = "?";
  const tip = document.createElement("span");
  tip.className = "help-tip";
  tip.setAttribute("role", "tooltip");
  tip.textContent = "Bind, Marrow, and Rend duration is not confirmed. The wiki does not list a duration for those statuses. The Status stacks graph currently assumes 8 seconds, the same as Tau, until further testing.";
  button.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
  });
  button.appendChild(tip);
  return button;
}

function blastChartHelp() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "help";
  button.setAttribute("aria-label", "How the Blast chart works");
  button.textContent = "?";
  const tip = document.createElement("span");
  tip.className = "help-tip";
  tip.setAttribute("role", "tooltip");
  tip.textContent = "Each point is the Blast damage paid in that slice of time, shown as DPS. Blast pays when a proc detonates, so the line jumps and then drops. A shot applies a whole number of Blast procs, and that number can change from shot to shot. When it can change, this chart averages 32 fights of those rolls, and a taller spike means more of those fights detonated on the same shot. The dashed line is the average of this chart, and that average is the Blast DPS over the window. When overflow discards Blast procs, a warning under the graph reports both the Blast DPS lost and the total DoT DPS lost. Each percent is the lost Blast DPS divided by the DPS that would have been paid if those discarded procs had detonated. Other DoTs make the total DoT DPS loss smaller than the Blast DPS loss.";
  button.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
  });
  button.appendChild(tip);
  return button;
}

function addChartNote(parent, text) {
  const note = document.createElement("p");
  note.className = "block-note";
  note.textContent = text;
  parent.appendChild(note);
}

function armorReductionSeries(armor) {
  if (!armor || !armor.length) return [];
  const points = armor.map(function (point) {
    return {
      time: point.time,
      shots: point.shots,
      types: [{ type: "armor", dps: (Number(point.reduction) || 0) * 100 }]
    };
  });
  points.span = armor.span;
  return points;
}

function renderDpsGraphs(parent, bullets, dots, stacks, chartKey, overflow, scaleType, armor) {
  const hasBlast = dots.length && dots[0].types.some(function (type) { return type.type === "blast"; });
  const dotSeries = hasBlast ? seriesWithout(dots, "blast") : dots;
  const blastSeries = hasBlast ? seriesOnly(dots, "blast") : [];
  if (bullets.length) {
    const bulletBlock = chartFold(parent, "Bullet DPS", chartKey + "-bullet");
    addChartNote(bulletBlock, "Bullet DPS at each moment");
    const bulletRange = bulletAxis(bullets);
    bulletBlock.appendChild(dotGraph(bullets, {
      label: "Bullet DPS at each moment",
      includeTotal: false,
      yMin: bulletRange.min,
      yMax: bulletRange.max
    }));
    bulletBlock.appendChild(dotLegend(bullets, false));
  }
  if (dotSeries.length && dotSeries[0].types.length) {
    const timelineBlock = chartFold(parent, "DoT DPS", chartKey + "-dot");
    addChartNote(timelineBlock, "DoT DPS at each moment");
    timelineBlock.appendChild(dotGraph(dotSeries, { label: "DoT DPS at each moment" }));
    timelineBlock.appendChild(dotLegend(dotSeries, true));
  }
  if (blastSeries.length) {
    const blastBlock = chartFold(parent, "Blast DPS", chartKey + "-blast", blastChartHelp());
    addChartNote(blastBlock, "Blast DPS at each moment");
    const blastAverage = meanOf(blastSeries, function (point) {
      return point.types && point.types[0] ? point.types[0].dps : 0;
    });
    blastBlock.appendChild(dotGraph(blastSeries, {
      label: "Blast DPS at each moment",
      includeTotal: false,
      average: blastAverage
    }));
    const blastLegend = dotLegend(blastSeries, false);
    const averageItem = document.createElement("span");
    const averageSwatch = document.createElement("i");
    averageSwatch.className = "dot-swatch";
    averageSwatch.style.background = "#fff4e4";
    averageItem.appendChild(averageSwatch);
    averageItem.appendChild(document.createTextNode("Average " + formatNumber(blastAverage)));
    blastLegend.appendChild(averageItem);
    blastBlock.appendChild(blastLegend);
    const overflowLoss = blastOverflowLosses(overflow, stacks, scaleType, dots, blastSeries, armor);
    if (overflowLoss.blast > 0 || overflowLoss.dot > 0) {
      const warning = document.createElement("div");
      warning.className = "warning-note";
      const blastLine = document.createElement("p");
      blastLine.textContent = formatNumber(overflowLoss.blast) + "% Blast DPS lost to overflow.";
      const dotLine = document.createElement("p");
      dotLine.textContent = formatNumber(overflowLoss.dot) + "% total DoT DPS lost to Blast overflow.";
      warning.appendChild(blastLine);
      warning.appendChild(dotLine);
      blastBlock.appendChild(warning);
    }
  }
  if (armor && armor.active) {
    const armorBlock = chartFold(parent, "Damage reduction", chartKey + "-armor");
    addChartNote(armorBlock, "Armor damage reduction at each moment");
    const armorSeries = armorReductionSeries(armor);
    armorBlock.appendChild(dotGraph(armorSeries, {
      label: "Armor damage reduction at each moment",
      includeTotal: false,
      yMin: 0,
      yMax: 100
    }));
    armorBlock.appendChild(dotLegend(armorSeries, false));
  }
  if (stacks && stacks.length) {
    const stackHelp = hasTauComboStacks(stacks) ? tauComboStackHelp() : null;
    const stackBlock = chartFold(parent, "Status stacks", chartKey + "-stacks", stackHelp);
    addChartNote(stackBlock, "Stacks at each moment");
    const shown = visibleStackSeries(stacks);
    stackBlock.appendChild(dotGraph(shown, {
      label: "Stacks at each moment",
      valueKey: "stacks",
      includeTotal: false,
      yMax: shown.yMax
    }));
    stackBlock.appendChild(stackLegend(stacks[0].types));
    const short = stacks[stacks.length - 1].types.filter(function (type) {
      return type.applied && type.cap > 0 && !type.reachesCap;
    });
    if (short.length) {
      const warning = document.createElement("div");
      warning.className = "warning-note";
      short.forEach(function (type) {
        const line = document.createElement("p");
        line.textContent = (DAMAGE_NAMES[type.type] || type.type) + " stacks expire before " + type.cap + ".";
        warning.appendChild(line);
      });
      stackBlock.appendChild(warning);
    }
  }
}

function projectileHelp(averageDamage, dps) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "help";
  button.setAttribute("aria-label", "Projectile average damage and DPS");
  button.textContent = "?";
  const tip = document.createElement("span");
  tip.className = "help-tip";
  tip.setAttribute("role", "tooltip");
  const damageLine = document.createElement("span");
  damageLine.textContent = "Average Damage " + formatNumber(averageDamage);
  const dpsLine = document.createElement("span");
  dpsLine.textContent = "Damage Per Second " + formatNumber(dps);
  tip.appendChild(damageLine);
  tip.appendChild(dpsLine);
  button.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
  });
  button.appendChild(tip);
  return button;
}

function breakdownFold(parent, title, key, defaultOpen, chartStyle, note, help) {
  const details = document.createElement("details");
  const subtle = chartStyle === "subtle";
  const boxed = chartStyle === true || chartStyle === "boxed";
  details.className = (subtle ? "chart-fold" : boxed ? "fold report-fold" : "projectile-detail projectile-fold") + " projectile-breakdown";
  details.open = reportOpen[key] == null ? defaultOpen : reportOpen[key];
  const summary = document.createElement("summary");
  summary.textContent = title;
  if (note) {
    const mark = document.createElement("span");
    mark.className = "projectile-share";
    mark.textContent = note;
    summary.appendChild(mark);
  }
  if (help) summary.appendChild(help);
  details.appendChild(summary);
  const body = document.createElement("div");
  body.className = subtle ? "chart-fold-body" : boxed ? "fold-body" : "projectile-fold-body";
  details.appendChild(body);
  details.addEventListener("toggle", function () {
    reportOpen[key] = details.open;
  });
  parent.appendChild(details);
  return body;
}

function sectionFold(parent, title, key, defaultOpen) {
  const details = document.createElement("details");
  details.className = "fold report-fold";
  details.open = reportOpen[key] == null ? defaultOpen : reportOpen[key];
  const summary = document.createElement("summary");
  summary.textContent = title;
  details.appendChild(summary);
  const body = document.createElement("div");
  body.className = "fold-body";
  details.appendChild(body);
  details.addEventListener("toggle", function () {
    reportOpen[key] = details.open;
  });
  parent.appendChild(details);
  return body;
}

function reportFold(parent, title, key) {
  const details = document.createElement("details");
  details.className = "fold report-fold";
  details.open = reportOpen[key] !== false;
  const summary = document.createElement("summary");
  summary.textContent = title;
  details.appendChild(summary);
  const body = document.createElement("div");
  body.className = "fold-body";
  details.appendChild(body);
  details.addEventListener("toggle", function () {
    reportOpen[key] = details.open;
  });
  parent.appendChild(details);
  return body;
}

function renderResults(result, build) {
  const crit = result.crit || { tiers: [] };
  const status = result.statusProcs || { perProjectile: { types: {} }, perShot: { types: {} } };
  const profiles = result.profiles || [];

  const timeElapsed = document.querySelector("#time-elapsed");
  const timeField = timeElapsed.querySelector("input");
  const timeFocused = document.activeElement === timeField;
  const resultsHead = document.querySelector("#simulated-head");
  const previousMenu = resultsHead.querySelector(".results-menu");
  const previousArmor = previousMenu && previousMenu.querySelector(".enemy-armor-input");
  const armorFocused = previousArmor && document.activeElement === previousArmor;
  const armorStart = armorFocused ? previousArmor.selectionStart : null;
  const armorEnd = armorFocused ? previousArmor.selectionEnd : null;
  if (previousMenu) previousMenu.remove();
  resultsBody.textContent = "";
  const breakdownHead = document.querySelector("#breakdown-head");
  const previousBreakdownMenu = breakdownHead.querySelector(".debuff-menu");
  if (previousBreakdownMenu) previousBreakdownMenu.remove();
  breakdownBody.textContent = "";
  bucketBody.textContent = "";

  const average = profiles.length ? combinedAverage(profiles) : averageShot(crit, result);

  resultsHead.appendChild(settingsMenu({
    menuClass: "results-menu",
    seconds: timeElapsed,
    armor: true,
    armorEnabled: hasArmorStrip(result.perProjectile) || !!(result.primed && (result.primed.heat || result.primed.corrosive)),
    isOpen: function () { return resultsMenuOpen; },
    toggle: function () { resultsMenuOpen = !resultsMenuOpen; },
    keepOpen: function () { resultsMenuOpen = true; }
  }));
  if (timeFocused) timeField.focus();
  if (armorFocused) {
    const armorInput = resultsHead.querySelector(".enemy-armor-input");
    if (armorInput && !armorInput.disabled) {
      armorInput.focus();
      if (armorStart != null && armorEnd != null) armorInput.setSelectionRange(armorStart, armorEnd);
    }
  }

  const stacks = result.stacks || [];
  const bullets = result.bulletDps || [];
  const timeline = result.dotDps || [];
  renderDpsReport(
    resultsBody,
    "Raw",
    graphTotals(result),
    "rawCharts",
    bullets,
    timeline,
    stacks,
    "rawDps",
    result.blastOverflow,
    null
  );
  renderHealthReport(result);
  renderTargetReport(result, "magnetic", "DPS vs Shields/Overguard", "shieldGraph");

  breakdownHead.appendChild(settingsMenu({
    options: debuffOptions(result),
    isOpen: function () { return statsMenuOpen; },
    toggle: function () { statsMenuOpen = !statsMenuOpen; },
    keepOpen: function () { statsMenuOpen = true; }
  }));

  const buckets = bucketRows(build || {});
  if (!buckets.length) {
    const emptyBuckets = document.createElement("p");
    emptyBuckets.className = "block-note";
    emptyBuckets.textContent = "No mod bonuses.";
    bucketBody.appendChild(emptyBuckets);
  }
  buckets.forEach(function (bucket) {
    addRow(bucketBody, [bucket[0], "+" + formatNumber(bucket[1]) + "%"]);
  });

  const dots = result.dots || [];
  const listed = profiles.length ? profiles : [{
    name: "Projectile",
    average: average.total,
    shots: result.multishot,
    crit: crit,
    status: status
  }];
  const rawParent = reportFold(breakdownBody, "Raw", "raw");
  appendShotReadout(rawParent, average.total || 0, Number(result.dps) || 0);
  if (listed.length > 1) {
    renderStatGroup(rawParent, listed, dots, average, result, 1, true, "raw", "subtle");
  } else {
    renderProjectileDetails(listed[0], dots, 0, rawParent, 1);
  }
  const viralSelected = debuffOn(result, "viral");
  const healthArmor = breakdownHealthArmor(result);
  if (viralSelected && !healthArmor.active) {
    renderStatGroup(
      reportFold(breakdownBody, "vs Health", "health"),
      listed,
      dots,
      average,
      result,
      stackedDamageMultiplier(10),
      false,
      "health",
      "subtle"
    );
  }
  if (healthArmor.active) {
    renderStatGroup(
      reportFold(breakdownBody, "DPS vs Health w/ Armor", "armor"),
      listed,
      dots,
      average,
      result,
      { armor: healthArmor.multiplier, viral: viralSelected ? stackedDamageMultiplier(10) : 1 },
      false,
      "armor",
      "subtle"
    );
  }
  if (debuffOn(result, "magnetic")) {
    renderStatGroup(reportFold(breakdownBody, "vs Shields/Overguard", "shield"), listed, dots, average, result, stackedDamageMultiplier(10), false, "shield", "subtle");
  }

}

function appendShotReadout(parent, averageDamage, dps) {
  const row = document.createElement("div");
  row.className = "graph-totals shot-readout";
  [
    ["Average Damage", averageDamage],
    ["Damage Per Second", dps]
  ].forEach(function (entry) {
    const figure = document.createElement("p");
    const value = document.createElement("strong");
    value.textContent = formatNumber(entry[1]);
    const label = document.createElement("span");
    label.textContent = entry[0];
    figure.appendChild(value);
    figure.appendChild(label);
    row.appendChild(figure);
  });
  parent.appendChild(row);
}

function breakdownHealthArmor(result) {
  const damage = result.perProjectile || {};
  const armor = readEnemyArmor();
  const heatSelected = debuffOn(result, "heat");
  const corrosiveSelected = debuffOn(result, "corrosive");
  if ((!heatSelected && !corrosiveSelected) || !(armor > 0)) {
    return { active: false, multiplier: 1 };
  }
  return {
    active: true,
    multiplier: armorState(armor, heatSelected ? 0.5 : 0, corrosiveSelected ? 10 : 0).multiplier
  };
}

function renderHealthReport(result) {
  const damage = result.perProjectile || {};
  const armor = result.armor || [];
  const primed = result.primed || {};
  const hasViral = (Number(damage.viral) || 0) > 0 || !!primed.viral;
  const armorActive = !!(armor && armor.active);
  if (!hasViral && !armorActive) return;
  const stacks = result.stacks || [];
  const viralType = hasViral ? "viral" : null;
  const armorSeries = armorActive ? armor : null;
  const sequential = result.projectileOrder === "sequential";
  const bullets = sequential
    ? (armorActive ? (result.armoredHealthBulletDps || []) : (result.healthBulletDps || []))
    : (armorActive
      ? scaleDpsSeries(result.armoredBulletDps || [], stacks, viralType)
      : scaleDpsSeries(result.bulletDps || [], stacks, viralType));
  const dots = armorActive
    ? scaleDpsSeries(result.armoredDotDps || [], stacks, viralType)
    : scaleDpsSeries(result.dotDps || [], stacks, viralType);
  const gunSeries = bullets.length ? bullets : flatGunSeries(result.dps, stacks, viralType, armorSeries);
  const totals = scaledTotals(gunSeries, dots, Number(result.dps) || 0);
  renderDpsReport(
    resultsBody,
    armorActive ? "DPS vs Health w/ Armor" : "DPS vs Health",
    totals,
    "healthGraph",
    gunSeries,
    dots,
    stacks,
    "healthDps",
    armorActive ? (result.armoredBlastOverflow || result.blastOverflow) : result.blastOverflow,
    viralType,
    armorSeries
  );
}

function renderTargetReport(result, type, title, key) {
  const damage = result.perProjectile || {};
  const primed = result.primed || {};
  if (!((Number(damage[type]) || 0) > 0) && !primed[type]) return;
  const stacks = result.stacks || [];
  const sequential = result.projectileOrder === "sequential" && type === "magnetic";
  const bullets = sequential
    ? (result.shieldBulletDps || [])
    : scaleDpsSeries(result.bulletDps || [], stacks, type);
  const dots = scaleDpsSeries(result.dotDps || [], stacks, type);
  const gunSeries = bullets.length ? bullets : flatGunSeries(result.dps, stacks, type);
  const totals = scaledTotals(gunSeries, dots, Number(result.dps) || 0);
  renderDpsReport(resultsBody, title, totals, key, gunSeries, dots, stacks, type === "viral" ? "healthDps" : "shieldDps", result.blastOverflow, type);
}

function scaleListedProfile(profile, scale) {
  if (scale === 1 || !profile) return profile;
  const armorScale = scale && typeof scale === "object" ? scale : null;
  if (armorScale) return armoredListedProfile(profile, armorScale.armor, armorScale.viral);
  const crit = profile.crit ? Object.assign({}, profile.crit, {
    tiers: (profile.crit.tiers || []).map(function (tier) {
      const damage = {};
      Object.keys(tier.damage || {}).forEach(function (type) {
        damage[type] = tier.damage[type] * scale;
      });
      return Object.assign({}, tier, { total: (Number(tier.total) || 0) * scale, damage: damage });
    })
  }) : profile.crit;
  return Object.assign({}, profile, {
    average: (profile.average || 0) * scale,
    crit: crit
  });
}

function armoredListedProfile(profile, armorMultiplier, viralScale) {
  if (!profile) return profile;
  const shots = Number(profile.shots) > 0 ? Number(profile.shots) : 1;
  const viral = Number(viralScale) || 1;
  const armor = Number(armorMultiplier);
  const multiplier = Number.isFinite(armor) ? armor : 1;
  const crit = profile.crit ? Object.assign({}, profile.crit, {
    tiers: (profile.crit.tiers || []).map(function (tier) {
      const pellet = {};
      Object.keys(tier.damage || {}).forEach(function (type) {
        pellet[type] = (Number(tier.damage[type]) || 0) / shots;
      });
      const armored = armoredTypeDamage(pellet, multiplier);
      const damage = {};
      let total = 0;
      Object.keys(armored.damage).forEach(function (type) {
        damage[type] = armored.damage[type] * shots * viral;
        total += damage[type];
      });
      return Object.assign({}, tier, { total: total, damage: damage });
    })
  }) : profile.crit;
  const average = averageShot(crit || { tiers: [] }, { total: profile.average || 0, damage: {} });
  return Object.assign({}, profile, {
    average: average.total,
    crit: crit
  });
}

function scaledTick(tick, scale) {
  const value = Number(tick) || 0;
  if (scale && typeof scale === "object") {
    const armor = Number(scale.armor);
    const multiplier = Number.isFinite(armor) ? armor : 1;
    const reduced = multiplier < 1 ? applyArmorMinimum(value * multiplier, value) : value;
    return reduced * (Number(scale.viral) || 1);
  }
  return value * (scale || 1);
}

function renderStatGroup(parent, listed, dots, average, result, scale, hideTotal, foldPrefix, chartStyle) {
  const profiles = listed.map(function (profile) { return scaleListedProfile(profile, scale); });
  const combined = profiles.length > 1 ? combinedAverage(profiles) : null;
  const prefix = foldPrefix || "raw";
  if (!hideTotal) {
    appendShotReadout(
      parent,
      combined ? combined.total : (profiles[0] ? profiles[0].average : average.total) || 0,
      ((combined ? combined.total : (profiles[0] ? profiles[0].average : average.total)) || 0) * (Number(result.fireRate) || 0)
    );
  }
  if (profiles.length > 1) {
    const totalAverage = profiles.reduce(function (sum, profile) {
      return sum + (Number(profile.average) || 0);
    }, 0);
    profiles.forEach(function (profile, index) {
      const share = totalAverage ? ((Number(profile.average) || 0) / totalAverage) * 100 : 0;
      const note = formatNumber(share) + "%";
      const averageDamage = Number(profile.average) || 0;
      const help = projectileHelp(averageDamage, averageDamage * (Number(result.fireRate) || 0));
      const body = breakdownFold(parent, profile.name, prefix + "-projectile-" + index, true, chartStyle, note, help);
      renderProjectileDetails(profile, dots, index, body, scale);
    });
  } else {
    renderProjectileDetails(profiles[0], dots, 0, parent, scale);
  }
}

function averageCritMultiplier(crit) {
  const tiers = (crit && crit.tiers) || [];
  if (!tiers.length) return 1;
  return tiers.reduce(function (total, tier) {
    return total + (Number(tier.multiplier) || 0) * ((Number(tier.chance) || 0) / 100);
  }, 0);
}

function renderProjectileDetails(profile, dots, index, parent, scale) {
  const wrap = parent || resultsBody;
  const profileCrit = profile.crit || { tiers: [] };
  const critBlock = addBlock("Crit", null, wrap);
  addRow(critBlock, ["Crit Chance", formatNumber(profileCrit.chance) + "%"]);
  addRow(critBlock, ["Crit Damage", formatNumber(profileCrit.multiplier) + "×"]);
  if ((Number(profileCrit.headcrit) || 1) > 1) {
    addRow(critBlock, ["Headcrit", formatNumber(profileCrit.headcrit) + "×"]);
  }
  addRow(critBlock, ["Average multiplier", formatNumber(averageCritMultiplier(profileCrit)) + "×"]);
  (profileCrit.tiers || []).forEach(function (tier) {
    addRow(critBlock, [
      "Tier " + tier.tier,
      formatNumber(tier.chance) + "%",
      formatNumber(tier.total)
    ]);
  });

  const part = averageShot(profile.crit || { tiers: [] }, { total: profile.average || 0, damage: {} });
  const damageBlock = addBlock("Damage", null, wrap);
  const rows = damageRows(part.damage);
  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "block-note";
    empty.textContent = "No damage.";
    damageBlock.appendChild(empty);
  }
  rows.forEach(function (row) {
    const share = part.total ? (row.amount / part.total) * 100 : 0;
    addRow(damageBlock, [row.name, formatNumber(share) + "%", formatNumber(row.amount)]);
  });
  if (rows.length) addRow(damageBlock, ["Total", "100%", formatNumber(part.total)]);

  const profileStatus = profile.status || { perProjectile: { types: {}, procs: 0 }, perShot: { types: {}, procs: 0 }, chance: 0 };
  const statusBlock = addBlock("Status", null, wrap);
  addRow(statusBlock, ["Chance per projectile", formatNumber(profileStatus.chance) + "%"]);
  addRow(statusBlock, ["Procs per projectile", formatNumber(profileStatus.perProjectile.procs)]);
  addRow(statusBlock, ["Procs per shot", formatNumber(profileStatus.perShot.procs)]);
  Object.keys(profileStatus.perShot.types || {}).forEach(function (type) {
    const shot = profileStatus.perShot.types[type];
    addRow(statusBlock, [
      DAMAGE_NAMES[type] || type,
      formatNumber(shot.procs) + " procs/shot",
      formatNumber(shot.atLeastOne) + "%"
    ]);
  });

  const ownDots = (dots || []).filter(function (dot) {
    return dot.profile == null || dot.profile === index;
  });
  if (ownDots.length) {
    const dotBlock = addBlock("DOTs", null, wrap);
    ownDots.forEach(function (dot) {
      const title = dot.label || DAMAGE_NAMES[dot.type] || dot.type;
      addRow(dotBlock, [
        title,
        formatNumber(scaledTick(dot.tick, scale)) + " " + (dot.detail || "per tick")
      ]);
    });
  }
}

function dotGraph(timeline, settings) {
  const valueKey = settings && settings.valueKey ? settings.valueKey : "dps";
  const includeTotal = !settings || settings.includeTotal !== false;
  const width = 320;
  const height = 180;
  const pad = { top: 12, right: 8, bottom: 22, left: 46 };
  const plotWidth = width - pad.left - pad.right;
  const plotBottom = height - pad.bottom;
  const max = (settings && settings.yMax) || timeline.reduce(function (peak, point) {
    return Math.max(peak, includeTotal ? point.total : point.types.reduce(function (highest, type) {
      return Math.max(highest, type[valueKey] || 0);
    }, 0));
  }, 0) || 1;
  const yMin = settings && Number.isFinite(settings.yMin) ? settings.yMin : 0;
  const ySpan = max - yMin;
  const yRange = ySpan || 1;
  const span = timeline.span > 0 ? timeline.span : 0;
  const xOf = function (time) {
    if (!(span > 0)) return pad.left;
    return pad.left + (time / span) * plotWidth;
  };
  const yOf = function (value) {
    if (!ySpan) return (pad.top + plotBottom) / 2;
    return pad.top + (1 - (value - yMin) / yRange) * (plotBottom - pad.top);
  };
  const plot = document.createElement("div");
  plot.className = "dot-plot";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.setAttribute("class", "dot-graph");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", (settings && settings.label) || "DoT DPS at each moment");

  (ySpan ? [0, 0.5, 1] : [0.5]).forEach(function (step) {
    const value = ySpan ? yMin + ySpan * step : yMin;
    const y = yOf(value);
    const grid = document.createElementNS("http://www.w3.org/2000/svg", "line");
    grid.setAttribute("x1", pad.left);
    grid.setAttribute("x2", width - pad.right);
    grid.setAttribute("y1", y);
    grid.setAttribute("y2", y);
    grid.setAttribute("stroke", "#4f2a1a");
    grid.setAttribute("stroke-width", "1");
    svg.appendChild(grid);

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", pad.left - 4);
    label.setAttribute("y", y + 3);
    label.setAttribute("fill", "#b08a68");
    label.setAttribute("font-size", "10");
    label.setAttribute("text-anchor", "end");
    label.textContent = axisValue(value);
    svg.appendChild(label);
  });

  const seconds = axisSeconds(span);
  seconds.forEach(function (second, index) {
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", xOf(second));
    label.setAttribute("y", height - 6);
    label.setAttribute("fill", "#b08a68");
    label.setAttribute("font-size", "10");
    label.setAttribute("text-anchor", index === 0 ? "start" : index === seconds.length - 1 ? "end" : "middle");
    label.textContent = formatNumber(second) + "s";
    svg.appendChild(label);
  });

  const names = timeline[0].types.map(function (type) { return type.type; });
  if (includeTotal) names.push("total");
  names.forEach(function (name) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const commands = timeline.map(function (point, index) {
      const value = name === "total"
        ? point.total
        : point.types.filter(function (type) { return type.type === name; })[0][valueKey];
      return (index ? "L" : "M") + xOf(point.time) + " " + yOf(value);
    }).join(" ");
    path.setAttribute("d", commands);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", DOT_COLORS[name] || "#f4e6d6");
    path.setAttribute("stroke-width", name === "total" ? "2.5" : "1.5");
    svg.appendChild(path);
  });

  const marker = document.createElementNS("http://www.w3.org/2000/svg", "line");
  marker.setAttribute("y1", pad.top);
  marker.setAttribute("y2", plotBottom);
  marker.setAttribute("stroke", "#ffc56a");
  marker.setAttribute("stroke-width", "1");
  marker.setAttribute("visibility", "hidden");
  svg.appendChild(marker);

  if (settings && Number.isFinite(settings.average)) {
    const averageY = yOf(settings.average);
    const backing = document.createElementNS("http://www.w3.org/2000/svg", "line");
    backing.setAttribute("x1", pad.left);
    backing.setAttribute("x2", width - pad.right);
    backing.setAttribute("y1", averageY);
    backing.setAttribute("y2", averageY);
    backing.setAttribute("stroke", "#0c0907");
    backing.setAttribute("stroke-width", "5");
    svg.appendChild(backing);
    const averageLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
    averageLine.setAttribute("x1", pad.left);
    averageLine.setAttribute("x2", width - pad.right);
    averageLine.setAttribute("y1", averageY);
    averageLine.setAttribute("y2", averageY);
    averageLine.setAttribute("stroke", "#fff4e4");
    averageLine.setAttribute("stroke-width", "2.5");
    averageLine.setAttribute("stroke-dasharray", "7 4");
    svg.appendChild(averageLine);
  }

  plot.appendChild(svg);

  const tip = document.createElement("div");
  tip.className = "dot-tip";
  tip.hidden = true;
  plot.appendChild(tip);

  function nearestPoint(time) {
    return timeline.reduce(function (best, point) {
      return Math.abs(point.time - time) < Math.abs(best.time - time) ? point : best;
    });
  }

  plot.addEventListener("mousemove", function (event) {
    const bounds = svg.getBoundingClientRect();
    const viewX = ((event.clientX - bounds.left) / bounds.width) * width;
    const time = span > 0
      ? Math.min(span, Math.max(0, ((viewX - pad.left) / plotWidth) * span))
      : 0;
    const point = nearestPoint(time);
    const x = xOf(point.time);
    marker.setAttribute("x1", x);
    marker.setAttribute("x2", x);
    marker.setAttribute("visibility", "visible");

    tip.textContent = "";
    const heading = document.createElement("p");
    heading.textContent = formatNumber(point.time) + "s · " + formatNumber(point.shots) + " shots";
    tip.appendChild(heading);
    point.types.forEach(function (type) {
      const row = document.createElement("div");
      const name = document.createElement("span");
      name.textContent = DAMAGE_NAMES[type.type] || type.type;
      const value = document.createElement("span");
      value.textContent = formatNumber(type[valueKey]);
      row.appendChild(name);
      row.appendChild(value);
      tip.appendChild(row);
    });
    if (includeTotal) {
      const total = document.createElement("div");
      const totalName = document.createElement("span");
      totalName.textContent = "Total";
      const totalValue = document.createElement("span");
      totalValue.textContent = formatNumber(point.total);
      total.appendChild(totalName);
      total.appendChild(totalValue);
      tip.appendChild(total);
    }
    tip.hidden = false;

    const plotBounds = plot.getBoundingClientRect();
    const tipWidth = 160;
    const markerLeft = (x / width) * bounds.width;
    let left = markerLeft + 12;
    if (left + tipWidth > plotBounds.width) left = markerLeft - tipWidth - 12;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, event.clientY - plotBounds.top + 12) + "px";
  });

  plot.addEventListener("mouseleave", function () {
    marker.setAttribute("visibility", "hidden");
    tip.hidden = true;
  });

  return plot;
}

function stackLegend(types) {
  const legend = document.createElement("div");
  legend.className = "dot-legend";
  types.forEach(function (type) {
    const hidden = !!stackHidden[type.type];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "legend-toggle" + (hidden ? " is-off" : "");
    button.setAttribute("aria-pressed", hidden ? "false" : "true");
    const swatch = document.createElement("i");
    swatch.className = "dot-swatch";
    swatch.style.background = DOT_COLORS[type.type] || "#f4e6d6";
    button.appendChild(swatch);
    button.appendChild(document.createTextNode(DAMAGE_NAMES[type.type] || type.type));
    button.addEventListener("click", function () {
      if (stackHidden[type.type]) delete stackHidden[type.type];
      else stackHidden[type.type] = true;
      render();
    });
    legend.appendChild(button);
  });
  return legend;
}

function dotLegend(timeline, includeTotal) {
  const legend = document.createElement("div");
  legend.className = "dot-legend";
  const names = timeline[0].types.map(function (type) { return type.type; });
  if (includeTotal !== false) names.push("total");
  names.forEach(function (name) {
    const item = document.createElement("span");
    const swatch = document.createElement("i");
    swatch.className = "dot-swatch";
    swatch.style.background = DOT_COLORS[name] || "#f4e6d6";
    item.appendChild(swatch);
    item.appendChild(document.createTextNode(name === "total" ? "Total" : (DAMAGE_NAMES[name] || name)));
    legend.appendChild(item);
  });
  return legend;
}

Array.prototype.forEach.call(document.querySelectorAll("input[inputmode='decimal']"), function (field) {
  field.spellcheck = false;
  field.autocapitalize = "off";
});

baseProfiles = [{
  name: form.elements.baseName.value || "Projectile",
  damage: readDamageFields(),
  stats: readStatFields()
}];

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index++) {
    crc ^= bytes[index];
    for (let bit = 0; bit < 8; bit++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipFiles(files) {
  const encoder = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const locals = [];
  const centrals = [];
  let offset = 0;
  files.forEach(function (file) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.text);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(8, 0, true);
    view.setUint16(10, time, true);
    view.setUint16(12, date, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, data.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    locals.push(local);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(12, time, true);
    centralView.setUint16(14, date, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length;
  });
  const centralSize = centrals.reduce(function (sum, part) { return sum + part.length; }, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  const parts = locals.concat(centrals, [end]);
  const zip = new Uint8Array(parts.reduce(function (sum, part) { return sum + part.length; }, 0));
  let cursor = 0;
  parts.forEach(function (part) {
    zip.set(part, cursor);
    cursor += part.length;
  });
  return zip;
}

function fieldText(value, fallback) {
  if (value == null || value === "") return fallback;
  return String(value);
}

function applySavedInput(data) {
  const bases = Array.isArray(data.bases) && data.bases.length ? data.bases : [data.base || {}];
  const names = Array.isArray(data.baseNames) ? data.baseNames : [];
  const statsList = Array.isArray(data.profileStats) ? data.profileStats : [];
  baseProfiles = bases.map(function (damage, index) {
    const stored = blankDamage();
    BASE_DAMAGE_FIELDS.forEach(function (type) {
      if (damage && damage[type] != null && damage[type] !== "") stored[type] = String(damage[type]);
    });
    const stats = blankStats();
    const source = statsList[index] || {};
    PROFILE_STAT_FIELDS.forEach(function (name) {
      if (source[name] != null && source[name] !== "") stats[name] = String(source[name]);
    });
    return {
      name: names[index] || ("Projectile " + (index + 1)),
      damage: stored,
      stats: stats
    };
  });
  activeBase = 0;
  loadActiveBase();
  projectileOrder = data.projectileOrder === "simultaneous" ? "simultaneous" : "sequential";

  const progenitor = data.progenitor || {};
  form.elements.progenitorElement.value = progenitor.element || "";
  form.elements.progenitorPercent.value = fieldText(progenitor.percent, "0");

  const bonuses = data.bonuses || {};
  const bonusFields = {
    bonusBaseDamage: bonuses.baseDamage,
    bonusFaction: bonuses.faction,
    bonusMultishot: bonuses.multishot,
    bonusCritChance: bonuses.critChance,
    bonusCritDamage: bonuses.critDamage,
    bonusStatusChance: bonuses.statusChance,
    bonusStatusDamage: bonuses.statusDamage,
    bonusFireRate: bonuses.fireRate,
    bonusWeakPoint: bonuses.weakPoint,
    bonusHeadshot: bonuses.headshot
  };
  Object.keys(bonusFields).forEach(function (name) {
    form.elements[name].value = fieldText(bonusFields[name], "0");
  });
  const bonusDamage = bonuses.damage || {};
  BASE_DAMAGE_FIELDS.forEach(function (type) {
    const name = "bonus" + type.charAt(0).toUpperCase() + type.slice(1);
    form.elements[name].value = fieldText(bonusDamage[type], "0");
  });
  const uncombined = bonuses.uncombined || {};
  ["heat", "cold", "electricity", "toxin"].forEach(function (type) {
    const name = "uncombined" + type.charAt(0).toUpperCase() + type.slice(1);
    form.elements[name].value = fieldText(uncombined[type], "0");
  });

  form.elements.fireRate.value = fieldText(data.fireRate, "1");
  form.elements.trigger.value = data.trigger || "auto";
  form.elements.burstCount.value = fieldText(data.burstCount, "3");
  form.elements.burstDelay.value = fieldText(data.burstDelay, "0");
  form.elements.hitLocation.value = data.hit && data.hit.location ? data.hit.location : "body";
  form.elements.finalMultipliers.value = Array.isArray(data.finalMultipliers)
    ? data.finalMultipliers.map(String).join("\n")
    : "";
  form.elements.quantize.checked = data.quantize == null ? true : !!data.quantize;
  form.elements.graphSeconds.value = fieldText(data.graphSeconds, "10");
  form.elements.enemyArmor.value = fieldText(data.enemyArmor, "2700");

  ELEMENTAL_COMBO_FIELDS.forEach(function (name) {
    form.elements[name].checked = false;
  });
  (data.elementalCombos || []).forEach(function (combo) {
    const field = "combo" + combo.charAt(0).toUpperCase() + combo.slice(1);
    if (form.elements[field]) form.elements[field].checked = true;
  });
  if (data.physicalCombo) form.elements.physicalCombo.value = data.physicalCombo;

  const primed = data.primed || {};
  PRIME_TYPES.forEach(function (key) {
    setPrimed(key, !!primed[key]);
  });
  const debuffs = data.debuffs || {};
  PRIME_TYPES.forEach(function (key) {
    if (data.debuffs) {
      debuffMax[key] = !!debuffs[key];
      debuffSeen[key] = true;
    } else {
      debuffSeen[key] = false;
    }
  });
  render();
}

async function textFromZip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = -1;
  for (let index = bytes.length - 22; index >= 0; index--) {
    if (view.getUint32(index, true) === 0x06054b50) {
      end = index;
      break;
    }
  }
  if (end < 0) throw new Error("That zip has no input.txt.");
  const count = view.getUint16(end + 8, true);
  let cursor = view.getUint32(end + 16, true);
  let match = null;
  for (let file = 0; file < count; file++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const method = view.getUint16(cursor + 10, true);
    const size = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
    if (name.split("/").pop().toLowerCase() === "input.txt") {
      match = { method: method, size: size, localOffset: localOffset };
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  if (!match) throw new Error("That zip has no input.txt.");
  const local = match.localOffset;
  const nameLength = view.getUint16(local + 26, true);
  const extraLength = view.getUint16(local + 28, true);
  const start = local + 30 + nameLength + extraLength;
  const slice = bytes.slice(start, start + match.size);
  if (match.method === 0) return new TextDecoder().decode(slice);
  if (match.method === 8 && typeof DecompressionStream === "function") {
    const inflated = await new Response(new Blob([slice]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
    return new TextDecoder().decode(inflated);
  }
  throw new Error("That zip uses a compression this page cannot read.");
}

function loadLogFile(file) {
  const message = document.querySelector("#load-message");
  const reader = new FileReader();
  reader.onload = async function () {
    const zip = /\.zip$/i.test(file.name);
    const text = zip
      ? await textFromZip(reader.result).catch(function (error) {
        message.textContent = error.message || "Could not read that file.";
        return null;
      })
      : new TextDecoder().decode(reader.result);
    if (text == null) return;
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (error) {
      message.textContent = "That file is not a calculator input.";
      return;
    }
    if (!data || typeof data !== "object" || !data.bases && !data.base) {
      message.textContent = "That file is not a calculator input.";
      return;
    }
    applySavedInput(data);
    message.textContent = "Loaded " + (data.baseNames && data.baseNames.length > 1
      ? data.baseNames.length + " projectiles from " + file.name + "."
      : file.name + ".");
  };
  reader.onerror = function () {
    message.textContent = "Could not read that file.";
  };
  reader.readAsArrayBuffer(file);
}

function downloadLog(name) {
  const zip = zipFiles([
    { name: "input.txt", text: inputEl.textContent },
    { name: "output.txt", text: outputEl.textContent }
  ]);
  const url = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name + ".zip";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 0);
}

document.querySelector("#load-log").addEventListener("change", function () {
  const file = this.files && this.files[0];
  this.value = "";
  if (file) loadLogFile(file);
});

document.querySelector("#save-log").addEventListener("click", function (event) {
  event.preventDefault();
  event.stopPropagation();
  const entered = window.prompt("Name this log");
  if (entered == null) return;
  const name = entered.trim().replace(/[\\/:*?"<>|]/g, "").replace(/^\.+/, "");
  if (!name) return;
  downloadLog(name);
});

function closeSettingsMenus(event) {
  const target = event && event.target;
  const resultsMenu = document.querySelector("#simulated-head .debuff-menu");
  const statsMenu = document.querySelector("#breakdown-head .debuff-menu");
  if (resultsMenuOpen && !(resultsMenu && target && resultsMenu.contains(target))) {
    resultsMenuOpen = false;
  }
  if (statsMenuOpen && !(statsMenu && target && statsMenu.contains(target))) {
    statsMenuOpen = false;
  }
  if (resultsMenu) {
    const panel = resultsMenu.querySelector(".debuff-panel");
    if (panel) panel.hidden = !resultsMenuOpen;
  }
  if (statsMenu) {
    const panel = statsMenu.querySelector(".debuff-panel");
    if (panel) panel.hidden = !statsMenuOpen;
  }
}

Array.prototype.forEach.call(document.querySelectorAll(".result-fold > summary > .help, .fold > summary > .help"), function (button) {
  button.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
  });
});

document.addEventListener("click", closeSettingsMenus);

form.addEventListener("input", render);
form.addEventListener("change", render);
document.querySelector("[name=quantize]").addEventListener("change", render);
document.querySelector("[name=graphSeconds]").addEventListener("input", function () {
  resultsMenuOpen = true;
  render();
});
render();

/**
 * Weapon-side damage math.
 * Mod formulas still go here later. This file should not know about the page.
 *
 * Base damage is every listed type: physical, elemental, and elemental combined.
 * Progenitor bonus is applied first, using the sum of all of them:
 * bonus = total listed base damage * (percent / 100)
 * That amount is added to the chosen element, and the result is the base mods use.
 *
 * IPS mods then multiply only the matching Impact, Puncture, or Slash on that base.
 * A mod for a type the weapon does not have adds nothing.
 *
 * A Tau mod adds (total base damage × Tau %). When a physical combo is created,
 * innate Tau is folded into that combo along with the modded Tau.
 * Modded Tau merges into one modded physical type when that type has base IPS:
 * Impact becomes Bind, Puncture becomes Marrow, and Slash becomes Rend.
 * The merged amount is modded IPS + modded Tau. Other modded IPS stays separate.
 *
 * Primary elemental mods add (total base damage × mod %). Base element of that
 * type is included. Checked combinations merge those two amounts into Blast,
 * Radiation, Gas, Magnetic, Viral, or Corrosive. An element can only be used once.
 * Unchecked elements stay separate, even when a combo is possible.
 * A combined-element mod adds (total base damage × mod %) of that type.
 * It stays separate from primary combinations.
 * Uncombined element mods add (total base damage × mod %) after combinations,
 * so that heat or cold stays heat or cold even when Blast is combined.
 *
 * Entered damage is one projectile. Extra base tabs are more projectiles in that
 * same shot. Each tab is modded and quantized from its own total, and keeps its
 * own crit, status, multishot, and headshot multiplier. Fire rate, trigger, and
 * the progenitor bonus are shared. The shot adds the tabs. Pellets land in order,
 * including Multishot pellets, and status from an earlier pellet affects the next.
 * Status stacks on the target use the combined procs.
 * Base damage mods multiply that finished
 * projectile, then multishot multiplies the shot:
 * base multishot × (1 + multishot mods).
 * Faction damage is a separate multiplier on the shot: × (1 + faction damage %).
 * Extra multipliers are one factor per line, multiplied together. The product is
 * applied with base damage, after base-damage mods, so it scales the hit and
 * damage over time.
 * Final status chance = base status chance × (1 + status chance mods).
 * Tau status vulnerability multiplies that chance by 1 + 0.1 × whole stacks,
 * up to ×2 at 10 stacks. Fractional stacks add nothing.
 * Final fire rate = base fire rate × (1 + fire rate mods), in shots per second.
 * DPS = average crit-tier shot damage × final fire rate.
 * DoT ticks use modded base damage, which ignores IPS and elemental mods:
 * base × (1 + base damage %) × (1 + faction %). Faction is applied again on the tick.
 * Quantization changes the hit only. Ticks keep this unquantized base.
 * Heat, Electricity, and Toxin ticks also use their own mod percent.
 * Gas ticks use a direct Gas mod percent only, not Heat and Toxin that combined into Gas.
 * Slash ticks do not use Slash mods. Status damage applies to every tick.
 * Blast does not tick. Each proc lasts 1.5 seconds on its own. A shot rolls each
 * projectile separately, and each projectile is applied before the next one.
 * Reaching 10 detonates the stack. Overflow discards a proc only when the target
 * is already at 9 stacks and one projectile applies more than one Blast proc.
 * A proc that expires first detonates on its own for that one proc's damage.
 * One detonated proc is 0.3 × the same base, and 10 stacks deal that 10 times.
 * Heat, Cold, and direct Blast mods do not increase Blast proc damage.
 * Status chance is rolled per pellet. Up to 100% is one proc. Above 100%,
 * the whole number is guaranteed procs and the fraction is a chance of one more.
 * Each proc picks a type by its damage share. Multishot fires the whole number
 * of pellets, and the fraction is a chance of one extra pellet.
 *
 * Crit applies to that finished damage.
 * Final crit chance = base chance × (1 + crit chance mods).
 * The base critical multiplier is clamped to 0–32 and quantized with step 32/4095
 * before percentage crit-damage mods.
 * Final crit multiplier = quantized base multiplier × (1 + crit damage mods).
 * Tier 0 ignores the crit multiplier. Higher tiers use
 * 1 + tier × (headcrit × crit multiplier − 1).
 * Body shots and non-head weak points use headcrit 1.
 * Headshots use headcrit 2, unless the weapon's headshot multiplier is 1.
 * A 1x headshot multiplier never gains that crit bonus or Weakpoint bonuses,
 * even if headshot mods raise the multiplier. Headshot bonuses still apply.
 * The location multiplier still applies on tier 0.
 * Weak point: base headshot multiplier + weakpoint bonus.
 * Headshot: (base headshot multiplier + 1.5 × weakpoint bonus) × (1 + headshot bonus).
 *
 * Enemy shields, health types, and faction modifiers are out of scope.
 * Enemy armor is modeled for Simulated DPS when Heat or Corrosive is on the weapon.
 * Enemy damage reduction is 90% × sqrt(net armor / 2700) while net armor is at most 2700.
 * After armor, each damage type that is still present has a minimum damage of 1.
 * Corrosive removes 26% armor on the first stack, then 6% per stack, up to 80% at 10.
 * Heat ramps armor strip to 50% over 2 seconds. Heat and Corrosive multiply together.
 */

const PROGENITOR_ELEMENTS = [
  "impact",
  "heat",
  "cold",
  "electricity",
  "toxin",
  "magnetic",
  "radiation"
];

function sumDamage(damage) {
  return Object.values(damage).reduce((total, value) => total + (Number(value) || 0), 0);
}

function applyProgenitor(base, progenitor) {
  const adjusted = Object.assign({}, base);
  const element = progenitor && PROGENITOR_ELEMENTS.indexOf(progenitor.element) !== -1
    ? progenitor.element
    : "";
  const requested = progenitor ? Number(progenitor.percent) || 0 : 0;
  const percent = Math.min(60, Math.max(0, requested));

  if (!element || percent === 0) {
    return { base: adjusted, bonus: 0, percent: percent };
  }

  const bonus = sumDamage(base) * (percent / 100);
  adjusted[element] = (Number(adjusted[element]) || 0) + bonus;
  return { base: adjusted, bonus: bonus, percent: percent };
}

const IPS_TYPES = ["impact", "puncture", "slash"];

const PHYSICAL_COMBOS = [
  { type: "impact", combo: "bind", label: "Bind" },
  { type: "puncture", combo: "marrow", label: "Marrow" },
  { type: "slash", combo: "rend", label: "Rend" }
];

function damageMods(bonuses) {
  return bonuses && bonuses.damage ? bonuses.damage : {};
}

function physicalComboCandidates(base, bonuses) {
  const mods = damageMods(bonuses);
  const tauPercent = Number(mods.tau) || 0;
  const moddedTau = sumDamage(base) * (tauPercent / 100);
  if (moddedTau <= 0) return [];

  return PHYSICAL_COMBOS.filter(function (entry) {
    const baseAmount = Number(base[entry.type]) || 0;
    const percent = Number(mods[entry.type]) || 0;
    return baseAmount > 0 && percent > 0;
  });
}

function listPhysicalCombos(input) {
  const seen = {};
  const list = [];
  listedBases(input).forEach(function (entry) {
    const progenitor = applyProgenitor(entry.base, input.progenitor);
    physicalComboCandidates(progenitor.base, input.bonuses).forEach(function (combo) {
      if (seen[combo.combo]) return;
      seen[combo.combo] = true;
      list.push(combo);
    });
  });
  return list;
}

function applyIpsAndTau(base, bonuses, physicalCombo) {
  const damage = Object.assign({}, base);
  const mods = damageMods(bonuses);
  const totalBase = sumDamage(base);
  const moddedIps = {};

  IPS_TYPES.forEach(function (type) {
    const amount = Number(damage[type]) || 0;
    const percent = Number(mods[type]) || 0;
    moddedIps[type] = amount * (1 + percent / 100);
    damage[type] = moddedIps[type];
  });

  const tauPercent = Number(mods.tau) || 0;
  const moddedTau = totalBase * (tauPercent / 100);
  const innateTau = Number(base.tau) || 0;

  const candidates = physicalComboCandidates(base, bonuses);
  let chosen = null;
  if (candidates.length === 1) {
    chosen = candidates[0];
  } else if (candidates.length > 1) {
    chosen = candidates.filter(function (entry) {
      return entry.combo === physicalCombo;
    })[0] || candidates[0];
  }

  if (chosen) {
    damage[chosen.combo] = moddedIps[chosen.type] + innateTau + moddedTau;
    damage[chosen.type] = 0;
    damage.tau = 0;
  } else {
    damage.tau = innateTau + moddedTau;
  }

  return {
    damage: damage,
    moddedTau: moddedTau,
    candidates: candidates,
    chosen: chosen
  };
}

const PRIMARY_ELEMENTS = ["heat", "cold", "electricity", "toxin"];
const COMBINED_ELEMENTS = ["blast", "radiation", "gas", "magnetic", "viral", "corrosive"];

const ELEMENTAL_COMBOS = [
  { combo: "blast", types: ["heat", "cold"] },
  { combo: "radiation", types: ["heat", "electricity"] },
  { combo: "gas", types: ["heat", "toxin"] },
  { combo: "magnetic", types: ["cold", "electricity"] },
  { combo: "viral", types: ["cold", "toxin"] },
  { combo: "corrosive", types: ["electricity", "toxin"] }
];

function moddedPrimaries(base, bonuses) {
  const mods = damageMods(bonuses);
  const totalBase = sumDamage(base);
  const amounts = {};

  PRIMARY_ELEMENTS.forEach(function (type) {
    const baseAmount = Number(base[type]) || 0;
    const percent = Number(mods[type]) || 0;
    amounts[type] = baseAmount + totalBase * (percent / 100);
  });

  return amounts;
}

function listElementalCombos(input) {
  return ELEMENTAL_COMBOS.map(function (entry) {
    const available = listedBases(input).some(function (item) {
      const progenitor = applyProgenitor(item.base, input.progenitor);
      const amounts = moddedPrimaries(progenitor.base, input.bonuses);
      return amounts[entry.types[0]] > 0 && amounts[entry.types[1]] > 0;
    });
    return {
      combo: entry.combo,
      types: entry.types,
      available: available
    };
  });
}

function applyElementalCombos(damage, base, bonuses, selected) {
  const amounts = moddedPrimaries(base, bonuses);
  const chosen = Array.isArray(selected) ? selected : [];
  const used = {};
  const applied = [];

  PRIMARY_ELEMENTS.forEach(function (type) {
    damage[type] = amounts[type];
  });

  ELEMENTAL_COMBOS.forEach(function (entry) {
    const first = entry.types[0];
    const second = entry.types[1];
    const picked = chosen.indexOf(entry.combo) !== -1;
    if (!picked || used[first] || used[second]) return;
    if (amounts[first] <= 0 || amounts[second] <= 0) return;

    damage[entry.combo] = (Number(damage[entry.combo]) || 0) + amounts[first] + amounts[second];
    damage[first] = 0;
    damage[second] = 0;
    used[first] = true;
    used[second] = true;
    applied.push(entry.combo);
  });

  return applied;
}

function applyCombinedElementMods(damage, base, bonuses) {
  const mods = damageMods(bonuses);
  const totalBase = sumDamage(base);

  COMBINED_ELEMENTS.forEach(function (type) {
    const percent = Number(mods[type]) || 0;
    damage[type] = (Number(damage[type]) || 0) + totalBase * (percent / 100);
  });
}

function applyUncombinedElements(damage, base, bonuses) {
  const mods = bonuses && bonuses.uncombined ? bonuses.uncombined : {};
  const totalBase = sumDamage(base);
  PRIMARY_ELEMENTS.forEach(function (type) {
    const percent = Number(mods[type]) || 0;
    if (!percent) return;
    damage[type] = (Number(damage[type]) || 0) + totalBase * (percent / 100);
  });
}

function scaleDamage(damage, multiplier) {
  const scaled = {};
  Object.keys(damage).forEach(function (type) {
    scaled[type] = damage[type] * multiplier;
  });
  return scaled;
}

function isWeakHit(hit) {
  return hit && (hit.location === "weak" || hit.location === "head");
}

function bodyPartMultiplierForHit(input) {
  const hit = input.hit || {};
  if (!isWeakHit(hit)) return 1;

  const bonuses = input.bonuses || {};
  const baseMultiplier = Number(input.headshotMultiplier) || 0;
  const weakPointBonus = Number(input.headshotMultiplier) === 1
    ? 0
    : (Number(bonuses.weakPoint) || 0) / 100;
  const headshotBonus = (Number(bonuses.headshot) || 0) / 100;

  if (hit.location === "head") {
    return (baseMultiplier + 1.5 * weakPointBonus) * (1 + headshotBonus);
  }

  return baseMultiplier + weakPointBonus;
}

function headcritForHit(input) {
  const hit = input.hit || {};
  const baseHeadshot = Number(input.headshotMultiplier) || 0;
  if (hit.location === "head" && baseHeadshot !== 1) return 2;
  return 1;
}

function critTierMultiplier(tier, critMultiplier, headcrit, partMultiplier) {
  if (tier <= 0) return partMultiplier;
  return partMultiplier * (1 + tier * (headcrit * critMultiplier - 1));
}

function punctureCritChance(stacks) {
  return Math.min(5, Math.max(0, Math.floor(Number(stacks) || 0))) * 0.05;
}

function coldCritMultiplier(stacks) {
  const count = Math.max(0, Math.floor(Number(stacks) || 0));
  if (count <= 0) return 0;
  if (count >= 10) return 1;
  return 0.1 + (count - 1) * 0.05;
}

function tauMultiplier(stacks) {
  const count = Math.min(10, Math.max(0, Math.floor(Number(stacks) || 0)));
  return 1 + count * 0.1;
}

// Viral multiplies damage to health. Magnetic multiplies damage to shields and
// Overguard. The first whole stack is +100%, then +25% per stack, up to +325%
// at 10. Fractional stacks add nothing.
function stackedDamageMultiplier(stacks) {
  const count = Math.min(10, Math.max(0, Math.floor(Number(stacks) || 0)));
  if (count <= 0) return 1;
  return 1 + 1 + 0.25 * (count - 1);
}

const ENEMY_ARMOR_CAP = 2700;
const HEAT_ARMOR_DURATION = 6;
const HEAT_STRIP_STEP = 0.5;
const HEAT_STRIP_STEPS = 4;
const HEAT_REGAIN_STEP = 1.5;

function hasArmorStrip(damage) {
  return (Number(damage && damage.heat) || 0) > 0 || (Number(damage && damage.corrosive) || 0) > 0;
}

function clampEnemyArmor(value) {
  const armor = Number(value);
  if (!Number.isFinite(armor)) return ENEMY_ARMOR_CAP;
  return Math.min(ENEMY_ARMOR_CAP, Math.max(0, armor));
}

function enemyDamageReduction(armor) {
  const value = Math.max(0, Number(armor) || 0);
  if (value <= 0) return 0;
  if (value <= ENEMY_ARMOR_CAP) return 0.9 * Math.sqrt(value / ENEMY_ARMOR_CAP);
  return value / (value + 300);
}

function corrosiveArmorStrip(stacks) {
  const count = Math.min(10, Math.max(0, Math.floor(Number(stacks) || 0)));
  if (count <= 0) return 0;
  return 0.2 + 0.06 * count;
}

function heatStripFromSteps(steps) {
  const count = Math.max(0, Math.min(HEAT_STRIP_STEPS, Math.floor(Number(steps) || 0)));
  return 1 - Math.pow(0.5, count / HEAT_STRIP_STEPS);
}

function heatArmorStrip(time, heatStart, heatUntil, expireSteps) {
  if (heatStart == null || time + 1e-9 < heatStart) return 0;
  if (heatUntil == null || time <= heatUntil + 1e-9) {
    return heatStripFromSteps((time - heatStart) / HEAT_STRIP_STEP);
  }
  const startSteps = Math.max(0, Math.min(HEAT_STRIP_STEPS, Math.floor(Number(expireSteps) || 0)));
  const lost = Math.floor((time - heatUntil) / HEAT_REGAIN_STEP + 1e-9);
  return heatStripFromSteps(Math.max(0, startSteps - lost));
}

function armorState(baseArmor, heatStrip, corrosiveStacks) {
  const corrosiveStrip = corrosiveArmorStrip(corrosiveStacks);
  const armor = clampEnemyArmor(baseArmor) * (1 - heatStrip) * (1 - corrosiveStrip);
  const reduction = enemyDamageReduction(armor);
  return {
    armor: armor,
    heatStrip: heatStrip,
    corrosiveStrip: corrosiveStrip,
    reduction: reduction,
    multiplier: 1 - reduction
  };
}

function armorTimeline(damage, statusProcs, stacks, fireRate, seconds, enemyArmor, primed) {
  const primedHeat = !!(primed && primed.heat);
  const primedCorrosive = !!(primed && primed.corrosive);
  const present = hasArmorStrip(damage) || primedHeat || primedCorrosive;
  const baseArmor = clampEnemyArmor(enemyArmor);
  const times = stacks && stacks.length
    ? stacks.map(function (point) { return point.time; })
    : graphSampleTimes(fireRate, seconds);
  const perShot = statusProcs && statusProcs.perShot && statusProcs.perShot.types
    ? statusProcs.perShot.types
    : {};
  const heatProcs = perShot.heat ? Number(perShot.heat.procs) || 0 : 0;
  const points = [];
  let heatStart = primedHeat ? 0 : null;
  let heatUntil = primedHeat ? HEAT_ARMOR_DURATION : null;
  let expireSteps = 0;

  times.forEach(function (time, index) {
    if (heatProcs > 0) {
      if (heatStart == null || (heatUntil != null && time > heatUntil + 1e-9)) {
        heatStart = time;
        expireSteps = 0;
      }
      heatUntil = time + HEAT_ARMOR_DURATION;
    } else if (heatUntil != null && time > heatUntil + 1e-9 && expireSteps <= 0) {
      expireSteps = Math.floor((heatUntil - heatStart) / HEAT_STRIP_STEP + 1e-9);
    }

    const heatStrip = heatArmorStrip(time, heatStart, heatUntil, expireSteps);
    const sample = stacks && stacks.length
      ? (stacks[index] && Math.abs(stacks[index].time - time) < 1e-9 ? stacks[index] : stacks.filter(function (point) {
        return Math.abs(point.time - time) < 1e-9;
      })[0] || stacks[index])
      : null;
    const prior = index > 0 ? points[index - 1] : null;
    const corrosiveNow = stackAmount(sample, "corrosive");
    const corrosivePrior = prior ? prior.corrosiveStacks : (primedCorrosive ? 10 : 0);
    const current = armorState(baseArmor, heatStrip, corrosiveNow);
    const beforeShot = armorState(baseArmor, heatStrip, corrosivePrior);
    points.push({
      time: time,
      shots: sample && sample.shots != null
        ? sample.shots
        : Math.floor(time * fireRate + 1e-9) + 1,
      heatStrip: heatStrip,
      corrosiveStacks: corrosiveNow,
      armor: current.armor,
      reduction: current.reduction,
      multiplier: current.multiplier,
      shotArmor: beforeShot.armor,
      shotReduction: beforeShot.reduction,
      shotMultiplier: beforeShot.multiplier
    });
  });

  points.span = times.span || graphSecondsOf(seconds);
  points.present = present;
  points.baseArmor = baseArmor;
  points.active = present && baseArmor > 0;
  return points;
}

function stackAmount(point, type) {
  if (!point || !point.types) return 0;
  const found = point.types.filter(function (entry) { return entry.type === type; })[0];
  return found ? Number(found.stacks) || 0 : 0;
}

function debuffExtras(punctureStacks, coldStacks) {
  return {
    critChance: punctureCritChance(punctureStacks),
    critMultiplier: coldCritMultiplier(coldStacks)
  };
}

const PRIME_TYPES = [
  "puncture", "cold", "tau", "heat", "corrosive", "viral", "magnetic"
];

function primedMap(input) {
  const chosen = (input && input.primed) || {};
  const primed = {};
  PRIME_TYPES.forEach(function (type) {
    primed[type] = !!chosen[type];
  });
  return primed;
}

function primedCap(type) {
  if (type === "impact" || type === "puncture") return 5;
  if (type === "marrow") return 8;
  if (type === "slash" || type === "heat" || type === "electricity" || type === "toxin") return 1;
  return 10;
}

function primedDuration(type) {
  if (type === "puncture") return 10;
  if (type === "radiation") return 12;
  if (type === "corrosive" || type === "tau" || type === "bind" || type === "marrow" || type === "rend") return 8;
  if (type === "blast") return 1.5;
  if (type === "heat") return 6;
  return 6;
}

function primedActive(primed, type, time) {
  if (!primed || !primed[type]) return 0;
  if (time + 1e-9 >= primedDuration(type)) return 0;
  return primedCap(type);
}

function primedDotCount(primed, type, time, forStacks) {
  if (!primed || !primed[type]) return 0;
  const count = primedCap(type);
  if (type === "heat") {
    if (forStacks) return time < 6 - 1e-9 ? count : 0;
    return time + 1e-9 >= 1 && time <= 6 + 1e-9 ? count : 0;
  }
  if (type === "slash" || type === "toxin") {
    return time + 1e-9 >= 1 && time <= 6 + 1e-9 ? count : 0;
  }
  if (type === "electricity" || type === "gas") {
    return time < 6 - 1e-9 ? count : 0;
  }
  return 0;
}

function primedStartPoint(primed) {
  const types = ["puncture", "cold", "corrosive", "viral", "magnetic"].map(function (type) {
    return {
      type: type,
      stacks: primed && primed[type] ? primedCap(type) : 0
    };
  });
  return { time: 0, types: types };
}

function checkboxDebuffs(input) {
  const chosen = (input && input.debuffs) || {};
  return {
    critChance: chosen.puncture ? 0.25 : 0,
    critMultiplier: chosen.cold ? 1 : 0,
    tauStacks: chosen.tau ? 10 : 0
  };
}

function quantizeBaseCriticalMultiplier(baseCritMultiplier) {
  const value = Number(baseCritMultiplier);
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(32, Math.max(0, value));
  const code = Math.floor(clamped * 4095 / 32 + 0.5);
  return code * 32 / 4095;
}

function applyArmorMinimum(value, original) {
  if (!(Number(original) > 0)) return 0;
  const amount = Number(value) || 0;
  return amount < 1 ? 1 : amount;
}

function armoredTypeDamage(damage, armorMultiplier) {
  const scale = Number(armorMultiplier);
  const multiplier = Number.isFinite(scale) ? scale : 1;
  const armored = {};
  let total = 0;
  Object.keys(damage || {}).forEach(function (type) {
    const value = Number(damage[type]) || 0;
    if (!(value > 0)) {
      armored[type] = 0;
      return;
    }
    const reduced = multiplier < 1 ? applyArmorMinimum(value * multiplier, value) : value;
    armored[type] = reduced;
    total += reduced;
  });
  return { damage: armored, total: total };
}

function armoredShotTotal(tierDamage, shots, armorMultiplier) {
  const count = Number(shots);
  const pelletCount = count > 0 ? count : 1;
  const pellet = {};
  Object.keys(tierDamage || {}).forEach(function (type) {
    pellet[type] = (Number(tierDamage[type]) || 0) / pelletCount;
  });
  return armoredTypeDamage(pellet, armorMultiplier).total * pelletCount;
}

function armoredAverageFromCrit(crit, shots, armorMultiplier) {
  return (crit && crit.tiers || []).reduce(function (total, tier) {
    return total + armoredShotTotal(tier.damage, shots, armorMultiplier) * ((Number(tier.chance) || 0) / 100);
  }, 0);
}

function applyCrit(damage, input, extras) {
  const bonuses = input.bonuses || {};
  const added = extras || {};
  const baseChance = (Number(input.critChance) || 0) / 100;
  const chanceMods = (Number(bonuses.critChance) || 0) / 100;
  const finalChance = Math.max(0, baseChance * (1 + chanceMods) + (Number(added.critChance) || 0));

  const baseMultiplier = quantizeBaseCriticalMultiplier(input.critMultiplier);
  const critDamageMods = (Number(bonuses.critDamage) || 0) / 100;
  const finalMultiplier = baseMultiplier * (1 + critDamageMods) + (Number(added.critMultiplier) || 0);

  const minTier = Math.floor(finalChance + 1e-10);
  const fraction = Math.max(0, finalChance - minTier);
  const higherTier = fraction > 1e-10;
  const hit = input.hit || { location: "body" };
  const partMultiplier = bodyPartMultiplierForHit(input);
  const headcrit = headcritForHit(input);
  const location = hit.location === "weak" || hit.location === "head" ? hit.location : "body";
  const tierSpecs = [{
    tier: minTier,
    chance: (higherTier ? 1 - fraction : 1) * 100
  }];

  if (higherTier) {
    tierSpecs.push({
      tier: minTier + 1,
      chance: fraction * 100
    });
  }

  return {
    chance: finalChance * 100,
    multiplier: finalMultiplier,
    location: location,
    headshotMultiplier: partMultiplier,
    headcrit: headcrit,
    tiers: tierSpecs.map(function (spec) {
      const multiplier = critTierMultiplier(spec.tier, finalMultiplier, headcrit, partMultiplier);
      const tierDamage = scaleDamage(damage, multiplier);
      return {
        tier: spec.tier,
        chance: spec.chance,
        multiplier: multiplier,
        total: sumDamage(tierDamage),
        damage: tierDamage
      };
    })
  };
}

function pelletCount(input) {
  const count = Number(input.multishot);
  return Number.isFinite(count) && count > 0 ? count : 0;
}

function finalMultishot(input, baseCount) {
  const bonuses = input.bonuses || {};
  const bonus = (Number(bonuses.multishot) || 0) / 100;
  return baseCount * (1 + bonus);
}

function combinedFinalMultiplier(values) {
  const list = Array.isArray(values) ? values : [];
  const product = list.reduce(function (total, value) {
    const number = Number(value);
    return Number.isFinite(number) ? total * number : total;
  }, 1);
  return Math.round(product * 1e10) / 1e10;
}

function roundCalc(value) {
  return Math.round(value * 1e10) / 1e10;
}

function moddedFireRate(input) {
  const bonuses = input.bonuses || {};
  const base = Number(input.fireRate) || 0;
  const bonus = (Number(bonuses.fireRate) || 0) / 100;
  const scale = 1 + bonus;
  if (!(base > 0) || !(scale > 0)) return 0;
  const count = Number(input.burstCount);
  const delay = Number(input.burstDelay) || 0;
  if (input.trigger !== "burst" || !(count > 1)) return base * scale;
  const cycle = ((count - 1) * Math.max(0, delay) + (1 / base)) / scale;
  return cycle > 0 ? count / cycle : 0;
}

function moddedStatusChance(input) {
  const bonuses = input.bonuses || {};
  const base = (Number(input.statusChance) || 0) / 100;
  const bonus = (Number(bonuses.statusChance) || 0) / 100;
  return Math.max(0, base * (1 + bonus)) * 100;
}

function splitRoll(value) {
  const safe = Math.max(0, value);
  const guaranteed = Math.floor(safe + 1e-10);
  return { guaranteed: guaranteed, extra: Math.max(0, safe - guaranteed) };
}

function chanceOnOneRoll(ratio, weight) {
  if (ratio <= 0 || weight <= 0) return 0;
  const roll = splitRoll(ratio);
  const miss = Math.pow(1 - weight, roll.guaranteed) * (1 - roll.extra * weight);
  return 1 - miss;
}

function chanceAcrossPellets(pelletChance, multishot) {
  if (multishot <= 0 || pelletChance <= 0) return 0;
  if (pelletChance >= 1) return 1;
  const roll = splitRoll(multishot);
  const miss = 1 - pelletChance;
  const allMiss = Math.pow(miss, roll.guaranteed) * (1 - roll.extra * pelletChance);
  return 1 - allMiss;
}

function applyStatus(damage, statusChancePercent, pellets) {
  const chance = Math.max(0, (Number(statusChancePercent) || 0) / 100);
  const count = Number.isFinite(pellets) && pellets > 0 ? pellets : 0;
  const total = sumDamage(damage);
  const perProjectile = {};
  const perShot = {};
  const anyOnPellet = chance >= 1 ? 1 : chance;

  if (total > 0) {
    Object.keys(damage).forEach(function (type) {
      const amount = Number(damage[type]) || 0;
      if (amount <= 0) return;
      const weight = amount / total;
      const procs = chance * weight;
      const pelletChance = chanceOnOneRoll(chance, weight);
      perProjectile[type] = {
        weight: roundCalc(weight * 100),
        effective: roundCalc(pelletChance * 100),
        procs: roundCalc(procs)
      };
      perShot[type] = {
        procs: roundCalc(procs * count),
        atLeastOne: roundCalc(chanceAcrossPellets(pelletChance, count) * 100)
      };
    });
  }

  return {
    chance: roundCalc(chance * 100),
    perProjectile: {
      procs: roundCalc(chance),
      types: perProjectile
    },
    perShot: {
      procs: roundCalc(chance * count),
      anyProc: roundCalc(chanceAcrossPellets(anyOnPellet, count) * 100),
      types: perShot
    }
  };
}

function quantizeDamage(damage, baseTotal) {
  const scale = baseTotal / 32;
  const quantized = {};
  if (!(scale > 0)) return Object.assign({}, damage);
  Object.keys(damage).forEach(function (type) {
    const value = Number(damage[type]) || 0;
    quantized[type] = Math.round(value / scale) * scale;
  });
  return quantized;
}

const DOTS = [
  { type: "slash", coefficient: 0.35, bonus: "" },
  { type: "heat", coefficient: 0.5, bonus: "heat" },
  { type: "electricity", coefficient: 0.5, bonus: "electricity" },
  { type: "toxin", coefficient: 0.5, bonus: "toxin" },
  { type: "gas", coefficient: 0.5, bonus: "gas" }
];

function averageAdditionalMultiplier(crit) {
  const tiers = crit.tiers || [];
  if (!tiers.length) return 1;
  return tiers.reduce(function (total, tier) {
    return total + (Number(tier.multiplier) || 0) * ((Number(tier.chance) || 0) / 100);
  }, 0);
}

function dotTicks(input, baseTotal, damage, crit) {
  const bonuses = input.bonuses || {};
  const mods = bonuses.damage || {};
  const faction = 1 + ((Number(bonuses.faction) || 0) / 100);
  const statusDamage = 1 + ((Number(bonuses.statusDamage) || 0) / 100);
  const moddedBase = baseTotal * (1 + ((Number(bonuses.baseDamage) || 0) / 100)) * faction;
  const additional = averageAdditionalMultiplier(crit);

  const ticks = DOTS.filter(function (dot) {
    return (Number(damage[dot.type]) || 0) > 0;
  }).map(function (dot) {
    const element = dot.bonus ? (1 + ((Number(mods[dot.bonus]) || 0) / 100)) : 1;
    const tick = dot.coefficient * moddedBase * element * faction * statusDamage * additional;
    return {
      type: dot.type,
      detail: "per tick",
      tick: roundCalc(tick)
    };
  });

  if ((Number(damage.blast) || 0) > 0) {
    const single = 0.3 * moddedBase * faction * statusDamage * additional;
    ticks.push({
      type: "blast",
      label: "Blast",
      detail: "per proc",
      tick: roundCalc(single)
    });
    ticks.push({
      type: "blast",
      label: "Blast 10 stacks",
      detail: "on target",
      tick: roundCalc(single * 10)
    });
  }

  return ticks;
}

const DOT_WINDOWS = {
  slash: { start: 7, end: 1 },
  heat: { refresh: true, delay: 1 },
  toxin: { start: 7, end: 1 },
  electricity: { start: 6, end: 0 },
  gas: { start: 6, end: 0, cap: 10 }
};

const MAX_GRAPH_POINTS = 2500;

function graphSecondsOf(seconds) {
  const value = Number(seconds);
  return Number.isFinite(value) && value >= 0 ? value : 10;
}

function graphSampleTimes(fireRate, seconds) {
  const span = graphSecondsOf(seconds);
  const times = [];
  times.span = span;
  if (!(fireRate > 0)) return times;
  const lastIndex = Math.floor(span * fireRate + 1e-9);
  const count = lastIndex + 1;
  const stride = count > MAX_GRAPH_POINTS ? Math.ceil(count / MAX_GRAPH_POINTS) : 1;
  for (let index = 0; index <= lastIndex; index += stride) {
    times.push(roundCalc(index / fireRate));
  }
  const lastTime = roundCalc(lastIndex / fireRate);
  if (times[times.length - 1] !== lastTime) times.push(lastTime);
  return times;
}

function shotsPastDelay(time, fireRate, delay) {
  if (!(fireRate > 0) || time < delay) return 0;
  const last = Math.floor((time - delay) * fireRate + 1e-9);
  return last >= 0 ? last + 1 : 0;
}

function shotsStillTicking(time, fireRate, start, end) {
  if (!(fireRate > 0)) return 0;
  const earliest = (time - start) * fireRate;
  const latest = (time - end) * fireRate;
  const first = Math.max(0, Math.floor(earliest + 1e-9) + 1);
  const last = Math.floor(latest + 1e-9);
  return last >= first ? last - first + 1 : 0;
}

const BLAST_LIFE = 1.5;
const BLAST_CAP = 10;

// Each Blast proc expires on its own 1.5s timer and detonates for its own damage.
// Each projectile is applied on its own, then the stack is checked.
// Reaching 10 detonates the stack. Overflow discards procs past 10 only when
// the target is already at 9 stacks and that one projectile applies more than one proc.
const BLAST_TRIALS = 32;

function blastProcCount(mean, random) {
  if (!(mean > 0)) return 0;
  const whole = Math.floor(mean + 1e-12);
  const fraction = mean - whole;
  if (fraction > 1e-9 && random() < fraction) return whole + 1;
  return whole;
}

function blastNeedsTrials(sources) {
  return (sources || []).some(function (source) {
    const base = Number(source.procsPerPellet != null ? source.procsPerPellet : source.procsPerShot) || 0;
    if (Math.abs(base - Math.round(base)) > 1e-9) return true;
    const scales = source.scales;
    if (!scales) return false;
    for (let index = 0; index < scales.length; index++) {
      const mean = base * (scales[index] || 1);
      if (Math.abs(mean - Math.round(mean)) > 1e-9) return true;
    }
    return false;
  });
}

function blastRandom(seed) {
  let state = seed >>> 0;
  return function () {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function blastArmorMultiplier(armor, shot, fireRate) {
  if (!armor || !armor.active || !(fireRate > 0)) return 1;
  const sample = nearestArmorAt(armor, shot / fireRate);
  return sample ? Number(sample.multiplier) || 0 : 1;
}

function nearestArmorAt(armor, time) {
  if (!armor || !armor.length) return null;
  let best = armor[0];
  let bestDelta = Math.abs((Number(best.time) || 0) - time);
  for (let index = 1; index < armor.length; index++) {
    const delta = Math.abs((Number(armor[index].time) || 0) - time);
    if (delta < bestDelta) {
      best = armor[index];
      bestDelta = delta;
    }
  }
  return best;
}

function armoredBlastAmount(amount, factor, armorMultiplier) {
  const count = Number(amount) || 0;
  const proc = Number(factor) || 0;
  if (!(count > 0) || !(proc > 0)) return 0;
  if (!(armorMultiplier < 1)) return count * proc;
  return count * applyArmorMinimum(proc * armorMultiplier, proc);
}

function simulateBlastOnce(sources, fireRate, seconds, random, armor, primedBlast) {
  const span = graphSecondsOf(seconds);
  const lastShot = Math.max(0, Math.floor(span * fireRate + 1e-6));
  const atShot = [];
  const damageAtShot = [];
  const discardedAtShot = [];
  const detonatedAtShot = [];
  if (!(fireRate > 0)) {
    return { lastShot: 0, atShot: atShot, damageAtShot: damageAtShot, discardedAtShot: discardedAtShot, detonatedAtShot: detonatedAtShot };
  }

  const amounts = [];
  const expires = [];
  const factors = [];
  let head = 0;
  let tail = 0;
  const list = sources || [];

  function total() {
    let sum = 0;
    for (let index = head; index < tail; index++) sum += amounts[index];
    return sum;
  }

  const primedBlastCount = primedBlast && primedBlast.count > 0 ? primedBlast.count : 0;
  const primedBlastFactor = primedBlast ? Number(primedBlast.factor) || 0 : 0;
  if (primedBlastCount > 0) {
    amounts[tail] = primedBlastCount;
    expires[tail] = BLAST_LIFE;
    factors[tail] = primedBlastFactor;
    tail += 1;
  }

  for (let shot = 0; shot <= lastShot; shot++) {
    const time = shot / fireRate;
    let damage = 0;
    const armorMultiplier = blastArmorMultiplier(armor, shot, fireRate);
    while (head < tail && expires[head] <= time + 1e-9) {
      damage += armoredBlastAmount(amounts[head], factors[head], armorMultiplier);
      head += 1;
    }
    let discarded = 0;
    for (let sourceIndex = 0; sourceIndex < list.length; sourceIndex++) {
      const source = list[sourceIndex];
      const scale = source.scales ? source.scales[shot] || 1 : 1;
      const pelletMean = (Number(source.procsPerPellet != null ? source.procsPerPellet : source.procsPerShot) || 0) * scale;
      const pelletRoll = splitRoll(source.pellets != null ? source.pellets : 1);
      const pelletWeights = [];
      for (let pellet = 0; pellet < pelletRoll.guaranteed; pellet++) pelletWeights.push(1);
      if (pelletRoll.extra > 1e-10) pelletWeights.push(pelletRoll.extra);
      if (!pelletWeights.length) pelletWeights.push(1);
      for (let pellet = 0; pellet < pelletWeights.length; pellet++) {
        const mean = pelletMean * pelletWeights[pellet];
        const count = source.expected ? mean : blastProcCount(mean, random);
        if (!(count > 0)) continue;
        const before = total();
        const crit = source.critRatios && source.critRatios[shot] != null ? source.critRatios[shot] : 1;
        const factor = (Number(source.single) || 0) * crit;
        if (source.expected) {
          amounts[tail] = count;
          expires[tail] = time + BLAST_LIFE;
          factors[tail] = factor;
          tail += 1;
        } else {
          const expiry = time + BLAST_LIFE;
          for (let proc = 0; proc < count; proc++) {
            amounts[tail] = 1;
            expires[tail] = expiry;
            factors[tail] = factor;
            tail += 1;
          }
        }
        const stacks = total();
        if (stacks < BLAST_CAP - 1e-9) continue;
        const overflow = before >= BLAST_CAP - 1 - 1e-9 && before < BLAST_CAP - 1e-9 && count > 1 + 1e-9;
        let need = BLAST_CAP;
        let paid = 0;
        let stackDamage = 0;
        for (let index = head; index < tail; index++) {
          stackDamage += armoredBlastAmount(amounts[index], factors[index], armorMultiplier);
        }
        for (let index = tail - 1; index >= head && need > 1e-9; index--) {
          const take = Math.min(amounts[index], need);
          paid += armoredBlastAmount(take, factors[index], armorMultiplier);
          need -= take;
        }
        damage += paid;
        detonatedAtShot[shot] = true;
        if (overflow || stacks <= BLAST_CAP + 1e-9) {
          if (overflow) discarded += Math.max(0, stackDamage - paid);
          head = 0;
          tail = 0;
        } else {
          let left = stacks - BLAST_CAP;
          const keptAmounts = [];
          const keptExpires = [];
          const keptFactors = [];
          for (let index = head; index < tail && left > 1e-9; index++) {
            const take = Math.min(amounts[index], left);
            keptAmounts.push(take);
            keptExpires.push(expires[index]);
            keptFactors.push(factors[index]);
            left -= take;
          }
          amounts.length = 0;
          expires.length = 0;
          factors.length = 0;
          head = 0;
          tail = 0;
          for (let index = 0; index < keptAmounts.length; index++) {
            amounts[tail] = keptAmounts[index];
            expires[tail] = keptExpires[index];
            factors[tail] = keptFactors[index];
            tail += 1;
          }
        }
      }
    }
    atShot[shot] = total();
    damageAtShot[shot] = damage;
    discardedAtShot[shot] = discarded;
  }

  return { lastShot: lastShot, atShot: atShot, damageAtShot: damageAtShot, discardedAtShot: discardedAtShot, detonatedAtShot: detonatedAtShot };
}

function simulateBlast(sources, fireRate, seconds, armor, primedBlast) {
  const expected = (sources || []).some(function (source) { return source.expected; });
  const trials = !expected && blastNeedsTrials(sources) ? BLAST_TRIALS : 1;
  const first = simulateBlastOnce(sources, fireRate, seconds, blastRandom(1), armor, primedBlast);
  if (trials === 1) return first;
  const atShot = first.atShot.slice();
  const damageAtShot = first.damageAtShot.slice();
  const discardedAtShot = first.discardedAtShot.slice();
  for (let trial = 1; trial < trials; trial++) {
    const next = simulateBlastOnce(sources, fireRate, seconds, blastRandom(1 + trial * 9973), armor, primedBlast);
    for (let shot = 0; shot < atShot.length; shot++) {
      atShot[shot] += next.atShot[shot] || 0;
      damageAtShot[shot] += next.damageAtShot[shot] || 0;
      discardedAtShot[shot] += next.discardedAtShot[shot] || 0;
    }
  }
  for (let shot = 0; shot < atShot.length; shot++) {
    atShot[shot] /= trials;
    damageAtShot[shot] /= trials;
    discardedAtShot[shot] /= trials;
  }
  return { lastShot: first.lastShot, atShot: atShot, damageAtShot: damageAtShot, discardedAtShot: discardedAtShot };
}

function blastDpsTimeline(sources, fireRate, seconds, armor, primedBlast) {
  const times = graphSampleTimes(fireRate, seconds);
  if (!times.length || !(fireRate > 0) || (!(sources && sources.length) && !(primedBlast && primedBlast.count > 0))) return [];
  const sim = simulateBlast(sources, fireRate, seconds, armor, primedBlast);
  let previousShot = -1;
  let previousTime = 0;
  let pending = 0;
  const points = times.map(function (time) {
    const shot = Math.max(0, Math.min(sim.lastShot, Math.floor(time * fireRate + 1e-6)));
    for (let index = previousShot + 1; index <= shot; index++) pending += sim.damageAtShot[index] || 0;
    previousShot = shot;
    const dt = time - previousTime;
    previousTime = time;
    let dps = 0;
    if (dt > 1e-9) {
      dps = pending / dt;
      pending = 0;
    }
    return {
      time: time,
      shots: Math.floor(time * fireRate + 1e-9) + 1,
      types: [{ type: "blast", dps: roundCalc(dps) }],
      total: roundCalc(dps)
    };
  });
  let paid = 0;
  let discarded = 0;
  for (let shot = 0; shot <= sim.lastShot; shot++) {
    paid += sim.damageAtShot[shot] || 0;
    discarded += sim.discardedAtShot[shot] || 0;
  }
  const potential = paid + discarded;
  points.span = times.span;
  points.overflow = {
    fireRate: fireRate,
    paidAtShot: sim.damageAtShot,
    discardedAtShot: sim.discardedAtShot,
    paid: paid,
    discarded: discarded,
    lossPercent: potential > 0 ? discarded / potential * 100 : 0,
    armored: !!(armor && armor.active)
  };
  return points;
}

const STACKS = [
  { type: "impact", duration: 6, cap: 5 },
  { type: "puncture", duration: 10, cap: 5 },
  { type: "cold", duration: 6, cap: 10 },
  { type: "gas", duration: 6, cap: 10 },
  { type: "corrosive", duration: 8, cap: 10 },
  { type: "magnetic", duration: 6, cap: 10 },
  { type: "radiation", duration: 12, cap: 10 },
  { type: "viral", duration: 6, cap: 10 },
  { type: "tau", duration: 8, cap: 10 },
  { type: "bind", duration: 8, cap: 10 },
  { type: "marrow", duration: 8, cap: 8 },
  { type: "rend", duration: 8, cap: 10 }
];

const DOT_STACKS = [
  { type: "slash", window: DOT_WINDOWS.slash },
  { type: "heat", window: DOT_WINDOWS.heat },
  { type: "electricity", window: DOT_WINDOWS.electricity },
  { type: "toxin", window: DOT_WINDOWS.toxin },
  { type: "blast", cap: 10 }
];

// Ten Cold stacks freeze the target. The freeze lasts 3 seconds and ignores
// further Cold procs. When it ends, Cold is set to 3 and has to climb again.
const COLD_FREEZE_SECONDS = 3;
const COLD_AFTER_FREEZE = 3;

function rollingStackCount(time, fireRate, procsPerShot, duration, cap) {
  const active = shotsStillTicking(time, fireRate, duration, 0) * procsPerShot;
  return Math.min(cap, active);
}

function shotCritRatios(stacks, input, fireRate, baseAdditional) {
  if (!(baseAdditional > 0) || !(fireRate > 0) || !stacks || !stacks.length) return null;
  const measured = {};
  stacks.forEach(function (point) {
    const shot = Math.max(0, Math.floor(point.time * fireRate + 1e-6));
    const extras = debuffExtras(stackAmount(point, "puncture"), stackAmount(point, "cold"));
    const additional = averageAdditionalMultiplier(applyCrit({ hit: 1 }, input, extras));
    measured[shot] = additional / baseAdditional;
  });
  const last = Math.max(0, Math.floor(stacks[stacks.length - 1].time * fireRate + 1e-6));
  const ratios = [];
  let carried = 1;
  for (let shot = 0; shot <= last; shot++) {
    ratios.push(shot === 0 ? 1 : carried);
    if (measured[shot] != null) carried = measured[shot];
  }
  return ratios;
}

function shotProcFactor(shot, scales, critRatios) {
  const tau = scales ? scales[shot] || 1 : 1;
  const crit = critRatios && critRatios[shot] != null ? critRatios[shot] : 1;
  return tau * crit;
}

function dotProcWeight(time, fireRate, window, scales, critRatios, procsPerShot) {
  if (!(procsPerShot > 0) || !(fireRate > 0)) return 0;
  let first = 0;
  let last = -1;
  if (window.refresh) {
    if (time < window.delay) return 0;
    last = Math.floor((time - window.delay) * fireRate + 1e-9);
  } else {
    const earliest = (time - window.start) * fireRate;
    const latest = (time - window.end) * fireRate;
    first = Math.max(0, Math.floor(earliest + 1e-9) + 1);
    last = Math.floor(latest + 1e-9);
  }
  if (last < first) return 0;
  if (!(window.cap > 0)) {
    let total = 0;
    for (let shot = first; shot <= last; shot++) {
      total += procsPerShot * shotProcFactor(shot, scales, critRatios);
    }
    return total;
  }
  let remaining = window.cap;
  let total = 0;
  for (let shot = last; shot >= first && remaining > 1e-9; shot--) {
    const take = Math.min(remaining, procsPerShot);
    total += take * shotProcFactor(shot, scales, critRatios);
    remaining -= take;
  }
  return total;
}

function windowWeight(time, fireRate, start, end, scales) {
  const earliest = (time - start) * fireRate;
  const latest = (time - end) * fireRate;
  const first = Math.max(0, Math.floor(earliest + 1e-9) + 1);
  const last = Math.floor(latest + 1e-9);
  if (last < first) return 0;
  if (!scales) return last - first + 1;
  let total = 0;
  for (let shot = first; shot <= last; shot++) total += scales[shot] || 1;
  return total;
}

function tauShotScales(fireRate, seconds, tauProcsPerShot, primedTau) {
  if (!(fireRate > 0) || (!(tauProcsPerShot > 0) && !primedTau)) return null;
  const duration = 8;
  const cap = 10;
  const lastShot = Math.max(0, Math.floor(graphSecondsOf(seconds) * fireRate + 1e-9));
  const added = [];
  const scales = [];
  for (let shot = 0; shot <= lastShot; shot++) {
    const time = shot / fireRate;
    const first = Math.max(0, Math.floor((time - duration) * fireRate + 1e-9) + 1);
    let active = primedTau && time < duration ? 10 : 0;
    for (let past = first; past < shot; past++) active += added[past];
    const scale = tauMultiplier(Math.min(cap, active));
    scales.push(scale);
    added.push((tauProcsPerShot || 0) * scale);
  }
  return scales;
}

function equilibriumTauMultiplier(procsPerShot, fireRate) {
  if (!(procsPerShot > 0) || !(fireRate > 0)) return 1;
  const base = procsPerShot * fireRate * 8;
  let stacks = Math.min(10, base);
  for (let step = 0; step < 12; step++) {
    stacks = Math.min(10, base * tauMultiplier(stacks));
  }
  return tauMultiplier(stacks);
}

function coldCanFreeze(procsPerShot, fireRate, duration, cap) {
  return procsPerShot * fireRate * duration >= cap;
}

function coldStackSeries(times, procsPerShot, fireRate, duration, cap, scales, tauScale, primedCold) {
  const counts = [];
  if (!times.length) return counts;
  const rated = procsPerShot * (tauScale || 1);
  if (!primedCold && (!(procsPerShot > 0) || !coldCanFreeze(rated, fireRate, duration, cap))) {
    times.forEach(function (time) {
      const weight = scales ? windowWeight(time, fireRate, duration, 0, scales) : shotsStillTicking(time, fireRate, duration, 0);
      counts.push(Math.min(cap, weight * procsPerShot));
    });
    return counts;
  }

  const lastTime = times[times.length - 1];
  const lastShot = Math.max(0, Math.floor(lastTime * fireRate + 1e-6));
  const atShot = [];
  let stacks = primedCold ? cap : 0;
  let frozenUntil = primedCold ? COLD_FREEZE_SECONDS : -1;
  for (let shot = 0; shot <= lastShot; shot++) {
    const time = shot / fireRate;
    if (frozenUntil >= 0 && time >= frozenUntil - 1e-9) {
      stacks = COLD_AFTER_FREEZE;
      frozenUntil = -1;
    }
    if (frozenUntil >= 0) {
      atShot.push(cap);
      continue;
    }
    if (primedCold && stacks === COLD_AFTER_FREEZE && time + 1e-9 >= duration && !(procsPerShot > 0)) {
      stacks = 0;
    }
    stacks += procsPerShot * (scales ? scales[shot] || 1 : 1);
    if (stacks >= cap - 1e-9) {
      stacks = cap;
      frozenUntil = time + COLD_FREEZE_SECONDS;
    }
    atShot.push(frozenUntil >= 0 ? cap : stacks);
  }

  times.forEach(function (time) {
    const shot = Math.max(0, Math.min(lastShot, Math.floor(time * fireRate + 1e-6)));
    counts.push(atShot[shot] || 0);
  });
  return counts;
}

function blastStackSeries(times, fireRate, procsPerShot, scales, primedBlast) {
  const counts = [];
  counts.reachesTen = false;
  if (!times.length || !(fireRate > 0) || (!(procsPerShot > 0) && !(primedBlast && primedBlast.count > 0))) return counts;
  const sim = simulateBlast([{
    procsPerShot: procsPerShot,
    scales: scales,
    single: 0,
    expected: true
  }], fireRate, times.span, null, primedBlast);
  times.forEach(function (time) {
    const shot = Math.max(0, Math.min(sim.lastShot, Math.floor(time * fireRate + 1e-6)));
    counts.push(sim.atShot[shot] || 0);
  });
  // Long graphs skip shots, and a detonation can land on a skipped shot.
  // The cap check has to use every shot, not only the points drawn on the graph.
  counts.reachesTen = (sim.detonatedAtShot || []).some(Boolean);
  counts.capTimes = [];
  for (let shot = 0; shot <= sim.lastShot; shot++) {
    if (sim.detonatedAtShot && sim.detonatedAtShot[shot]) {
      counts.capTimes.push(roundCalc(shot / fireRate));
    }
  }
  return counts;
}

function stackTimeline(damage, statusProcs, fireRate, seconds, primed) {
  if (!(fireRate > 0)) return [];
  const present = STACKS.filter(function (stack) {
    return (Number(damage[stack.type]) || 0) > 0 || !!(primed && primed[stack.type]);
  });
  const dotPresent = DOT_STACKS.filter(function (stack) {
    return (Number(damage[stack.type]) || 0) > 0 || !!(primed && primed[stack.type]);
  });
  if (!present.length && !dotPresent.length) return [];
  const perShot = statusProcs && statusProcs.perShot && statusProcs.perShot.types
    ? statusProcs.perShot.types
    : {};
  let times = graphSampleTimes(fireRate, seconds);
  if (!times.length) return [];

  const cold = present.filter(function (stack) { return stack.type === "cold"; })[0];
  const coldProcs = cold && perShot.cold ? Number(perShot.cold.procs) || 0 : 0;
  const tauProcs = perShot.tau ? Number(perShot.tau.procs) || 0 : 0;
  const scales = tauShotScales(fireRate, seconds, tauProcs, !!(primed && primed.tau));
  const tauScale = scales ? equilibriumTauMultiplier(tauProcs, fireRate) : 1;
  const blast = dotPresent.filter(function (stack) { return stack.type === "blast"; })[0];
  const blastProcs = blast && perShot.blast ? Number(perShot.blast.procs) || 0 : 0;
  const primedBlast = primed && primed.blast ? { count: 10, factor: 0 } : null;
  let blastCounts = blast ? blastStackSeries(times, fireRate, blastProcs, scales, primedBlast) : [];
  if (blastCounts.capTimes && blastCounts.capTimes.length) {
    const seen = {};
    times.forEach(function (time) { seen[time] = true; });
    let added = false;
    blastCounts.capTimes.forEach(function (time) {
      if (seen[time]) return;
      seen[time] = true;
      times.push(time);
      added = true;
    });
    if (added) {
      const span = times.span;
      times.sort(function (a, b) { return a - b; });
      times.span = span;
      blastCounts = blastStackSeries(times, fireRate, blastProcs, scales, primedBlast);
    }
  }
  const blastReachesTen = !!blastCounts.reachesTen;
  const coldCounts = cold
    ? coldStackSeries(times, coldProcs, fireRate, cold.duration, cold.cap, scales, tauScale, !!(primed && primed.cold))
    : [];

  const points = times.map(function (time, index) {
    const types = present.map(function (stack) {
      const procsPerShot = perShot[stack.type] ? Number(perShot[stack.type].procs) || 0 : 0;
      const weaponActive = stack.type === "cold"
        ? coldCounts[index]
        : (scales
          ? windowWeight(time, fireRate, stack.duration, 0, scales)
          : shotsStillTicking(time, fireRate, stack.duration, 0)) * procsPerShot;
      const active = stack.type === "cold"
        ? weaponActive
        : Math.min(stack.cap, weaponActive + primedActive(primed, stack.type, time));
      const canReachCap = stack.type === "cold"
        ? coldCanFreeze(procsPerShot * tauScale, fireRate, stack.duration, stack.cap)
        : procsPerShot * tauScale * fireRate * stack.duration >= stack.cap;
      return {
        type: stack.type,
        stacks: roundCalc(Math.min(stack.cap, active)),
        cap: stack.cap,
        reachesCap: canReachCap,
        applied: procsPerShot > 0
      };
    });
    dotPresent.forEach(function (stack) {
      const procsPerShot = perShot[stack.type] ? Number(perShot[stack.type].procs) || 0 : 0;
      const weaponActive = stack.type === "blast"
        ? blastCounts[index]
        : stack.type === "heat"
          ? shotsStillTicking(time, fireRate, 6, 0) * procsPerShot
          : dotProcWeight(time, fireRate, stack.window, scales, null, procsPerShot);
      const active = stack.type === "blast"
        ? weaponActive
        : weaponActive + primedDotCount(primed, stack.type, time, true);
      const capped = stack.cap > 0;
      types.push({
        type: stack.type,
        stacks: roundCalc(capped ? Math.min(stack.cap, active) : active),
        cap: capped ? stack.cap : 0,
        reachesCap: stack.type === "blast" ? blastReachesTen : true,
        applied: procsPerShot > 0
      });
    });
    return {
      time: time,
      shots: Math.floor(time * fireRate + 1e-9) + 1,
      types: types
    };
  });
  points.yMax = points.reduce(function (max, point) {
    return point.types.reduce(function (peak, type) {
      return Math.max(peak, type.cap || 0, type.stacks || 0);
    }, max);
  }, 1);
  points.span = times.span;
  points.tauScales = scales;
  points.initial = primedStartPoint(primed);
  return points;
}

function armorMultiplierAt(armor, time, shotArmor) {
  if (!armor || !armor.active) return 1;
  const sample = nearestArmorAt(armor, time);
  if (!sample) return 1;
  return shotArmor ? (Number(sample.shotMultiplier) || 0) : (Number(sample.multiplier) || 0);
}

function armoredDotDpsTimeline(dots, statusProcs, fireRate, seconds, scales, stacks, input, baseAdditional, armor) {
  const ticking = (dots || []).filter(function (dot) { return dot.detail === "per tick"; });
  if (!ticking.length || !(fireRate > 0) || !armor || !armor.active) {
    return dotDpsTimeline(dots, statusProcs, fireRate, seconds, scales, stacks, input, baseAdditional);
  }
  const perShot = statusProcs && statusProcs.perShot && statusProcs.perShot.types
    ? statusProcs.perShot.types
    : {};
  const critRatios = shotCritRatios(stacks, input, fireRate, baseAdditional);
  const times = graphSampleTimes(fireRate, seconds);
  if (!times.length) return [];

  const points = times.map(function (time) {
    const armorMultiplier = armorMultiplierAt(armor, time, false);
    const types = ticking.map(function (dot) {
      const window = DOT_WINDOWS[dot.type];
      const procsPerShot = perShot[dot.type] ? Number(perShot[dot.type].procs) || 0 : 0;
      const tick = Number(dot.tick) || 0;
      const primed = primedDotCount(input && input.primed, dot.type, time);
      const primedTick = armorMultiplier < 1 ? applyArmorMinimum(tick * armorMultiplier, tick) : tick;
      const dps = armoredDotWeight(time, fireRate, window, scales, critRatios, procsPerShot, tick, armorMultiplier) + primed * primedTick;
      return {
        type: dot.type,
        dps: roundCalc(dps)
      };
    });
    const shotsFired = Math.floor(time * fireRate + 1e-9) + 1;
    return {
      time: time,
      shots: shotsFired,
      types: types,
      total: roundCalc(types.reduce(function (sum, type) { return sum + type.dps; }, 0))
    };
  });
  points.span = times.span;
  return points;
}

function armoredDotWeight(time, fireRate, window, scales, critRatios, procsPerShot, tick, armorMultiplier) {
  if (!(procsPerShot > 0) || !(fireRate > 0) || !(tick > 0)) return 0;
  let first = 0;
  let last = -1;
  if (window.refresh) {
    if (time < window.delay) return 0;
    last = Math.floor((time - window.delay) * fireRate + 1e-9);
  } else {
    const earliest = (time - window.start) * fireRate;
    const latest = (time - window.end) * fireRate;
    first = Math.max(0, Math.floor(earliest + 1e-9) + 1);
    last = Math.floor(latest + 1e-9);
  }
  if (last < first) return 0;
  let remaining = window.cap > 0 ? window.cap : Infinity;
  let total = 0;
  for (let shot = last; shot >= first && remaining > 1e-9; shot--) {
    const take = Math.min(remaining, procsPerShot);
    const tau = scales ? scales[shot] || 1 : 1;
    const crit = critRatios && critRatios[shot] != null ? critRatios[shot] : 1;
    const shotTick = tick * crit;
    const armoredTick = armorMultiplier < 1 ? applyArmorMinimum(shotTick * armorMultiplier, shotTick) : shotTick;
    total += take * tau * armoredTick;
    remaining -= take;
  }
  return total;
}

function statusProcsPerPellet(status, type) {
  const entry = status && status.perProjectile && status.perProjectile.types && status.perProjectile.types[type];
  return entry ? Number(entry.procs) || 0 : 0;
}

function stackCap(type) {
  const found = STACKS.filter(function (stack) { return stack.type === type; })[0];
  return found ? found.cap : 10;
}

function stacksBeforeShot(stacks, index) {
  const prior = index > 0 ? stacks[index - 1] : (stacks && stacks.initial) || null;
  return {
    puncture: stackAmount(prior, "puncture"),
    cold: stackAmount(prior, "cold"),
    corrosive: stackAmount(prior, "corrosive"),
    viral: stackAmount(prior, "viral"),
    magnetic: stackAmount(prior, "magnetic")
  };
}

function addPelletStacks(running, status, weight) {
  const scale = Number(weight);
  const amount = Number.isFinite(scale) && scale > 0 ? scale : 0;
  ["puncture", "cold", "corrosive", "viral", "magnetic"].forEach(function (type) {
    running[type] = Math.min(stackCap(type), running[type] + statusProcsPerPellet(status, type) * amount);
  });
}

function pelletWeights(shots) {
  const roll = splitRoll(shots);
  const weights = [];
  for (let index = 0; index < roll.guaranteed; index++) weights.push(1);
  if (roll.extra > 1e-10) weights.push(roll.extra);
  return weights;
}

function pelletShotDamage(profile) {
  const shots = Number(profile && profile.shots);
  const count = shots > 0 ? shots : 1;
  return scaleDamage(profile.shotDamage, 1 / count);
}

function blendWholeStacks(stacks, read) {
  const value = Math.max(0, Number(stacks) || 0);
  const whole = Math.floor(value);
  const frac = value - whole;
  if (frac < 1e-9) return read(whole);
  return read(whole) * (1 - frac) + read(whole + 1) * frac;
}

function sequentialDebuffExtras(puncture, cold, blend) {
  if (!blend) return debuffExtras(puncture, cold);
  return {
    critChance: blendWholeStacks(puncture, punctureCritChance),
    critMultiplier: blendWholeStacks(cold, coldCritMultiplier)
  };
}

function sequentialStackScale(stacks, blend) {
  if (!blend) return stackedDamageMultiplier(stacks);
  return blendWholeStacks(stacks, stackedDamageMultiplier);
}

function armorMultiplierForCorrosive(armor, time, corrosiveStacks, blend) {
  if (!armor || !armor.active) return 1;
  const sample = nearestArmorAt(armor, time);
  if (!sample) return 1;
  if (!blend) return armorState(armor.baseArmor, sample.heatStrip, corrosiveStacks).multiplier;
  return blendWholeStacks(corrosiveStacks, function (whole) {
    return armorState(armor.baseArmor, sample.heatStrip, whole).multiplier;
  });
}

function sequentialBulletDpsTimeline(profiles, fireRate, stacks, armor, scaleType) {
  if (!(fireRate > 0) || !stacks || !stacks.length) return [];
  const pelletStatus = (profiles || []).map(function (profile) {
    return applyStatus(profile.perProjectile, profile.statusChance, 1);
  });
  const points = stacks.map(function (point, index) {
    const running = stacksBeforeShot(stacks, index);
    let pelletIndex = 0;
    const average = (profiles || []).reduce(function (total, profile, profileIndex) {
      const damage = pelletShotDamage(profile);
      return total + pelletWeights(profile.shots).reduce(function (sum, weight) {
        const blend = pelletIndex > 0;
        pelletIndex += 1;
        const crit = applyCrit(damage, profile.view, sequentialDebuffExtras(running.puncture, running.cold, blend));
        const armorMultiplier = armor && armor.active
          ? armorMultiplierForCorrosive(armor, point.time, running.corrosive, blend)
          : 1;
        const hit = armor && armor.active
          ? armoredAverageFromCrit(crit, 1, armorMultiplier)
          : applyCritAverage(crit);
        const scale = scaleType ? sequentialStackScale(running[scaleType], blend) : 1;
        addPelletStacks(running, pelletStatus[profileIndex], weight);
        return sum + hit * scale * weight;
      }, 0);
    }, 0);
    return {
      time: point.time,
      shots: point.shots,
      types: [{ type: "hit", dps: roundCalc(average * fireRate) }],
      total: roundCalc(average * fireRate)
    };
  });
  points.span = stacks.span;
  return points;
}

function applyCritAverage(crit) {
  return (crit && crit.tiers || []).reduce(function (total, tier) {
    return total + (Number(tier.total) || 0) * ((Number(tier.chance) || 0) / 100);
  }, 0);
}

function armoredBulletDpsTimeline(profiles, fireRate, stacks, armor) {
  if (!(fireRate > 0) || !stacks || !stacks.length || !armor || !armor.active) return [];
  const points = stacks.map(function (point, index) {
    const prior = index > 0 ? stacks[index - 1] : (stacks.initial || null);
    const armorMultiplier = armorMultiplierAt(armor, point.time, true);
    const average = (profiles || []).reduce(function (total, profile) {
      const crit = applyCrit(profile.shotDamage, profile.view, debuffExtras(
        stackAmount(prior, "puncture"),
        stackAmount(prior, "cold")
      ));
      return total + armoredAverageFromCrit(crit, profile.shots, armorMultiplier);
    }, 0);
    return {
      time: point.time,
      shots: point.shots,
      types: [{ type: "hit", dps: roundCalc(average * fireRate) }],
      total: roundCalc(average * fireRate)
    };
  });
  points.span = stacks.span;
  return points;
}

function primedDotTicks(input, baseTotal, damage, crit) {
  const primed = primedMap(input);
  const existing = {};
  dotTicks(input, baseTotal, damage, crit).forEach(function (dot) {
    existing[dot.type] = true;
  });
  const fake = Object.assign({}, damage);
  ["slash", "heat", "electricity", "toxin", "gas"].forEach(function (type) {
    if (primed[type] && !existing[type]) fake[type] = Math.max(Number(fake[type]) || 0, 1);
  });
  return dotTicks(input, baseTotal, fake, crit).filter(function (dot) {
    return dot.detail === "per tick" && primed[dot.type] && !existing[dot.type];
  });
}

function dotDpsTimeline(dots, statusProcs, fireRate, seconds, scales, stacks, input, baseAdditional) {
  const ticking = (dots || []).filter(function (dot) { return dot.detail === "per tick"; });
  if (!ticking.length || !(fireRate > 0)) return [];
  const perShot = statusProcs && statusProcs.perShot && statusProcs.perShot.types
    ? statusProcs.perShot.types
    : {};
  const critRatios = shotCritRatios(stacks, input, fireRate, baseAdditional);

  const times = graphSampleTimes(fireRate, seconds);
  if (!times.length) return [];

  const points = times.map(function (time) {
    const types = ticking.map(function (dot) {
      const window = DOT_WINDOWS[dot.type];
      const procsPerShot = perShot[dot.type] ? Number(perShot[dot.type].procs) || 0 : 0;
      const active = dotProcWeight(time, fireRate, window, scales, critRatios, procsPerShot) + primedDotCount(input && input.primed, dot.type, time);
      return {
        type: dot.type,
        dps: roundCalc(active * dot.tick)
      };
    });
    const shotsFired = Math.floor(time * fireRate + 1e-9) + 1;
    return {
      time: time,
      shots: shotsFired,
      types: types,
      total: roundCalc(types.reduce(function (sum, type) { return sum + type.dps; }, 0))
    };
  });
  points.span = times.span;
  return points;
}

function profileView(input, stats) {
  const view = Object.assign({}, input);
  const values = stats || {};
  ["critChance", "critMultiplier", "statusChance", "multishot", "headshotMultiplier"].forEach(function (key) {
    if (values[key] != null && values[key] !== "") view[key] = values[key];
  });
  return view;
}

function listedBases(input) {
  const bases = Array.isArray(input.bases) && input.bases.length
    ? input.bases
    : [input.base || {}];
  const names = Array.isArray(input.baseNames) ? input.baseNames : [];
  const statsList = Array.isArray(input.profileStats) ? input.profileStats : [];
  const fallback = {
    critChance: input.critChance,
    critMultiplier: input.critMultiplier,
    statusChance: input.statusChance,
    multishot: input.multishot,
    headshotMultiplier: input.headshotMultiplier
  };
  const usable = [];
  bases.forEach(function (base, index) {
    if (sumDamage(base) > 0) {
      usable.push({
        base: base,
        name: names[index] || ("Projectile " + (index + 1)),
        stats: statsList[index] || fallback
      });
    }
  });
  if (!usable.length) {
    usable.push({
      base: bases[0] || {},
      name: names[0] || "Projectile",
      stats: statsList[0] || fallback
    });
  }
  return usable;
}

function critsMatch(crits) {
  const first = crits[0];
  return crits.every(function (crit) {
    if (crit.chance !== first.chance || crit.multiplier !== first.multiplier) return false;
    if (crit.tiers.length !== first.tiers.length) return false;
    return crit.tiers.every(function (tier, index) {
      return tier.tier === first.tiers[index].tier && tier.chance === first.tiers[index].chance;
    });
  });
}

function addDamage(target, extra) {
  Object.keys(extra || {}).forEach(function (type) {
    target[type] = (Number(target[type]) || 0) + (Number(extra[type]) || 0);
  });
  return target;
}

function averageFromCrit(crit) {
  return (crit.tiers || []).reduce(function (total, tier) {
    return total + (Number(tier.total) || 0) * ((Number(tier.chance) || 0) / 100);
  }, 0);
}

function composeProfile(input, base, name, shotScale, extra) {
  const progenitor = applyProgenitor(base, input.progenitor);
  const mods = applyIpsAndTau(progenitor.base, input.bonuses, input.physicalCombo);
  const elementalCombos = applyElementalCombos(
    mods.damage,
    progenitor.base,
    input.bonuses,
    input.elementalCombos
  );
  applyCombinedElementMods(mods.damage, progenitor.base, input.bonuses);
  applyUncombinedElements(mods.damage, progenitor.base, input.bonuses);
  const damageBonus = ((input.bonuses && Number(input.bonuses.baseDamage)) || 0) / 100;
  const baseScale = (1 + damageBonus) * extra;
  const composed = input.quantize === false
    ? mods.damage
    : quantizeDamage(mods.damage, sumDamage(progenitor.base));
  const perProjectile = scaleDamage(composed, baseScale);
  return {
    name: name,
    progenitor: progenitor,
    mods: mods,
    elementalCombos: elementalCombos,
    perProjectile: perProjectile,
    dotBase: sumDamage(progenitor.base) * extra,
    shotDamage: scaleDamage(perProjectile, shotScale)
  };
}

function mergeStatus(statuses) {
  if (statuses.length === 1) return statuses[0];
  const perShotTypes = {};
  const perPelletTypes = {};
  let pelletProcs = 0;
  let shotProcs = 0;
  let anyMiss = 1;
  statuses.forEach(function (status) {
    pelletProcs += status.perProjectile.procs;
    shotProcs += status.perShot.procs;
    anyMiss *= 1 - ((Number(status.perShot.anyProc) || 0) / 100);
    Object.keys(status.perShot.types || {}).forEach(function (type) {
      if (!perShotTypes[type]) {
        perShotTypes[type] = { procs: 0, miss: 1 };
        perPelletTypes[type] = { procs: 0 };
      }
      perShotTypes[type].procs += status.perShot.types[type].procs;
      perShotTypes[type].miss *= 1 - ((Number(status.perShot.types[type].atLeastOne) || 0) / 100);
      perPelletTypes[type].procs += status.perProjectile.types[type].procs;
    });
  });
  const shotTypes = {};
  const pelletTypes = {};
  Object.keys(perShotTypes).forEach(function (type) {
    shotTypes[type] = {
      procs: roundCalc(perShotTypes[type].procs),
      atLeastOne: roundCalc((1 - perShotTypes[type].miss) * 100)
    };
    pelletTypes[type] = {
      weight: pelletProcs > 0 ? roundCalc(perPelletTypes[type].procs / pelletProcs * 100) : 0,
      procs: roundCalc(perPelletTypes[type].procs)
    };
  });
  return {
    chance: statuses[0].chance,
    perProjectile: {
      procs: statuses[0].perProjectile.procs,
      types: pelletTypes
    },
    perShot: {
      procs: roundCalc(shotProcs),
      anyProc: roundCalc((1 - anyMiss) * 100),
      types: shotTypes
    }
  };
}

function mergeCrit(crits) {
  if (crits.length === 1) return crits[0];
  const first = crits[0];
  return {
    chance: first.chance,
    multiplier: first.multiplier,
    location: first.location,
    headshotMultiplier: first.headshotMultiplier,
    headcrit: first.headcrit,
    tiers: first.tiers.map(function (tier, index) {
      const damage = {};
      let total = 0;
      crits.forEach(function (crit) {
        const part = crit.tiers[index];
        addDamage(damage, part.damage);
        total += part.total;
      });
      return {
        tier: tier.tier,
        chance: tier.chance,
        multiplier: tier.multiplier,
        total: roundCalc(total),
        damage: damage
      };
    })
  };
}

function sumSeries(lines) {
  const filled = (lines || []).filter(function (line) { return line && line.length; });
  if (!filled.length) return [];
  if (filled.length === 1) return filled[0];
  const points = filled[0].map(function (point, index) {
    const byType = {};
    filled.forEach(function (line) {
      const source = line[index];
      if (!source) return;
      (source.types || []).forEach(function (type) {
        if (!byType[type.type]) {
          byType[type.type] = Object.assign({}, type, { dps: 0 });
        }
        byType[type.type].dps += Number(type.dps) || 0;
        if (type.reachesTen) byType[type.type].reachesTen = true;
      });
    });
    const types = Object.keys(byType).map(function (key) {
      byType[key].dps = roundCalc(byType[key].dps);
      return byType[key];
    });
    return {
      time: point.time,
      shots: point.shots,
      types: types,
      total: roundCalc(types.reduce(function (sum, type) { return sum + type.dps; }, 0))
    };
  });
  points.span = filled[0].span;
  return points;
}

function calculateDamage(input) {
  const listed = listedBases(input);
  const fireRate = moddedFireRate(input);
  const extra = combinedFinalMultiplier(input.finalMultipliers);
  const faction = 1 + (((input.bonuses && Number(input.bonuses.faction)) || 0) / 100);
  const profiles = listed.map(function (entry) {
    const view = profileView(input, entry.stats);
    const shots = finalMultishot(view, pelletCount(view));
    const profile = composeProfile(view, entry.base, entry.name, shots * faction, extra);
    profile.view = view;
    profile.shots = shots;
    profile.statusChance = moddedStatusChance(view);
    return profile;
  });
  const perProjectile = {};
  const baseDamage = {};
  const shotDamage = {};
  let progenitorBonus = 0;
  let moddedTau = 0;
  const elementalCombos = [];
  profiles.forEach(function (profile) {
    addDamage(perProjectile, profile.perProjectile);
    addDamage(baseDamage, profile.progenitor.base);
    addDamage(shotDamage, profile.shotDamage);
    progenitorBonus += profile.progenitor.bonus;
    moddedTau += profile.mods.moddedTau * profile.shots;
    profile.elementalCombos.forEach(function (combo) {
      if (elementalCombos.indexOf(combo) === -1) elementalCombos.push(combo);
    });
  });
  const combo = profiles.reduce(function (found, profile) {
    return found || (profile.mods.chosen ? profile.mods.chosen.combo : null);
  }, null);
  const ownStatus = profiles.map(function (profile) {
    return applyStatus(profile.perProjectile, profile.statusChance, profile.shots);
  });
  const baseStatus = mergeStatus(ownStatus);
  const primed = primedMap(input);
  input.primed = primed;
  const debuffs = checkboxDebuffs(input);
  const shownStatus = debuffs.tauStacks
    ? profiles.map(function (profile) {
      return applyStatus(
        profile.perProjectile,
        profile.statusChance * tauMultiplier(debuffs.tauStacks),
        profile.shots
      );
    })
    : ownStatus;
  const statusProcs = mergeStatus(shownStatus);
  const stacks = stackTimeline(perProjectile, baseStatus, fireRate, input.graphSeconds, primed);
  const armor = armorTimeline(perProjectile, baseStatus, stacks, fireRate, input.graphSeconds, input.enemyArmor, primed);
  const baseCrits = profiles.map(function (profile) {
    return applyCrit(profile.shotDamage, profile.view);
  });
  const crits = profiles.map(function (profile) {
    return applyCrit(profile.shotDamage, profile.view, debuffs);
  });
  const sharedCrit = critsMatch(crits);
  const crit = sharedCrit ? mergeCrit(crits) : crits[0];
  const blastSources = profiles.map(function (profile, index) {
    const blastProcs = ownStatus[index] && ownStatus[index].perProjectile && ownStatus[index].perProjectile.types
      ? ownStatus[index].perProjectile.types.blast
      : null;
    const procs = blastProcs ? Number(blastProcs.procs) || 0 : 0;
    if (!(procs > 0)) return null;
    const tick = dotTicks(input, profile.dotBase, profile.perProjectile, baseCrits[index]).filter(function (dot) {
      return dot.type === "blast" && dot.detail === "per proc";
    })[0];
    if (!tick) return null;
    return {
      procsPerShot: procs,
      procsPerPellet: procs,
      pellets: profile.shots,
      single: tick.tick,
      scales: stacks.tauScales,
      critRatios: shotCritRatios(
        stacks,
        profile.view,
        fireRate,
        averageAdditionalMultiplier(baseCrits[index])
      )
    };
  }).filter(Boolean);
  const primedBlastTick = primed.blast && profiles[0]
    ? dotTicks(input, profiles[0].dotBase, profiles[0].perProjectile, baseCrits[0]).filter(function (dot) {
      return dot.type === "blast" && dot.detail === "per proc";
    })[0]
    : null;
  const primedBlast = primed.blast
    ? { count: 10, factor: primedBlastTick ? Number(primedBlastTick.tick) || 0 : 0.3 * (profiles[0] ? profiles[0].dotBase : 0) }
    : null;
  if (primedBlast && !primedBlastTick && profiles[0]) {
    primedBlast.factor = 0.3 * (Number(profiles[0].dotBase) || 0) * (1 + (((input.bonuses && Number(input.bonuses.faction)) || 0) / 100));
  }
  const blastLine = blastDpsTimeline(blastSources, fireRate, input.graphSeconds, null, primedBlast);
  const armoredBlastLine = armor.active
    ? blastDpsTimeline(blastSources, fireRate, input.graphSeconds, armor, primedBlast)
    : [];
  const dotDps = sumSeries([].concat(profiles.map(function (profile, index) {
    const ticks = dotTicks(input, profile.dotBase, profile.perProjectile, baseCrits[index]).concat(
      index === 0 ? primedDotTicks(input, profile.dotBase, profile.perProjectile, baseCrits[index]) : []
    );
    return dotDpsTimeline(
      ticks,
      ownStatus[index],
      fireRate,
      input.graphSeconds,
      stacks.tauScales,
      stacks,
      profile.view,
      averageAdditionalMultiplier(baseCrits[index])
    );
  }), [blastLine]));
  const armoredDotDps = armor.active
    ? sumSeries([].concat(profiles.map(function (profile, index) {
      return armoredDotDpsTimeline(
        dotTicks(input, profile.dotBase, profile.perProjectile, baseCrits[index]).concat(
          index === 0 ? primedDotTicks(input, profile.dotBase, profile.perProjectile, baseCrits[index]) : []
        ),
        ownStatus[index],
        fireRate,
        input.graphSeconds,
        stacks.tauScales,
        stacks,
        profile.view,
        averageAdditionalMultiplier(baseCrits[index]),
        armor
      );
    }), [armoredBlastLine]))
    : [];
  const sequential = input.projectileOrder !== "simultaneous";
  const bulletDps = sequential
    ? sequentialBulletDpsTimeline(profiles, fireRate, stacks, null, null)
    : sumSeries(profiles.map(function (profile) {
      return bulletDpsTimeline(profile.shotDamage, profile.view, fireRate, stacks);
    }));
  const armoredBulletDps = sequential && armor.active
    ? sequentialBulletDpsTimeline(profiles, fireRate, stacks, armor, null)
    : armoredBulletDpsTimeline(profiles, fireRate, stacks, armor);
  const healthBulletDps = sequential
    ? sequentialBulletDpsTimeline(profiles, fireRate, stacks, null, "viral")
    : [];
  const armoredHealthBulletDps = sequential && armor.active
    ? sequentialBulletDpsTimeline(profiles, fireRate, stacks, armor, "viral")
    : [];
  const shieldBulletDps = sequential
    ? sequentialBulletDpsTimeline(profiles, fireRate, stacks, null, "magnetic")
    : [];
  const dots = [];
  profiles.forEach(function (profile, index) {
    dotTicks(input, profile.dotBase, profile.perProjectile, crits[index]).forEach(function (dot) {
      const row = Object.assign({}, dot);
      row.profile = index;
      if (profiles.length > 1) row.source = profile.name;
      dots.push(row);
    });
  });
  const multiple = profiles.length > 1;
  const averageShot = crits.reduce(function (total, profileCrit) {
    return total + averageFromCrit(profileCrit);
  }, 0);

  return {
    status: "pending",
    summary: multiple
      ? "Each tab has its own damage, crit, status, multishot, and headshot multiplier. Fire rate and the progenitor bonus are shared. Tabs apply left to right, and every multishot pellet on that shot lands in order. Status from an earlier pellet affects the pellets after it."
      : "Each entry is one projectile. Base damage mods scale it, then multishot fires those pellets in order. Status from an earlier pellet affects the pellets after it. Crit tiers follow for the selected hit location.",
    progenitorBonus: progenitorBonus,
    baseDamage: multiple ? baseDamage : profiles[0].progenitor.base,
    moddedTau: moddedTau,
    physicalCombo: combo,
    elementalCombos: elementalCombos,
    multishot: profiles[0].shots,
    fireRate: fireRate,
    dps: averageShot * fireRate,
    extraMultiplier: extra,
    factionMultiplier: faction,
    perProjectile: perProjectile,
    perProjectileTotal: sumDamage(perProjectile),
    profileCount: profiles.length,
    sharedCrit: sharedCrit,
    profiles: profiles.map(function (profile, index) {
      return {
        name: profile.name,
        perProjectile: profile.perProjectile,
        perProjectileTotal: sumDamage(profile.perProjectile),
        average: averageFromCrit(crits[index]),
        shots: profile.shots,
        statusChance: profile.statusChance,
        status: shownStatus[index],
        crit: crits[index]
      };
    }),
    statusProcs: statusProcs,
    damage: shotDamage,
    total: sumDamage(shotDamage),
    crit: crit,
    dots: dots,
    dotDps: dotDps,
    bulletDps: bulletDps,
    armoredDotDps: armoredDotDps,
    armoredBulletDps: armoredBulletDps,
    projectileOrder: sequential ? "sequential" : "simultaneous",
    healthBulletDps: healthBulletDps,
    armoredHealthBulletDps: armoredHealthBulletDps,
    shieldBulletDps: shieldBulletDps,
    stacks: stacks,
    primed: primed,
    armor: armor,
    blastOverflow: blastLine.overflow || null,
    armoredBlastOverflow: armoredBlastLine.overflow || null
  };
}

function bulletDpsTimeline(damage, input, fireRate, stacks) {
  if (!(fireRate > 0) || !stacks || !stacks.length) return [];
  const points = stacks.map(function (point, index) {
    const prior = index > 0 ? stacks[index - 1] : (stacks.initial || null);
    const crit = applyCrit(damage, input, debuffExtras(
      stackAmount(prior, "puncture"),
      stackAmount(prior, "cold")
    ));
    const average = crit.tiers.reduce(function (total, tier) {
      return total + (Number(tier.total) || 0) * ((Number(tier.chance) || 0) / 100);
    }, 0);
    return {
      time: point.time,
      shots: point.shots,
      types: [{ type: "hit", dps: roundCalc(average * fireRate) }]
    };
  });
  points.span = stacks.span;
  return points;
}

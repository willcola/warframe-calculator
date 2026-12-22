window.weaponCatalogFiles = window.weaponCatalogFiles || {};
window.weaponCatalogFiles["weapons/primaries/Burston Prime.js"] = {
  "name": "Burston Prime",
  "slot": "Primary",
  "type": "Rifle",
  "mastery": 12,
  "image": "resources/primaries/Burston Prime.png",
  "wiki": "https://wiki.warframe.com/w/Burston_Prime",
  "source": "Parsed from the Warframe wiki pages Burston Prime and Burston Incarnon Genesis.",
  "modes": {
    "normal": {
      "label": "Normal fire",
      "trigger": "burst",
      "fireRate": 5,
      "burstCount": 3,
      "burstDelay": 0.04,
      "projectiles": [
        {
          "name": "Normal Attack",
          "damage": {
            "impact": 13.8,
            "puncture": 13.8,
            "slash": 18.4
          },
          "critChance": 18,
          "critMultiplier": 1.8,
          "statusChance": 30,
          "multishot": 1,
          "headshotMultiplier": 3
        }
      ]
    },
    "incarnon": {
      "label": "Incarnon fire",
      "trigger": "auto",
      "fireRate": 20,
      "burstCount": 1,
      "burstDelay": 0,
      "projectileOrder": "sequential",
      "projectiles": [
        {
          "name": "Incarnon Form Radial Attack",
          "damage": {
            "heat": 13
          },
          "critChance": 28,
          "critMultiplier": 3,
          "statusChance": 30,
          "multishot": 1,
          "headshotMultiplier": 1
        },
        {
          "name": "Incarnon Form",
          "damage": {
            "heat": 13
          },
          "critChance": 28,
          "critMultiplier": 3,
          "statusChance": 30,
          "multishot": 1,
          "headshotMultiplier": 3
        }
      ]
    }
  },
  "evolutions": [
    {
      "tier": 1,
      "id": "incarnonForm",
      "name": "Incarnon Form",
      "description": "Weakpoint hits charge Incarnon Transmutation; Alt Fire transmutes. Switching back will expend any remaining charge. Gain an Auto Fire mode and deal Radial Heat Damage.",
      "statChanges": "Incarnon Form is fully automatic, deals pure Heat damage, and adds a 2 meter radial attack. Critical Chance, Critical Multiplier, and Fire Rate are higher. Base damage is lower. The radial attack does not benefit from Multishot and has a 1x headshot multiplier.",
      "handled": true
    },
    {
      "tier": 2,
      "id": "forcefulFinality",
      "name": "Forceful Finality",
      "description": "Increase Base Damage by +42. +5 Base Multishot on final magazine burst.",
      "summary": "+42 Base Damage",
      "statChanges": "+42 Base Damage. +5 Base Multishot on the final magazine burst. The Multishot bonus is added before mods and does not affect Incarnon Form.",
      "handled": false,
      "warning": "The +42 Base Damage is applied. The final-magazine Multishot bonus is not in the damage model.",
      "effects": {
        "baseDamage": 42
      }
    },
    {
      "tier": 2,
      "id": "fortressSalvo",
      "name": "Fortress Salvo",
      "description": "Increase Base Damage by +42. With Armor Over 450: +2 Punch Through.",
      "summary": "+42 Base Damage",
      "statChanges": "+42 Base Damage. +2 Punch Through while armor is over 450.",
      "handled": false,
      "warning": "The +42 Base Damage is applied. Punch Through is not in the damage model.",
      "effects": {
        "baseDamage": 42
      }
    },
    {
      "tier": 3,
      "id": "extendedVolley",
      "name": "Extended Volley",
      "description": "Increase Base Magazine Capacity by +21.",
      "summary": "+21 Magazine Capacity",
      "statChanges": "+21 Base Magazine Capacity.",
      "handled": false,
      "warning": "Magazine capacity is not in the damage model."
    },
    {
      "tier": 3,
      "id": "readyRetaliation",
      "name": "Ready Retaliation",
      "description": "On Reload From Empty: +100% Reload Speed.",
      "summary": "+100% Reload Speed",
      "statChanges": "+100% Reload Speed when reloading from empty.",
      "handled": false,
      "warning": "Reload speed is not in the damage model."
    },
    {
      "tier": 3,
      "id": "kineticBattle",
      "name": "Kinetic Battle",
      "description": "-50% Weapon Recoil.",
      "summary": "-50% Recoil",
      "statChanges": "-50% Weapon Recoil.",
      "handled": false,
      "warning": "Recoil is not in the damage model."
    },
    {
      "tier": 4,
      "id": "reaversRapture",
      "name": "Reaver's Rapture",
      "description": "On Full Burst Hit: +20% Damage, resets on Reload.",
      "summary": "+20% Damage per stack",
      "statChanges": "+20% Damage on a full burst hit, stacking up to 5 times for +100%. Additive with base damage mods. Resets on reload. Cannot stack in Incarnon Form.",
      "handled": false,
      "warning": "Reaver's Rapture stacks are not in the damage model."
    },
    {
      "tier": 4,
      "id": "absoluteValor",
      "name": "Absolute Valor",
      "description": "Increase Base Critical Chance by +22%.",
      "summary": "+22% Base Critical Chance",
      "statChanges": "+22% Base Critical Chance.",
      "handled": true,
      "effects": {
        "baseCritChance": 22
      }
    },
    {
      "tier": 4,
      "id": "fatalAffliction",
      "name": "Fatal Affliction",
      "description": "+40% Direct Damage per Status Type affecting the target.",
      "summary": "+40% Damage per Status",
      "statChanges": "+40% Direct Damage per Status Type affecting the target.",
      "handled": false,
      "warning": "Fatal Affliction is not in the damage model."
    }
  ]
};

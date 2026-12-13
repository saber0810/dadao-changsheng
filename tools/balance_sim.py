#!/usr/bin/env python3
"""Deterministic Monte Carlo estimate for the current 《大道長生》 boss formulas.

Standard library only. Run: python tools/balance_sim.py
This intentionally isolates one boss encounter; it does not simulate loot,
stage progression, online/offline cultivation, or UI timing.
"""
from __future__ import annotations

import math
import random

PATHS = {
    "劍修": (100, 20, 7, 2.2, 8),
    "法修": (90, 22, 4, 2.5, 10),
    "體修": (120, 16, 12, 1.8, 7),
}
TRIALS = 2_000
REALMS = range(26)


def js_round(value: float) -> int:
    """Match Math.round for non-negative game damage/stat formulas."""
    return math.floor(value + 0.5)


def encounter(
    path: str,
    realm: int,
    stage: int,
    gear: str,
    skills: bool,
    potions: int,
    seed: int,
) -> bool:
    rng = random.Random(seed)
    base_hp, base_attack, base_defense, skill_multiplier, cooldown = PATHS[path]
    gear_attack, gear_defense, gear_hp = (
        (4, 2, 0) if gear == "starter" else (13, 6, 24)
    )
    max_hp = base_hp + 7 * realm + gear_hp
    hp = max_hp
    attack = base_attack + 2 * realm + gear_attack
    defense = base_defense + realm // 2 + gear_defense

    is_boss = (stage + 1) % 5 == 0
    scale = 1 + stage * 0.13
    multiplier = 2.1 if is_boss else 1
    enemy_hp = js_round(
        (72 + stage * 15 + (stage // 5) * 24) * scale * multiplier
    )
    enemy_attack = js_round((8 + stage * 1.5) * scale * multiplier)
    enemy_defense = math.floor(stage * 0.5 + (stage * 0.5 if is_boss else 0))

    skill_cooldown = 0
    potions_left = potions

    def skill_strike() -> bool:
        nonlocal enemy_hp, hp, skill_cooldown
        damage = max(
            1,
            js_round(
                (attack * skill_multiplier - enemy_defense)
                * rng.uniform(0.9, 1.1)
            ),
        )
        enemy_hp -= damage
        skill_cooldown = cooldown
        if path == "體修":
            hp = min(max_hp, hp + math.ceil(max_hp * 0.08))
        return enemy_hp <= 0

    if skills and skill_strike():
        return True

    for second in range(1, 1_000):
        # Use a healing pill before an incoming hit when health is <=55%.
        if potions_left > 0 and hp <= max_hp * 0.55:
            hp = min(max_hp, hp + math.ceil(max_hp * 0.55))
            potions_left -= 1

        if skill_cooldown > 0:
            skill_cooldown -= 1
        if skills and skill_cooldown == 0 and skill_strike():
            return True

        if second % 2 == 0:
            damage = max(
                1,
                js_round((attack - enemy_defense) * rng.uniform(0.9, 1.1)),
            )
            enemy_hp -= damage
            if enemy_hp <= 0:
                return True

        if second % 3 == 0:
            hp -= max(1, enemy_attack - defense)
            if hp <= 0:
                return False

    return False


def threshold(stage: int, gear: str, skills: bool, potions: int) -> dict[str, int | None]:
    result: dict[str, int | None] = {}
    for path in PATHS:
        result[path] = None
        for realm in REALMS:
            wins = sum(
                encounter(path, realm, stage, gear, skills, potions, seed)
                for seed in range(TRIALS)
            )
            if wins / TRIALS >= 0.90:
                result[path] = realm
                break
    return result


def main() -> None:
    scenarios = [
        ("初始裝備、無丹藥、不手動技能", "starter", False, 0),
        ("初始裝備、無丹藥、手動技能", "starter", True, 0),
        ("理想裝備、無丹藥、手動技能", "best", True, 0),
        ("理想裝備、兩枚回春丹、手動技能", "best", True, 2),
    ]
    for stage in (4, 9):
        print(f"第 {stage + 1} 階妖王（stage={stage}），90% 勝率門檻")
        for label, gear, skills, potions in scenarios:
            values = threshold(stage, gear, skills, potions)
            print(
                f"- {label}: "
                + "／".join(f"{path} {values[path] if values[path] is not None else '未達'}"
                            for path in PATHS)
            )


if __name__ == "__main__":
    main()

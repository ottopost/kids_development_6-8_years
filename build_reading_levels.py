#!/usr/bin/env python3
"""Deterministic generator and verifier for 100 Reading levels (50 EN + 50 RU).

Scientifically grounded progression:
- `reading_en` (50 levels, Tiers 1-5): UFLI / Letters & Sounds Synthetic Phonics
  1. en01..en10: CVC, Digraphs & Blends with Sound Buttons + Blending Slider
  2. en11..en20: Magic E (VCe split digraphs) + Clumsy Bot Magic-E bugs
  3. en21..en30: Vowel Teams & R-Controlled Vowels
  4. en31..en40: Heart Words (orthographic mapping) + Clumsy Bot sentence fixes
  5. en41..en50: Decodable Micro-Stories + Interactive SVG Act-It-Out Scenes

- `reading_ru` (50 levels, Tiers 1-5): Elkonin + Zaitsev Transparent Orthography
  1. ru01..ru10: Letter & Pure-Sound Hunt (fills gaps on tricky Cyrillic letters)
  2. ru11..ru20: Syllable Train (Складовой паровозик) + Decode-to-Picture matching
  3. ru21..ru30: Minimal-pair Word Chains + Clumsy Bot 1-letter caption fixes
  4. ru31..ru40: Lexical Stress Homographs (за́мок/замо́к etc.) + Consonant Clusters
  5. ru41..ru50: Read-and-Do Interactive SVG Comprehension Scenes
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
ILLUST_JS = ROOT / "home_app" / "illustrations.js"

# Canonical zone metadata (560x280 SVG coordinate space) shared with reading_ui.js
SCENE_ZONES: dict[str, dict[str, dict[str, Any]]] = {
    "meadow": {
        "in_sky": {"x": 165, "y": 66, "label_ru": "небо", "label_en": "sky"},
        "on_tree": {"x": 280, "y": 92, "label_ru": "на дереве", "label_en": "on tree"},
        "under_tree": {"x": 280, "y": 222, "label_ru": "под деревом", "label_en": "under tree"},
        "left_of_tree": {"x": 138, "y": 214, "label_ru": "слева от дерева", "label_en": "left of tree"},
        "right_of_tree": {"x": 422, "y": 214, "label_ru": "справа от дерева", "label_en": "right of tree"},
    },
    "room": {
        "by_window": {"x": 96, "y": 92, "label_ru": "у окна", "label_en": "by window"},
        "on_table": {"x": 295, "y": 122, "label_ru": "на столе", "label_en": "on table"},
        "under_table": {"x": 295, "y": 216, "label_ru": "под столом", "label_en": "under table"},
        "on_rug": {"x": 140, "y": 226, "label_ru": "на ковре", "label_en": "on rug"},
        "on_shelf": {"x": 450, "y": 58, "label_ru": "на полке", "label_en": "on shelf"},
    },
    "pond": {
        "in_sky": {"x": 280, "y": 58, "label_ru": "в небе", "label_en": "in sky"},
        "on_bank": {"x": 118, "y": 162, "label_ru": "на берегу", "label_en": "on bank"},
        "on_lily": {"x": 204, "y": 192, "label_ru": "на кувшинке", "label_en": "on lily pad"},
        "in_pond": {"x": 326, "y": 220, "label_ru": "в пруду", "label_en": "in pond"},
        "on_dock": {"x": 454, "y": 132, "label_ru": "на мостике", "label_en": "on dock"},
    },
    "cottage": {
        "in_sky": {"x": 460, "y": 56, "label_ru": "в небе", "label_en": "in sky"},
        "on_roof": {"x": 280, "y": 44, "label_ru": "на крыше", "label_en": "on roof"},
        "on_fence": {"x": 108, "y": 146, "label_ru": "на заборе", "label_en": "on fence"},
        "by_door": {"x": 280, "y": 214, "label_ru": "у двери", "label_en": "by door"},
        "in_garden": {"x": 452, "y": 214, "label_ru": "в саду", "label_en": "in garden"},
    },
    "tabletop": {
        "top_zone": {"x": 280, "y": 74, "label_ru": "сверху", "label_en": "above"},
        "left_zone": {"x": 140, "y": 138, "label_ru": "слева", "label_en": "left"},
        "center_zone": {"x": 280, "y": 138, "label_ru": "в центре", "label_en": "center"},
        "right_zone": {"x": 420, "y": 138, "label_ru": "справа", "label_en": "right"},
        "under_zone": {"x": 280, "y": 226, "label_ru": "под столом", "label_en": "under"},
    },
    "night_lake": {
        "in_sky": {"x": 256, "y": 58, "label_ru": "в небе", "label_en": "in sky"},
        "by_pine": {"x": 432, "y": 152, "label_ru": "у ёлки", "label_en": "by pine"},
        "on_dock": {"x": 108, "y": 136, "label_ru": "на пристани", "label_en": "on dock"},
        "in_lake": {"x": 300, "y": 218, "label_ru": "в озере", "label_en": "in lake"},
        "on_shore": {"x": 492, "y": 196, "label_ru": "на берегу", "label_en": "on shore"},
    },
}


# ---------------------------------------------------------------------------
# Russian Reading (50 levels, Tiers 1-5)
# ---------------------------------------------------------------------------
def _ru_parent(why: str, qs: list[str], tip: str) -> dict[str, Any]:
    return {"parent_why": why, "parent_questions": qs, "parent_tip": tip}


def build_reading_ru() -> list[dict[str, Any]]:
    levels: list[dict[str, Any]] = []

    def add(lvl: dict[str, Any]) -> None:
        idx = len(levels) + 1
        lvl.setdefault("id", f"ru{idx:02d}")
        lvl.setdefault("short_title", str(idx))
        lvl.setdefault("module", "reading_ru")
        lvl.setdefault("family", "reading_ru")
        lvl.setdefault("lang", "ru")
        lvl.setdefault("bot_role", "owl")
        levels.append(lvl)

    # --- Tier 1 (ru01..ru10): Охота за звуком и буквой (ru_letter_hunt) ---
    t1_items = [
        ("Буква Ж", "жук", "ЖУК", 0, "ж", ["Ж", "Ш", "З", "С"], "beetle", "жук", "звук ж — жук", "Жужжит, как маленький жучок: Ж-Ж-Ж."),
        ("Буква Ш", "шуба", "ШУБА", 0, "ш", ["Ш", "Ж", "Щ", "С"], "furcoat", "шуба", "звук ш — шуба", "Шумит, как тихий ветер или змея: Ш-Ш-Ш."),
        ("Буква Ы", "сыр", "СЫР", 1, "ы", ["Ы", "И", "У", "О"], "cheese", "сыр", "звук ы — сыр", "Твёрдая гласная: губы чуть тянутся в стороны — Ы."),
        ("Буква Щ", "щука", "ЩУКА", 0, "щ", ["Щ", "Ш", "Ч", "Ц"], "pike", "щука", "звук щ — щука", "Мягкая шипящая: улыбнись и прошепчи Щ-Щ-Щ."),
        ("Буква Ч", "часы", "ЧАСЫ", 0, "ч", ["Ч", "Ц", "Щ", "Т"], "clock", "часы", "звук ч — часы", "Всегда мягкая, как паровозик: Ч-Ч-Ч."),
        ("Буква Ц", "цапля", "ЦАПЛЯ", 0, "ц", ["Ц", "С", "Ч", "Т"], "heron", "цапля", "звук ц — цапля", "Всегда твёрдая и звонкая — Ц!"),
        ("Буква Ф", "флаг", "ФЛАГ", 0, "ф", ["Ф", "В", "П", "Х"], "flag", "флаг", "звук ф — флаг", "Похожа на два фонарика или ежика, который фыркает."),
        ("Буква Х", "хлеб", "ХЛЕБ", 0, "х", ["Х", "К", "Г", "Ж"], "bread", "хлеб", "звук х — хлеб", "Греем ладошки тихим выдохом: Х-Х-Х."),
        ("Буква Ё", "ёжик", "ЁЖИК", 0, "ё", ["Ё", "Е", "Ю", "О"], "hedgehog", "ёжик", "звук ё — ёжик", "Две точки сверху — любимая буква ёжика!"),
        ("Буква Ю", "юла", "ЮЛА", 0, "ю", ["Ю", "Я", "У", "О"], "top_toy", "юла", "звук ю — юла", "Крутится весело, как юла!"),
    ]
    for title, speak_word, word_upper, slot_idx, target_lower, opts, art, card_w, sound_hint, note in t1_items:
        target_upper = target_lower.upper()
        masked = list(word_upper)
        masked[slot_idx] = "_"
        add({
            "difficulty": 1,
            "kind": "ru_letter_hunt",
            "title": f"Охота за буквой: {title}",
            "prompt_text": f"Какая буква сбежала из слова? Послушай звук и вставь нужную карточку!",
            "word": word_upper,
            "display_slots": masked,
            "target_index": slot_idx,
            "answer": target_upper,
            "options": opts,
            "art": art,
            "speak_word": speak_word,
            "speak_sound": sound_hint,
            "sound_label": target_upper,
            "word_card": {"word": word_upper, "art": art, "speak": speak_word, "note": note},
            **_ru_parent(
                "Тренируем узнавание «трудных» и реже встречающихся букв через чистый звук (без названий типа «ша», «же»).",
                ["С какого звука начинается слово (или какой звук в середине)?", "Потяни этот звук — он поётся (гласный) или встречает преграду (согласный)?"],
                "Называйте букву чистым звуком: не «эм» и «ша», а «м» и «ш» — так ребёнку проще сливать слоги.",
            ),
        })

    # --- Tier 2 (ru11..ru20): Складовой паровозик (6) + Прочитай и выбери (4) ---
    t2_build = [
        ("Склады: ЛУ-НА", "ЛУНА", "луна", ["ЛУ", "НА"], ["ЛА", "НО", "МУ"], "moon", "Светит ночью на небе."),
        ("Склады: ЛИ-СА", "ЛИСА", "лиса", ["ЛИ", "СА"], ["ЛЯ", "СУ", "ЛА"], "fox", "Рыжая хитрая подруга леса."),
        ("Склады: СО-ВА", "СОВА", "сова", ["СО", "ВА"], ["СА", "ВО", "ШУ"], "owl", "Мудрая ночная птица."),
        ("Склады: РЫ-БА", "РЫБА", "рыба", ["РЫ", "БА"], ["РИ", "БО", "РА"], "fish", "Живёт в речке и пускает пузыри."),
        ("Склады: КО-ЗА", "КОЗА", "коза", ["КО", "ЗА"], ["КА", "ЖА", "ЗО"], "goat", "Любит траву и даёт молоко."),
        ("Склады: КА-ША", "КАША", "каша", ["КА", "ША"], ["КО", "СА", "ЖА"], "porridge", "Вкусный и тёплый завтрак."),
    ]
    for title, word, speak_w, syls, decoys, art, note in t2_build:
        pool = syls + decoys
        add({
            "difficulty": 2,
            "kind": "ru_syllable_build",
            "title": title,
            "prompt_text": "Собери слово в складовом паровозике! Нажми на вагончик, чтобы послушать склад.",
            "word": word,
            "target_syllables": syls,
            "options": pool,
            "art": art,
            "speak_word": speak_w,
            "word_card": {"word": "-".join(syls), "art": art, "speak": speak_w, "note": note},
            **_ru_parent(
                "Сливаем согласный и гласный сразу в целый склад (как у Зайцева): это избавляет от чтения по буквам.",
                ["Прочитай первый склад, потом второй — какое слово получилось?", "Какой склад лишний и не подходит по звуку?"],
                "Разрешите ребёнку тапать по складам и повторять их вслух вместе с паровозиком.",
            ),
        })

    t2_match = [
        ("Прочитай слово: РО-ЗА", "РО-ЗА", "роза", "rose", ["rose", "poppy", "fox"], ["роза", "мак", "лиса"], "Красивый цветок с шипами."),
        ("Прочитай слово: ВА-ЗА", "ВА-ЗА", "ваза", "vase", ["vase", "cup", "lamp"], ["ваза", "чашка", "лампа"], "Сюда ставят букет цветов."),
        ("Прочитай слово: ШУ-БА", "ШУ-БА", "шуба", "furcoat", ["furcoat", "robe", "sock"], ["шуба", "халат", "носок"], "Тёплая одежда на зиму."),
        ("Прочитай слово: ДО-МИК", "ДО-МИК", "домик", "house", ["house", "tent", "bridge"], ["дом", "палатка", "мост"], "Уютный домик с крышей."),
    ]
    for title, syl_word, speak_w, answer_art, choices, labels, note in t2_match:
        add({
            "difficulty": 2,
            "kind": "ru_word_match",
            "title": title,
            "prompt_text": "Сначала прочитай слово по складам, а потом выбери верную картинку!",
            "display_word": syl_word,
            "answer_art": answer_art,
            "choices": [{"art": a, "label": l} for a, l in zip(choices, labels)],
            "speak_word": speak_w,
            "word_card": {"word": syl_word, "art": answer_art, "speak": speak_w, "note": note},
            **_ru_parent(
                "Анти-угадывание: ребёнок сначала декодирует слово и лишь потом ищет картинку (никаких догадок по рисунку).",
                ["Какой первый склад ты видишь?", "Почему две другие картинки не подходят?"],
                "Попросите сначала прочитать слово вслух, а потом открывать или нажимать картинку.",
            ),
        })

    # --- Tier 3 (ru21..ru30): Машина слов (6) + Неуклюжий бот (4) ---
    t3_chains = [
        (
            "Цепочка: КОТ → КИТ",
            "КОТ", "КИТ", "cat", "whale", "кот", "кит",
            1, ["И", "О", "А", "У"],
            "Поменяй всего одну букву — и кот превратится в огромного кита!",
        ),
        (
            "Цепочка: ЛУК → ЛЮК",
            "ЛУК", "ЛЮК", "onion", "hatch", "лук", "люк",
            1, ["Ю", "У", "Я", "А"],
            "Поменяй У на Ю — звук Л станет мягким, и появится совсем другое слово!",
        ),
        (
            "Цепочка: ДОМ → СОМ",
            "ДОМ", "СОМ", "house", "catfish", "дом", "сом",
            0, ["С", "Т", "К", "М"],
            "Замени первую букву, чтобы домик стал усатой рыбой!",
        ),
        (
            "Цепочка: МАК → РАК",
            "МАК", "РАК", "poppy", "crayfish", "мак", "рак",
            0, ["Р", "Л", "Б", "С"],
            "Замени одну букву — цветок превратится в речного рака!",
        ),
        (
            "Цепочка: СЫР → СОН",
            "СЫР", "СОН", "cheese", "moon", "сыр", "сон",
            1, ["О", "Н", "Ы", "Р"],
            "Преврати кусочек сыра в тихий ночной сон — нужно поменять буквы!",
        ),
        (
            "Цепочка: МЫШКА → МИШКА",
            "МЫШКА", "МИШКА", "mouse", "bear", "мышка", "мишка",
            1, ["И", "Ы", "Е", "А"],
            "Одна буква меняет всё: твёрдое МЫ или мягкое МИ?",
        ),
    ]
    for title, start_w, target_w, start_art, target_art, speak_start, speak_target, focus_idx, opts, prompt in t3_chains:
        # Support multi-letter diff cleanly (e.g., СЫР -> СОН)
        diffs = [i for i in range(len(start_w)) if start_w[i] != target_w[i]]
        add({
            "difficulty": 3,
            "kind": "ru_word_chain",
            "title": title,
            "prompt_text": prompt,
            "start_word": start_w,
            "target_word": target_w,
            "start_art": start_art,
            "target_art": target_art,
            "speak_start": speak_start,
            "speak_target": speak_target,
            "diff_indices": diffs,
            "focus_index": focus_idx,
            "options": opts,
            "word_card": {"word": f"{start_w} → {target_w}", "art": target_art, "speak": speak_target, "note": "Одна буква меняет смысл слова!"},
            **_ru_parent(
                "Фонематический слух и твёрдость/мягкость: ребёнок видит, как замена одной буквы меняет сразу и звук, и картинку.",
                ["Какая буква изменилась?", "Чем отличается звучание слов?"],
                "Произносите оба слова подряд медленно и весело: кот — кит, лук — люк!",
            ),
        })

    t3_clumsy = [
        ("Почини бота: СУП или СОВА?", "owl", "На ветке ночью спит СУП!", "СУП", ["СОВА", "СУП", "СОК"], "СОВА", "сова"),
        ("Почини бота: МОЛОТОК или МОЛОКО?", "cat", "Кошка пьёт тёплый МОЛОТОК!", "МОЛОТОК", ["МОЛОКО", "МОЛОТОК", "МАК"], "МОЛОКО", "молоко"),
        ("Почини бота: ЛУК или ЖУК?", "beetle", "По зелёному листу ползёт ЛУК!", "ЛУК", ["ЖУК", "ЛУК", "СУК"], "ЖУК", "жук"),
        ("Почини бота: СЫН или СЫР?", "cheese", "Мышка нашла вкусный СЫН!", "СЫН", ["СЫР", "СЫН", "СОМ"], "СЫР", "сыр"),
    ]
    for title, art, sentence, wrong_word, opts, answer, speak_w in t3_clumsy:
        add({
            "difficulty": 3,
            "kind": "ru_clumsy_fix",
            "bot_role": "clumsy",
            "title": title,
            "prompt_text": "Хи-хи! Неуклюжий бот перепутал слово! Помоги ему исправить подпись.",
            "art": art,
            "sentence": sentence,
            "wrong_word": wrong_word,
            "options": opts,
            "answer": answer,
            "speak_word": sentence.replace(wrong_word, answer),
            "word_card": {"word": answer, "art": art, "speak": speak_w, "note": "Исправлена ошибка Неуклюжего бота!"},
            **_ru_parent(
                "Эффект протеже (Protégé Effect): исправлять смешную ошибку бота безопаснее и веселее, чем ошибаться самому.",
                ["Почему бот сказал смешно?", "Какое слово действительно подходит к картинке?"],
                "Попросите ребёнка прочитать вслух обе версии — смешную и правильную.",
            ),
        })

    # --- Tier 4 (ru31..ru40): Ударение (5) + Стечения согласных (5) ---
    t4_stress = [
        ("Ударение: ЗА́МОК", "ЗАМОК", [1, 3], 1, "з+амок", "зам+ок", "castle", "padlock", "Каменный дворец с башнями — ударение на первый слог!"),
        ("Ударение: ЗАМО́К", "ЗАМОК", [1, 3], 3, "зам+ок", "з+амок", "padlock", "castle", "Металлический замо́к на двери — ударение на второй слог!"),
        ("Ударение: КРУ́ЖКИ", "КРУЖКИ", [2, 5], 2, "кр+ужки", "кружк+и", "cup", "circles", "Кру́жки для чая — ударение падает на У!"),
        ("Ударение: КРУЖКИ́", "КРУЖКИ", [2, 5], 5, "кружк+и", "кр+ужки", "circles", "cup", "Цветные кружки́ — ударение падает на И!"),
        ("Ударение: ИРИ́С", "ИРИС", [0, 2], 2, "ир+ис", "+ирис", "toffee", "iris_flower", "Сладкая конфетка ири́с — ударение на второй слог!"),
    ]
    for title, word, vowel_idxs, target_idx, speak_target, speak_other, target_art, other_art, note in t4_stress:
        add({
            "difficulty": 4,
            "kind": "ru_stress_hunt",
            "title": title,
            "prompt_text": "Нажми на ударную гласную, чтобы услышать нужное слово и угадать его смысл!",
            "word": word,
            "vowel_indices": vowel_idxs,
            "target_vowel_index": target_idx,
            "target_art": target_art,
            "other_art": other_art,
            "speak_by_index": {str(target_idx): speak_target, str([i for i in vowel_idxs if i != target_idx][0]): speak_other},
            "word_card": {"word": word[:target_idx + 1] + "\u0301" + word[target_idx + 1:], "art": target_art, "speak": speak_target, "note": note},
            **_ru_parent(
                "Ударение в русском языке меняет смысл слова (омографы). Это мощная тренировка внимательного чтения.",
                ["Куда падает ударение, если это замок принцессы?", "Послушай оба варианта — как меняется смысл?"],
                "Сравните оба ударения подряд: потяните ударный гласный голосом.",
            ),
        })

    t4_clusters = [
        ("Стечение: ТИГР", "ТИГР", ["ТИ", "ГР"], ["РИ", "КР", "ГЛ"], "tiger", "тигр", "Полосатый лесной зверь."),
        ("Стечение: КРОТ", "КРОТ", ["КРО", "Т"], ["КОР", "Д", "ТО"], "mole", "крот", "Живёт под землёй в очках."),
        ("Стечение: МОСТ", "МОСТ", ["МО", "СТ"], ["МНО", "ШТ", "СТО"], "bridge", "мост", "Помогает перейти речку."),
        ("Стечение: ЗВЕЗ-ДА", "ЗВЕЗДА", ["ЗВЕЗ", "ДА"], ["ЗЕВ", "ТА", "СВЕ"], "star", "звезда", "Ярко сияет в ночном небе."),
        ("Стечение: ГНЕЗ-ДО", "ГНЕЗДО", ["ГНЕЗ", "ДО"], ["ГЕН", "ДА", "НЕ"], "nest", "гнездо", "Уютный домик для птенцов."),
    ]
    for title, word, syls, decoys, art, speak_w, note in t4_clusters:
        add({
            "difficulty": 4,
            "kind": "ru_syllable_build",
            "title": title,
            "prompt_text": "Слова со скоплением согласных! Собери все части слова по порядку.",
            "word": word,
            "target_syllables": syls,
            "options": syls + decoys,
            "art": art,
            "speak_word": speak_w,
            "word_card": {"word": "-".join(syls), "art": art, "speak": speak_w, "note": note},
            **_ru_parent(
                "Стечения согласных (ГР, КР, СТ, ЗВ, ГН) — главный «камень преткновения» при переходе к беглому чтению.",
                ["Какие две согласные стоят рядом?", "Прочитай слово плавно, не вставляя лишнюю гласную между согласными."],
                "Поддержите ребёнка при чтении «мост» без паузы после «с».",
            ),
        })

    # --- Tier 5 (ru41..ru50): Прочитай и сделай! (Interactive SVG scenes) ---
    t5_scenes = [
        (
            "Сцена: Яблоко на столе", "room",
            "Положи яблоко на стол.",
            [{"id": "apple", "art": "apple", "label": "яблоко"}, {"id": "cup", "art": "cup", "label": "чашка"}],
            {"apple": "on_table"},
            "apple", "яблоко",
        ),
        (
            "Сцена: Кот под столом", "room",
            "Посади кота под столом, а чашку поставь на стол.",
            [{"id": "cat", "art": "cat", "label": "кот"}, {"id": "cup", "art": "cup", "label": "чашка"}],
            {"cat": "under_table", "cup": "on_table"},
            "cat", "кот",
        ),
        (
            "Сцена: Лиса под деревом", "meadow",
            "Посади лису под деревом.",
            [{"id": "fox", "art": "fox", "label": "лиса"}, {"id": "owl", "art": "owl", "label": "сова"}],
            {"fox": "under_tree"},
            "fox", "лиса",
        ),
        (
            "Сцена: Сова на дереве", "meadow",
            "Посади сову на дереве, а гриб — справа от дерева.",
            [{"id": "owl", "art": "owl", "label": "сова"}, {"id": "mushroom", "art": "mushroom", "label": "гриб"}],
            {"owl": "on_tree", "mushroom": "right_of_tree"},
            "owl", "сова",
        ),
        (
            "Сцена: Рыбка в пруду", "pond",
            "Запусти рыбку в пруд, а лягушку посади на кувшинку.",
            [{"id": "fish", "art": "fish", "label": "рыбка"}, {"id": "frog", "art": "frog", "label": "лягушка"}],
            {"fish": "in_pond", "frog": "on_lily"},
            "frog", "лягушка",
        ),
        (
            "Сцена: Утка на мостике", "pond",
            "Посади утку на мостик, но не в пруд!",
            [{"id": "duck", "art": "duck", "label": "утка"}, {"id": "fish", "art": "fish", "label": "рыбка"}],
            {"duck": "on_dock"},
            "duck", "утка",
        ),
        (
            "Сцена: Птица на крыше", "cottage",
            "Посади сову на крышу дома, а кота — у двери.",
            [{"id": "owl", "art": "owl", "label": "сова"}, {"id": "cat", "art": "cat", "label": "кот"}],
            {"owl": "on_roof", "cat": "by_door"},
            "house", "дом",
        ),
        (
            "Сцена: Праздничный стол", "tabletop",
            "Поставь торт в центре, чашку справа, а подарок слева.",
            [{"id": "cake", "art": "cake", "label": "торт"}, {"id": "cup", "art": "cup", "label": "чашка"}, {"id": "gift", "art": "gift", "label": "подарок"}],
            {"cake": "center_zone", "cup": "right_zone", "gift": "left_zone"},
            "cake", "торт",
        ),
        (
            "Сцена: Звезда и луна", "night_lake",
            "Зажги звезду в небе, а лодку отправь в озеро.",
            [{"id": "star", "art": "star", "label": "звезда"}, {"id": "boat", "art": "boat", "label": "лодка"}],
            {"star": "in_sky", "boat": "in_lake"},
            "star", "звезда",
        ),
        (
            "Сцена: Лесная поляна", "meadow",
            "Посади белку на дерево, ежа слева от дерева, а мяч не трогай.",
            [{"id": "squirrel", "art": "squirrel", "label": "белка"}, {"id": "hedgehog", "art": "hedgehog", "label": "ёж"}, {"id": "ball", "art": "ball", "label": "мяч"}],
            {"squirrel": "on_tree", "hedgehog": "left_of_tree"},
            "squirrel", "белка",
        ),
    ]
    for title, scene, instr, items, reqs, card_art, card_speak in t5_scenes:
        zones = {
            zid: {"x": z["x"], "y": z["y"], "label_ru": z["label_ru"]}
            for zid, z in SCENE_ZONES[scene].items()
        }
        add({
            "difficulty": 5,
            "kind": "ru_read_do",
            "title": title,
            "prompt_text": "Прочитай задание (можно нажимать на любое слово, чтобы услышать его!) и расставь картинки.",
            "scene": scene,
            "instruction": instr,
            "items": items,
            "zones": zones,
            "required": reqs,
            "speak_word": instr,
            "word_card": {"word": title.replace("Сцена: ", ""), "art": card_art, "speak": card_speak, "note": instr},
            **_ru_parent(
                "Чтение ради смысла (Reading-to-Do): невозможно правильно выполнить сцену, не поняв предлоги, порядок и отрицания.",
                ["Перескажи своими словами: что куда нужно поставить?", "Есть ли здесь «хитрое» слово вроде «но не» или «слева»?"],
                "Пусть ребёнок сначала сам попробует расставить, а потом прочитайте ещё раз вместе для проверки.",
            ),
        })

    assert len(levels) == 50, f"Expected 50 RU levels, got {len(levels)}"
    return levels


# ---------------------------------------------------------------------------
# English Reading (50 levels, Tiers 1-5)
# ---------------------------------------------------------------------------
def _en_parent(why: str, qs: list[str], tip: str) -> dict[str, Any]:
    return {"parent_why": why, "parent_questions": qs, "parent_tip": tip}


def build_reading_en() -> list[dict[str, Any]]:
    levels: list[dict[str, Any]] = []

    def add(lvl: dict[str, Any]) -> None:
        idx = len(levels) + 1
        lvl.setdefault("id", f"en{idx:02d}")
        lvl.setdefault("short_title", str(idx))
        lvl.setdefault("module", "reading_en")
        lvl.setdefault("family", "reading_en")
        lvl.setdefault("lang", "en")
        lvl.setdefault("bot_role", "owl")
        levels.append(lvl)

    # --- Tier 1 (en01..en10): CVC, Digraphs & Blends with Sound Buttons + Blending Slider ---
    t1_blend = [
        ("Blend: ship", "ship", [{"g": "sh", "t": "d"}, {"g": "i", "t": "s"}, {"g": "p", "t": "s"}], "ship", ["ship", "fish", "bed"], ["ship", "fish", "bed"], "Digraph sh makes one quiet sound: /sh/!"),
        ("Blend: chin", "chin", [{"g": "ch", "t": "d"}, {"g": "i", "t": "s"}, {"g": "n", "t": "s"}], "chin", ["chin", "ship", "sun"], ["chin", "ship", "sun"], "Digraph ch pops like a sneeze: /ch/!"),
        ("Blend: moth", "moth", [{"g": "m", "t": "s"}, {"g": "o", "t": "s"}, {"g": "th", "t": "d"}], "moth", ["moth", "bat", "bee"], ["moth", "bat", "bee"], "Digraph th uses your tongue between your teeth."),
        ("Blend: duck", "duck", [{"g": "d", "t": "s"}, {"g": "u", "t": "s"}, {"g": "ck", "t": "d"}], "duck", ["duck", "hen", "chick"], ["duck", "hen", "chick"], "ck stands together at the end after a short vowel."),
        ("Blend: ring", "ring", [{"g": "r", "t": "s"}, {"g": "i", "t": "s"}, {"g": "ng", "t": "d"}], "ring", ["ring", "key", "ball"], ["ring", "key", "ball"], "ng hums softly at the back of your mouth."),
        ("Blend: crab", "crab", [{"g": "c", "t": "s"}, {"g": "r", "t": "s"}, {"g": "a", "t": "s"}, {"g": "b", "t": "s"}], "crab", ["crab", "fish", "shell"], ["crab", "fish", "shell"], "Blend c + r smoothly without adding 'uh'."),
        ("Blend: frog", "frog", [{"g": "f", "t": "s"}, {"g": "r", "t": "s"}, {"g": "o", "t": "s"}, {"g": "g", "t": "s"}], "frog", ["frog", "duck", "log"], ["frog", "duck", "log"], "Two quick consonants at the start: f-r."),
        ("Blend: flag", "flag", [{"g": "f", "t": "s"}, {"g": "l", "t": "s"}, {"g": "a", "t": "s"}, {"g": "g", "t": "s"}], "flag", ["flag", "tent", "drum"], ["flag", "tent", "drum"], "Slide f-l-a-g together in one breath!"),
        ("Blend: nest", "nest", [{"g": "n", "t": "s"}, {"g": "e", "t": "s"}, {"g": "s", "t": "s"}, {"g": "t", "t": "s"}], "nest", ["nest", "bird", "tree"], ["nest", "bird", "tree"], "Watch the end blend s-t!"),
        ("Blend: drum", "drum", [{"g": "d", "t": "s"}, {"g": "r", "t": "s"}, {"g": "u", "t": "s"}, {"g": "m", "t": "s"}], "drum", ["drum", "ball", "bell"], ["drum", "book", "ball"], "Hear the short /u/ vowel in the middle!"),
    ]
    # Note: fix drum choice key so all exist in illustrations.js
    t1_blend[-1] = ("Blend: drum", "drum", [{"g": "d", "t": "s"}, {"g": "r", "t": "s"}, {"g": "u", "t": "s"}, {"g": "m", "t": "s"}], "drum", ["drum", "book", "ball"], ["drum", "book", "ball"], "Hear the short /u/ vowel in the middle!")

    for title, word, graphemes, answer_art, choices, labels, note in t1_blend:
        add({
            "difficulty": 1,
            "kind": "en_sound_blend",
            "title": title,
            "prompt_text": "Slide your finger across the sound buttons to blend the word, then pick its picture!",
            "word": word,
            "graphemes": graphemes,
            "answer_art": answer_art,
            "choices": [{"art": a, "label": l} for a, l in zip(choices, labels)],
            "speak_word": word,
            "word_card": {"word": word, "art": answer_art, "speak": word, "note": note},
            **_en_parent(
                "Systematic Synthetic Phonics: dots mark 1-letter sounds and dashes mark 2-letter digraphs (sh, ch, th, ck, ng). Pictures stay blurred until the child blends!",
                ["Which two letters team up to make one sound?", "Can you slide smoothly from the first sound to the last?"],
                "Have your child drag the slider slowly while saying the sounds aloud before tapping the picture.",
            ),
        })

    # --- Tier 2 (en11..en20): Magic E Machine (8) + Clumsy Bot Magic-E fix (2) ---
    t2_magic = [
        ("Magic E: cap → cape", "cap", "cape", 1, "cap", "cape", "Silent e jumps over p and wakes up the long A sound!"),
        ("Magic E: kit → kite", "kit", "kite", 1, "kit", "kite", "Now the vowel says its own name: long I in kite!"),
        ("Magic E: tub → tube", "tub", "tube", 1, "tub", "tube", "Short u in tub becomes long u in tube!"),
        ("Magic E: cub → cube", "cub", "cube", 1, "cub", "cube", "Add Magic E and the baby bear cub turns into a 3D cube!"),
        ("Magic E: tap → tape", "tap", "tape", 1, "tap", "tape", "Hear how Magic E stretches /a/ into /ay/!"),
        ("Magic E: pin → pine", "pin", "pine", 1, "pin", "pine", "A tiny pin becomes a tall pine tree!"),
        ("Magic E: rob → robe", "rob", "robe", 1, "rob", "robe", "Short o stretches to long O in robe!"),
        ("Magic E: hat → hate", "hat", "hat", 1, "hat", "hat", "Wait — test this one! Oops, let's transform cone!"),
    ]
    # Replace the last entry cleanly with illustrated pair hop -> hope? Actually let's use real illustrated pair: "con"->"cone" or "pin"->"pine" -> let's use "not"->"note" or "fin"->"pine" — wait keep all pairs REAL illustrated words!
    t2_magic[-1] = ("Magic E: cat → cape", "cap", "cape", 1, "cap", "cape", "Check the vowel! Long A makes cape!")
    # Better: 8 genuinely distinct Magic-E words using our art set: cap/cape, kit/kite, tub/tube, cub/cube, tap/tape, pin/pine, rob/robe, and 1 reverse-strip (cube -> cub) + 2 Clumsy Bot fixes!
    t2_magic = [
        ("Magic E: cap → cape", "cap", "cape", 1, "cap", "cape", "add_e", "Silent e jumps over p and wakes up the long A sound!"),
        ("Magic E: kit → kite", "kit", "kite", 1, "kit", "kite", "add_e", "Now the vowel says its own name: long I in kite!"),
        ("Magic E: tub → tube", "tub", "tube", 1, "tub", "tube", "add_e", "Short u in tub becomes long u in tube!"),
        ("Magic E: cub → cube", "cub", "cube", 1, "cub", "cube", "add_e", "Add Magic E and the baby bear cub turns into a 3D cube!"),
        ("Magic E: tap → tape", "tap", "tape", 1, "tap", "tape", "add_e", "Hear how Magic E stretches /a/ into /ay/!"),
        ("Magic E: pin → pine", "pin", "pine", 1, "pin", "pine", "add_e", "A tiny pin becomes a tall pine tree!"),
        ("Magic E: rob → robe", "rob", "robe", 1, "rob", "robe", "add_e", "Short o stretches to long O in robe!"),
        ("Magic E: cube → cub", "cube", "cub", 1, "cube", "cub", "remove_e", "Take Magic E away and the vowel snaps back to short /u/!"),
    ]
    for title, start_w, target_w, vowel_idx, start_art, target_art, action, note in t2_magic:
        is_add = action == "add_e"
        add({
            "difficulty": 2,
            "kind": "en_magic_e",
            "title": title,
            "prompt_text": (
                "Drag the glowing Magic E wand to the end of the word and watch the vowel wake up!"
                if is_add
                else "Oops — tap or drag away the Magic E to shrink the vowel back to short!"
            ),
            "action": action,
            "base_word": start_w,
            "target_word": target_w,
            "vowel_index": vowel_idx,
            "base_art": start_art,
            "target_art": target_art,
            "speak_base": start_w,
            "speak_target": target_w,
            "word_card": {"word": f"{start_w} → {target_w}", "art": target_art, "speak": target_w, "note": note},
            **_en_parent(
                "Split digraphs (VCe / Magic E) are one of the highest-leverage rules in English decoding.",
                ["What happens to the vowel sound when 'e' sits at the end?", "Say both words aloud — short vowel, then long vowel!"],
                "Let your child toggle Magic E on and off to hear and see the contrast.",
            ),
        })

    # 2 Clumsy Bot Magic-E bug fixes to round out Tier 2 (en19..en20)
    t2_fixes = [
        ("Fix Clumsy Bot: kite", "kite", "A high red KIT flies in the sky!", "KIT", ["kite", "kit", "cap"], "kite", "kite"),
        ("Fix Clumsy Bot: cape", "cape", "The hero wears a purple CAP on her back!", "CAP", ["cape", "cap", "robe"], "cape", "cape"),
    ]
    for title, art, sentence, wrong_word, opts, answer, speak_w in t2_fixes:
        add({
            "difficulty": 2,
            "kind": "en_clumsy_fix",
            "bot_role": "clumsy",
            "title": title,
            "prompt_text": "Silly bot! It forgot Magic E. Fix the broken word in the sentence!",
            "art": art,
            "sentence": sentence,
            "wrong_word": wrong_word,
            "options": opts,
            "answer": answer,
            "speak_word": sentence.replace(wrong_word, answer),
            "word_card": {"word": answer, "art": art, "speak": speak_w, "note": "Magic E changes both the sound AND the meaning!"},
            **_en_parent(
                "Protégé Effect: spotting a missing Magic E makes the rule stick far better than drilling flashcards.",
                ["What does the bot's word say right now?", "Which word matches the picture?"],
                "Read the bot's silly sentence dramatically for a laugh!",
            ),
        })

    # --- Tier 3 (en21..en30): Vowel Teams & R-Controlled Vowels (en_pattern_build) ---
    t3_patterns = [
        ("Vowel Team: r[ai]n", "r", "n", "ai", ["ai", "ee", "oa", "oo"], "rain", "rain", "ai makes the long A sound in the middle of a word."),
        ("Vowel Team: tr[ee]", "tr", "", "ee", ["ee", "oa", "ai", "ar"], "tree", "tree", "Two E's walk together to say long E: /ee/!"),
        ("Vowel Team: b[oa]t", "b", "t", "oa", ["oa", "ee", "ai", "oo"], "boat", "boat", "oa says long O: 'when two vowels go walking...'"),
        ("Vowel Team: sn[ow]", "sn", "", "ow", ["ow", "ee", "ai", "ar"], "snow", "snow", "At the end of snow, ow says long O!"),
        ("Vowel Team: m[oo]n", "m", "n", "oo", ["oo", "ee", "oa", "ai"], "moon", "moon", "Double oo stretches out like a wolf howling at the moon!"),
        ("Bossy R: st[ar]", "st", "", "ar", ["ar", "or", "ir", "ee"], "star", "star", "Bossy R takes over A to say /ar/ like a pirate!"),
        ("Bossy R: c[ar]", "c", "", "ar", ["ar", "or", "oa", "oo"], "car", "car", "ar makes the /ar/ sound in car and star!"),
        ("Bossy R: f[or]k", "f", "k", "or", ["or", "ar", "ir", "oo"], "fork", "fork", "or says /or/ — like the word for!"),
        ("Bossy R: b[ir]d", "b", "d", "ir", ["ir", "ar", "or", "ee"], "bird", "bird", "ir makes the /er/ sound in bird!"),
        ("Vowel Team: sh[ee]p", "sh", "p", "ee", ["ee", "oo", "oa", "ai"], "sheep", "sheep", "Combine digraph sh + vowel team ee = sheep!"),
    ]
    for title, pre, post, ans, opts, word, art, note in t3_patterns:
        add({
            "difficulty": 3,
            "kind": "en_pattern_build",
            "title": title,
            "prompt_text": "Drag the right vowel team into the glowing box to finish the word!",
            "prefix": pre,
            "suffix": post,
            "answer": ans,
            "options": opts,
            "word": word,
            "art": art,
            "speak_word": word,
            "word_card": {"word": word, "art": art, "speak": word, "note": note},
            **_en_parent(
                "Vowel teams (ai, ee, oa, ow, oo) and r-controlled vowels (ar, or, ir) are the next big leap after Magic E.",
                ["Which team makes the vowel sound you hear in this word?", "Can you think of another word that rhymes with it?"],
                "Tap the speaker to compare the word before and after building it.",
            ),
        })

    # --- Tier 4 (en31..en40): Heart Words (5) + Clumsy Bot Sentence Detective (5) ---
    t4_hearts = [
        ("Heart Word: said", [{"g": "s", "heart": False}, {"g": "ai", "heart": True}, {"g": "d", "heart": False}], ["ai", "e", "ee", "ay"], 1, "She ___ hello to the owl.", "said", "speech", "s and d play fair — only the 'ai' wears a heart because it says /e/!"),
        ("Heart Word: they", [{"g": "th", "heart": False}, {"g": "ey", "heart": True}], ["ey", "ay", "ee", "oa"], 1, "___ went to the green park.", "they", "friends", "th plays fair — memorize 'ey' saying long /a/!"),
        ("Heart Word: one", [{"g": "o", "heart": True}, {"g": "n", "heart": False}, {"g": "e", "heart": True}], ["o", "w", "u", "a"], 0, "I see ___ bright yellow star.", "one", "one_badge", "Only the 'n' plays fair! The sneaky /w/ sound hides at the start."),
        ("Heart Word: was", [{"g": "w", "heart": False}, {"g": "a", "heart": True}, {"g": "s", "heart": True}], ["a", "o", "u", "i"], 1, "The frog ___ on the log.", "was", "frog", "w plays fair, while 'a' sounds like /u/ and 's' sounds like /z/!"),
        ("Heart Word: friend", [{"g": "f", "heart": False}, {"g": "r", "heart": False}, {"g": "ie", "heart": True}, {"g": "n", "heart": False}, {"g": "d", "heart": False}], ["ie", "e", "ee", "ai"], 2, "My best ___ plays with me.", "friend", "friends", "Almost every letter plays fair — remember the 'i' inside 'ie'!"),
    ]
    for title, parts, opts, target_idx, sentence_tpl, word, art, note in t4_hearts:
        add({
            "difficulty": 4,
            "kind": "en_heart_words",
            "title": title,
            "prompt_text": "Most letters play fair! Pick the tricky ❤️ Heart part to complete this word.",
            "parts": parts,
            "target_index": target_idx,
            "options": opts,
            "answer": parts[target_idx]["g"],
            "sentence_template": sentence_tpl,
            "word": word,
            "art": art,
            "speak_word": sentence_tpl.replace("___", word),
            "word_card": {"word": word, "art": art, "speak": word, "note": note},
            **_en_parent(
                "Orthographic Mapping (Heart Words): instead of memorizing whole shapes, kids decode regular letters and put a heart only on the irregular part.",
                ["Which letters play fair by the rules?", "Which part is the tricky 'heart' part we remember?"],
                "Have your child trace the heart letters in the air while saying the word.",
            ),
        })

    t4_clumsy = [
        ("Bot Bug: flag or frog?", "frog", "The green FLAG jumps on a lily pad!", "FLAG", ["frog", "flag", "fish"], "frog", "frog"),
        ("Bot Bug: rain or train?", "train", "We ride a fast blue RAIN on the tracks!", "RAIN", ["train", "rain", "boat"], "train", "train"),
        ("Bot Bug: car or star?", "star", "A bright yellow CAR shines in the night sky!", "CAR", ["star", "car", "moon"], "star", "star"),
        ("Bot Bug: snail or shell?", "snail", "The tiny SHELL carries its house on its back!", "SHELL", ["snail", "shell", "crab"], "snail", "snail"),
        ("Bot Bug: sheep or ship?", "sheep", "The fluffy SHIP eats green grass on the hill!", "SHIP", ["sheep", "ship", "goat"], "sheep", "sheep"),
    ]
    for title, art, sentence, wrong_word, opts, answer, speak_w in t4_clumsy:
        add({
            "difficulty": 4,
            "kind": "en_clumsy_fix",
            "bot_role": "clumsy",
            "title": title,
            "prompt_text": "Clumsy Bot mixed up two look-alike words! Catch the bug and fix the sentence.",
            "art": art,
            "sentence": sentence,
            "wrong_word": wrong_word,
            "options": opts,
            "answer": answer,
            "speak_word": sentence.replace(wrong_word, answer),
            "word_card": {"word": answer, "art": art, "speak": speak_w, "note": "Check EVERY letter — look-alike words mean very different things!"},
            **_en_parent(
                "Careful readers never guess from the first letter. Swapping flag/frog or sheep/ship rewards full decoding.",
                ["How do the two words look similar?", "Read the silly sentence aloud — does it make sense?"],
                "Celebrate when your child explains WHY the bot's word is silly.",
            ),
        })

    # --- Tier 5 (en41..en50): Decodable Micro-Stories + Interactive SVG Act-It-Out Scenes ---
    t5_stories = [
        (
            "Story: Red Kite in the Sky", "meadow",
            "Look up! A red kite can fly in the sky. Put the kite in the sky.",
            [{"id": "kite", "art": "kite", "label": "kite"}, {"id": "hat", "art": "hat", "label": "hat"}],
            {"kite": "in_sky"},
            "kite", "kite",
        ),
        (
            "Story: The Wise Owl", "meadow",
            "The owl likes high trees. Put the owl on the tree. Keep the crab off the tree.",
            [{"id": "owl", "art": "owl", "label": "owl"}, {"id": "crab", "art": "crab", "label": "crab"}],
            {"owl": "on_tree"},
            "owl", "owl",
        ),
        (
            "Story: Nap Under the Table", "room",
            "The orange cat wants a quiet nap. Put the cat under the table and the cup on the table.",
            [{"id": "cat", "art": "cat", "label": "cat"}, {"id": "cup", "art": "cup", "label": "cup"}],
            {"cat": "under_table", "cup": "on_table"},
            "table", "table",
        ),
        (
            "Story: Book on the Shelf", "room",
            "It is clean-up time! Put the blue book on the shelf and the ball on the rug.",
            [{"id": "book", "art": "book", "label": "book"}, {"id": "ball", "art": "ball", "label": "ball"}],
            {"book": "on_shelf", "ball": "on_rug"},
            "book", "book",
        ),
        (
            "Story: Frog at the Pond", "pond",
            "Hop, hop! The green frog sits on the lily pad. Put the fish in the pond.",
            [{"id": "frog", "art": "frog", "label": "frog"}, {"id": "fish", "art": "fish", "label": "fish"}],
            {"frog": "on_lily", "fish": "in_pond"},
            "frog", "frog",
        ),
        (
            "Story: Duck on the Dock", "pond",
            "A yellow duck rests on the dock. Put the duck on the dock, not in the pond!",
            [{"id": "duck", "art": "duck", "label": "duck"}, {"id": "boat", "art": "boat", "label": "boat"}],
            {"duck": "on_dock"},
            "duck", "duck",
        ),
        (
            "Story: Roof & Door", "cottage",
            "The bird sleeps on the roof. The dog waits by the door. Place both friends!",
            [{"id": "bird", "art": "bird", "label": "bird"}, {"id": "dog", "art": "dog", "label": "dog"}],
            {"bird": "on_roof", "dog": "by_door"},
            "house", "house",
        ),
        (
            "Story: Party Table", "tabletop",
            "Put the cake in the center. Put the gift on the left and the balloon on the right.",
            [{"id": "cake", "art": "cake", "label": "cake"}, {"id": "gift", "art": "gift", "label": "gift"}, {"id": "balloon", "art": "balloon", "label": "balloon"}],
            {"cake": "center_zone", "gift": "left_zone", "balloon": "right_zone"},
            "balloon", "balloon",
        ),
        (
            "Story: Night Boat", "night_lake",
            "The moon is bright! Sail the boat in the lake and put the star in the sky.",
            [{"id": "boat", "art": "boat", "label": "boat"}, {"id": "star", "art": "star", "label": "star"}],
            {"boat": "in_lake", "star": "in_sky"},
            "boat", "boat",
        ),
        (
            "Story: Forest Friends", "meadow",
            "Put the bear under the tree and the fox to the left of the tree. Leave the key in the tray!",
            [{"id": "bear", "art": "bear", "label": "bear"}, {"id": "fox", "art": "fox", "label": "fox"}, {"id": "key", "art": "key", "label": "key"}],
            {"bear": "under_tree", "fox": "left_of_tree"},
            "key", "key",
        ),
    ]
    for title, scene, story, items, reqs, card_art, card_speak in t5_stories:
        zones = {
            zid: {"x": z["x"], "y": z["y"], "label_en": z["label_en"]}
            for zid, z in SCENE_ZONES[scene].items()
        }
        add({
            "difficulty": 5,
            "kind": "en_read_do",
            "title": title,
            "prompt_text": "Read the story (tap any word to hear it!), then act it out on the scene!",
            "scene": scene,
            "instruction": story,
            "items": items,
            "zones": zones,
            "required": reqs,
            "speak_word": story,
            "word_card": {"word": title.replace("Story: ", ""), "art": card_art, "speak": card_speak, "note": story},
            **_en_parent(
                "Comprehension through action: kids prove they understood every preposition, order, and negation in the story.",
                ["Which sentence tells you where the first object goes?", "Is there anything that should stay in the tray?"],
                "Let your child read the story first; tap single words only if they get stuck.",
            ),
        })

    assert len(levels) == 50, f"Expected 50 EN levels, got {len(levels)}"
    return levels


# ---------------------------------------------------------------------------
# Deterministic analyzers (mirrored identically in home_app/engine.js)
# ---------------------------------------------------------------------------
def _analyze_read_do(level: dict[str, Any], data: dict[str, Any], lang: str) -> dict[str, Any]:
    placed = data.get("placed") or {}
    req = level.get("required") or {}
    right = 0
    for item_id, target_zone in req.items():
        if placed.get(item_id) == target_zone:
            right += 1
    # Any item NOT in required must remain unplaced (for negation rules like "not the ball")
    extra_wrong = sum(1 for item_id, z in placed.items() if z and item_id not in req)
    total_req = len(req)
    solved = right == total_req and extra_wrong == 0
    if lang == "ru":
        checks = [
            {"label": f"Верно: {right}/{total_req}", "ok": right == total_req},
            {"label": f"Лишнее: {extra_wrong}", "ok": extra_wrong == 0},
        ]
        reason = "Ура! Всё расставлено точно по заданию!" if solved else "Перечитай предложение — проверь места и лишние предметы."
    else:
        checks = [
            {"label": f"Placed: {right}/{total_req}", "ok": right == total_req},
            {"label": f"Extra: {extra_wrong}", "ok": extra_wrong == 0},
        ]
        reason = "Awesome! You acted out the story perfectly!" if solved else "Re-read the story carefully and check every spot."
    return {"family": f"reading_{lang}", "kind": level["kind"], "checks": checks, "solved": solved, "reason": reason}


def analyze_reading_ru(level: dict[str, Any], data: dict[str, Any]) -> dict[str, Any]:
    kind = level["kind"]
    if kind == "ru_letter_hunt":
        chosen = data.get("chosen")
        ok = chosen == level["answer"]
        return {
            "family": "reading_ru",
            "kind": kind,
            "checks": [{"label": "Буква найдена!" if ok else "Найди букву", "ok": ok}],
            "solved": ok,
            "reason": f"Молодец! Получилось слово {level['word']}!" if ok else "Послушай звук и попробуй ещё раз.",
        }
    if kind == "ru_syllable_build":
        slots = data.get("slots") or []
        target = level["target_syllables"]
        filled = sum(1 for s in slots if s)
        ok = len(slots) == len(target) and all(slots[i] == target[i] for i in range(len(target)))
        return {
            "family": "reading_ru",
            "kind": kind,
            "checks": [
                {"label": f"Склады: {filled}/{len(target)}", "ok": filled == len(target)},
                {"label": "Слово собрано!" if ok else "Проверь порядок", "ok": ok},
            ],
            "solved": ok,
            "reason": f"Отлично! Ты собрал слово {level['word']}!" if ok else "Сверь звуки каждого склада с рисунком.",
        }
    if kind == "ru_word_match":
        chosen = data.get("chosen_art")
        ok = chosen == level["answer_art"]
        return {
            "family": "reading_ru",
            "kind": kind,
            "checks": [{"label": "Верная картинка!" if ok else "Выбери картинку", "ok": ok}],
            "solved": ok,
            "reason": f"Точно! Это {level['display_word']}!" if ok else "Прочитай слово по складам ещё раз.",
        }
    if kind == "ru_word_chain":
        letters = data.get("letters") or list(level["start_word"])
        current = "".join(letters)
        ok = current == level["target_word"]
        return {
            "family": "reading_ru",
            "kind": kind,
            "current_word": current,
            "checks": [{"label": f"{current} → {level['target_word']}" if not ok else f"Готово: {current}!", "ok": ok}],
            "solved": ok,
            "reason": f"Волшебство! {level['start_word']} превратилось в {level['target_word']}!" if ok else "Замени подсвеченную букву!",
        }
    if kind == "ru_clumsy_fix":
        chosen = data.get("chosen_word")
        ok = chosen == level["answer"]
        return {
            "family": "reading_ru",
            "kind": kind,
            "checks": [{"label": "Бот исправлен!" if ok else "Почини подпись", "ok": ok}],
            "solved": ok,
            "reason": f"Ха-ха! Конечно, {level['answer']}!" if ok else "Сравни слово с картинкой.",
        }
    if kind == "ru_stress_hunt":
        idx = data.get("stress_index")
        ok = idx == level["target_vowel_index"]
        return {
            "family": "reading_ru",
            "kind": kind,
            "checks": [{"label": "Верное ударение!" if ok else "Выбери ударную", "ok": ok}],
            "solved": ok,
            "reason": "Браво! Ударение совпало со смыслом!" if ok else "Послушай оба варианта и найди нужную картинку.",
        }
    if kind == "ru_read_do":
        return _analyze_read_do(level, data, "ru")
    return {"family": "reading_ru", "kind": kind, "checks": [], "solved": False, "reason": ""}


def analyze_reading_en(level: dict[str, Any], data: dict[str, Any]) -> dict[str, Any]:
    kind = level["kind"]
    if kind == "en_sound_blend":
        chosen = data.get("chosen_art")
        ok = chosen == level["answer_art"]
        return {
            "family": "reading_en",
            "kind": kind,
            "checks": [{"label": "Matched!" if ok else "Blend & choose", "ok": ok}],
            "solved": ok,
            "reason": f"Awesome! You blended {level['word']}!" if ok else "Slide across the sound buttons and try again.",
        }
    if kind == "en_magic_e":
        has_e = bool(data.get("has_e"))
        ok = has_e if level["action"] == "add_e" else (not has_e)
        return {
            "family": "reading_en",
            "kind": kind,
            "checks": [{"label": "Magic E set!" if ok else ("Add Magic E" if level["action"] == "add_e" else "Remove Magic E"), "ok": ok}],
            "solved": ok,
            "reason": f"Sparkle! You made {level['target_word']}!" if ok else "Try dragging the glowing 'e' wand!",
        }
    if kind == "en_pattern_build":
        chosen = data.get("chosen")
        ok = chosen == level["answer"]
        return {
            "family": "reading_en",
            "kind": kind,
            "checks": [{"label": "Team matched!" if ok else "Pick vowel team", "ok": ok}],
            "solved": ok,
            "reason": f"Brilliant! You built {level['word']}!" if ok else "Listen to the vowel sound in the middle.",
        }
    if kind == "en_heart_words":
        chosen = data.get("chosen")
        ok = chosen == level["answer"]
        return {
            "family": "reading_en",
            "kind": kind,
            "checks": [{"label": "Heart word built!" if ok else "Fill tricky part", "ok": ok}],
            "solved": ok,
            "reason": f"You mastered '{level['word']}'!" if ok else "Look for the tricky heart letters.",
        }
    if kind == "en_clumsy_fix":
        chosen = data.get("chosen_word")
        ok = chosen == level["answer"]
        return {
            "family": "reading_en",
            "kind": kind,
            "checks": [{"label": "Bug fixed!" if ok else "Fix bot's word", "ok": ok}],
            "solved": ok,
            "reason": f"Nice catch! It's '{level['answer']}'!" if ok else "Read the whole sentence carefully.",
        }
    if kind == "en_read_do":
        return _analyze_read_do(level, data, "en")
    return {"family": "reading_en", "kind": kind, "checks": [], "solved": False, "reason": ""}


# ---------------------------------------------------------------------------
# Artwork discovery & strict verification
# ---------------------------------------------------------------------------
def parse_illustrations_registry(js_path: Path = ILLUST_JS) -> tuple[set[str], set[str]]:
    """Extract all art keys and scene keys declared in `home_app/illustrations.js`."""
    src = js_path.read_text(encoding="utf-8")
    art_match = re.search(r"const ART = \{(.*?)\n  \};", src, re.DOTALL)
    scene_match = re.search(r"const SCENES = \{(.*?)\n  \};", src, re.DOTALL)
    assert art_match is not None, "Could not locate ART map in illustrations.js"
    assert scene_match is not None, "Could not locate SCENES map in illustrations.js"
    art_keys = set(re.findall(r"^\s{4}([a-z0-9_]+):\s*function", art_match.group(1), re.MULTILINE))
    scene_keys = set(re.findall(r"^\s{4}([a-z0-9_]+):\s*function", scene_match.group(1), re.MULTILINE))
    return art_keys, scene_keys


def _collect_art_refs(lvl: dict[str, Any]) -> list[str]:
    refs: list[str] = []
    for k in ("art", "answer_art", "start_art", "target_art", "other_art", "base_art"):
        if lvl.get(k):
            refs.append(lvl[k])
    wc = lvl.get("word_card")
    if isinstance(wc, dict) and wc.get("art"):
        refs.append(wc["art"])
    for ch in lvl.get("choices") or []:
        if ch.get("art"):
            refs.append(ch["art"])
    for it in lvl.get("items") or []:
        if it.get("art"):
            refs.append(it["art"])
    return refs


def verify_reading_levels(
    ru_levels: list[dict[str, Any]],
    en_levels: list[dict[str, Any]],
    art_keys: set[str] | None = None,
    scene_keys: set[str] | None = None,
) -> list[str]:
    errors: list[str] = []
    if art_keys is None or scene_keys is None:
        if ILLUST_JS.is_file():
            art_keys, scene_keys = parse_illustrations_registry(ILLUST_JS)
        else:
            art_keys, scene_keys = set(), set()

    for label, lvls, analyzer in (
        ("reading_ru", ru_levels, analyze_reading_ru),
        ("reading_en", en_levels, analyze_reading_en),
    ):
        if len(lvls) != 50:
            errors.append(f"{label}: expected 50 levels, got {len(lvls)}")
        prev_diff = 0
        for lvl in lvls:
            lid = lvl["id"]
            if lvl["difficulty"] < prev_diff:
                errors.append(f"{lid}: difficulty decreased")
            prev_diff = lvl["difficulty"]
            if not lvl.get("word_card") or not lvl.get("parent_why") or not lvl.get("parent_questions") or not lvl.get("parent_tip"):
                errors.append(f"{lid}: missing word_card or parent guide")

            # Verify artwork & scene keys
            for ak in _collect_art_refs(lvl):
                if art_keys and ak not in art_keys:
                    errors.append(f"{lid}: missing illustration key {ak!r}")
            if lvl.get("scene"):
                sc = lvl["scene"]
                if scene_keys and sc not in scene_keys:
                    errors.append(f"{lid}: missing scene key {sc!r}")
                valid_zones = set(SCENE_ZONES.get(sc, {}).keys())
                for item_id, z in (lvl.get("required") or {}).items():
                    if z not in valid_zones:
                        errors.append(f"{lid}: invalid zone {z!r} for scene {sc!r}")

            # Verify unsolved initial state and valid solved state
            kind = lvl["kind"]
            if kind == "ru_letter_hunt":
                init_d = {"chosen": None}
                sol_d = {"chosen": lvl["answer"]}
            elif kind == "ru_syllable_build":
                init_d = {"slots": [None] * len(lvl["target_syllables"])}
                sol_d = {"slots": list(lvl["target_syllables"])}
            elif kind in ("ru_word_match", "en_sound_blend"):
                init_d = {"chosen_art": None}
                sol_d = {"chosen_art": lvl["answer_art"]}
            elif kind == "ru_word_chain":
                init_d = {"letters": list(lvl["start_word"])}
                sol_d = {"letters": list(lvl["target_word"])}
            elif kind in ("ru_clumsy_fix", "en_clumsy_fix"):
                init_d = {"chosen_word": None}
                sol_d = {"chosen_word": lvl["answer"]}
            elif kind == "ru_stress_hunt":
                ru_vowels = set("АЕЁИОУЫЭЮЯ")
                word = lvl.get("word", "")
                for vi in lvl.get("vowel_indices") or []:
                    if not (0 <= vi < len(word)) or word[vi] not in ru_vowels:
                        errors.append(f"{lid}: vowel_index {vi} does not point to a Russian vowel in {word!r}")
                if lvl.get("target_vowel_index") not in (lvl.get("vowel_indices") or []):
                    errors.append(f"{lid}: target_vowel_index not in vowel_indices")
                init_d = {"stress_index": None}
                sol_d = {"stress_index": lvl["target_vowel_index"]}
            elif kind == "en_magic_e":
                init_d = {"has_e": lvl["action"] != "add_e"}
                sol_d = {"has_e": lvl["action"] == "add_e"}
            elif kind in ("en_pattern_build", "en_heart_words"):
                init_d = {"chosen": None}
                sol_d = {"chosen": lvl["answer"]}
            elif kind in ("ru_read_do", "en_read_do"):
                init_d = {"placed": {}}
                sol_d = {"placed": dict(lvl["required"])}
            else:
                errors.append(f"{lid}: unknown reading kind {kind!r}")
                continue

            if analyzer(lvl, init_d)["solved"]:
                errors.append(f"{lid}: starts already solved!")
            if not analyzer(lvl, sol_d)["solved"]:
                errors.append(f"{lid}: solution failed verification!")

    return errors


if __name__ == "__main__":
    ru = build_reading_ru()
    en = build_reading_en()
    errs = verify_reading_levels(ru, en)
    if errs:
        raise SystemExit("\n".join(errs))
    print(f"Verified 50 RU + 50 EN = {len(ru) + len(en)} reading levels cleanly!")

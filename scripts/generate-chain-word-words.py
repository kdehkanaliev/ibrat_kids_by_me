#!/usr/bin/env python3
"""Generate the local Chain Word dictionary from common English words.

Generation dependencies:
  python3 -m pip install wordfreq better-profanity
"""

import json
import re
from pathlib import Path

from better_profanity import profanity
from wordfreq import top_n_list, zipf_frequency


ROOT = Path(__file__).resolve().parents[1]
WORD_EXISTS_DICTIONARY = (
    ROOT / "node_modules" / "word-exists" / "dictionary.json"
)
OUTPUT = ROOT / "src" / "data" / "chain-word-words.json"
SAFETY_BLOCKLIST = ROOT / "src" / "data" / "chain-word-safety-blocklist.json"
LETTERS = "abcdefghijklmnopqrstuvwxyz"
MAX_WORDS_PER_LETTER = 120
MIN_ZIPF_FREQUENCY = 4.0
ALLOWED_SHORT_WORDS = {
    "am",
    "an",
    "as",
    "at",
    "be",
    "by",
    "do",
    "go",
    "he",
    "if",
    "in",
    "is",
    "it",
    "me",
    "my",
    "no",
    "of",
    "oh",
    "on",
    "or",
    "ox",
    "so",
    "to",
    "up",
    "us",
    "we",
}

# Proper names, abbreviations, brands, adult topics, violence, and other words
# that are not useful in a children's vocabulary game.
def load_safety_blocklist():
    with SAFETY_BLOCKLIST.open(encoding="utf-8") as file:
        return set(json.load(file))


BLOCKED_WORDS = load_safety_blocklist() | set(
    """
    abortion abuse abusive accused acid adult adults alcohol alcoholic america
    american americans ass attack attacked attacker attacks barack beer bet betting
    bible blood bloody bomb bombs breast breasts cannabis casino catholic
    cigarette cigarettes cocaine condom conservative conservatives crime crimes
    criminal criminals crisis dead death deaths democrat democratic democrats
    desperate dick divorce drug drugs drunk dying election elections execution
    facebook fighter fighters gambling gay god goddess google gov gun guns
    hatred hell heroin hindu hitler hostile hunting invasion islam islamic isis
    jail jesus jew
    jewish jews jihad jury kill killed killer killers killing killings kills
    lesbian legislature legislatures marijuana meth military murder murdered
    murderer murders muslim muslims nazi nazis nude obama penis police political
    politics porn porno president presidential prison prisoners prostitute
    prostitution
    queenland rape rapist republican republicans rifle rifles sexual sexy shoot
    shooting shootings shot shots slut smoking suicide suicidal terrorist
    terrorists terrorism tobacco trump twitter vagina violence violent vodka
    war weapon weapons weed whiskey wine worship yahoo youtube
    """.split()
)

BLOCKED_NAMES = set(
    """
    aaron adam alan alex alice amy andrew anna anne anthony arthur ashley
    barbara barry benjamin bill bob brian bruce carl carlos carol charles chris
    christian christopher dan daniel david deborah dennis donald dorothy
    douglas edward elizabeth emily emma eric frank george harry helen henry
    jack james jane jason jeff jennifer jeremy jerry jesse jessica jim jimmy
    jo joe joel john johnny johnson jones jordan jose joseph joshua julia julie
    justin karen kate kelly kent kevin kim kyle laura linda lisa maria mark
    martin mary matthew melissa michelle mike murray nancy nicholas nicole
    pamela patricia paul peter philip rachel raymond rebecca richard robert
    roger ronald ryan samantha samuel sandra sarah scott sharon stephen steven
    susan thomas timothy victoria walter warren william
    """.split()
)

BLOCKED_PLACES = set(
    """
    africa australia brazil canada china england europe france germany india
    ireland italy japan java london mexico paris roman rome russia spain turkey
    york
    """.split()
)

BLOCKED_ABBREVIATIONS = set(
    """
    aka app apps asap btw cia cnn cpu di dvd faq fifa gov html http https ios
    isbn jpeg jpg mi nasa nba ne nfl nhl pdf phd sms sql tv um usb usa vs xml
    xp
    """.split()
)

MANUAL_WORDS = {
    "j": [
        "jacket",
        "jam",
        "jar",
        "jaw",
        "jazz",
        "jeans",
        "jeep",
        "jelly",
        "jellyfish",
        "jewel",
        "job",
        "jog",
        "join",
        "joke",
        "journal",
        "journey",
        "joy",
        "judge",
        "juice",
        "jump",
        "jumper",
        "jungle",
        "junior",
        "just",
    ],
    "k": [
        "kangaroo",
        "karate",
        "keep",
        "kettle",
        "key",
        "keyboard",
        "kick",
        "kid",
        "kind",
        "kindness",
        "king",
        "kiss",
        "kitchen",
        "kite",
        "kitten",
        "knee",
        "knife",
        "knight",
        "knit",
        "knock",
        "knot",
        "know",
        "knowledge",
    ],
    "q": [
        "queen",
        "quick",
        "quiet",
        "question",
        "quiz",
        "quilt",
        "quarter",
        "quality",
        "quantity",
        "queue",
        "quest",
        "quote",
        "quack",
        "quail",
        "quartz",
        "quench",
        "quicker",
        "quickly",
        "quietly",
        "quite",
    ],
    "u": [
        "umbrella",
        "uncle",
        "under",
        "unicorn",
        "uniform",
        "unique",
        "unit",
        "universe",
        "university",
        "up",
        "update",
        "upper",
        "upset",
        "use",
        "useful",
        "usual",
    ],
    "v": [
        "vacation",
        "valley",
        "value",
        "van",
        "vanilla",
        "vegetable",
        "vehicle",
        "very",
        "video",
        "view",
        "village",
        "violin",
        "visit",
        "visitor",
        "vitamin",
        "voice",
        "volcano",
        "volume",
    ],
    "x": [
        "xray",
        "xylophone",
        "xylem",
        "xenon",
        "xylitol",
    ],
    "y": [
        "yard",
        "yarn",
        "yawn",
        "year",
        "yellow",
        "yes",
        "yesterday",
        "yogurt",
        "young",
        "youth",
        "yummy",
        "yoga",
        "yacht",
        "yeast",
        "yell",
        "yield",
    ],
    "z": [
        "zebra",
        "zero",
        "zest",
        "zigzag",
        "zinc",
        "zip",
        "zipper",
        "zone",
        "zoo",
        "zoom",
    ],
}


def load_word_exists_dictionary():
    with WORD_EXISTS_DICTIONARY.open(encoding="utf-8") as file:
        return json.load(file)


def word_exists(dictionary, word):
    return word in dictionary.get(word[:2], [])


def is_allowed_word(dictionary, word):
    return (
        re.fullmatch(r"[a-z]+", word) is not None
        and (
            3 <= len(word) <= 10
            or word in ALLOWED_SHORT_WORDS
        )
        and word not in BLOCKED_WORDS
        and word not in BLOCKED_NAMES
        and word not in BLOCKED_PLACES
        and word not in BLOCKED_ABBREVIATIONS
        and not profanity.contains_profanity(word)
        and word_exists(dictionary, word)
    )


def build_dictionary():
    dictionary = load_word_exists_dictionary()
    words_by_letter = {letter: [] for letter in LETTERS}
    seen = set()

    def add(word):
        if word in seen or not is_allowed_word(dictionary, word):
            return

        bucket = words_by_letter[word[0]]
        if len(bucket) >= MAX_WORDS_PER_LETTER:
            return

        bucket.append(word)
        seen.add(word)

    for words in MANUAL_WORDS.values():
        for word in words:
            add(word)

    for word in top_n_list("en", 100_000):
        if (
            re.fullmatch(r"[a-z]+", word)
            and zipf_frequency(word, "en") >= MIN_ZIPF_FREQUENCY
        ):
            add(word)

    return words_by_letter


def main():
    words_by_letter = build_dictionary()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        json.dumps(words_by_letter, indent=2, ensure_ascii=True) + "\n",
        encoding="utf-8",
    )

    total = sum(len(words) for words in words_by_letter.values())
    counts = " ".join(
        f"{letter}:{len(words_by_letter[letter])}" for letter in LETTERS
    )
    print(f"Generated {total} words")
    print(counts)


if __name__ == "__main__":
    main()

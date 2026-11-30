"""Build app/data/bank.json from Tatoeba exports.

Usage: python3 build_bank.py <download_dir>
Needs in download_dir: spa_sentences.tsv, eng_sentences.tsv, spa-eng_links.tsv, sentences_with_audio.csv
"""
import collections, csv, json, os, random, sys
from latam import has_vosotros, note
from scenarios import tag, SCENARIOS
from grade import level, words

SPEAKERS = {"marcelostockle": "chile", "arh": "spain"}
CELL_CAP = 18
MAX_WORDS = 14
OUT = os.path.join(os.path.dirname(__file__), "..", "app", "data", "bank.json")

def read_tsv(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            yield line.rstrip("\n").split("\t")

def main(dl):
    spa = {r[0]: r[2] for r in read_tsv(os.path.join(dl, "spa_sentences.tsv"))}
    eng = {r[0]: r[2] for r in read_tsv(os.path.join(dl, "eng_sentences.tsv"))}
    links = collections.defaultdict(list)
    for a, b in read_tsv(os.path.join(dl, "spa-eng_links.tsv")):
        if b in eng:
            links[a].append(b)
    audio = {}  # sentence_id -> (speaker_key, audio_id, license)
    with open(os.path.join(dl, "sentences_with_audio.csv"), encoding="utf-8") as f:
        for r in csv.reader(f, delimiter="\t"):
            sid, aid, user, lic = r[0], r[1], r[2], r[3]
            if sid in spa and user in SPEAKERS:
                if sid not in audio or SPEAKERS[user] == "chile":
                    audio[sid] = (SPEAKERS[user], aid, lic)
    freq = collections.Counter(w for t in spa.values() for w in words(t))
    ranks = {w: i + 1 for i, (w, _) in enumerate(freq.most_common())}

    cells = collections.defaultdict(list)
    seen_es = set()
    for sid, (spk, aid, lic) in audio.items():
        es = spa[sid]
        if not links[sid] or len(words(es)) > MAX_WORDS or has_vosotros(es):
            continue
        key = es.lower().strip(" .!?¡¿")
        if key in seen_es:
            continue
        en = min((eng[e] for e in links[sid]), key=len)
        sc = tag(es, en)
        if not sc:
            continue
        seen_es.add(key)
        cells[(sc, level(es, ranks))].append({
            "id": int(sid), "es": es, "en": en, "scenario": sc, "level": level(es, ranks),
            "speaker": spk, "audio_id": int(aid), "license": lic,
            "audio": f"clips/{sid}.mp3", "latam": note(es)})
    rnd = random.Random(42)
    bank = []
    for sc in SCENARIOS:
        for lv in range(1, 7):
            items = cells[(sc, lv)]
            rnd.shuffle(items)
            items.sort(key=lambda x: (x["speaker"] != "chile", x["latam"] is not None))
            bank.extend(items[:CELL_CAP])
    bank.sort(key=lambda x: (x["scenario"], x["level"], x["id"]))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(bank, f, ensure_ascii=False, indent=0)
    print("total", len(bank), "chile", sum(x["speaker"] == "chile" for x in bank))
    for sc in SCENARIOS:
        print(f"{sc:11}", [len(cells[(sc, lv)][:CELL_CAP]) for lv in range(1, 7)], "available", [len(cells[(sc, lv)]) for lv in range(1, 7)])

if __name__ == "__main__":
    main(sys.argv[1])

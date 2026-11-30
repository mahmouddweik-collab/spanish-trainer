"""Concatenate clips into one pack per scenario (artifacts cap a version at 512 files).
Adds pack/offset/length to each bank entry; the page slices the clip out of the pack."""
import collections, json, os

ROOT = os.path.join(os.path.dirname(__file__), "..", "app")
BANK = os.path.join(ROOT, "data", "bank.json")

def main():
    bank = json.load(open(BANK, encoding="utf-8"))
    os.makedirs(os.path.join(ROOT, "audio"), exist_ok=True)
    by = collections.defaultdict(list)
    for x in bank:
        by[x["scenario"]].append(x)
    for sc, items in by.items():
        rel = f"audio/{sc}.mp3"
        with open(os.path.join(ROOT, rel), "wb") as out:
            off = 0
            for x in items:
                data = open(os.path.join(ROOT, x["audio"]), "rb").read()
                out.write(data)
                x.update(pack=rel, offset=off, length=len(data))
                off += len(data)
        print(rel, off)
    json.dump(bank, open(BANK, "w", encoding="utf-8"), ensure_ascii=False, indent=0)

if __name__ == "__main__":
    main()

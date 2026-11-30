"""Download bank clips from Tatoeba into app/clips; drop entries that fail."""
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(__file__), "..", "app")
BANK = os.path.join(ROOT, "data", "bank.json")

def fetch(item):
    path = os.path.join(ROOT, item["audio"])
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return True
    url = f"https://tatoeba.org/audio/download/{item['audio_id']}"
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                data = r.read()
            if len(data) > 1000 and (data[:3] == b"ID3" or data[0] == 0xFF):
                open(path, "wb").write(data)
                return True
        except Exception:
            time.sleep(1 + attempt * 2)
    return False

def main():
    bank = json.load(open(BANK, encoding="utf-8"))
    os.makedirs(os.path.join(ROOT, "clips"), exist_ok=True)
    with ThreadPoolExecutor(6) as ex:
        ok = list(ex.map(fetch, bank))
    kept = [b for b, o in zip(bank, ok) if o]
    print("downloaded", sum(ok), "failed", len(bank) - sum(ok))
    json.dump(kept, open(BANK, "w", encoding="utf-8"), ensure_ascii=False, indent=0)

if __name__ == "__main__":
    main()

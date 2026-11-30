"""Difficulty grading 1-6 from length, word rarity and verb mood/tense."""
import re

_WORD = re.compile(r"[a-záéíóúüñ]+", re.I)
_HARD_FORMS = re.compile(r"\b(\w+r[ií]a(s|mos|n)?|hubier\w*|hubies\w*|\w+ase(s|n)?|\w+iese(s|n)?|\w+iera(s|mos|n)?|fuera(s|n)?|pudiera\w*|quisiera\w*|tuviera\w*|haya(s|mos|n)?|habr[éáí]\w*)\b", re.I)
_COMPOUND = re.compile(r"\b(he|has|ha|hemos|han|había|habías|habíamos|habían)\s+\w+(ado|ido|to|cho)\b", re.I)
_COMMON_RIA = {"tenía", "había", "quería", "podía", "vivía", "sabía", "hacía", "comía", "decía", "día", "tía", "mía", "todavía", "policía", "alegría", "frutería", "panadería", "librería", "cafetería", "lavandería", "joyería", "zapatería", "farmacia", "batería", "galería"}

_NOT_SUBJ = {"fuera", "afuera", "primera", "carrera", "cartera", "escalera", "frontera", "bandera", "manera", "espera", "tijera", "cocinera", "enfermera", "pera", "sopera", "madera", "cerveza", "fiera", "quiera", "quieras", "quieran", "base", "clase", "frase", "fase", "casa", "pase", "paciera"}

def words(es):
    return [w.lower() for w in _WORD.findall(es)]

def level(es: str, freq_rank: dict) -> int:
    ws = words(es)
    n = len(ws)
    base = 1 if n <= 4 else 2 if n <= 7 else 3 if n <= 10 else 4
    if any(freq_rank.get(w, 10**6) > 5000 for w in ws):
        base += 1
    hard = [m.group(0).lower() for m in _HARD_FORMS.finditer(es)]
    hard = [h for h in hard if h not in _COMMON_RIA and h not in _NOT_SUBJ]
    if hard:
        base += 1
    if _COMPOUND.search(es):
        base += 1 if not hard else 0
    return max(1, min(6, base))

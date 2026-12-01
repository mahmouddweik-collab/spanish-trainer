import json, os, sys, pytest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from latam import has_vosotros, note
from scenarios import tag, SCENARIOS
from grade import level

BANK = os.path.join(os.path.dirname(__file__), "..", "..", "app", "data", "bank.json")
ranks = {"hola": 1, "si": 2, "sabido": 900, "habría": 7000, "reservado": 6000, "otra": 50, "habitación": 800, "hubiera": 3000}

def test_vosotros_detected():
    assert has_vosotros("¿Vosotros tenéis hambre?")
    assert has_vosotros("¿Queréis venir?")
    assert has_vosotros("Os lo dije.")
    assert not has_vosotros("¿Ustedes tienen hambre?")
    assert not has_vosotros("¿Dónde está el baño?")

def test_latam_note():
    assert note("Alquilé un coche.") == "coche → carro / auto"
    assert note("Tengo un carro.") is None

def test_tag():
    assert tag("¿Dónde está la estación de tren?", "Where is the train station?") == "transport"
    assert tag("La cuenta, por favor.", "The check, please.") == "restaurant"
    assert tag("Tom obedeció.", "Tom obeyed.") is None

def test_level_ordering():
    assert level("Hola.", ranks) == 1
    assert level("Hola.", ranks) < level("Si hubiera sabido, habría reservado otra habitación.", ranks)

def test_bank_constraints():
    if not os.path.exists(BANK):
        pytest.fail("bank.json not built")
    b = json.load(open(BANK))
    assert 600 <= len(b) <= 900
    assert {x["speaker"] for x in b} <= {"chile", "spain"}
    assert not any(has_vosotros(x["es"]) for x in b)
    assert all(1 <= x["level"] <= 6 for x in b)
    assert {x["scenario"] for x in b} == set(SCENARIOS)
    assert len({x["id"] for x in b}) == len(b)

def test_vosotros_more_forms():
    for s in ["Cerrad la puerta.", "Venid mañana.", "Dejasteis la ventana abierta.", "Comisteis mucho.",
              "Hablabais muy alto.", "¿Teníais hambre?", "¿Hablaríais con él?", "Sois muy amables.",
              "¿Vais a la playa?", "¿Dais un paseo?", "Estad tranquilos."]:
        assert has_vosotros(s), s

def test_vosotros_no_false_positives():
    for s in ["Son las dieciséis.", "Tengo veintiséis años.", "Compré unos esquís.", "Vivo en la ciudad.",
              "Es verdad.", "¿Usted tiene sed?", "David llegó.", "Fui a Asís.", "Tengo salud.", "Una red wifi."]:
        assert not has_vosotros(s), s

def test_every_clip_is_audio():
    b = json.load(open(BANK))
    root = os.path.join(os.path.dirname(BANK), "..")
    for x in b:
        p = os.path.join(root, x["audio"])
        assert os.path.exists(p), p
        head = open(p, "rb").read(4)
        assert head[:3] == b"ID3" or head[0] == 0xFF, p

def test_audio_packs():
    b = json.load(open(BANK))
    root = os.path.join(os.path.dirname(BANK), "..")
    packs = {}
    for x in b:
        assert x["pack"].startswith("audio/") and x["pack"].endswith(".mp3")
        if x["pack"] not in packs:
            packs[x["pack"]] = open(os.path.join(root, x["pack"]), "rb").read()
        chunk = packs[x["pack"]][x["offset"]:x["offset"] + x["length"]]
        assert len(chunk) == x["length"] > 1000
        assert chunk[:3] == b"ID3" or chunk[0] == 0xFF
        assert chunk == open(os.path.join(root, x["audio"]), "rb").read()
    assert len(packs) <= 12
    assert all(len(v) < 15 * 1024 * 1024 for v in packs.values())

def test_vale_only_as_interjection():
    assert note("Vale la pena intentarlo.") is None
    assert note("¿Cuánto vale esto?") is None
    assert note("Este reloj vale mucho.") is None
    assert note("Vale, nos vemos mañana.") is not None
    assert note("¡Vale!") is not None

def test_bank_notes_current():
    b = json.load(open(BANK))
    assert all(x["latam"] == note(x["es"]) for x in b)

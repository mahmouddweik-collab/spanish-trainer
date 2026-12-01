"""Latin American filter: detect vosotros forms and flag Spain-only words."""
import re

_VOS_WORDS = re.compile(r"\b(vosotr[oa]s|vuestr[oa]s?|os|sois|vais|dais|veis|id|estad)\b", re.I)
_VOS_TENSES = re.compile(r"\b\w+(asteis|isteis|abais|[ií]ais)\b", re.I)
_IMPERATIVE = re.compile(r"(?:^|[¡¿.!?;:]\s*)([A-ZÁÉÍÓÚÑ][a-záéíóúñ]*[aei]d)\b")
_NOT_IMPERATIVE = {"usted", "sed", "red", "pared", "madrid", "david", "huésped", "césped", "bid", "ted", "ed", "sid"}
_VOS_VERB = re.compile(r"\b\w+(áis|éis|ís)\b", re.I)
_NOT_VERBS = {"país", "anís", "parís", "maíz", "jerséis", "lis", "tenís", "frenesís", "dieciséis", "veintiséis",
              "esquís", "jabalís", "maniquís", "rubís", "bisturís", "asís", "colibrís", "maravedís", "pirulís"}

def has_vosotros(es: str) -> bool:
    if _VOS_WORDS.search(es) or _VOS_TENSES.search(es):
        return True
    for m in _IMPERATIVE.finditer(es):
        w = m.group(1).lower()
        if w not in _NOT_IMPERATIVE and not w.endswith(("dad", "tad", "tud")):
            return True
    for m in _VOS_VERB.finditer(es):
        if m.group(0).lower() not in _NOT_VERBS:
            return True
    return False

# Spain-only word (regex on a word stem) -> note shown to learner
GLOSSARY = [
    (r"coches?", "coche → carro / auto"),
    (r"móvil(es)?", "móvil → celular"),
    (r"ordenador(es)?", "ordenador → computadora"),
    (r"billetes? (de|para) (tren|avión|autobús|metro|ida)", "billete → boleto / pasaje"),
    (r"zumos?", "zumo → jugo"),
    (r"(coger|cojo|coges|coge|cogemos|cogen|cogí|cogió|cogimos|cogieron|coja|cogido)", "coger → tomar / agarrar (in much of Latin America «coger» is vulgar)"),
    (r"gafas", "gafas → lentes / anteojos"),
    (r"patatas?", "patata → papa"),
    (r"pisos?", "piso (apartment) → departamento / apartamento"),
    (r"autobús|autobuses", "autobús → camión (MX) / colectivo (AR) / bus"),
    (r"conducir|conduce|conduzco|conduces|conducía", "conducir → manejar"),
    (r"aparcar|aparcamiento|aparqué", "aparcar → estacionar"),
    (r"melocot[oó]n(es)?", "melocotón → durazno"),
    (r"chaquetas?", "chaqueta → chamarra (MX) / campera (AR) / chaqueta"),
    (r"zapatillas?", "zapatillas → tenis / zapatillas"),
    (r"ascensor(es)?", "ascensor → elevador (MX) / ascensor"),
    (r"guay", "guay → chévere / padre / bacán"),
]
_GLOSS = [(re.compile(r"\b(" + p + r")\b", re.I), n) for p, n in GLOSSARY]

# «vale» is Spain-only only as the interjection "OK" (not «vale la pena», not "costs").
_VALE = re.compile(r"(?:^|[.!?¡¿]\s*)vale\s*(?:[,.!]|$)", re.I)
VALE_NOTE = "vale → está bien / de acuerdo / dale"

def note(es: str):
    notes = [n for rx, n in _GLOSS if rx.search(es)]
    if _VALE.search(es):
        notes.append(VALE_NOTE)
    return "; ".join(notes) if notes else None

"""Tag a sentence pair with one travel scenario (first match wins, most specific first)."""
import re

SCENARIOS = ["health", "hotel", "restaurant", "transport", "directions", "shopping", "plans", "smalltalk"]

KEYWORDS = {
    "health": [r"doctor|médic|hospital|farmacia|enferm|dolor|duele|fiebre|medicina|pastilla|ambulancia|ayuda|policía|emergencia|herid|alergi|resfri|gripe|robad|perdí",
               r"doctor|hospital|pharmacy|sick|ill|pain|hurt|fever|medicine|ambulance|help!|police|emergency|allerg|cold|flu|stolen"],
    "hotel": [r"hotel|habitaci|reserv|llave|cama|ducha|toalla|recepci|alojamiento|hostal|equipaje|maleta",
              r"hotel|room|reserv|key|bed|shower|towel|reception|luggage|suitcase|check in|check out"],
    "restaurant": [r"restaurante|cuenta|men[uú]|mesa|camarer|mesero|comer|comida|cena|almuerzo|desayun|beber|bebida|café|cerveza|vino|agua|hambre|sed|delicios|propina|postre|pedir|carne|pescado|pollo|sopa|ensalada",
                   r"restaurant|bill|check|menu|table|waiter|eat|food|dinner|lunch|breakfast|drink|coffee|beer|wine|water|hungry|thirsty|delicious|tip|dessert|order|meat|fish|chicken|soup|salad"],
    "transport": [r"tren|autobús|bus|metro|avión|aeropuerto|vuelo|taxi|estación|boleto|billete|pasaje|parada|llegar|salir|sale|llega|viaj|pasaporte|auto|carro|coche|maneja",
                  r"train|bus|subway|plane|airport|flight|taxi|station|ticket|stop|arrive|leave|travel|trip|passport|car|drive"],
    "directions": [r"dónde|calle|izquierda|derecha|derecho|recto|cerca|lejos|esquina|mapa|perdid|cuadra|plaza|museo|playa|centro|camino",
                   r"where|street|left|right|straight|near|far|corner|map|lost|block|square|museum|beach|downtown|way to"],
    "shopping": [r"cuánto (cuesta|es|vale|cobra|son)|cuesta|precio|caro|barat|pagar|dinero|tarjeta|efectivo|tienda|comprar|compr|vend|mercado|talla|tamaño|descuento",
                 r"how much|cost|price|expensive|cheap|pay|money|card|cash|shop|store|buy|bought|sell|market|size|discount"],
    "plans": [r"mañana|esta noche|fin de semana|quieres|vamos|podemos|cine|fiesta|película|concierto|invit|libre|hora|tiempo libre|bailar|salir con|nos vemos",
              r"tomorrow|tonight|weekend|want to|let's|can we|movie|party|film|concert|invit|free time|what time|dance|go out|see you"],
    "smalltalk": [r"hola|buenos días|buenas|cómo estás|cómo está|me llamo|llamas|gusto|de dónde|soy de|vivo|trabaj|famili|herman|hij|tiempo hace|calor|frío|llueve|gracias|perdón|disculp|hablas|español|inglés|años tienes|gusta",
                  r"hello|hi\b|good morning|how are you|my name|nice to meet|where are you from|i'm from|i live|work|family|brother|sister|weather|hot|cold|rain|thank|sorry|excuse me|speak|spanish|english|how old|like"],
}
_RX = {k: (re.compile(r"\b(" + es + r")", re.I), re.compile(r"\b(" + en + r")", re.I)) for k, (es, en) in KEYWORDS.items()}
_EXCLUDE = re.compile(r"\b(Tom|Mary|Mar[ií]a|John)\b")

def tag(es: str, en: str):
    if _EXCLUDE.search(es) or _EXCLUDE.search(en):
        return None
    for s in SCENARIOS:
        res, ren = _RX[s]
        if res.search(es) and ren.search(en):
            return s
    return None

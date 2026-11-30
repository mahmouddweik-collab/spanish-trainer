// JS port of pipeline/latam.py has_vosotros.
const WORDS = /(^|[^\p{L}])(vosotr[oa]s|vuestr[oa]s?|os|sois|vais|dais|veis|id|estad)(?![\p{L}])/iu;
const TENSES = /\p{L}+(asteis|isteis|abais|[ií]ais)(?![\p{L}])/iu;
const VERB = /\p{L}+(áis|éis|ís)(?![\p{L}])/giu;
const IMPERATIVE = /(?:^|[¡¿.!?;:]\s*)(\p{Lu}\p{Ll}*[aei]d)(?![\p{L}])/gu;
const NOT_VERBS = new Set(['país', 'anís', 'parís', 'maíz', 'jerséis', 'lis', 'tenís', 'frenesís', 'dieciséis', 'veintiséis',
  'esquís', 'jabalís', 'maniquís', 'rubís', 'bisturís', 'asís', 'colibrís', 'maravedís', 'pirulís']);
const NOT_IMPERATIVE = new Set(['usted', 'sed', 'red', 'pared', 'madrid', 'david', 'huésped', 'césped', 'bid', 'ted', 'ed', 'sid']);
export function hasVosotros(es) {
  if (WORDS.test(es) || TENSES.test(es)) return true;
  for (const m of es.matchAll(IMPERATIVE)) {
    const w = m[1].toLowerCase();
    if (!NOT_IMPERATIVE.has(w) && !/(dad|tad|tud)$/.test(w)) return true;
  }
  for (const m of es.matchAll(VERB)) if (!NOT_VERBS.has(m[0].toLowerCase())) return true;
  return false;
}

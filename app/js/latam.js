// JS port of pipeline/latam.py has_vosotros.
const WORDS = /(^|[^\p{L}])(vosotr[oa]s|vuestr[oa]s?|os)(?![\p{L}])/iu;
const VERB = /\p{L}+(áis|éis|ís)(?![\p{L}])/giu;
const NOT_VERBS = new Set(['país', 'anís', 'parís', 'maíz', 'jerséis', 'lis', 'tenís', 'frenesís']);
export function hasVosotros(es) {
  if (WORDS.test(es)) return true;
  for (const m of es.matchAll(VERB)) if (!NOT_VERBS.has(m[0].toLowerCase())) return true;
  return false;
}

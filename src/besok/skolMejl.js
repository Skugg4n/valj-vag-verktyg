import { klassNamn, langtDatum } from './vag.js'
import { visaKod, klassUrl, KLASS_SIDA } from './kod.js'

/** The mail to the school: every class's code and every teacher's link. */
export function skolMejl(visit) {
  const klasser = visit.klasser.filter(k => k.klass.trim())
  const en = klasser.length === 1
  const skola = visit.skola.trim()
  const kontakt = String(visit.kontakt || '').trim().split(/\s+/)[0]
  const amne = `${en ? 'Klassens berättelse' : 'Klassernas berättelser'} från författarbesöket${langtDatum(visit.datum) ? ` ${langtDatum(visit.datum)}` : ''}`
  const text = `Hej${kontakt ? ` ${kontakt}` : ''}!

Tack för att jag fick komma till ${skola || 'er'}! Här är ${en ? 'klassens berättelse' : 'klassernas berättelser'}.

Till eleverna: gå till ${KLASS_SIDA} och skriv klassens kod.

${klasser.map(k => `${klassNamn(k.klass)}: ${visaKod(k.kod)}`).join('\n')}

Till lärarna: ${en ? 'med länken här nedanför' : 'varje klass har en egen länk. Där'} kan ni skriva vidare på slutet och ladda ner berättelsen som PDF. Länken är bara för er vuxna. Det ni skriver syns direkt när klassen läser.

${klasser.map(k => `${klassNamn(k.klass)}${k.larare.trim() ? ` (${k.larare.trim()})` : ''}: ${klassUrl(k.larkod)}`).join('\n')}

Vill ni läsa fler böcker där man väljer väg själv har jag samlat tips här:
https://olabelin.se/valj-vag-bocker/#boktips

Och vill ni skriva egna välj väg-berättelser finns Berättarverkstaden, som är gratis:
https://verkstaden.olabelin.se/

Det finns också en lärarhandledning till Racet med koppling till läroplanen. Säg till så skickar jag den.

Bästa hälsningar
//Ola`
  return { amne, text }
}

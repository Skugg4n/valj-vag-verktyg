// Real PDF files made in the browser. Loaded only when somebody asks for one.
//
// The story follows the PDFs Ola made for Källskolan in April 2026, measure
// for measure: a title page, Times 12/18, "* * *" where the page was turned,
// and "Klassens slut" on a page of its own.
import { jsPDF } from 'jspdf'
import qrcode from 'qrcode-generator'
import oswaldUrl from '../assets/pdf/Oswald-Bold.ttf'
import { vagText, klassNamn } from './vag.js'
import { kodOrd, visaLarkod, klassUrl, KLASS_SIDA } from './kod.js'

const W = 595.28, H = 841.89
const X = 76.87            // left edge of the text
const BREDD = W - 2 * X
const TOPP = 88.87         // first line on a page
const BOTTEN = H - 88      // last line allowed
const RAD = 18, MELLAN = 11.34

// The fonts every PDF reader has know the Western signs only. Anything else
// (an emoji in the ending) is left out instead of becoming rubbish.
const KAN = /[^\n\x20-\x7e\xa0-\xff–—‘’‚“”„…•€]/gu
export const rena = s => String(s || '').normalize('NFC').replace(/−/g, '–').replace(KAN, '')

/** Runs of text with their font, so that **bold** names stay bold when lines break. */
function rader(doc, text, bredd) {
  const ut = []
  for (const line of rena(text).split('\n')) {
    let rad = [], w = 0, fet = false
    for (const del of line.split(/(\*\*)/)) {
      if (del === '**') { fet = !fet; continue }
      for (const ord of del.split(/(\s+)/)) {
        if (!ord) continue
        doc.setFont('times', fet ? 'bold' : 'normal')
        const tom = /^\s+$/.test(ord)
        const o = tom ? ' ' : ord
        const bit = doc.getTextWidth(o)
        if (!tom && w + bit > bredd && rad.length) { ut.push(rad); rad = []; w = 0 }
        if (tom && !rad.length) continue
        const sist = rad[rad.length - 1]
        if (sist && sist.fet === fet) sist.o += o
        else rad.push({ o, fet, x: w })
        w += bit
      }
    }
    ut.push(rad)
  }
  return ut
}

export function storyPdf(data) {
  const t = vagText(data)
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  doc.setProperties({ title: rena(t.titel), author: rena(t.av.replace(/^av /, '')) })
  const mitt = (s, y) => doc.text(rena(s), W / 2, y, { align: 'center', maxWidth: BREDD })

  doc.setTextColor('#1a1a1a').setFont('helvetica', 'bold').setFontSize(28); mitt(t.titel, H - 595.29)
  doc.setTextColor('#555555').setFont('helvetica', 'normal').setFontSize(14); mitt(t.av, H - 529.94)
  doc.setFont('times', 'italic').setFontSize(11); if (t.plats) mitt(t.plats, H - 418.56)

  let y
  const sida = () => { doc.addPage(); y = TOPP }
  const stycke = text => {
    doc.setFontSize(12).setTextColor('#1a1a1a')
    const rr = rader(doc, text, BREDD)
    // Never one lonely line at the bottom or at the top of a page.
    const plats = Math.floor((BOTTEN - y) / RAD) + 1
    let kvar = rr.length <= plats ? rr.length : Math.min(plats, rr.length - 2)
    if (rr.length > plats && kvar < 2) kvar = 0
    rr.forEach((rad, i) => {
      if (y > BOTTEN || (i === kvar && y > TOPP)) sida()
      for (const b of rad) { doc.setFont('times', b.fet ? 'bold' : 'normal'); doc.text(b.o, X + b.x, y) }
      y += RAD
    })
    y += MELLAN
  }
  sida()
  for (const s of t.stycken) {
    if (s !== '* * *') { stycke(s); continue }
    if (y > BOTTEN - 2 * RAD) { sida(); continue }
    if (y === TOPP) continue
    doc.setFont('times', 'normal').setFontSize(10).setTextColor('#555555')
    mitt('* * *', y + 3.7)
    y += 36.7
  }
  if (t.slut.length) {
    sida()
    doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor('#1a1a1a')
    mitt('Klassens slut', y + 2)
    y += 38
    t.slut.forEach(stycke)
  }
  return doc
}

function qr(doc, url, x, y, size) {
  const q = qrcode(0, 'M')
  q.addData(url)
  q.make()
  const n = q.getModuleCount()
  const c = size / n
  doc.setFillColor('#000000')
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) doc.rect(x + k * c, y + r * c, c + 0.05, c + 0.05, 'F')
}

async function oswald(doc) {
  const res = await fetch(oswaldUrl)
  if (!res.ok) throw new Error('typsnittet gick inte att hämta')
  const bytes = new Uint8Array(await res.arrayBuffer())
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  doc.addFileToVFS('Oswald-Bold.ttf', btoa(s))
  doc.addFont('Oswald-Bold.ttf', 'Oswald', 'bold')
}

/** One sheet per class: the class's half to put on the wall, and the
 *  teacher's half to cut off and keep. */
export async function lappPdf(visit, klasser) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  await oswald(doc)
  const K = 396 // where to cut
  klasser.forEach((k, i) => {
    if (i) doc.addPage()
    const os = (s, x, y, size, opt) => { doc.setFont('Oswald', 'bold').setFontSize(size); doc.text(s, x, y, opt) }
    const ti = (s, x, y, opt) => { doc.setFont('times', 'normal').setFontSize(14); doc.text(rena(s), x, y, { lineHeightFactor: 1.45, ...opt }) }
    const skola = [visit.skola, visit.stad].map(s => String(s || '').trim()).filter(Boolean).join(', ')
    const L = 56, R = W - 56

    doc.setTextColor('#000000')
    os(rena(klassNamn(k.klass)).toUpperCase(), L, 84, 30)
    doc.setTextColor('#777777'); ti(skola, R, 82, { align: 'right' })
    doc.setTextColor('#000000')
    const ord = kodOrd(k.kod)
    doc.setFont('Oswald', 'bold').setFontSize(100)
    const bredast = Math.max(...ord.map(o => doc.getTextWidth(o)))
    const size = Math.min(82, 100 * (R - L) / bredast)
    ord.forEach((o, n) => os(o, L, 118 + size * (0.96 + n * 1.24), size))
    ti(`Gå till ${KLASS_SIDA} och skriv de två orden,\nså kommer er berättelse.`, L, K - 48)
    qr(doc, klassUrl(k.kod), R - 54, K - 82, 54)

    doc.setDrawColor('#999999').setLineWidth(0.8).setLineDashPattern([5, 5], 0).line(0, K, W, K).setLineDashPattern([], 0)

    os('TILL LÄRAREN', L, K + 62, 20)
    ti(`Den här delen är bara för dig${k.larare?.trim() ? `, ${k.larare.trim()}` : ''}. Klipp av och spara.`, L, K + 88)
    doc.setFillColor('#ffcc00').rect(L, K + 116, 226, 58, 'F')
    os(visaLarkod(k.larkod), L + 16, K + 158, 36)
    ti(`Skriv lärarkoden på samma ställe, ${KLASS_SIDA}. Då kan du skriva vidare på slutet och ladda ner berättelsen som PDF. Det du skriver syns direkt när klassen läser.`, L, K + 212, { maxWidth: R - L })
  })
  return doc
}

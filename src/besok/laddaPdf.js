// The PDF maker is big, so it is fetched the first time it is needed.
import { pdfNamn } from './vag.js'

export async function laddaStoryPdf(data) {
  const { storyPdf } = await import('./pdf.js')
  storyPdf(data).save(pdfNamn(data.vars))
}

export async function laddaLappPdf(visit, klasser) {
  const { lappPdf } = await import('./pdf.js')
  const doc = await lappPdf(visit, klasser)
  doc.save(`${['Klassernas koder', String(visit.skola || '').trim()].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g, ' ')}.pdf`)
}

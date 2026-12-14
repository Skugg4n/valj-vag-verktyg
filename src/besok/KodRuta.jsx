import { useMemo } from 'react'
import qrcode from 'qrcode-generator'
import { visaKod, klassUrl, KLASS_SIDA } from './kod.js'

// The last thing on the projector: where the class finds its story again.
export default function KodRuta({ kod }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(klassUrl(kod))
    qr.make()
    return qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true })
  }, [kod])
  return (
    <aside className="bc-kodruta">
      <div className="bc-kodruta-text">
        <div className="bc-kodruta-rad">Er berättelse finns på</div>
        <div className="bc-kodruta-adress">{KLASS_SIDA}</div>
        <div className="bc-kodruta-rad">Kod</div>
        <div className="bc-kodruta-kod">{visaKod(kod)}</div>
      </div>
      <div className="bc-kodruta-qr" aria-label="QR-kod till klassens berättelse" dangerouslySetInnerHTML={{ __html: svg }} />
    </aside>
  )
}

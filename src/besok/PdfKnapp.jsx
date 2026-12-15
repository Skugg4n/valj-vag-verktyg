import { useState } from 'react'
import { laddaStoryPdf } from './laddaPdf.js'

/** Makes and downloads the PDF of a story. `data` as in vag.js. */
export default function PdfKnapp({ data, className, children = 'Ladda ner som PDF' }) {
  const [state, setState] = useState('') // '' | wait | fel
  const go = e => {
    e.stopPropagation()
    setState('wait')
    laddaStoryPdf(data).then(() => setState(''), () => setState('fel'))
  }
  return (
    <button type="button" className={className} onClick={go} disabled={state === 'wait'}>
      {state === 'wait' ? 'Gör PDF…' : state === 'fel' ? 'Det gick inte. Försök igen' : children}
    </button>
  )
}

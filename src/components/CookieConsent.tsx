import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { capturarAtribuicaoAnuncio } from '@/lib/ad-tracking'
import {
  EVENTO_ABRIR_PREFERENCIAS,
  aceitarCookies,
  lerEscolhaCookies,
  recusarCookies,
} from '@/lib/consentimento'

export function CookieConsent() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (lerEscolhaCookies() === null) setShow(true)
    const abrir = () => setShow(true)
    window.addEventListener(EVENTO_ABRIR_PREFERENCIAS, abrir)
    return () => window.removeEventListener(EVENTO_ABRIR_PREFERENCIAS, abrir)
  }, [])

  const escolher = (acao: () => void) => {
    acao()
    setShow(false)
  }

  const aceitar = () => {
    aceitarCookies()
    capturarAtribuicaoAnuncio()
  }

  if (!show) return null

  const botao =
    'px-5 py-2.5 bg-white hover:bg-slate-200 text-slate-900 rounded text-sm font-semibold transition-colors flex-1 sm:flex-none'

  return (
    <div
      role="region"
      aria-label="Aviso de cookies"
      className="fixed bottom-0 left-0 right-0 w-full bg-slate-900 text-white p-4 z-[1000] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl border-t border-slate-700 animate-in slide-in-from-bottom-5 fade-in duration-500"
    >
      <div className="flex flex-col">
        <p className="text-sm font-medium text-slate-100 m-0">Você escolhe os cookies</p>
        <p className="text-xs text-slate-300 m-0 mt-1 max-w-3xl leading-relaxed">
          Com o seu aceite, usamos cookies do Google, da Meta e do Microsoft Clarity para medir
          visitas e anúncios. Se recusar, o site funciona do mesmo jeito. Você pode mudar a escolha
          no rodapé.{' '}
          <Link to="/politica-de-privacidade#cookies" className="underline hover:text-white">
            Saiba mais
          </Link>
        </p>
      </div>
      <div className="flex gap-3 whitespace-nowrap w-full sm:w-auto">
        <button type="button" onClick={() => escolher(recusarCookies)} className={botao}>
          Recusar
        </button>
        <button type="button" onClick={() => escolher(aceitar)} className={botao}>
          Aceitar
        </button>
      </div>
    </div>
  )
}

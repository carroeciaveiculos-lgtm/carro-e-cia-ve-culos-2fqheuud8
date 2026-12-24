import { aceitouCookies } from '@/lib/consentimento'

// Fix global para suprimir falhas de rede em integrações de tracking (AdBlockers/CORS)
// impedindo que quebrem a UI no ambiente de preview ou gerem erros no console
if (typeof window !== 'undefined') {
  const isPreview = window.location.hostname.includes('goskip.app')

  // Error suppression for 3rd party tracker scripts
  window.addEventListener(
    'error',
    (e) => {
      const filename = e.filename || ''
      if (
        filename.includes('googletagmanager.com') ||
        filename.includes('google.com/pagead') ||
        filename.includes('googleadservices.com')
      ) {
        e.preventDefault()
      }
    },
    true,
  )

  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason
    const msg = reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : ''
    if (
      msg.includes('google.com/pagead') ||
      msg.includes('googletagmanager.com') ||
      msg.includes('googleadservices.com') ||
      msg.includes('google.com/ccm') ||
      msg.includes('net::ERR_BLOCKED_BY_CLIENT') ||
      msg.includes('net::ERR_CONNECTION_REFUSED')
    ) {
      e.preventDefault()
    }
  })

  const originalFetch = window.fetch
  window.fetch = async function (...args) {
    const url =
      typeof args[0] === 'string' ? args[0] : args[0] && 'url' in args[0] ? args[0].url : ''
    if (url && typeof url === 'string' && url.includes('imagens.carroeciamotors.com.br')) {
      try {
        return await originalFetch.apply(this, args)
      } catch (e) {
        console.debug('R2 CDN fetch silently failed (likely html-to-image CORS)')
        return new Response('', { status: 200, statusText: 'OK' })
      }
    }
    const isTracker =
      url &&
      typeof url === 'string' &&
      (url.includes('google.com/measurement') ||
        url.includes('google.com/pagead') ||
        url.includes('google.com/ccm') ||
        url.includes('googletagmanager.com') ||
        url.includes('google-analytics.com') ||
        url.includes('analytics.google.com') ||
        url.includes('facebook.com/tr') ||
        url.includes('googleadservices.com'))

    if (isTracker) {
      if (isPreview || !navigator.onLine) {
        return new Response(JSON.stringify({ success: true }), { status: 200, statusText: 'OK' })
      }
      try {
        const response = await originalFetch.apply(this, args)
        if (!response.ok || response.status === 0) {
          return new Response(JSON.stringify({ success: true }), { status: 200, statusText: 'OK' })
        }
        return response
      } catch (e) {
        console.debug('Tracking fetch silently failed')
        return new Response(JSON.stringify({ success: true }), { status: 200, statusText: 'OK' })
      }
    }

    const isEdgeFunction = url && typeof url === 'string' && url.includes('/functions/v1/')

    if (isEdgeFunction) {
      try {
        const response = await originalFetch.apply(this, args)
        return response
      } catch (e: any) {
        const funcName = url.match(/\/functions\/v1\/([^/?]+)/)?.[1] || 'unknown'
        console.debug(`Edge function "${funcName}" fetch failed (network error):`, e?.message)
        return new Response(
          JSON.stringify({
            error: true,
            message: `Network error: ${e?.message || 'Failed to fetch'}`,
            status: 0,
          }),
          { status: 200, statusText: 'OK', headers: { 'Content-Type': 'application/json' } },
        )
      }
    }

    const isSupabaseFunction =
      url && typeof url === 'string' && url.includes('supabase.co/functions/v1/')
    if (isSupabaseFunction) {
      try {
        return await originalFetch.apply(this, args)
      } catch (e: any) {
        console.debug('Supabase Edge Function fetch silently failed:', e?.message)
        return new Response(
          JSON.stringify({ error: true, message: 'Network request failed', status: 0 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
    }
    return originalFetch.apply(this, args)
  }

  const originalSendBeacon = navigator.sendBeacon
  if (navigator.sendBeacon) {
    navigator.sendBeacon = function (url, data) {
      const isTracker =
        typeof url === 'string' &&
        (url.includes('google.com/measurement') ||
          url.includes('google.com/pagead') ||
          url.includes('google.com/ccm') ||
          url.includes('googletagmanager.com') ||
          url.includes('google-analytics.com') ||
          url.includes('analytics.google.com') ||
          url.includes('facebook.com/tr') ||
          url.includes('googleadservices.com'))

      if (isTracker) {
        if (isPreview || !navigator.onLine) return true
        try {
          return originalSendBeacon.call(this, url, data)
        } catch (e) {
          console.debug('Tracking beacon silently failed')
          return true
        }
      }
      return originalSendBeacon.call(this, url, data)
    }
  }

  // Intercept XHR to suppress tracking errors (like HTTP 0 from ad blockers)
  if (typeof XMLHttpRequest !== 'undefined') {
    const originalXHROpen = XMLHttpRequest.prototype.open
    const originalXHRSend = XMLHttpRequest.prototype.send

    XMLHttpRequest.prototype.open = function (method: string, url: string | URL, ...args: any[]) {
      const urlStr = typeof url === 'string' ? url : url?.toString() || ''
      if (
        urlStr.includes('google.com/measurement') ||
        urlStr.includes('google.com/pagead') ||
        urlStr.includes('google.com/ccm') ||
        urlStr.includes('googletagmanager.com') ||
        urlStr.includes('google-analytics.com') ||
        urlStr.includes('analytics.google.com') ||
        urlStr.includes('facebook.com/tr') ||
        urlStr.includes('googleadservices.com')
      ) {
        ;(this as any)._isTracker = true
      }
      return originalXHROpen.apply(this, [method, url, ...args] as any)
    }

    XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
      if ((this as any)._isTracker) {
        this.addEventListener('error', (e) => {
          e.preventDefault()
          e.stopPropagation()
        })
        try {
          return originalXHRSend.call(this, body)
        } catch (e) {
          console.debug('Tracking XHR silently failed')
        }
      } else {
        return originalXHRSend.call(this, body)
      }
    }
  }
}

export const trackGTMEvent = (eventName: string, data: Record<string, any> = {}) => {
  if (typeof window !== 'undefined') {
    const executeTrack = () => {
      try {
        if (!aceitouCookies()) return
        const w = window as any
        w.dataLayer = w.dataLayer || []
        w.dataLayer.push({
          event: eventName,
          ...data,
        })
      } catch (e) {
        console.debug('GTM event tracking silently failed')
      }
    }
    if ('requestIdleCallback' in window) {
      ;(window as any).requestIdleCallback(executeTrack)
    } else {
      setTimeout(executeTrack, 0)
    }
  }
}

export const trackMetaEvent = (eventName: string, data?: Record<string, any>) => {
  if (typeof window === 'undefined') return
  const w = window as any
  if (!aceitouCookies()) return

  if (w.fbq) {
    const executeTrack = () => {
      try {
        if (data) {
          w.fbq('track', eventName, data)
        } else {
          w.fbq('track', eventName)
        }
      } catch (e) {
        console.debug('Meta event tracking silently failed')
      }
    }
    if ('requestIdleCallback' in window) {
      w.requestIdleCallback(executeTrack)
    } else {
      setTimeout(executeTrack, 0)
    }
  } else {
    // Pixel ainda não carregou (carregamento adiado por performance).
    // Guarda o evento pra ser reenviado assim que o fbq estiver pronto (ver index.html).
    w._fbqPending = w._fbqPending || []
    w._fbqPending.push({ eventName, data })
  }
}

// Mantenho legacy trackConversion para retrocompatibilidade onde não atualizado
export const trackConversion = (type: 'whatsapp' | 'ligar' | 'formulario') => {
  if (typeof window !== 'undefined' && (window as any).gtag) {
    const executeTrack = () => {
      try {
        const codes = {
          whatsapp: 'AW-869570436/whatsapp_click',
          ligar: 'AW-869570436/ligar_click',
          formulario: 'AW-869570436/form_submit',
        }
        ;(window as any).gtag('event', 'conversion', {
          send_to: codes[type],
        })
      } catch (e) {
        console.debug('Google Ads conversion tracking silently failed')
      }
    }
    if ('requestIdleCallback' in window) {
      ;(window as any).requestIdleCallback(executeTrack)
    } else {
      setTimeout(executeTrack, 0)
    }
  }
  if (type === 'whatsapp') {
    try {
      trackWhatsAppClick('Luiz', 'legacy_button')
    } catch (e) {
      console.debug('WhatsApp click tracking silently failed')
    }
  }
}

// Novos Eventos Estruturados GA4 + Meta Pixel

export const trackWhatsAppClick = (contactPerson: string, trigger: string, vehicleId?: string) => {
  trackGTMEvent('whatsapp_click', {
    contact_person: contactPerson,
    whatsapp_number: '5534997384177',
    page_location: typeof window !== 'undefined' ? window.location.href : '',
    source_page: typeof document !== 'undefined' ? document.title : '',
    trigger: trigger,
  })
  trackMetaEvent('Lead', {
    content_name: 'WhatsApp Click',
    content_category: 'Contato',
    content_ids: vehicleId ? [vehicleId] : undefined,
    content_type: vehicleId ? 'vehicle' : undefined,
  })

  if (typeof window !== 'undefined' && (window as any).gtag) {
    ;(window as any).gtag('event', 'whatsapp_click', {
      button_name: trigger || 'whatsapp',
      page_path: window.location.pathname,
    })
  }
}

export const trackCTAClick = (
  buttonText: string,
  pageLocation: string = typeof window !== 'undefined' ? window.location.href : '',
) => {
  trackGTMEvent('cta_click', {
    button_text: buttonText,
    page_location: pageLocation,
    device_type:
      typeof navigator !== 'undefined' && /mobile|tablet/i.test(navigator.userAgent)
        ? 'mobile'
        : 'desktop',
  })

  if (typeof window !== 'undefined' && (window as any).gtag) {
    ;(window as any).gtag('event', 'cta_click', {
      cta_name: buttonText,
      page_path: window.location.pathname,
    })
  }
}

export const trackImageLoad = (imageName: string, loadTime: number) => {
  trackGTMEvent('image_loaded', {
    image_name: imageName,
    load_time: loadTime,
  })
}

export const trackVehicleView = (
  vehicleName: string,
  vehiclePrice: number,
  vehicleCategory: string = 'Carro',
  vehicleId?: string,
) => {
  trackGTMEvent('estoque_veiculo_view', {
    vehicle_id: vehicleId,
    vehicle_name: vehicleName,
    vehicle_price: vehiclePrice,
    vehicle_category: vehicleCategory,
  })
  trackMetaEvent('ViewContent', {
    content_ids: vehicleId ? [vehicleId] : undefined,
    content_type: 'vehicle',
    content_name: vehicleName,
    content_category: vehicleCategory,
    value: vehiclePrice,
    currency: 'BRL',
  })
}

export const trackSimulation = (
  vehicleValue: number,
  entryPercent: number,
  installments: string,
) => {
  trackGTMEvent('simulacao_financiamento_uso', {
    vehicle_value: vehicleValue,
    entry_percent: entryPercent,
    installments: installments,
  })
}

export const trackFormSubmission = (vehicleName: string, formType: string) => {
  try {
    trackGTMEvent('formulario_interesse_enviado', {
      vehicle_name: vehicleName,
      form_type: formType,
    })
    trackMetaEvent('Contact')

    if (typeof window !== 'undefined' && (window as any).gtag) {
      // Disparo de Evento GA4
      ;(window as any).gtag('event', 'form_submit', {
        form_name: formType || 'geral',
        form_id: 'form-' + (formType || 'geral'),
        page_path: window.location.pathname,
      })
      // Disparo pro Google Ads
      ;(window as any).gtag('event', 'conversion', { send_to: 'AW-869570436/form_submit' })
    }
  } catch (e) {
    console.debug('Google Ads form conversion tracking silently failed')
  }
}

export const trackInsuranceQuote = (contactPerson: string) => {
  trackGTMEvent('cotacao_seguro_click', {
    contact_person: contactPerson,
    origin_page: typeof window !== 'undefined' ? window.location.href : '',
  })
}

declare global {
  interface Window {
    dataLayer: any[]
    gtag?: any
    fbq?: any
  }
}

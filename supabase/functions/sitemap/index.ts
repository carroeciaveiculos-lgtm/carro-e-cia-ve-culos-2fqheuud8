import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface UrlDoMapa {
  loc: string
  lastmod?: string | null
  changefreq: string
  priority: string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseKey)

    const baseUrl = 'https://www.carroeciamotors.com.br'

    const { data: veiculos, error } = await supabase
      .from('veiculos')
      .select('id, slug, updated_at, created_at')
      .eq('status', 'disponivel')
      .eq('exibir_no_site', true)
      .order('created_at', { ascending: false })

    if (error) throw error

    // Páginas fixas sem <lastmod>: antes saía sempre a hora da consulta, e o Google ignora a data
    // quando ela não bate com a mudança real da página (24/12/2026). Carros e artigos têm data real.
    const staticUrls: UrlDoMapa[] = [
      { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/estoque`, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/consignacao`, changefreq: 'weekly', priority: '0.9' },
      { loc: `${baseUrl}/vender-meu-carro`, changefreq: 'weekly', priority: '0.9' },
      { loc: `${baseUrl}/consignar-meu-carro`, changefreq: 'weekly', priority: '0.9' },
      { loc: `${baseUrl}/carros-seminovos-uberaba-mg`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseUrl}/financiamento-auto`, changefreq: 'monthly', priority: '0.8' },
      { loc: `${baseUrl}/servicos`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${baseUrl}/tabela-fipe`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${baseUrl}/seguro-auto`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${baseUrl}/consorcio-auto`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${baseUrl}/blog`, changefreq: 'daily', priority: '0.8' },
      { loc: `${baseUrl}/sobre`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${baseUrl}/contato`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${baseUrl}/trabalhe-conosco`, changefreq: 'monthly', priority: '0.4' },
    ]

    const vehicleUrls: UrlDoMapa[] = (veiculos || []).map((v) => ({
      loc: `${baseUrl}/estoque/${encodeURIComponent(v.slug || v.id)}`,
      lastmod: v.updated_at || v.created_at,
      changefreq: 'weekly',
      priority: '0.8',
    }))

    const { data: blogPosts } = await supabase
      .from('blog_posts')
      .select('slug, updated_at')
      .eq('published', true)

    const blogUrls: UrlDoMapa[] = (blogPosts || []).map((p) => ({
      loc: `${baseUrl}/blog/${p.slug}`,
      lastmod: p.updated_at,
      changefreq: 'weekly',
      priority: '0.6',
    }))

    const allUrls = [...staticUrls, ...vehicleUrls, ...blogUrls]

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>${
      u.lastmod ? `\n    <lastmod>${new Date(u.lastmod).toISOString()}</lastmod>` : ''
    }
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>`

    return new Response(xml, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  } catch (err: any) {
    console.error('Error generating sitemap:', err)
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>`,
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/xml' },
      },
    )
  }
})

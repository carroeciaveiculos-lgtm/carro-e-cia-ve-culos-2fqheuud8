import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { gerarUrlEnvioR2 } from '../_shared/r2-url-envio.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const ALLOWED_BUCKETS = ['media', 'veiculos-fotos', 'logos-e-imagens', 'site-assets']

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) throw new Error('No authorization header')

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } },
    )

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) throw new Error('Unauthorized')

    const { fileName, fileType, bucketName } = await req.json()
    if (!fileName || !fileType) {
      throw new Error('fileName and fileType are required')
    }

    const bucket = bucketName || 'media'
    if (!ALLOWED_BUCKETS.includes(bucket)) {
      throw new Error(`Invalid bucket: ${bucket}`)
    }

    // Miolo em _shared/r2-url-envio.ts (01/12/2026), o mesmo que a nina-estoque usa.
    const {
      uploadUrl: presignedUrl,
      publicUrl,
      key,
    } = await gerarUrlEnvioR2(fileName, fileType, bucket)

    return new Response(
      JSON.stringify({
        success: true,
        uploadUrl: presignedUrl,
        publicUrl,
        key,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})

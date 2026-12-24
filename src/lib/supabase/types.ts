export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.5'
  }
  public: {
    Tables: {
      access_log: {
        Row: {
          acao: string | null
          id: number
          modulo: string | null
          timestamp: string | null
          usuario_id: string | null
        }
        Insert: {
          acao?: string | null
          id?: number
          modulo?: string | null
          timestamp?: string | null
          usuario_id?: string | null
        }
        Update: {
          acao?: string | null
          id?: number
          modulo?: string | null
          timestamp?: string | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'access_log_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      ads_audit_logs: {
        Row: {
          acao: string
          campanha_id: string | null
          created_at: string
          detalhes: Json | null
          id: string
          plataforma: string
          status: string | null
          usuario_id: string | null
        }
        Insert: {
          acao: string
          campanha_id?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          plataforma: string
          status?: string | null
          usuario_id?: string | null
        }
        Update: {
          acao?: string
          campanha_id?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          plataforma?: string
          status?: string | null
          usuario_id?: string | null
        }
        Relationships: []
      }
      ads_solicitacoes_ajuste: {
        Row: {
          campanha_id: string
          campanha_nome: string | null
          decidido_em: string | null
          decidido_por: string | null
          descricao: string | null
          erro: string | null
          id: string
          origem: string
          plataforma: string
          resultado_api: Json | null
          solicitado_em: string
          solicitado_por: string | null
          status: string
          tipo_ajuste: string
          valor_atual: Json | null
          valor_novo: Json
        }
        Insert: {
          campanha_id: string
          campanha_nome?: string | null
          decidido_em?: string | null
          decidido_por?: string | null
          descricao?: string | null
          erro?: string | null
          id?: string
          origem?: string
          plataforma: string
          resultado_api?: Json | null
          solicitado_em?: string
          solicitado_por?: string | null
          status?: string
          tipo_ajuste: string
          valor_atual?: Json | null
          valor_novo: Json
        }
        Update: {
          campanha_id?: string
          campanha_nome?: string | null
          decidido_em?: string | null
          decidido_por?: string | null
          descricao?: string | null
          erro?: string | null
          id?: string
          origem?: string
          plataforma?: string
          resultado_api?: Json | null
          solicitado_em?: string
          solicitado_por?: string | null
          status?: string
          tipo_ajuste?: string
          valor_atual?: Json | null
          valor_novo?: Json
        }
        Relationships: []
      }
      agenda_conteudo: {
        Row: {
          artigo_id: string | null
          created_at: string
          data_programada: string | null
          id: string
          palavra_chave_principal: string | null
          status: string
          tema: string
          updated_at: string
        }
        Insert: {
          artigo_id?: string | null
          created_at?: string
          data_programada?: string | null
          id?: string
          palavra_chave_principal?: string | null
          status?: string
          tema: string
          updated_at?: string
        }
        Update: {
          artigo_id?: string | null
          created_at?: string
          data_programada?: string | null
          id?: string
          palavra_chave_principal?: string | null
          status?: string
          tema?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'agenda_conteudo_artigo_id_fkey'
            columns: ['artigo_id']
            isOneToOne: false
            referencedRelation: 'blog_posts'
            referencedColumns: ['id']
          },
        ]
      }
      agendamentos_visita: {
        Row: {
          confirmado_em: string | null
          created_at: string
          data_hora: string
          follow_up_enviado_em: string | null
          id: string
          lead_id: string
          lembrete_enviado_em: string | null
          observacoes: string | null
          reagendado_de: string | null
          status: string
          tipo: string
          updated_at: string
          veiculo_id: string | null
        }
        Insert: {
          confirmado_em?: string | null
          created_at?: string
          data_hora: string
          follow_up_enviado_em?: string | null
          id?: string
          lead_id: string
          lembrete_enviado_em?: string | null
          observacoes?: string | null
          reagendado_de?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          veiculo_id?: string | null
        }
        Update: {
          confirmado_em?: string | null
          created_at?: string
          data_hora?: string
          follow_up_enviado_em?: string | null
          id?: string
          lead_id?: string
          lembrete_enviado_em?: string | null
          observacoes?: string | null
          reagendado_de?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'agendamentos_visita_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agendamentos_visita_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'agendamentos_visita_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      agente_interacoes: {
        Row: {
          contexto_artigo_id: string | null
          created_at: string
          id: string
          mensagem_usuario: string | null
          resposta_agente: string | null
          tipo_comando: string | null
          usuario_telefone: string
        }
        Insert: {
          contexto_artigo_id?: string | null
          created_at?: string
          id?: string
          mensagem_usuario?: string | null
          resposta_agente?: string | null
          tipo_comando?: string | null
          usuario_telefone: string
        }
        Update: {
          contexto_artigo_id?: string | null
          created_at?: string
          id?: string
          mensagem_usuario?: string | null
          resposta_agente?: string | null
          tipo_comando?: string | null
          usuario_telefone?: string
        }
        Relationships: [
          {
            foreignKeyName: 'agente_interacoes_contexto_artigo_id_fkey'
            columns: ['contexto_artigo_id']
            isOneToOne: false
            referencedRelation: 'blog_posts'
            referencedColumns: ['id']
          },
        ]
      }
      ai_prompts_config: {
        Row: {
          api_provider: string | null
          default_prompt: string
          description: string | null
          formato_resposta: string | null
          id: string
          name: string
          onde_fica: string | null
          prompt_text: string
          rodape_fixo: string | null
          slug: string
          updated_at: string | null
        }
        Insert: {
          api_provider?: string | null
          default_prompt: string
          description?: string | null
          formato_resposta?: string | null
          id?: string
          name: string
          onde_fica?: string | null
          prompt_text: string
          rodape_fixo?: string | null
          slug: string
          updated_at?: string | null
        }
        Update: {
          api_provider?: string | null
          default_prompt?: string
          description?: string | null
          formato_resposta?: string | null
          id?: string
          name?: string
          onde_fica?: string | null
          prompt_text?: string
          rodape_fixo?: string | null
          slug?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      ai_prompts_historico: {
        Row: {
          alterado_em: string
          alterado_por: string | null
          id: string
          prompt_text_anterior: string
          slug: string
        }
        Insert: {
          alterado_em?: string
          alterado_por?: string | null
          id?: string
          prompt_text_anterior: string
          slug: string
        }
        Update: {
          alterado_em?: string
          alterado_por?: string | null
          id?: string
          prompt_text_anterior?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ai_prompts_historico_alterado_por_fkey'
            columns: ['alterado_por']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      ajuda_conteudos: {
        Row: {
          caminho: string | null
          categoria: string
          como_utilizar: string | null
          created_at: string | null
          dependencias: string | null
          grupo: string | null
          id: string
          is_faq: boolean | null
          o_que_e: string | null
          para_que_serve: string | null
          quando_utilizar: string | null
          setor_id: string | null
          titulo: string
          updated_at: string | null
        }
        Insert: {
          caminho?: string | null
          categoria: string
          como_utilizar?: string | null
          created_at?: string | null
          dependencias?: string | null
          grupo?: string | null
          id?: string
          is_faq?: boolean | null
          o_que_e?: string | null
          para_que_serve?: string | null
          quando_utilizar?: string | null
          setor_id?: string | null
          titulo: string
          updated_at?: string | null
        }
        Update: {
          caminho?: string | null
          categoria?: string
          como_utilizar?: string | null
          created_at?: string | null
          dependencias?: string | null
          grupo?: string | null
          id?: string
          is_faq?: boolean | null
          o_que_e?: string | null
          para_que_serve?: string | null
          quando_utilizar?: string | null
          setor_id?: string | null
          titulo?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ajuda_conteudos_setor_id_fkey'
            columns: ['setor_id']
            isOneToOne: false
            referencedRelation: 'setores'
            referencedColumns: ['id']
          },
        ]
      }
      article_versions: {
        Row: {
          acao: string | null
          article_id: string
          artigo_pillar: boolean | null
          artigos_relacionados: Json | null
          autor_convidado: string | null
          autor_id: string | null
          canonical_url: string | null
          categoria: string | null
          categoria_secundaria: string | null
          conteudo: string | null
          criado_em: string | null
          data_agendamento: string | null
          destaque: boolean | null
          h1_artigo: string | null
          id: string
          imagem_destaque_url: string | null
          indice_google: boolean | null
          meta_description: string | null
          meta_title: string | null
          og_description: string | null
          og_image_url: string | null
          og_title: string | null
          palavras_chave_principais: Json | null
          palavras_chave_secundarias: Json | null
          permitir_comentarios: boolean | null
          proximo_artigo_sugerido: string | null
          resumo: string | null
          resumo_mudancas: Json | null
          robots_meta: string | null
          schema_markup: string | null
          seo_score: number | null
          slug: string | null
          status_publicacao: string | null
          tags: Json | null
          tempo_leitura: number | null
          titulo: string | null
          url_fonte_externa: string | null
        }
        Insert: {
          acao?: string | null
          article_id: string
          artigo_pillar?: boolean | null
          artigos_relacionados?: Json | null
          autor_convidado?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          categoria?: string | null
          categoria_secundaria?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          destaque?: boolean | null
          h1_artigo?: string | null
          id?: string
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          meta_description?: string | null
          meta_title?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          palavras_chave_principais?: Json | null
          palavras_chave_secundarias?: Json | null
          permitir_comentarios?: boolean | null
          proximo_artigo_sugerido?: string | null
          resumo?: string | null
          resumo_mudancas?: Json | null
          robots_meta?: string | null
          schema_markup?: string | null
          seo_score?: number | null
          slug?: string | null
          status_publicacao?: string | null
          tags?: Json | null
          tempo_leitura?: number | null
          titulo?: string | null
          url_fonte_externa?: string | null
        }
        Update: {
          acao?: string | null
          article_id?: string
          artigo_pillar?: boolean | null
          artigos_relacionados?: Json | null
          autor_convidado?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          categoria?: string | null
          categoria_secundaria?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          destaque?: boolean | null
          h1_artigo?: string | null
          id?: string
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          meta_description?: string | null
          meta_title?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          palavras_chave_principais?: Json | null
          palavras_chave_secundarias?: Json | null
          permitir_comentarios?: boolean | null
          proximo_artigo_sugerido?: string | null
          resumo?: string | null
          resumo_mudancas?: Json | null
          robots_meta?: string | null
          schema_markup?: string | null
          seo_score?: number | null
          slug?: string | null
          status_publicacao?: string | null
          tags?: Json | null
          tempo_leitura?: number | null
          titulo?: string | null
          url_fonte_externa?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'article_versions_article_id_fkey'
            columns: ['article_id']
            isOneToOne: false
            referencedRelation: 'articles'
            referencedColumns: ['id']
          },
        ]
      }
      articles: {
        Row: {
          artigo_pillar: boolean | null
          artigos_relacionados: Json | null
          atualizado_em: string | null
          autor_convidado: string | null
          autor_id: string | null
          canonical_url: string | null
          categoria: string | null
          categoria_secundaria: string | null
          conteudo: string | null
          criado_em: string | null
          data_agendamento: string | null
          destaque: boolean | null
          faq_schema: string | null
          h1_artigo: string | null
          ia_confidence: string | null
          ia_generated: boolean | null
          id: string
          image_prompt: string | null
          imagem_destaque_url: string | null
          indice_google: boolean | null
          keyword: string | null
          meta_description: string | null
          meta_title: string | null
          notas_internas: string | null
          og_description: string | null
          og_image_url: string | null
          og_title: string | null
          palavras_chave_principais: Json | null
          palavras_chave_secundarias: Json | null
          permitir_comentarios: boolean | null
          proximo_artigo_sugerido: string | null
          requires_review: boolean | null
          resumo: string | null
          robots_meta: string | null
          schema_markup: string | null
          seo_score: number | null
          slug: string
          status_publicacao: string | null
          tags: Json | null
          tempo_leitura: number | null
          titulo: string
          url_fonte_externa: string | null
          url_path: string | null
          visualizacoes: number | null
        }
        Insert: {
          artigo_pillar?: boolean | null
          artigos_relacionados?: Json | null
          atualizado_em?: string | null
          autor_convidado?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          categoria?: string | null
          categoria_secundaria?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          destaque?: boolean | null
          faq_schema?: string | null
          h1_artigo?: string | null
          ia_confidence?: string | null
          ia_generated?: boolean | null
          id?: string
          image_prompt?: string | null
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          keyword?: string | null
          meta_description?: string | null
          meta_title?: string | null
          notas_internas?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          palavras_chave_principais?: Json | null
          palavras_chave_secundarias?: Json | null
          permitir_comentarios?: boolean | null
          proximo_artigo_sugerido?: string | null
          requires_review?: boolean | null
          resumo?: string | null
          robots_meta?: string | null
          schema_markup?: string | null
          seo_score?: number | null
          slug: string
          status_publicacao?: string | null
          tags?: Json | null
          tempo_leitura?: number | null
          titulo: string
          url_fonte_externa?: string | null
          url_path?: string | null
          visualizacoes?: number | null
        }
        Update: {
          artigo_pillar?: boolean | null
          artigos_relacionados?: Json | null
          atualizado_em?: string | null
          autor_convidado?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          categoria?: string | null
          categoria_secundaria?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          destaque?: boolean | null
          faq_schema?: string | null
          h1_artigo?: string | null
          ia_confidence?: string | null
          ia_generated?: boolean | null
          id?: string
          image_prompt?: string | null
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          keyword?: string | null
          meta_description?: string | null
          meta_title?: string | null
          notas_internas?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          palavras_chave_principais?: Json | null
          palavras_chave_secundarias?: Json | null
          permitir_comentarios?: boolean | null
          proximo_artigo_sugerido?: string | null
          requires_review?: boolean | null
          resumo?: string | null
          robots_meta?: string | null
          schema_markup?: string | null
          seo_score?: number | null
          slug?: string
          status_publicacao?: string | null
          tags?: Json | null
          tempo_leitura?: number | null
          titulo?: string
          url_fonte_externa?: string | null
          url_path?: string | null
          visualizacoes?: number | null
        }
        Relationships: []
      }
      assinatura_historico: {
        Row: {
          contrato_id: string | null
          created_at: string | null
          detalhes: Json | null
          evento: string
          id: string
        }
        Insert: {
          contrato_id?: string | null
          created_at?: string | null
          detalhes?: Json | null
          evento: string
          id?: string
        }
        Update: {
          contrato_id?: string | null
          created_at?: string | null
          detalhes?: Json | null
          evento?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'assinatura_historico_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: false
            referencedRelation: 'contratos_consignacao'
            referencedColumns: ['id']
          },
        ]
      }
      autonomia_config: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          label: string
          rule: string | null
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          label: string
          rule?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          label?: string
          rule?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      autonomia_log: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          result: string | null
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          result?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          result?: string | null
        }
        Relationships: []
      }
      avaliacoes: {
        Row: {
          ano: string | null
          cliente_nome: string | null
          cliente_telefone: string | null
          condicao_geral: string | null
          created_at: string | null
          data_avaliacao: string | null
          id: string
          lead_id: string | null
          marca: string | null
          margem_esperada: number | null
          modelo: string | null
          observacoes: string | null
          placa_veiculo: string | null
          preco_consignacao: number | null
          quilometragem: number | null
          status: string | null
          valor_avaliado: number | null
          valor_fipe: number | null
        }
        Insert: {
          ano?: string | null
          cliente_nome?: string | null
          cliente_telefone?: string | null
          condicao_geral?: string | null
          created_at?: string | null
          data_avaliacao?: string | null
          id?: string
          lead_id?: string | null
          marca?: string | null
          margem_esperada?: number | null
          modelo?: string | null
          observacoes?: string | null
          placa_veiculo?: string | null
          preco_consignacao?: number | null
          quilometragem?: number | null
          status?: string | null
          valor_avaliado?: number | null
          valor_fipe?: number | null
        }
        Update: {
          ano?: string | null
          cliente_nome?: string | null
          cliente_telefone?: string | null
          condicao_geral?: string | null
          created_at?: string | null
          data_avaliacao?: string | null
          id?: string
          lead_id?: string | null
          marca?: string | null
          margem_esperada?: number | null
          modelo?: string | null
          observacoes?: string | null
          placa_veiculo?: string | null
          preco_consignacao?: number | null
          quilometragem?: number | null
          status?: string | null
          valor_avaliado?: number | null
          valor_fipe?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'avaliacoes_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      avaliacoes_veiculo: {
        Row: {
          agendamento_id: string | null
          ano_fabricacao: number | null
          ano_modelo: number | null
          avaliador_id: string | null
          cambio: string | null
          combustivel: string | null
          cor: string | null
          created_at: string
          destino: string
          estado_conservacao: string | null
          fotos: string[] | null
          id: string
          itens_opcionais: string[] | null
          lead_id: string
          marca: string
          modelo: string
          observacao_debito: string | null
          observacoes: string | null
          placa: string | null
          quilometragem: number | null
          tem_debito_multa_sinistro: boolean
          updated_at: string
          valor_proposto: number | null
        }
        Insert: {
          agendamento_id?: string | null
          ano_fabricacao?: number | null
          ano_modelo?: number | null
          avaliador_id?: string | null
          cambio?: string | null
          combustivel?: string | null
          cor?: string | null
          created_at?: string
          destino?: string
          estado_conservacao?: string | null
          fotos?: string[] | null
          id?: string
          itens_opcionais?: string[] | null
          lead_id: string
          marca: string
          modelo: string
          observacao_debito?: string | null
          observacoes?: string | null
          placa?: string | null
          quilometragem?: number | null
          tem_debito_multa_sinistro?: boolean
          updated_at?: string
          valor_proposto?: number | null
        }
        Update: {
          agendamento_id?: string | null
          ano_fabricacao?: number | null
          ano_modelo?: number | null
          avaliador_id?: string | null
          cambio?: string | null
          combustivel?: string | null
          cor?: string | null
          created_at?: string
          destino?: string
          estado_conservacao?: string | null
          fotos?: string[] | null
          id?: string
          itens_opcionais?: string[] | null
          lead_id?: string
          marca?: string
          modelo?: string
          observacao_debito?: string | null
          observacoes?: string | null
          placa?: string | null
          quilometragem?: number | null
          tem_debito_multa_sinistro?: boolean
          updated_at?: string
          valor_proposto?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'avaliacoes_veiculo_agendamento_id_fkey'
            columns: ['agendamento_id']
            isOneToOne: false
            referencedRelation: 'agendamentos_visita'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_veiculo_avaliador_id_fkey'
            columns: ['avaliador_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_veiculo_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      block_templates: {
        Row: {
          categoria: string
          conteudo: Json
          criado_em: string | null
          id: string
          nome: string
          preview_url: string | null
        }
        Insert: {
          categoria: string
          conteudo: Json
          criado_em?: string | null
          id?: string
          nome: string
          preview_url?: string | null
        }
        Update: {
          categoria?: string
          conteudo?: Json
          criado_em?: string | null
          id?: string
          nome?: string
          preview_url?: string | null
        }
        Relationships: []
      }
      blog_comments: {
        Row: {
          autor_email: string
          autor_nome: string
          conteudo: string
          created_at: string | null
          id: string
          post_id: string | null
          publicado: boolean | null
        }
        Insert: {
          autor_email: string
          autor_nome: string
          conteudo: string
          created_at?: string | null
          id?: string
          post_id?: string | null
          publicado?: boolean | null
        }
        Update: {
          autor_email?: string
          autor_nome?: string
          conteudo?: string
          created_at?: string | null
          id?: string
          post_id?: string | null
          publicado?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: 'blog_comments_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'blog_posts'
            referencedColumns: ['id']
          },
        ]
      }
      blog_posts: {
        Row: {
          author: string | null
          category: string | null
          content: string
          created_at: string | null
          ia_confidence: string | null
          ia_generated: boolean | null
          id: string
          image_prompt: string | null
          image_url: string | null
          keyword: string | null
          meta_description: string | null
          published: boolean | null
          read_time: string | null
          requires_review: boolean | null
          slug: string
          tags: string[] | null
          title: string
          updated_at: string | null
          url_path: string | null
        }
        Insert: {
          author?: string | null
          category?: string | null
          content: string
          created_at?: string | null
          ia_confidence?: string | null
          ia_generated?: boolean | null
          id?: string
          image_prompt?: string | null
          image_url?: string | null
          keyword?: string | null
          meta_description?: string | null
          published?: boolean | null
          read_time?: string | null
          requires_review?: boolean | null
          slug: string
          tags?: string[] | null
          title: string
          updated_at?: string | null
          url_path?: string | null
        }
        Update: {
          author?: string | null
          category?: string | null
          content?: string
          created_at?: string | null
          ia_confidence?: string | null
          ia_generated?: boolean | null
          id?: string
          image_prompt?: string | null
          image_url?: string | null
          keyword?: string | null
          meta_description?: string | null
          published?: boolean | null
          read_time?: string | null
          requires_review?: boolean | null
          slug?: string
          tags?: string[] | null
          title?: string
          updated_at?: string | null
          url_path?: string | null
        }
        Relationships: []
      }
      brain_ia_knowledge: {
        Row: {
          categoria: string
          conteudo: string | null
          created_at: string
          created_by: string | null
          file_name: string | null
          file_url: string | null
          id: string
          tipo: string
          titulo: string
        }
        Insert: {
          categoria?: string
          conteudo?: string | null
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_url?: string | null
          id?: string
          tipo?: string
          titulo: string
        }
        Update: {
          categoria?: string
          conteudo?: string | null
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_url?: string | null
          id?: string
          tipo?: string
          titulo?: string
        }
        Relationships: []
      }
      candidaturas: {
        Row: {
          created_at: string
          curriculo_nome_arquivo: string | null
          curriculo_url: string
          email: string
          id: string
          informacoes_adicionais: string | null
          nome: string
          status: string
          telefone: string
          vaga_id: string | null
        }
        Insert: {
          created_at?: string
          curriculo_nome_arquivo?: string | null
          curriculo_url: string
          email: string
          id?: string
          informacoes_adicionais?: string | null
          nome: string
          status?: string
          telefone: string
          vaga_id?: string | null
        }
        Update: {
          created_at?: string
          curriculo_nome_arquivo?: string | null
          curriculo_url?: string
          email?: string
          id?: string
          informacoes_adicionais?: string | null
          nome?: string
          status?: string
          telefone?: string
          vaga_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'candidaturas_vaga_id_fkey'
            columns: ['vaga_id']
            isOneToOne: false
            referencedRelation: 'vagas'
            referencedColumns: ['id']
          },
        ]
      }
      chatbot_history: {
        Row: {
          criado_em: string | null
          editor_id: string | null
          id: string
          pergunta: string | null
          resposta: string | null
          tipo_editor: string | null
          usuario_id: string | null
        }
        Insert: {
          criado_em?: string | null
          editor_id?: string | null
          id?: string
          pergunta?: string | null
          resposta?: string | null
          tipo_editor?: string | null
          usuario_id?: string | null
        }
        Update: {
          criado_em?: string | null
          editor_id?: string | null
          id?: string
          pergunta?: string | null
          resposta?: string | null
          tipo_editor?: string | null
          usuario_id?: string | null
        }
        Relationships: []
      }
      clientes: {
        Row: {
          bairro: string | null
          cep: string | null
          cidade: string | null
          complemento: string | null
          cpf: string
          created_at: string
          data_nascimento: string | null
          email: string | null
          estado: string | null
          id: string
          idade: string | null
          logradouro: string | null
          nome: string
          nome_mae: string | null
          numero: string | null
          rg: string | null
          sexo: string | null
          situacao_receita: string | null
          situacao_receita_data: string | null
          telefone: string | null
          telefone_residencial: string | null
          telefone_trabalho: string | null
          updated_at: string
        }
        Insert: {
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          complemento?: string | null
          cpf: string
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          estado?: string | null
          id?: string
          idade?: string | null
          logradouro?: string | null
          nome: string
          nome_mae?: string | null
          numero?: string | null
          rg?: string | null
          sexo?: string | null
          situacao_receita?: string | null
          situacao_receita_data?: string | null
          telefone?: string | null
          telefone_residencial?: string | null
          telefone_trabalho?: string | null
          updated_at?: string
        }
        Update: {
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          complemento?: string | null
          cpf?: string
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          estado?: string | null
          id?: string
          idade?: string | null
          logradouro?: string | null
          nome?: string
          nome_mae?: string | null
          numero?: string | null
          rg?: string | null
          sexo?: string | null
          situacao_receita?: string | null
          situacao_receita_data?: string | null
          telefone?: string | null
          telefone_residencial?: string | null
          telefone_trabalho?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      configuracoes_api: {
        Row: {
          api_key: string | null
          ativo: boolean | null
          auth_token: string | null
          created_at: string | null
          id: string
          portal: string
          updated_at: string | null
        }
        Insert: {
          api_key?: string | null
          ativo?: boolean | null
          auth_token?: string | null
          created_at?: string | null
          id?: string
          portal: string
          updated_at?: string | null
        }
        Update: {
          api_key?: string | null
          ativo?: boolean | null
          auth_token?: string | null
          created_at?: string | null
          id?: string
          portal?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      consignacoes: {
        Row: {
          comissao: number | null
          created_at: string | null
          data_entrada: string | null
          data_vencimento: string | null
          id: string
          lead_id: string | null
          proprietario_nome: string | null
          proprietario_telefone: string | null
          status: string | null
          valor_anuncio: number | null
          valor_minimo: number | null
          veiculo_id: string | null
        }
        Insert: {
          comissao?: number | null
          created_at?: string | null
          data_entrada?: string | null
          data_vencimento?: string | null
          id?: string
          lead_id?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          status?: string | null
          valor_anuncio?: number | null
          valor_minimo?: number | null
          veiculo_id?: string | null
        }
        Update: {
          comissao?: number | null
          created_at?: string | null
          data_entrada?: string | null
          data_vencimento?: string | null
          id?: string
          lead_id?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          status?: string | null
          valor_anuncio?: number | null
          valor_minimo?: number | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'consignacoes_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'consignacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'consignacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      contratos_consignacao: {
        Row: {
          assinatura_data: string | null
          assinatura_id_externo: string | null
          assinatura_link: string | null
          assinatura_status: string | null
          created_at: string | null
          id: string
          numero_contrato: string | null
          pdf_assinado_url: string | null
          pdf_url: string | null
          proprietario_cpf: string | null
          proprietario_email: string | null
          proprietario_nome: string | null
          proprietario_telefone: string | null
          tipo_documento: string
          updated_at: string | null
          veiculo_id: string | null
        }
        Insert: {
          assinatura_data?: string | null
          assinatura_id_externo?: string | null
          assinatura_link?: string | null
          assinatura_status?: string | null
          created_at?: string | null
          id?: string
          numero_contrato?: string | null
          pdf_assinado_url?: string | null
          pdf_url?: string | null
          proprietario_cpf?: string | null
          proprietario_email?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          tipo_documento?: string
          updated_at?: string | null
          veiculo_id?: string | null
        }
        Update: {
          assinatura_data?: string | null
          assinatura_id_externo?: string | null
          assinatura_link?: string | null
          assinatura_status?: string | null
          created_at?: string | null
          id?: string
          numero_contrato?: string | null
          pdf_assinado_url?: string | null
          pdf_url?: string | null
          proprietario_cpf?: string | null
          proprietario_email?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          tipo_documento?: string
          updated_at?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'contratos_consignacao_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'contratos_consignacao_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      conversation_history: {
        Row: {
          created_at: string
          id: string
          lead_id: string | null
          message_text: string
          sender: string
        }
        Insert: {
          created_at?: string
          id?: string
          lead_id?: string | null
          message_text: string
          sender: string
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string | null
          message_text?: string
          sender?: string
        }
        Relationships: [
          {
            foreignKeyName: 'conversation_history_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      crm_conversas: {
        Row: {
          cliente_nome: string | null
          cliente_psid: string | null
          cliente_telefone: string | null
          cliente_wamid: string | null
          created_at: string | null
          id: string
          meta_account_id: string | null
          meta_data: Json | null
          platform: string
          status: string | null
          tags: string[] | null
          ultima_msg_em: string | null
          updated_at: string | null
          vendedor_id: string | null
        }
        Insert: {
          cliente_nome?: string | null
          cliente_psid?: string | null
          cliente_telefone?: string | null
          cliente_wamid?: string | null
          created_at?: string | null
          id?: string
          meta_account_id?: string | null
          meta_data?: Json | null
          platform: string
          status?: string | null
          tags?: string[] | null
          ultima_msg_em?: string | null
          updated_at?: string | null
          vendedor_id?: string | null
        }
        Update: {
          cliente_nome?: string | null
          cliente_psid?: string | null
          cliente_telefone?: string | null
          cliente_wamid?: string | null
          created_at?: string | null
          id?: string
          meta_account_id?: string | null
          meta_data?: Json | null
          platform?: string
          status?: string | null
          tags?: string[] | null
          ultima_msg_em?: string | null
          updated_at?: string | null
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'crm_conversas_meta_account_id_fkey'
            columns: ['meta_account_id']
            isOneToOne: false
            referencedRelation: 'meta_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'crm_conversas_meta_account_id_fkey'
            columns: ['meta_account_id']
            isOneToOne: false
            referencedRelation: 'meta_accounts_a_vencer'
            referencedColumns: ['id']
          },
        ]
      }
      crm_mensagens: {
        Row: {
          conteudo: string | null
          conversa_id: string
          created_at: string | null
          direcao: string
          erro_msg: string | null
          id: string
          meta_data: Json | null
          meta_message_id: string | null
          status: string | null
          tipo: string | null
        }
        Insert: {
          conteudo?: string | null
          conversa_id: string
          created_at?: string | null
          direcao: string
          erro_msg?: string | null
          id?: string
          meta_data?: Json | null
          meta_message_id?: string | null
          status?: string | null
          tipo?: string | null
        }
        Update: {
          conteudo?: string | null
          conversa_id?: string
          created_at?: string | null
          direcao?: string
          erro_msg?: string | null
          id?: string
          meta_data?: Json | null
          meta_message_id?: string | null
          status?: string | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'crm_mensagens_conversa_id_fkey'
            columns: ['conversa_id']
            isOneToOne: false
            referencedRelation: 'crm_conversas'
            referencedColumns: ['id']
          },
        ]
      }
      desistencias_venda: {
        Row: {
          criado_em: string
          criado_por: string | null
          id: string
          motivo: string
          veiculo_id: string
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          motivo: string
          veiculo_id: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          motivo?: string
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'desistencias_venda_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'desistencias_venda_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'desistencias_venda_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      despesas: {
        Row: {
          categoria: string | null
          comprovante_url: string | null
          created_at: string | null
          data_despesa: string | null
          descricao: string | null
          forma_pagamento: string | null
          id: string
          origem: string | null
          registrada_por: string | null
          responsabilidade: string | null
          tipo: string | null
          valor: number | null
          veiculo_id: string | null
        }
        Insert: {
          categoria?: string | null
          comprovante_url?: string | null
          created_at?: string | null
          data_despesa?: string | null
          descricao?: string | null
          forma_pagamento?: string | null
          id?: string
          origem?: string | null
          registrada_por?: string | null
          responsabilidade?: string | null
          tipo?: string | null
          valor?: number | null
          veiculo_id?: string | null
        }
        Update: {
          categoria?: string | null
          comprovante_url?: string | null
          created_at?: string | null
          data_despesa?: string | null
          descricao?: string | null
          forma_pagamento?: string | null
          id?: string
          origem?: string | null
          registrada_por?: string | null
          responsabilidade?: string | null
          tipo?: string | null
          valor?: number | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'despesas_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'despesas_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      document_templates: {
        Row: {
          content: string
          created_at: string
          document_type: string
          id: string
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          document_type: string
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          document_type?: string
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      documentos: {
        Row: {
          created_at: string | null
          id: string
          nome_documento: string | null
          tamanho: number | null
          tipo: string | null
          url_documento: string | null
          veiculo_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          nome_documento?: string | null
          tamanho?: number | null
          tipo?: string | null
          url_documento?: string | null
          veiculo_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          nome_documento?: string | null
          tamanho?: number | null
          tipo?: string | null
          url_documento?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'documentos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'documentos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      empresas_cache: {
        Row: {
          bairro: string | null
          cep: string | null
          cnpj: string
          complemento: string | null
          created_at: string | null
          logradouro: string | null
          municipio: string | null
          nome_fantasia: string | null
          numero: string | null
          razao_social: string | null
          uf: string | null
          updated_at: string | null
        }
        Insert: {
          bairro?: string | null
          cep?: string | null
          cnpj: string
          complemento?: string | null
          created_at?: string | null
          logradouro?: string | null
          municipio?: string | null
          nome_fantasia?: string | null
          numero?: string | null
          razao_social?: string | null
          uf?: string | null
          updated_at?: string | null
        }
        Update: {
          bairro?: string | null
          cep?: string | null
          cnpj?: string
          complemento?: string | null
          created_at?: string | null
          logradouro?: string | null
          municipio?: string | null
          nome_fantasia?: string | null
          numero?: string | null
          razao_social?: string | null
          uf?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      estoque_publicacoes: {
        Row: {
          alterado_manualmente_em: string | null
          alterado_manualmente_por: string | null
          created_at: string | null
          erro_msg: string | null
          id: string
          meta_account_id: string | null
          payload: Json | null
          platform: string
          post_id: string | null
          publicado_em: string | null
          status: string | null
          updated_at: string | null
          url_publicacao: string | null
          veiculo_id: string
        }
        Insert: {
          alterado_manualmente_em?: string | null
          alterado_manualmente_por?: string | null
          created_at?: string | null
          erro_msg?: string | null
          id?: string
          meta_account_id?: string | null
          payload?: Json | null
          platform: string
          post_id?: string | null
          publicado_em?: string | null
          status?: string | null
          updated_at?: string | null
          url_publicacao?: string | null
          veiculo_id: string
        }
        Update: {
          alterado_manualmente_em?: string | null
          alterado_manualmente_por?: string | null
          created_at?: string | null
          erro_msg?: string | null
          id?: string
          meta_account_id?: string | null
          payload?: Json | null
          platform?: string
          post_id?: string | null
          publicado_em?: string | null
          status?: string | null
          updated_at?: string | null
          url_publicacao?: string | null
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'estoque_publicacoes_alterado_manualmente_por_fkey'
            columns: ['alterado_manualmente_por']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_publicacoes_meta_account_id_fkey'
            columns: ['meta_account_id']
            isOneToOne: false
            referencedRelation: 'meta_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_publicacoes_meta_account_id_fkey'
            columns: ['meta_account_id']
            isOneToOne: false
            referencedRelation: 'meta_accounts_a_vencer'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_publicacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'estoque_publicacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      financeiras: {
        Row: {
          aceita_restricao: boolean | null
          ativa: boolean | null
          created_at: string | null
          entrada_minima_percentual: number | null
          id: string
          logo_url: string | null
          nome: string
          observacoes: string | null
          prazo_maximo: number | null
          taxa_juros_mensal: number | null
        }
        Insert: {
          aceita_restricao?: boolean | null
          ativa?: boolean | null
          created_at?: string | null
          entrada_minima_percentual?: number | null
          id?: string
          logo_url?: string | null
          nome: string
          observacoes?: string | null
          prazo_maximo?: number | null
          taxa_juros_mensal?: number | null
        }
        Update: {
          aceita_restricao?: boolean | null
          ativa?: boolean | null
          created_at?: string | null
          entrada_minima_percentual?: number | null
          id?: string
          logo_url?: string | null
          nome?: string
          observacoes?: string | null
          prazo_maximo?: number | null
          taxa_juros_mensal?: number | null
        }
        Relationships: []
      }
      fipe_anos: {
        Row: {
          codigo: string
          codigo_fipe: string | null
          combustivel: string | null
          id: number
          marca_codigo: string
          mes_referencia: string | null
          modelo_codigo: string
          nome: string
          updated_at: string | null
          valor_fipe: number | null
        }
        Insert: {
          codigo: string
          codigo_fipe?: string | null
          combustivel?: string | null
          id?: number
          marca_codigo: string
          mes_referencia?: string | null
          modelo_codigo: string
          nome: string
          updated_at?: string | null
          valor_fipe?: number | null
        }
        Update: {
          codigo?: string
          codigo_fipe?: string | null
          combustivel?: string | null
          id?: number
          marca_codigo?: string
          mes_referencia?: string | null
          modelo_codigo?: string
          nome?: string
          updated_at?: string | null
          valor_fipe?: number | null
        }
        Relationships: []
      }
      fipe_auditoria_modelo_versao_runs: {
        Row: {
          candidatos: Json
          erro: string | null
          executado_em: string
          id: string
          marcas_auditadas: number
          marcas_sem_correspondencia_fipe: Json
          modelos_auditados: number
          status: string
        }
        Insert: {
          candidatos?: Json
          erro?: string | null
          executado_em?: string
          id?: string
          marcas_auditadas?: number
          marcas_sem_correspondencia_fipe?: Json
          modelos_auditados?: number
          status?: string
        }
        Update: {
          candidatos?: Json
          erro?: string | null
          executado_em?: string
          id?: string
          marcas_auditadas?: number
          marcas_sem_correspondencia_fipe?: Json
          modelos_auditados?: number
          status?: string
        }
        Relationships: []
      }
      fipe_marcas: {
        Row: {
          codigo: string
          created_at: string | null
          id: number
          nome: string
        }
        Insert: {
          codigo: string
          created_at?: string | null
          id?: number
          nome: string
        }
        Update: {
          codigo?: string
          created_at?: string | null
          id?: number
          nome?: string
        }
        Relationships: []
      }
      fipe_modelos: {
        Row: {
          codigo: string
          created_at: string | null
          id: number
          marca_codigo: string
          nome: string
        }
        Insert: {
          codigo: string
          created_at?: string | null
          id?: number
          marca_codigo: string
          nome: string
        }
        Update: {
          codigo?: string
          created_at?: string | null
          id?: number
          marca_codigo?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: 'fipe_modelos_marca_codigo_fkey'
            columns: ['marca_codigo']
            isOneToOne: false
            referencedRelation: 'fipe_marcas'
            referencedColumns: ['codigo']
          },
        ]
      }
      followups: {
        Row: {
          concluido: boolean | null
          created_at: string | null
          data_agendada: string | null
          id: string
          lead_id: string | null
          lembrete: string | null
          responsavel_id: string | null
        }
        Insert: {
          concluido?: boolean | null
          created_at?: string | null
          data_agendada?: string | null
          id?: string
          lead_id?: string | null
          lembrete?: string | null
          responsavel_id?: string | null
        }
        Update: {
          concluido?: boolean | null
          created_at?: string | null
          data_agendada?: string | null
          id?: string
          lead_id?: string | null
          lembrete?: string | null
          responsavel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'followups_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'followups_responsavel_id_fkey'
            columns: ['responsavel_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      hashtags: {
        Row: {
          categoria: string | null
          created_at: string | null
          id: string
          tag: string
        }
        Insert: {
          categoria?: string | null
          created_at?: string | null
          id?: string
          tag: string
        }
        Update: {
          categoria?: string | null
          created_at?: string | null
          id?: string
          tag?: string
        }
        Relationships: []
      }
      integracao_plataforma: {
        Row: {
          config: Json | null
          created_at: string | null
          credentials: Json | null
          id: string
          loja_id: string | null
          plataforma_id: string
          status: string | null
          ultima_sincronizacao: string | null
          ultimo_erro: string | null
          updated_at: string | null
          usuario_id: string
        }
        Insert: {
          config?: Json | null
          created_at?: string | null
          credentials?: Json | null
          id?: string
          loja_id?: string | null
          plataforma_id: string
          status?: string | null
          ultima_sincronizacao?: string | null
          ultimo_erro?: string | null
          updated_at?: string | null
          usuario_id: string
        }
        Update: {
          config?: Json | null
          created_at?: string | null
          credentials?: Json | null
          id?: string
          loja_id?: string | null
          plataforma_id?: string
          status?: string | null
          ultima_sincronizacao?: string | null
          ultimo_erro?: string | null
          updated_at?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'integracao_plataforma_plataforma_id_fkey'
            columns: ['plataforma_id']
            isOneToOne: false
            referencedRelation: 'plataformas'
            referencedColumns: ['id']
          },
        ]
      }
      interacoes: {
        Row: {
          canal: string | null
          created_at: string | null
          descricao: string | null
          id: string
          lead_id: string | null
          tipo: string | null
          usuario_id: string | null
        }
        Insert: {
          canal?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          lead_id?: string | null
          tipo?: string | null
          usuario_id?: string | null
        }
        Update: {
          canal?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          lead_id?: string | null
          tipo?: string | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'interacoes_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'interacoes_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      internal_notes: {
        Row: {
          author_id: string | null
          content: string
          created_at: string | null
          id: string
          lead_id: string | null
        }
        Insert: {
          author_id?: string | null
          content: string
          created_at?: string | null
          id?: string
          lead_id?: string | null
        }
        Update: {
          author_id?: string | null
          content?: string
          created_at?: string | null
          id?: string
          lead_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'internal_notes_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      keywords: {
        Row: {
          categoria: string | null
          criado_em: string | null
          dificuldade: string | null
          id: string
          palavra_chave: string | null
          volume_busca: number | null
        }
        Insert: {
          categoria?: string | null
          criado_em?: string | null
          dificuldade?: string | null
          id?: string
          palavra_chave?: string | null
          volume_busca?: number | null
        }
        Update: {
          categoria?: string | null
          criado_em?: string | null
          dificuldade?: string | null
          id?: string
          palavra_chave?: string | null
          volume_busca?: number | null
        }
        Relationships: []
      }
      landing_pages: {
        Row: {
          content: Json | null
          created_at: string | null
          id: string
          meta_description: string | null
          notas_internas: string | null
          published: boolean | null
          slug: string
          title: string
          updated_at: string | null
          visualizacoes: number | null
        }
        Insert: {
          content?: Json | null
          created_at?: string | null
          id?: string
          meta_description?: string | null
          notas_internas?: string | null
          published?: boolean | null
          slug: string
          title: string
          updated_at?: string | null
          visualizacoes?: number | null
        }
        Update: {
          content?: Json | null
          created_at?: string | null
          id?: string
          meta_description?: string | null
          notas_internas?: string | null
          published?: boolean | null
          slug?: string
          title?: string
          updated_at?: string | null
          visualizacoes?: number | null
        }
        Relationships: []
      }
      lead_automations: {
        Row: {
          brevo_message_id: string | null
          created_at: string | null
          detalhes: Json | null
          id: string
          lead_id: string | null
          proximo_retry: string | null
          retry_count: number | null
          status: string | null
          tipo_automacao: string | null
        }
        Insert: {
          brevo_message_id?: string | null
          created_at?: string | null
          detalhes?: Json | null
          id?: string
          lead_id?: string | null
          proximo_retry?: string | null
          retry_count?: number | null
          status?: string | null
          tipo_automacao?: string | null
        }
        Update: {
          brevo_message_id?: string | null
          created_at?: string | null
          detalhes?: Json | null
          id?: string
          lead_id?: string | null
          proximo_retry?: string | null
          retry_count?: number | null
          status?: string | null
          tipo_automacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'lead_automations_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      lead_errors: {
        Row: {
          error_message: string | null
          id: string
          lead_data: Json
          timestamp: string | null
        }
        Insert: {
          error_message?: string | null
          id?: string
          lead_data: Json
          timestamp?: string | null
        }
        Update: {
          error_message?: string | null
          id?: string
          lead_data?: Json
          timestamp?: string | null
        }
        Relationships: []
      }
      lead_eventos_gtm: {
        Row: {
          evento_nome: string | null
          id: string
          lead_id: string | null
          propriedades: Json | null
          sincronizado_google_ads: boolean | null
          timestamp: string | null
          valor_conversao: number | null
        }
        Insert: {
          evento_nome?: string | null
          id?: string
          lead_id?: string | null
          propriedades?: Json | null
          sincronizado_google_ads?: boolean | null
          timestamp?: string | null
          valor_conversao?: number | null
        }
        Update: {
          evento_nome?: string | null
          id?: string
          lead_id?: string | null
          propriedades?: Json | null
          sincronizado_google_ads?: boolean | null
          timestamp?: string | null
          valor_conversao?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'lead_eventos_gtm_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      lead_integracao_log: {
        Row: {
          acao: string | null
          ferramenta: string | null
          id: string
          lead_id: string | null
          mensagem_erro: string | null
          retry_agendado: boolean | null
          status_code: number | null
          timestamp: string | null
        }
        Insert: {
          acao?: string | null
          ferramenta?: string | null
          id?: string
          lead_id?: string | null
          mensagem_erro?: string | null
          retry_agendado?: boolean | null
          status_code?: number | null
          timestamp?: string | null
        }
        Update: {
          acao?: string | null
          ferramenta?: string | null
          id?: string
          lead_id?: string | null
          mensagem_erro?: string | null
          retry_agendado?: boolean | null
          status_code?: number | null
          timestamp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'lead_integracao_log_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      leads: {
        Row: {
          ai_desligada_auto_em: string | null
          ai_enabled: boolean | null
          ai_processing_started_at: string | null
          ai_score: number | null
          ai_summary: string | null
          anuncio_texto: string | null
          anuncio_titulo: string | null
          score_atualizado_em: string | null
          score_detalhe: Json | null
          anuncio_thumbnail_url: string | null
          anuncio_video_url: string | null
          brevo_contact_id: string | null
          campanha: string | null
          carro_ano: string | null
          carro_km: string | null
          carro_marca: string | null
          carro_modelo: string | null
          carro_placa: string | null
          cidade: string | null
          cpf: string | null
          created_at: string | null
          cta_type: string | null
          ctwa_clid: string | null
          email: string | null
          external_lead_id: string | null
          faixa_orcamento: string | null
          faixa_preco: string | null
          forma_pagamento: string | null
          gclid: string | null
          google_ads_customer_id: string | null
          id: string
          intencao: string | null
          motivo_perda: string | null
          possivel_propaganda: boolean
          nome: string
          notas_internas: string | null
          observacoes: string | null
          origem: string | null
          payment_method: string | null
          responsavel_id: string | null
          source: string | null
          source_brevo: boolean | null
          source_google_ads: boolean | null
          source_gtm: boolean | null
          status: string | null
          telefone: string | null
          temperatura: string | null
          tipo: string
          trade_in_car: string | null
          ultima_leitura_humana: string | null
          unico_dono: boolean | null
          updated_at: string | null
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          valor_veiculo: number | null
          veiculo_id: string | null
          veiculo_interesse: string | null
          anuncio_id: string | null
          campanha_id: string | null
          veiculo_interesse_id: string | null
          qualificado_em: string | null
        }
        Insert: {
          ai_desligada_auto_em?: string | null
          ai_enabled?: boolean | null
          ai_processing_started_at?: string | null
          ai_score?: number | null
          ai_summary?: string | null
          anuncio_texto?: string | null
          anuncio_titulo?: string | null
          score_atualizado_em?: string | null
          score_detalhe?: Json | null
          anuncio_thumbnail_url?: string | null
          anuncio_video_url?: string | null
          brevo_contact_id?: string | null
          campanha?: string | null
          carro_ano?: string | null
          carro_km?: string | null
          carro_marca?: string | null
          carro_modelo?: string | null
          carro_placa?: string | null
          cidade?: string | null
          cpf?: string | null
          created_at?: string | null
          cta_type?: string | null
          ctwa_clid?: string | null
          email?: string | null
          external_lead_id?: string | null
          faixa_orcamento?: string | null
          faixa_preco?: string | null
          forma_pagamento?: string | null
          gclid?: string | null
          google_ads_customer_id?: string | null
          id?: string
          intencao?: string | null
          motivo_perda?: string | null
          possivel_propaganda?: boolean
          nome: string
          notas_internas?: string | null
          observacoes?: string | null
          origem?: string | null
          payment_method?: string | null
          responsavel_id?: string | null
          source?: string | null
          source_brevo?: boolean | null
          source_google_ads?: boolean | null
          source_gtm?: boolean | null
          status?: string | null
          telefone?: string | null
          temperatura?: string | null
          tipo: string
          trade_in_car?: string | null
          ultima_leitura_humana?: string | null
          unico_dono?: boolean | null
          updated_at?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          valor_veiculo?: number | null
          veiculo_id?: string | null
          veiculo_interesse?: string | null
          anuncio_id?: string | null
          campanha_id?: string | null
          veiculo_interesse_id?: string | null
          qualificado_em?: string | null
        }
        Update: {
          ai_desligada_auto_em?: string | null
          ai_enabled?: boolean | null
          ai_processing_started_at?: string | null
          ai_score?: number | null
          ai_summary?: string | null
          anuncio_texto?: string | null
          anuncio_titulo?: string | null
          score_atualizado_em?: string | null
          score_detalhe?: Json | null
          anuncio_thumbnail_url?: string | null
          anuncio_video_url?: string | null
          brevo_contact_id?: string | null
          campanha?: string | null
          carro_ano?: string | null
          carro_km?: string | null
          carro_marca?: string | null
          carro_modelo?: string | null
          carro_placa?: string | null
          cidade?: string | null
          cpf?: string | null
          created_at?: string | null
          cta_type?: string | null
          ctwa_clid?: string | null
          email?: string | null
          external_lead_id?: string | null
          faixa_orcamento?: string | null
          faixa_preco?: string | null
          forma_pagamento?: string | null
          gclid?: string | null
          google_ads_customer_id?: string | null
          id?: string
          intencao?: string | null
          motivo_perda?: string | null
          possivel_propaganda?: boolean
          nome?: string
          notas_internas?: string | null
          observacoes?: string | null
          origem?: string | null
          payment_method?: string | null
          responsavel_id?: string | null
          source?: string | null
          source_brevo?: boolean | null
          source_google_ads?: boolean | null
          source_gtm?: boolean | null
          status?: string | null
          telefone?: string | null
          temperatura?: string | null
          tipo?: string
          trade_in_car?: string | null
          ultima_leitura_humana?: string | null
          unico_dono?: boolean | null
          updated_at?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          valor_veiculo?: number | null
          veiculo_id?: string | null
          veiculo_interesse?: string | null
          anuncio_id?: string | null
          campanha_id?: string | null
          veiculo_interesse_id?: string | null
          qualificado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'leads_responsavel_id_fkey'
            columns: ['responsavel_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'leads_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'leads_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      linkedin_integracao: {
        Row: {
          access_token: string | null
          author_nome: string | null
          author_urn: string | null
          created_at: string
          expires_at: string | null
          id: string
          oauth_state: string | null
          refresh_token: string | null
          refresh_token_expires_at: string | null
          status: string
          ultimo_erro: string | null
          updated_at: string
        }
        Insert: {
          access_token?: string | null
          author_nome?: string | null
          author_urn?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          oauth_state?: string | null
          refresh_token?: string | null
          refresh_token_expires_at?: string | null
          status?: string
          ultimo_erro?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          author_nome?: string | null
          author_urn?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          oauth_state?: string | null
          refresh_token?: string | null
          refresh_token_expires_at?: string | null
          status?: string
          ultimo_erro?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      listing_preferences: {
        Row: {
          created_at: string
          id: string
          listing_type: string
          platform: string
          updated_at: string
          veiculo_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          listing_type: string
          platform: string
          updated_at?: string
          veiculo_id: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_type?: string
          platform?: string
          updated_at?: string
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'listing_preferences_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'listing_preferences_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      logs_ia: {
        Row: {
          acao: string
          alertas: Json | null
          certeza_reportada: string | null
          created_at: string
          id: string
          modelo: string
          provider: string
          status: string
          tokens_input: number | null
          tokens_output: number | null
          usuario_id: string | null
        }
        Insert: {
          acao: string
          alertas?: Json | null
          certeza_reportada?: string | null
          created_at?: string
          id?: string
          modelo: string
          provider: string
          status: string
          tokens_input?: number | null
          tokens_output?: number | null
          usuario_id?: string | null
        }
        Update: {
          acao?: string
          alertas?: Json | null
          certeza_reportada?: string | null
          created_at?: string
          id?: string
          modelo?: string
          provider?: string
          status?: string
          tokens_input?: number | null
          tokens_output?: number | null
          usuario_id?: string | null
        }
        Relationships: []
      }
      logs_integracao: {
        Row: {
          created_at: string | null
          id: string
          payload_erro: Json | null
          portal: string
          status: string | null
          veiculo_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          payload_erro?: Json | null
          portal: string
          status?: string | null
          veiculo_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          payload_erro?: Json | null
          portal?: string
          status?: string | null
          veiculo_id?: string | null
        }
        Relationships: []
      }
      marketing_logs: {
        Row: {
          campanha_id: string | null
          created_at: string
          detalhes: Json | null
          id: string
          status: string
          tipo: string
        }
        Insert: {
          campanha_id?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          status: string
          tipo: string
        }
        Update: {
          campanha_id?: string | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          status?: string
          tipo?: string
        }
        Relationships: []
      }
      media_assets: {
        Row: {
          alt_text: string | null
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          folder: string | null
          height: number | null
          id: string
          mime_type: string | null
          updated_at: string
          uploaded_by: string | null
          width: number | null
        }
        Insert: {
          alt_text?: string | null
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          folder?: string | null
          height?: number | null
          id?: string
          mime_type?: string | null
          updated_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          folder?: string | null
          height?: number | null
          id?: string
          mime_type?: string | null
          updated_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: []
      }
      mensagens_template: {
        Row: {
          ativo: boolean | null
          canal: string | null
          conteudo: string
          created_at: string | null
          id: string
          tipo: string | null
          titulo: string
          variaveis: Json | null
        }
        Insert: {
          ativo?: boolean | null
          canal?: string | null
          conteudo: string
          created_at?: string | null
          id?: string
          tipo?: string | null
          titulo: string
          variaveis?: Json | null
        }
        Update: {
          ativo?: boolean | null
          canal?: string | null
          conteudo?: string
          created_at?: string | null
          id?: string
          tipo?: string | null
          titulo?: string
          variaveis?: Json | null
        }
        Relationships: []
      }
      meta_accounts: {
        Row: {
          access_token: string
          account_id: string
          account_name: string | null
          created_at: string | null
          id: string
          meta_data: Json | null
          phone_number_id: string | null
          platform: string
          status: string | null
          token_expires_at: string | null
          updated_at: string | null
          waba_id: string | null
        }
        Insert: {
          access_token: string
          account_id: string
          account_name?: string | null
          created_at?: string | null
          id?: string
          meta_data?: Json | null
          phone_number_id?: string | null
          platform: string
          status?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          waba_id?: string | null
        }
        Update: {
          access_token?: string
          account_id?: string
          account_name?: string | null
          created_at?: string | null
          id?: string
          meta_data?: Json | null
          phone_number_id?: string | null
          platform?: string
          status?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          waba_id?: string | null
        }
        Relationships: []
      }
      meta_webhook_logs: {
        Row: {
          created_at: string | null
          error: string | null
          event_type: string | null
          id: number
          payload: Json
          platform: string
          processed: boolean | null
        }
        Insert: {
          created_at?: string | null
          error?: string | null
          event_type?: string | null
          id?: number
          payload: Json
          platform: string
          processed?: boolean | null
        }
        Update: {
          created_at?: string | null
          error?: string | null
          event_type?: string | null
          id?: number
          payload?: Json
          platform?: string
          processed?: boolean | null
        }
        Relationships: []
      }
      ml_attribute_cache: {
        Row: {
          attribute_id: string
          created_at: string | null
          crm_value: string | null
          id: string
          ml_value_id: number
          ml_value_name: string
          updated_at: string | null
        }
        Insert: {
          attribute_id: string
          created_at?: string | null
          crm_value?: string | null
          id?: string
          ml_value_id: number
          ml_value_name: string
          updated_at?: string | null
        }
        Update: {
          attribute_id?: string
          created_at?: string | null
          crm_value?: string | null
          id?: string
          ml_value_id?: number
          ml_value_name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      ml_brand_aliases: {
        Row: {
          brand_crm: string
          brand_ml_id: string | null
          brand_ml_name: string | null
          created_at: string
          id: string
        }
        Insert: {
          brand_crm: string
          brand_ml_id?: string | null
          brand_ml_name?: string | null
          created_at?: string
          id?: string
        }
        Update: {
          brand_crm?: string
          brand_ml_id?: string | null
          brand_ml_name?: string | null
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      ml_cities_cache: {
        Row: {
          created_at: string | null
          id: string
          ml_city_id: string
          name: string
          state_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          ml_city_id: string
          name: string
          state_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          ml_city_id?: string
          name?: string
          state_id?: string
        }
        Relationships: []
      }
      ml_credentials: {
        Row: {
          access_token: string | null
          expires_at: string | null
          id: string
          ml_user_id: number | null
          refresh_token: string | null
          updated_at: string | null
        }
        Insert: {
          access_token?: string | null
          expires_at?: string | null
          id?: string
          ml_user_id?: number | null
          refresh_token?: string | null
          updated_at?: string | null
        }
        Update: {
          access_token?: string | null
          expires_at?: string | null
          id?: string
          ml_user_id?: number | null
          refresh_token?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      ml_listings: {
        Row: {
          conferido_em: string | null
          created_at: string | null
          encerrado_em: string | null
          id: string
          last_synced_at: string | null
          ml_item_id: string | null
          ml_listing_url: string | null
          motivo_ml: string | null
          situacao_ml: string | null
          status: string | null
          veiculo_id: string | null
        }
        Insert: {
          conferido_em?: string | null
          created_at?: string | null
          encerrado_em?: string | null
          id?: string
          last_synced_at?: string | null
          ml_item_id?: string | null
          ml_listing_url?: string | null
          motivo_ml?: string | null
          situacao_ml?: string | null
          status?: string | null
          veiculo_id?: string | null
        }
        Update: {
          conferido_em?: string | null
          created_at?: string | null
          encerrado_em?: string | null
          id?: string
          last_synced_at?: string | null
          ml_item_id?: string | null
          ml_listing_url?: string | null
          motivo_ml?: string | null
          situacao_ml?: string | null
          status?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ml_listings_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: true
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'ml_listings_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: true
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      ml_quality_scores: {
        Row: {
          checked_at: string | null
          id: string
          level: string | null
          ml_item_id: string
          score: number | null
          veiculo_id: string | null
        }
        Insert: {
          checked_at?: string | null
          id?: string
          level?: string | null
          ml_item_id: string
          score?: number | null
          veiculo_id?: string | null
        }
        Update: {
          checked_at?: string | null
          id?: string
          level?: string | null
          ml_item_id?: string
          score?: number | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ml_quality_scores_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'ml_quality_scores_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      modelo_versao_excecoes: {
        Row: {
          created_at: string | null
          id: string
          termo: string
          tipo: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          termo: string
          tipo: string
        }
        Update: {
          created_at?: string | null
          id?: string
          termo?: string
          tipo?: string
        }
        Relationships: []
      }
      motivos_perda_personalizados: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      napista_atributos: {
        Row: {
          atualizado_em: string | null
          dados: Json
          id: string
        }
        Insert: {
          atualizado_em?: string | null
          dados: Json
          id?: string
        }
        Update: {
          atualizado_em?: string | null
          dados?: Json
          id?: string
        }
        Relationships: []
      }
      napista_credentials: {
        Row: {
          access_token: string | null
          expires_at: string | null
          id: string
          refresh_token: string | null
          seller_id: string | null
          updated_at: string | null
        }
        Insert: {
          access_token?: string | null
          expires_at?: string | null
          id?: string
          refresh_token?: string | null
          seller_id?: string | null
          updated_at?: string | null
        }
        Update: {
          access_token?: string | null
          expires_at?: string | null
          id?: string
          refresh_token?: string | null
          seller_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      napista_mapeamento_veiculos: {
        Row: {
          candidatos_modelo: Json | null
          candidatos_versao: Json | null
          codigo_cambio: string | null
          codigo_combustivel: string | null
          codigo_cor: string | null
          confianca_marca: number | null
          confianca_modelo: number | null
          confianca_versao: number | null
          confirmado_manualmente: boolean | null
          created_at: string | null
          erro_msg: string | null
          id: string
          napista_marca_id: string | null
          napista_modelo_id: string | null
          napista_offer_id: string | null
          napista_version_id: string | null
          status_sincronizacao: string | null
          updated_at: string | null
          veiculo_id: string
        }
        Insert: {
          candidatos_modelo?: Json | null
          candidatos_versao?: Json | null
          codigo_cambio?: string | null
          codigo_combustivel?: string | null
          codigo_cor?: string | null
          confianca_marca?: number | null
          confianca_modelo?: number | null
          confianca_versao?: number | null
          confirmado_manualmente?: boolean | null
          created_at?: string | null
          erro_msg?: string | null
          id?: string
          napista_marca_id?: string | null
          napista_modelo_id?: string | null
          napista_offer_id?: string | null
          napista_version_id?: string | null
          status_sincronizacao?: string | null
          updated_at?: string | null
          veiculo_id: string
        }
        Update: {
          candidatos_modelo?: Json | null
          candidatos_versao?: Json | null
          codigo_cambio?: string | null
          codigo_combustivel?: string | null
          codigo_cor?: string | null
          confianca_marca?: number | null
          confianca_modelo?: number | null
          confianca_versao?: number | null
          confirmado_manualmente?: boolean | null
          created_at?: string | null
          erro_msg?: string | null
          id?: string
          napista_marca_id?: string | null
          napista_modelo_id?: string | null
          napista_offer_id?: string | null
          napista_version_id?: string | null
          status_sincronizacao?: string | null
          updated_at?: string | null
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'napista_mapeamento_veiculos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: true
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'napista_mapeamento_veiculos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: true
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      napista_marcas: {
        Row: {
          atualizado_em: string | null
          id: string
          nome: string
        }
        Insert: {
          atualizado_em?: string | null
          id: string
          nome: string
        }
        Update: {
          atualizado_em?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      napista_modelos: {
        Row: {
          atualizado_em: string | null
          id: string
          marca_id: string
          nome: string
        }
        Insert: {
          atualizado_em?: string | null
          id: string
          marca_id: string
          nome: string
        }
        Update: {
          atualizado_em?: string | null
          id?: string
          marca_id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: 'napista_modelos_marca_id_fkey'
            columns: ['marca_id']
            isOneToOne: false
            referencedRelation: 'napista_marcas'
            referencedColumns: ['id']
          },
        ]
      }
      napista_versoes: {
        Row: {
          atualizado_em: string | null
          id: string
          marca_id: string
          model_year: number | null
          modelo_id: string
          nome: string
        }
        Insert: {
          atualizado_em?: string | null
          id: string
          marca_id: string
          model_year?: number | null
          modelo_id: string
          nome: string
        }
        Update: {
          atualizado_em?: string | null
          id?: string
          marca_id?: string
          model_year?: number | null
          modelo_id?: string
          nome?: string
        }
        Relationships: []
      }
      notas_fiscais: {
        Row: {
          cliente_cpf_cnpj: string | null
          cliente_nome: string | null
          cofins: number | null
          created_at: string | null
          data_venda: string | null
          icms: number | null
          id: string
          numero_nota: string | null
          pdf_url: string | null
          pis: number | null
          status: string | null
          valor_liquido: number | null
          valor_venda: number | null
          veiculo_id: string | null
        }
        Insert: {
          cliente_cpf_cnpj?: string | null
          cliente_nome?: string | null
          cofins?: number | null
          created_at?: string | null
          data_venda?: string | null
          icms?: number | null
          id?: string
          numero_nota?: string | null
          pdf_url?: string | null
          pis?: number | null
          status?: string | null
          valor_liquido?: number | null
          valor_venda?: number | null
          veiculo_id?: string | null
        }
        Update: {
          cliente_cpf_cnpj?: string | null
          cliente_nome?: string | null
          cofins?: number | null
          created_at?: string | null
          data_venda?: string | null
          icms?: number | null
          id?: string
          numero_nota?: string | null
          pdf_url?: string | null
          pis?: number | null
          status?: string | null
          valor_liquido?: number | null
          valor_venda?: number | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notas_fiscais_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'notas_fiscais_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      notificacoes: {
        Row: {
          created_at: string
          id: string
          lida: boolean
          mensagem: string
          tipo: string
          titulo: string
          usuario_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          lida?: boolean
          mensagem: string
          tipo: string
          titulo: string
          usuario_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          lida?: boolean
          mensagem?: string
          tipo?: string
          titulo?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notificacoes_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      pages: {
        Row: {
          atualizado_em: string | null
          autor_id: string | null
          canonical_url: string | null
          conteudo: string | null
          criado_em: string | null
          data_agendamento: string | null
          descricao_interna: string | null
          h1_pagina: string | null
          ia_confidence: string | null
          ia_generated: boolean | null
          id: string
          image_prompt: string | null
          imagem_destaque_url: string | null
          indice_google: boolean | null
          keyword: string | null
          meta_description: string | null
          meta_title: string | null
          notas_internas: string | null
          og_description: string | null
          og_image_url: string | null
          og_title: string | null
          ordem_menu: number | null
          palavras_chave_principais: Json | null
          requires_review: boolean | null
          robots_meta: string | null
          schema_markup: string | null
          slug: string
          status_publicacao: string | null
          template: string | null
          titulo: string
          url_path: string | null
          visibilidade: string | null
          visualizacoes: number | null
        }
        Insert: {
          atualizado_em?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          descricao_interna?: string | null
          h1_pagina?: string | null
          ia_confidence?: string | null
          ia_generated?: boolean | null
          id?: string
          image_prompt?: string | null
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          keyword?: string | null
          meta_description?: string | null
          meta_title?: string | null
          notas_internas?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          ordem_menu?: number | null
          palavras_chave_principais?: Json | null
          requires_review?: boolean | null
          robots_meta?: string | null
          schema_markup?: string | null
          slug: string
          status_publicacao?: string | null
          template?: string | null
          titulo: string
          url_path?: string | null
          visibilidade?: string | null
          visualizacoes?: number | null
        }
        Update: {
          atualizado_em?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          descricao_interna?: string | null
          h1_pagina?: string | null
          ia_confidence?: string | null
          ia_generated?: boolean | null
          id?: string
          image_prompt?: string | null
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          keyword?: string | null
          meta_description?: string | null
          meta_title?: string | null
          notas_internas?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          ordem_menu?: number | null
          palavras_chave_principais?: Json | null
          requires_review?: boolean | null
          robots_meta?: string | null
          schema_markup?: string | null
          slug?: string
          status_publicacao?: string | null
          template?: string | null
          titulo?: string
          url_path?: string | null
          visibilidade?: string | null
          visualizacoes?: number | null
        }
        Relationships: []
      }
      pages_versions: {
        Row: {
          acao: string | null
          autor_id: string | null
          canonical_url: string | null
          conteudo: string | null
          criado_em: string | null
          data_agendamento: string | null
          descricao_interna: string | null
          h1_pagina: string | null
          id: string
          imagem_destaque_url: string | null
          indice_google: boolean | null
          meta_description: string | null
          meta_title: string | null
          og_description: string | null
          og_image_url: string | null
          og_title: string | null
          ordem_menu: number | null
          page_id: string
          palavras_chave_principais: Json | null
          resumo_mudancas: Json | null
          robots_meta: string | null
          schema_markup: string | null
          slug: string | null
          status_publicacao: string | null
          template: string | null
          titulo: string | null
          visibilidade: string | null
        }
        Insert: {
          acao?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          descricao_interna?: string | null
          h1_pagina?: string | null
          id?: string
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          meta_description?: string | null
          meta_title?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          ordem_menu?: number | null
          page_id: string
          palavras_chave_principais?: Json | null
          resumo_mudancas?: Json | null
          robots_meta?: string | null
          schema_markup?: string | null
          slug?: string | null
          status_publicacao?: string | null
          template?: string | null
          titulo?: string | null
          visibilidade?: string | null
        }
        Update: {
          acao?: string | null
          autor_id?: string | null
          canonical_url?: string | null
          conteudo?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          descricao_interna?: string | null
          h1_pagina?: string | null
          id?: string
          imagem_destaque_url?: string | null
          indice_google?: boolean | null
          meta_description?: string | null
          meta_title?: string | null
          og_description?: string | null
          og_image_url?: string | null
          og_title?: string | null
          ordem_menu?: number | null
          page_id?: string
          palavras_chave_principais?: Json | null
          resumo_mudancas?: Json | null
          robots_meta?: string | null
          schema_markup?: string | null
          slug?: string | null
          status_publicacao?: string | null
          template?: string | null
          titulo?: string | null
          visibilidade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'pages_versions_page_id_fkey'
            columns: ['page_id']
            isOneToOne: false
            referencedRelation: 'pages'
            referencedColumns: ['id']
          },
        ]
      }
      parametros_avaliacao: {
        Row: {
          ajuste_percentual: number | null
          ativo: boolean | null
          condicao: string | null
          created_at: string | null
          id: string
          parametro: string
        }
        Insert: {
          ajuste_percentual?: number | null
          ativo?: boolean | null
          condicao?: string | null
          created_at?: string | null
          id?: string
          parametro: string
        }
        Update: {
          ajuste_percentual?: number | null
          ativo?: boolean | null
          condicao?: string | null
          created_at?: string | null
          id?: string
          parametro?: string
        }
        Relationships: []
      }
      plataformas: {
        Row: {
          ativo: boolean | null
          cor: string | null
          created_at: string | null
          icone: string | null
          id: string
          nome: string
          slug: string
        }
        Insert: {
          ativo?: boolean | null
          cor?: string | null
          created_at?: string | null
          icone?: string | null
          id?: string
          nome: string
          slug: string
        }
        Update: {
          ativo?: boolean | null
          cor?: string | null
          created_at?: string | null
          icone?: string | null
          id?: string
          nome?: string
          slug?: string
        }
        Relationships: []
      }
      r2_migration_log: {
        Row: {
          bucket: string
          error_message: string | null
          file_path: string
          id: string
          migrated_at: string | null
          status: string
        }
        Insert: {
          bucket: string
          error_message?: string | null
          file_path: string
          id?: string
          migrated_at?: string | null
          status?: string
        }
        Update: {
          bucket?: string
          error_message?: string | null
          file_path?: string
          id?: string
          migrated_at?: string | null
          status?: string
        }
        Relationships: []
      }
      r2_migration_progress: {
        Row: {
          bucket: string
          completed_at: string | null
          error_message: string | null
          file_path: string
          id: string
          started_at: string | null
          status: string
        }
        Insert: {
          bucket: string
          completed_at?: string | null
          error_message?: string | null
          file_path: string
          id?: string
          started_at?: string | null
          status?: string
        }
        Update: {
          bucket?: string
          completed_at?: string | null
          error_message?: string | null
          file_path?: string
          id?: string
          started_at?: string | null
          status?: string
        }
        Relationships: []
      }
      setores: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      simulacoes: {
        Row: {
          cliente_cpf: string | null
          cliente_nome: string | null
          cliente_telefone: string | null
          created_at: string | null
          entrada_percentual: number | null
          id: string
          prazo_meses: number | null
          prestacao_mensal: number | null
          status: string | null
          taxa_juros: number | null
          valor_carro: number | null
          veiculo_id: string | null
        }
        Insert: {
          cliente_cpf?: string | null
          cliente_nome?: string | null
          cliente_telefone?: string | null
          created_at?: string | null
          entrada_percentual?: number | null
          id?: string
          prazo_meses?: number | null
          prestacao_mensal?: number | null
          status?: string | null
          taxa_juros?: number | null
          valor_carro?: number | null
          veiculo_id?: string | null
        }
        Update: {
          cliente_cpf?: string | null
          cliente_nome?: string | null
          cliente_telefone?: string | null
          created_at?: string | null
          entrada_percentual?: number | null
          id?: string
          prazo_meses?: number | null
          prestacao_mensal?: number | null
          status?: string | null
          taxa_juros?: number | null
          valor_carro?: number | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'simulacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'simulacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      site_banners: {
        Row: {
          ativo: boolean | null
          botao_link: string | null
          botao_texto: string | null
          created_at: string | null
          id: string
          imagem_url: string | null
          ordem: number | null
          texto: string | null
          titulo: string | null
        }
        Insert: {
          ativo?: boolean | null
          botao_link?: string | null
          botao_texto?: string | null
          created_at?: string | null
          id?: string
          imagem_url?: string | null
          ordem?: number | null
          texto?: string | null
          titulo?: string | null
        }
        Update: {
          ativo?: boolean | null
          botao_link?: string | null
          botao_texto?: string | null
          created_at?: string | null
          id?: string
          imagem_url?: string | null
          ordem?: number | null
          texto?: string | null
          titulo?: string | null
        }
        Relationships: []
      }
      site_configuracoes: {
        Row: {
          chave: string
          id: string
          updated_at: string | null
          valor: Json | null
        }
        Insert: {
          chave: string
          id?: string
          updated_at?: string | null
          valor?: Json | null
        }
        Update: {
          chave?: string
          id?: string
          updated_at?: string | null
          valor?: Json | null
        }
        Relationships: []
      }
      site_depoimentos: {
        Row: {
          created_at: string | null
          estrelas: number | null
          foto_url: string | null
          id: string
          nome_cliente: string | null
          publicado: boolean | null
          texto: string | null
          tipo: string | null
          verificado: boolean | null
        }
        Insert: {
          created_at?: string | null
          estrelas?: number | null
          foto_url?: string | null
          id?: string
          nome_cliente?: string | null
          publicado?: boolean | null
          texto?: string | null
          tipo?: string | null
          verificado?: boolean | null
        }
        Update: {
          created_at?: string | null
          estrelas?: number | null
          foto_url?: string | null
          id?: string
          nome_cliente?: string | null
          publicado?: boolean | null
          texto?: string | null
          tipo?: string | null
          verificado?: boolean | null
        }
        Relationships: []
      }
      social_comments: {
        Row: {
          comment_id: string
          created_at: string
          from_id: string
          from_name: string
          id: string
          is_replied: boolean | null
          message: string
          platform: string
          post_id: string
        }
        Insert: {
          comment_id: string
          created_at?: string
          from_id: string
          from_name: string
          id?: string
          is_replied?: boolean | null
          message: string
          platform: string
          post_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          from_id?: string
          from_name?: string
          id?: string
          is_replied?: boolean | null
          message?: string
          platform?: string
          post_id?: string
        }
        Relationships: []
      }
      social_configuracoes: {
        Row: {
          ai_system_prompt: string | null
          created_at: string | null
          facebook_page_id: string | null
          facebook_token: string | null
          id: string
          instagram_token: string | null
          updated_at: string | null
          whatsapp_number: string | null
        }
        Insert: {
          ai_system_prompt?: string | null
          created_at?: string | null
          facebook_page_id?: string | null
          facebook_token?: string | null
          id?: string
          instagram_token?: string | null
          updated_at?: string | null
          whatsapp_number?: string | null
        }
        Update: {
          ai_system_prompt?: string | null
          created_at?: string | null
          facebook_page_id?: string | null
          facebook_token?: string | null
          id?: string
          instagram_token?: string | null
          updated_at?: string | null
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          content_type: string | null
          criado_em: string | null
          data_agendamento: string | null
          erro_msg: string | null
          publicado_em: string | null
          id: string
          imagem: string | null
          redes: Json
          status: string | null
          texto: string | null
          veiculo_id: string | null
          midias: Json
          formato: string | null
          rede: string | null
          origem: string | null
          ciclo: number
          tentativas: number
          post_externo_ids: Json
          publicando_em: string | null
        }
        Insert: {
          content_type?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          erro_msg?: string | null
          publicado_em?: string | null
          id?: string
          imagem?: string | null
          redes: Json
          status?: string | null
          texto?: string | null
          veiculo_id?: string | null
          midias?: Json
          formato?: string | null
          rede?: string | null
          origem?: string | null
          ciclo?: number
          tentativas?: number
          post_externo_ids?: Json
          publicando_em?: string | null
        }
        Update: {
          content_type?: string | null
          criado_em?: string | null
          data_agendamento?: string | null
          erro_msg?: string | null
          publicado_em?: string | null
          id?: string
          imagem?: string | null
          redes?: Json
          status?: string | null
          texto?: string | null
          veiculo_id?: string | null
          midias?: Json
          formato?: string | null
          rede?: string | null
          origem?: string | null
          ciclo?: number
          tentativas?: number
          post_externo_ids?: Json
          publicando_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'social_posts_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'social_posts_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      sync_control: {
        Row: {
          current_offset: number | null
          sync_key: string
          updated_at: string | null
        }
        Insert: {
          current_offset?: number | null
          sync_key: string
          updated_at?: string | null
        }
        Update: {
          current_offset?: number | null
          sync_key?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      sync_log: {
        Row: {
          acao: string
          created_at: string | null
          id: string
          item_id: string | null
          mensagem: string | null
          metadata: Json | null
          plataforma_id: string
          status: string
          veiculo_id: string | null
        }
        Insert: {
          acao: string
          created_at?: string | null
          id?: string
          item_id?: string | null
          mensagem?: string | null
          metadata?: Json | null
          plataforma_id: string
          status: string
          veiculo_id?: string | null
        }
        Update: {
          acao?: string
          created_at?: string | null
          id?: string
          item_id?: string | null
          mensagem?: string | null
          metadata?: Json | null
          plataforma_id?: string
          status?: string
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'sync_log_plataforma_id_fkey'
            columns: ['plataforma_id']
            isOneToOne: false
            referencedRelation: 'plataformas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sync_log_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'sync_log_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      system_directives: {
        Row: {
          active: boolean
          content: string
          created_at: string
          id: string
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          content: string
          created_at?: string
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          content?: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      usuario_setores: {
        Row: {
          setor_id: string
          usuario_id: string
        }
        Insert: {
          setor_id: string
          usuario_id: string
        }
        Update: {
          setor_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'usuario_setores_setor_id_fkey'
            columns: ['setor_id']
            isOneToOne: false
            referencedRelation: 'setores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'usuario_setores_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      usuarios: {
        Row: {
          ativo: boolean | null
          bio: string | null
          created_at: string | null
          email: string
          especialidade: string | null
          foto_url: string | null
          id: string
          modulos: string[] | null
          nivel: string | null
          nome: string
          role: string | null
          ultimo_acesso: string | null
        }
        Insert: {
          ativo?: boolean | null
          bio?: string | null
          created_at?: string | null
          email: string
          especialidade?: string | null
          foto_url?: string | null
          id?: string
          modulos?: string[] | null
          nivel?: string | null
          nome: string
          role?: string | null
          ultimo_acesso?: string | null
        }
        Update: {
          ativo?: boolean | null
          bio?: string | null
          created_at?: string | null
          email?: string
          especialidade?: string | null
          foto_url?: string | null
          id?: string
          modulos?: string[] | null
          nivel?: string | null
          nome?: string
          role?: string | null
          ultimo_acesso?: string | null
        }
        Relationships: []
      }
      vagas: {
        Row: {
          ativa: boolean
          created_at: string
          descricao: string | null
          id: string
          imagem_url: string | null
          palavras_chave: string | null
          resumo_redes: string | null
          slug: string | null
          titulo: string
          updated_at: string
        }
        Insert: {
          ativa?: boolean
          created_at?: string
          descricao?: string | null
          id?: string
          imagem_url?: string | null
          palavras_chave?: string | null
          resumo_redes?: string | null
          slug?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          ativa?: boolean
          created_at?: string
          descricao?: string | null
          id?: string
          imagem_url?: string | null
          palavras_chave?: string | null
          resumo_redes?: string | null
          slug?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      veiculo_criativos: {
        Row: {
          criado_em: string
          criado_por: string | null
          foto_origem_url: string
          id: string
          imagem_url: string
          template_slug: string
          veiculo_id: string
          formato: string | null
          origem: string | null
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          foto_origem_url: string
          id?: string
          imagem_url: string
          template_slug: string
          veiculo_id: string
          formato?: string | null
          origem?: string | null
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          foto_origem_url?: string
          id?: string
          imagem_url?: string
          template_slug?: string
          veiculo_id?: string
          formato?: string | null
          origem?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'veiculo_criativos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'veiculo_criativos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      veiculos: {
        Row: {
          ad_types: Json | null
          adaptado_deficientes: string | null
          alienado: string | null
          alterado_em: string | null
          alterado_por: string | null
          ano_fabricacao: number | null
          ano_modelo: number | null
          blindado: string | null
          busca_normalizada: string | null
          cambio: string | null
          caracteristicas: Json | null
          categoria: string | null
          categoria_sintetica: string | null
          chassi: string | null
          chassi_completo: string | null
          cilindrada: number | null
          cliques_whatsapp: number | null
          codigo_fipe: string | null
          combustivel: string | null
          combustivel_sintetico: string | null
          cor: string | null
          created_at: string | null
          data_venda: string | null
          data_devolucao: string | null
          entrada_estoque_em: string | null
          descricao: string | null
          descricao_webmotors: string | null
          destaque: boolean | null
          diferenciais: Json | null
          direcao: string | null
          elegivel_portais: boolean | null
          em_preparacao: boolean | null
          exibir_no_site: boolean | null
          final_placa: string | null
          fipe_ref: string | null
          fotos: Json | null
          fotos_criativo: Json | null
          criativo_gerado_em: string | null
          criativo_dados: Json | null
          garantia: boolean | null
          garantia_fabrica: string | null
          id: string
          info_personalizadas: Json | null
          ipva_pago: boolean | null
          is_consignado: boolean | null
          is_zero_km: boolean | null
          laudo_cautelar: boolean | null
          licenciado: string | null
          marca: string
          mes_referencia: string | null
          mesma_obs_classificados: boolean | null
          ml_listing_type: string | null
          modelo: string
          nao_exibir_km: boolean | null
          notas_internas: string | null
          placa: string | null
          portas: number | null
          lugares: number | null
          preco_classificados: number | null
          preco_minimo: number | null
          preco_revenda: number | null
          preco_venda: number | null
          proprietario_bairro: string | null
          proprietario_cep: string | null
          proprietario_cidade: string | null
          proprietario_complemento: string | null
          proprietario_cpf: string | null
          proprietario_data_nascimento: string | null
          proprietario_email: string | null
          proprietario_estado: string | null
          proprietario_estado_civil: string | null
          proprietario_idade: string | null
          proprietario_logradouro: string | null
          proprietario_mae: string | null
          proprietario_nome: string | null
          proprietario_numero: string | null
          proprietario_rg: string | null
          proprietario_sexo: string | null
          proprietario_situacao_receita: string | null
          proprietario_situacao_receita_data: string | null
          proprietario_telefone: string | null
          proprietario_telefone_residencial: string | null
          proprietario_telefone_trabalho: string | null
          publicado_icarros: boolean | null
          publicado_mercadolivre: boolean | null
          publicado_napista: boolean | null
          publicado_olx: boolean | null
          publicado_webmotors: boolean | null
          qrcode_url: string | null
          quilometragem: number | null
          renavam: string | null
          requires_review: boolean | null
          responsavel_id: string | null
          revisado_oficina: string | null
          revisoes_concessionaria: string | null
          slug: string | null
          status: string | null
          tag_promocional: string | null
          unico_dono: string | null
          updated_at: string | null
          url_fipe: string | null
          valor_fipe: number | null
          versao: string | null
          video_url: string | null
          videos: Json | null
          visualizacoes_site: number | null
          wm_adaptado_deficiente: boolean | null
          wm_alienado: boolean | null
          wm_blindado: boolean | null
          wm_garantia_fabrica: boolean | null
          wm_ipva_pago: boolean | null
          wm_kit_gas: boolean | null
          wm_licenciado: boolean | null
          wm_revisado_oficina: boolean | null
          wm_revisoes_concessionaria: boolean | null
          wm_unico_dono: boolean | null
          wm_veiculo_troca: boolean | null
        }
        Insert: {
          ad_types?: Json | null
          adaptado_deficientes?: string | null
          alienado?: string | null
          alterado_em?: string | null
          alterado_por?: string | null
          ano_fabricacao?: number | null
          ano_modelo?: number | null
          blindado?: string | null
          busca_normalizada?: string | null
          cambio?: string | null
          caracteristicas?: Json | null
          categoria?: string | null
          categoria_sintetica?: string | null
          chassi?: string | null
          chassi_completo?: string | null
          cilindrada?: number | null
          cliques_whatsapp?: number | null
          codigo_fipe?: string | null
          combustivel?: string | null
          combustivel_sintetico?: string | null
          cor?: string | null
          created_at?: string | null
          data_venda?: string | null
          data_devolucao?: string | null
          entrada_estoque_em?: string | null
          descricao?: string | null
          descricao_webmotors?: string | null
          destaque?: boolean | null
          diferenciais?: Json | null
          direcao?: string | null
          elegivel_portais?: boolean | null
          em_preparacao?: boolean | null
          exibir_no_site?: boolean | null
          final_placa?: string | null
          fipe_ref?: string | null
          fotos?: Json | null
          fotos_criativo?: Json | null
          criativo_gerado_em?: string | null
          criativo_dados?: Json | null
          garantia?: boolean | null
          garantia_fabrica?: string | null
          id?: string
          info_personalizadas?: Json | null
          ipva_pago?: boolean | null
          is_consignado?: boolean | null
          is_zero_km?: boolean | null
          laudo_cautelar?: boolean | null
          licenciado?: string | null
          marca: string
          mes_referencia?: string | null
          mesma_obs_classificados?: boolean | null
          ml_listing_type?: string | null
          modelo: string
          nao_exibir_km?: boolean | null
          notas_internas?: string | null
          placa?: string | null
          portas?: number | null
          lugares?: number | null
          preco_classificados?: number | null
          preco_minimo?: number | null
          preco_revenda?: number | null
          preco_venda?: number | null
          proprietario_bairro?: string | null
          proprietario_cep?: string | null
          proprietario_cidade?: string | null
          proprietario_complemento?: string | null
          proprietario_cpf?: string | null
          proprietario_data_nascimento?: string | null
          proprietario_email?: string | null
          proprietario_estado?: string | null
          proprietario_estado_civil?: string | null
          proprietario_idade?: string | null
          proprietario_logradouro?: string | null
          proprietario_mae?: string | null
          proprietario_nome?: string | null
          proprietario_numero?: string | null
          proprietario_rg?: string | null
          proprietario_sexo?: string | null
          proprietario_situacao_receita?: string | null
          proprietario_situacao_receita_data?: string | null
          proprietario_telefone?: string | null
          proprietario_telefone_residencial?: string | null
          proprietario_telefone_trabalho?: string | null
          publicado_icarros?: boolean | null
          publicado_mercadolivre?: boolean | null
          publicado_napista?: boolean | null
          publicado_olx?: boolean | null
          publicado_webmotors?: boolean | null
          qrcode_url?: string | null
          quilometragem?: number | null
          renavam?: string | null
          requires_review?: boolean | null
          responsavel_id?: string | null
          revisado_oficina?: string | null
          revisoes_concessionaria?: string | null
          slug?: string | null
          status?: string | null
          tag_promocional?: string | null
          unico_dono?: string | null
          updated_at?: string | null
          url_fipe?: string | null
          valor_fipe?: number | null
          versao?: string | null
          video_url?: string | null
          videos?: Json | null
          visualizacoes_site?: number | null
          wm_adaptado_deficiente?: boolean | null
          wm_alienado?: boolean | null
          wm_blindado?: boolean | null
          wm_garantia_fabrica?: boolean | null
          wm_ipva_pago?: boolean | null
          wm_kit_gas?: boolean | null
          wm_licenciado?: boolean | null
          wm_revisado_oficina?: boolean | null
          wm_revisoes_concessionaria?: boolean | null
          wm_unico_dono?: boolean | null
          wm_veiculo_troca?: boolean | null
        }
        Update: {
          ad_types?: Json | null
          adaptado_deficientes?: string | null
          alienado?: string | null
          alterado_em?: string | null
          alterado_por?: string | null
          ano_fabricacao?: number | null
          ano_modelo?: number | null
          blindado?: string | null
          busca_normalizada?: string | null
          cambio?: string | null
          caracteristicas?: Json | null
          categoria?: string | null
          categoria_sintetica?: string | null
          chassi?: string | null
          chassi_completo?: string | null
          cilindrada?: number | null
          cliques_whatsapp?: number | null
          codigo_fipe?: string | null
          combustivel?: string | null
          combustivel_sintetico?: string | null
          cor?: string | null
          created_at?: string | null
          data_venda?: string | null
          data_devolucao?: string | null
          entrada_estoque_em?: string | null
          descricao?: string | null
          descricao_webmotors?: string | null
          destaque?: boolean | null
          diferenciais?: Json | null
          direcao?: string | null
          elegivel_portais?: boolean | null
          em_preparacao?: boolean | null
          exibir_no_site?: boolean | null
          final_placa?: string | null
          fipe_ref?: string | null
          fotos?: Json | null
          fotos_criativo?: Json | null
          criativo_gerado_em?: string | null
          criativo_dados?: Json | null
          garantia?: boolean | null
          garantia_fabrica?: string | null
          id?: string
          info_personalizadas?: Json | null
          ipva_pago?: boolean | null
          is_consignado?: boolean | null
          is_zero_km?: boolean | null
          laudo_cautelar?: boolean | null
          licenciado?: string | null
          marca?: string
          mes_referencia?: string | null
          mesma_obs_classificados?: boolean | null
          ml_listing_type?: string | null
          modelo?: string
          nao_exibir_km?: boolean | null
          notas_internas?: string | null
          placa?: string | null
          portas?: number | null
          lugares?: number | null
          preco_classificados?: number | null
          preco_minimo?: number | null
          preco_revenda?: number | null
          preco_venda?: number | null
          proprietario_bairro?: string | null
          proprietario_cep?: string | null
          proprietario_cidade?: string | null
          proprietario_complemento?: string | null
          proprietario_cpf?: string | null
          proprietario_data_nascimento?: string | null
          proprietario_email?: string | null
          proprietario_estado?: string | null
          proprietario_estado_civil?: string | null
          proprietario_idade?: string | null
          proprietario_logradouro?: string | null
          proprietario_mae?: string | null
          proprietario_nome?: string | null
          proprietario_numero?: string | null
          proprietario_rg?: string | null
          proprietario_sexo?: string | null
          proprietario_situacao_receita?: string | null
          proprietario_situacao_receita_data?: string | null
          proprietario_telefone?: string | null
          proprietario_telefone_residencial?: string | null
          proprietario_telefone_trabalho?: string | null
          publicado_icarros?: boolean | null
          publicado_mercadolivre?: boolean | null
          publicado_napista?: boolean | null
          publicado_olx?: boolean | null
          publicado_webmotors?: boolean | null
          qrcode_url?: string | null
          quilometragem?: number | null
          renavam?: string | null
          requires_review?: boolean | null
          responsavel_id?: string | null
          revisado_oficina?: string | null
          revisoes_concessionaria?: string | null
          slug?: string | null
          status?: string | null
          tag_promocional?: string | null
          unico_dono?: string | null
          updated_at?: string | null
          url_fipe?: string | null
          valor_fipe?: number | null
          versao?: string | null
          video_url?: string | null
          videos?: Json | null
          visualizacoes_site?: number | null
          wm_adaptado_deficiente?: boolean | null
          wm_alienado?: boolean | null
          wm_blindado?: boolean | null
          wm_garantia_fabrica?: boolean | null
          wm_ipva_pago?: boolean | null
          wm_kit_gas?: boolean | null
          wm_licenciado?: boolean | null
          wm_revisado_oficina?: boolean | null
          wm_revisoes_concessionaria?: boolean | null
          wm_unico_dono?: boolean | null
          wm_veiculo_troca?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: 'veiculos_alterado_por_fkey'
            columns: ['alterado_por']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'veiculos_responsavel_id_fkey'
            columns: ['responsavel_id']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      veiculos_cache: {
        Row: {
          ano_fab: string | null
          ano_modelo: string | null
          categoria: string | null
          categoria_sintetica: string | null
          chassi: string | null
          chassi_completo: string | null
          codigo_fipe: string | null
          combustivel: string | null
          combustivel_sintetico: string | null
          cor: string | null
          created_at: string
          historico_fipe: Json | null
          marca: string | null
          mes_referencia: string | null
          modelo: string | null
          placa: string
          preco_fipe: number | null
          renavam: string | null
          updated_at: string
          url_fipe: string | null
          versao: string | null
        }
        Insert: {
          ano_fab?: string | null
          ano_modelo?: string | null
          categoria?: string | null
          categoria_sintetica?: string | null
          chassi?: string | null
          chassi_completo?: string | null
          codigo_fipe?: string | null
          combustivel?: string | null
          combustivel_sintetico?: string | null
          cor?: string | null
          created_at?: string
          historico_fipe?: Json | null
          marca?: string | null
          mes_referencia?: string | null
          modelo?: string | null
          placa: string
          preco_fipe?: number | null
          renavam?: string | null
          updated_at?: string
          url_fipe?: string | null
          versao?: string | null
        }
        Update: {
          ano_fab?: string | null
          ano_modelo?: string | null
          categoria?: string | null
          categoria_sintetica?: string | null
          chassi?: string | null
          chassi_completo?: string | null
          codigo_fipe?: string | null
          combustivel?: string | null
          combustivel_sintetico?: string | null
          cor?: string | null
          created_at?: string
          historico_fipe?: Json | null
          marca?: string | null
          mes_referencia?: string | null
          modelo?: string | null
          placa?: string
          preco_fipe?: number | null
          renavam?: string | null
          updated_at?: string
          url_fipe?: string | null
          versao?: string | null
        }
        Relationships: []
      }
      veiculos_modelo_versao_backup_fase4: {
        Row: {
          backed_up_at: string | null
          modelo_original: string | null
          placa: string | null
          veiculo_id: string
          versao_original: string | null
        }
        Insert: {
          backed_up_at?: string | null
          modelo_original?: string | null
          placa?: string | null
          veiculo_id: string
          versao_original?: string | null
        }
        Update: {
          backed_up_at?: string | null
          modelo_original?: string | null
          placa?: string | null
          veiculo_id?: string
          versao_original?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'veiculos_modelo_versao_backup_fase4_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: true
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'veiculos_modelo_versao_backup_fase4_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: true
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      whatsapp_mensagens_processadas: {
        Row: {
          created_at: string | null
          wamid: string
        }
        Insert: {
          created_at?: string | null
          wamid: string
        }
        Update: {
          created_at?: string | null
          wamid?: string
        }
        Relationships: []
      }
      whatsapp_templates: {
        Row: {
          categoria: string
          corpo: string | null
          created_at: string | null
          id: string
          idioma: string | null
          meta_account_id: string | null
          meta_data: Json | null
          nome: string
          status: string | null
          variaveis: Json | null
        }
        Insert: {
          categoria: string
          corpo?: string | null
          created_at?: string | null
          id?: string
          idioma?: string | null
          meta_account_id?: string | null
          meta_data?: Json | null
          nome: string
          status?: string | null
          variaveis?: Json | null
        }
        Update: {
          categoria?: string
          corpo?: string | null
          created_at?: string | null
          id?: string
          idioma?: string | null
          meta_account_id?: string | null
          meta_data?: Json | null
          nome?: string
          status?: string | null
          variaveis?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: 'whatsapp_templates_meta_account_id_fkey'
            columns: ['meta_account_id']
            isOneToOne: false
            referencedRelation: 'meta_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'whatsapp_templates_meta_account_id_fkey'
            columns: ['meta_account_id']
            isOneToOne: false
            referencedRelation: 'meta_accounts_a_vencer'
            referencedColumns: ['id']
          },
        ]
      }
      wm_cambios: {
        Row: {
          codigo_wm: string | null
          created_at: string | null
          id: string
          nome_crm: string | null
          nome_wm: string | null
        }
        Insert: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Update: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Relationships: []
      }
      wm_combustiveis: {
        Row: {
          codigo_wm: string | null
          created_at: string | null
          id: string
          nome_crm: string | null
          nome_wm: string | null
        }
        Insert: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Update: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Relationships: []
      }
      wm_cores: {
        Row: {
          codigo_wm: string | null
          created_at: string | null
          id: string
          nome_crm: string
          nome_wm: string | null
        }
        Insert: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm: string
          nome_wm?: string | null
        }
        Update: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string
          nome_wm?: string | null
        }
        Relationships: []
      }
      wm_mapeamento_veiculos: {
        Row: {
          ano_modelo_override_wm: number | null
          candidatos_modelo: Json | null
          candidatos_versao: Json | null
          codigo_anuncio_wm: string | null
          codigo_cambio_wm: string | null
          codigo_combustivel_wm: string | null
          codigo_cor_wm: string | null
          codigo_marca_wm: string | null
          codigo_modalidade_wm: string | null
          codigo_modelo_wm: string | null
          codigo_versao_wm: string | null
          confianca_marca: number | null
          confianca_modelo: number | null
          confianca_versao: number | null
          confirmado_manualmente: boolean | null
          created_at: string | null
          erro_msg: string | null
          id: string
          status_sincronizacao: string | null
          ultima_resposta_xml: string | null
          updated_at: string | null
          veiculo_id: string | null
        }
        Insert: {
          ano_modelo_override_wm?: number | null
          candidatos_modelo?: Json | null
          candidatos_versao?: Json | null
          codigo_anuncio_wm?: string | null
          codigo_cambio_wm?: string | null
          codigo_combustivel_wm?: string | null
          codigo_cor_wm?: string | null
          codigo_marca_wm?: string | null
          codigo_modalidade_wm?: string | null
          codigo_modelo_wm?: string | null
          codigo_versao_wm?: string | null
          confianca_marca?: number | null
          confianca_modelo?: number | null
          confianca_versao?: number | null
          confirmado_manualmente?: boolean | null
          created_at?: string | null
          erro_msg?: string | null
          id?: string
          status_sincronizacao?: string | null
          ultima_resposta_xml?: string | null
          updated_at?: string | null
          veiculo_id?: string | null
        }
        Update: {
          ano_modelo_override_wm?: number | null
          candidatos_modelo?: Json | null
          candidatos_versao?: Json | null
          codigo_anuncio_wm?: string | null
          codigo_cambio_wm?: string | null
          codigo_combustivel_wm?: string | null
          codigo_cor_wm?: string | null
          codigo_marca_wm?: string | null
          codigo_modalidade_wm?: string | null
          codigo_modelo_wm?: string | null
          codigo_versao_wm?: string | null
          confianca_marca?: number | null
          confianca_modelo?: number | null
          confianca_versao?: number | null
          confirmado_manualmente?: boolean | null
          created_at?: string | null
          erro_msg?: string | null
          id?: string
          status_sincronizacao?: string | null
          ultima_resposta_xml?: string | null
          updated_at?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'wm_mapeamento_veiculos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'wm_mapeamento_veiculos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      wm_marcas: {
        Row: {
          codigo_wm: string | null
          created_at: string | null
          id: string
          nome_crm: string
          nome_wm: string | null
        }
        Insert: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm: string
          nome_wm?: string | null
        }
        Update: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string
          nome_wm?: string | null
        }
        Relationships: []
      }
      wm_modalidades: {
        Row: {
          atualizado_em: string | null
          codigo_wm: string | null
          created_at: string | null
          descricao: string | null
          id: string
          quantidade_total: number | null
          quantidade_usados: number | null
          tipo_veiculo: string | null
          updated_at: string | null
          valor: number | null
        }
        Insert: {
          atualizado_em?: string | null
          codigo_wm?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          quantidade_total?: number | null
          quantidade_usados?: number | null
          tipo_veiculo?: string | null
          updated_at?: string | null
          valor?: number | null
        }
        Update: {
          atualizado_em?: string | null
          codigo_wm?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          quantidade_total?: number | null
          quantidade_usados?: number | null
          tipo_veiculo?: string | null
          updated_at?: string | null
          valor?: number | null
        }
        Relationships: []
      }
      wm_modelos: {
        Row: {
          codigo_marca_wm: string | null
          codigo_wm: string | null
          created_at: string | null
          id: string
          nome_crm: string
          nome_wm: string | null
        }
        Insert: {
          codigo_marca_wm?: string | null
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm: string
          nome_wm?: string | null
        }
        Update: {
          codigo_marca_wm?: string | null
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string
          nome_wm?: string | null
        }
        Relationships: []
      }
      wm_opcionais: {
        Row: {
          codigo_wm: string | null
          created_at: string | null
          id: string
          nome_crm: string | null
          nome_wm: string | null
        }
        Insert: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Update: {
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Relationships: []
      }
      wm_sync_test_results: {
        Row: {
          created_at: string | null
          details: Json | null
          id: string
          test_name: string
          test_passed: boolean | null
          validation_errors: string[] | null
          vehicle_profile: string
          webmotors_hash_carro: string | null
          webmotors_status_code: number | null
          webmotors_status_importacao: number | null
          xml_structure: Json | null
          xml_valid: boolean
        }
        Insert: {
          created_at?: string | null
          details?: Json | null
          id?: string
          test_name: string
          test_passed?: boolean | null
          validation_errors?: string[] | null
          vehicle_profile: string
          webmotors_hash_carro?: string | null
          webmotors_status_code?: number | null
          webmotors_status_importacao?: number | null
          xml_structure?: Json | null
          xml_valid?: boolean
        }
        Update: {
          created_at?: string | null
          details?: Json | null
          id?: string
          test_name?: string
          test_passed?: boolean | null
          validation_errors?: string[] | null
          vehicle_profile?: string
          webmotors_hash_carro?: string | null
          webmotors_status_code?: number | null
          webmotors_status_importacao?: number | null
          xml_structure?: Json | null
          xml_valid?: boolean
        }
        Relationships: []
      }
      wm_versoes: {
        Row: {
          codigo_modelo_wm: string | null
          codigo_wm: string | null
          created_at: string | null
          id: string
          nome_crm: string | null
          nome_wm: string | null
        }
        Insert: {
          codigo_modelo_wm?: string | null
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Update: {
          codigo_modelo_wm?: string | null
          codigo_wm?: string | null
          created_at?: string | null
          id?: string
          nome_crm?: string | null
          nome_wm?: string | null
        }
        Relationships: []
      }
      anuncio_mensagens: {
        Row: {
          ativa: boolean
          campanha_id: string
          campanha_nome: string
          criado_em: string
          id: string
          mensagem: string
          plataforma: string
        }
        Insert: {
          ativa?: boolean
          campanha_id: string
          campanha_nome: string
          criado_em?: string
          id?: string
          mensagem: string
          plataforma: string
        }
        Update: {
          ativa?: boolean
          campanha_id?: string
          campanha_nome?: string
          criado_em?: string
          id?: string
          mensagem?: string
          plataforma?: string
        }
        Relationships: []
      }
      compra_venda_andamentos: {
        Row: {
          comprador_id: string
          id: number
          observacao: string | null
          registrado_em: string
          registrado_por: string | null
          situacao: string
          vendedor_id: string
        }
        Insert: {
          comprador_id: string
          id?: number
          observacao?: string | null
          registrado_em?: string
          registrado_por?: string | null
          situacao: string
          vendedor_id: string
        }
        Update: {
          comprador_id?: string
          id?: number
          observacao?: string | null
          registrado_em?: string
          registrado_por?: string | null
          situacao?: string
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'compra_venda_andamentos_comprador_id_fkey'
            columns: ['comprador_id']
            isOneToOne: false
            referencedRelation: 'compra_venda_fichas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compra_venda_andamentos_vendedor_id_fkey'
            columns: ['vendedor_id']
            isOneToOne: false
            referencedRelation: 'compra_venda_fichas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compra_venda_andamentos_registrado_por_fkey'
            columns: ['registrado_por']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
        ]
      }
      compra_venda_fichas: {
        Row: {
          ano: number | null
          atualizado_em: string
          autorizacao_forma: string | null
          autorizado: boolean
          autorizado_em: string | null
          autorizado_por: string | null
          comissao_pct: number | null
          criado_em: string
          criado_por: string | null
          disponibilidade: string | null
          id: string
          km: number | null
          lado: string
          lead_id: string
          marca: string
          modelo: string
          pendencias: string | null
          situacao: string
          valida_ate: string | null
          valor: number | null
          versao: string | null
        }
        Insert: {
          ano?: number | null
          atualizado_em?: string
          autorizacao_forma?: string | null
          autorizado?: boolean
          autorizado_em?: string | null
          autorizado_por?: string | null
          comissao_pct?: number | null
          criado_em?: string
          criado_por?: string | null
          disponibilidade?: string | null
          id?: string
          km?: number | null
          lado: string
          lead_id: string
          marca: string
          modelo: string
          pendencias?: string | null
          situacao?: string
          valida_ate?: string | null
          valor?: number | null
          versao?: string | null
        }
        Update: {
          ano?: number | null
          atualizado_em?: string
          autorizacao_forma?: string | null
          autorizado?: boolean
          autorizado_em?: string | null
          autorizado_por?: string | null
          comissao_pct?: number | null
          criado_em?: string
          criado_por?: string | null
          disponibilidade?: string | null
          id?: string
          km?: number | null
          lado?: string
          lead_id?: string
          marca?: string
          modelo?: string
          pendencias?: string | null
          situacao?: string
          valida_ate?: string | null
          valor?: number | null
          versao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'compra_venda_fichas_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
        ]
      }
      vendas: {
        Row: {
          atualizado_em: string
          cancelada_em: string | null
          criado_em: string
          data_venda: string
          forma_pagamento: string | null
          id: string
          lead_id: string | null
          motivo_sem_lead: string | null
          motivo_texto: string | null
          registrado_por: string | null
          retroativa: boolean
          troca_descricao: string | null
          troca_valor: number | null
          valor_negociado: number | null
          veiculo_descricao: string | null
          veiculo_id: string | null
        }
        Insert: {
          atualizado_em?: string
          cancelada_em?: string | null
          criado_em?: string
          data_venda: string
          forma_pagamento?: string | null
          id?: string
          lead_id?: string | null
          motivo_sem_lead?: string | null
          motivo_texto?: string | null
          registrado_por?: string | null
          retroativa?: boolean
          troca_descricao?: string | null
          troca_valor?: number | null
          valor_negociado?: number | null
          veiculo_descricao?: string | null
          veiculo_id?: string | null
        }
        Update: {
          atualizado_em?: string
          cancelada_em?: string | null
          criado_em?: string
          data_venda?: string
          forma_pagamento?: string | null
          id?: string
          lead_id?: string | null
          motivo_sem_lead?: string | null
          motivo_texto?: string | null
          registrado_por?: string | null
          retroativa?: boolean
          troca_descricao?: string | null
          troca_valor?: number | null
          valor_negociado?: number | null
          veiculo_descricao?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'vendas_lead_id_fkey'
            columns: ['lead_id']
            isOneToOne: false
            referencedRelation: 'leads'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vendas_registrado_por_fkey'
            columns: ['registrado_por']
            isOneToOne: false
            referencedRelation: 'usuarios'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vendas_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      meta_accounts_a_vencer: {
        Row: {
          account_name: string | null
          id: string | null
          platform: string | null
          tempo_restante: string | null
          token_expires_at: string | null
        }
        Insert: {
          account_name?: string | null
          id?: string | null
          platform?: string | null
          tempo_restante?: never
          token_expires_at?: string | null
        }
        Update: {
          account_name?: string | null
          id?: string | null
          platform?: string | null
          tempo_restante?: never
          token_expires_at?: string | null
        }
        Relationships: []
      }
      pendencias_publicacao: {
        Row: {
          candidatos_modelo: Json | null
          candidatos_versao: Json | null
          confianca_marca: number | null
          confianca_modelo: number | null
          confianca_versao: number | null
          erro_msg: string | null
          fotos: Json | null
          marca: string | null
          modelo: string | null
          placa: string | null
          plataforma: string | null
          status: string | null
          updated_at: string | null
          veiculo_id: string | null
          versao: string | null
        }
        Relationships: []
      }
      vw_conversao_anuncios: {
        Row: {
          ad_tier: string | null
          lead_conversions: number | null
          marca: string | null
          modelo: string | null
          platform: string | null
          total_eventos_gtm: number | null
          total_leads: number | null
        }
        Relationships: []
      }
      vw_crm_dashboard: {
        Row: {
          abertas: number | null
          fechadas: number | null
          msg_hoje: number | null
          platform: string | null
          sem_vendedor: number | null
          ultima_hora: number | null
        }
        Relationships: []
      }
      vw_historico_erros_portais: {
        Row: {
          erro_msg: string | null
          marca: string | null
          modelo: string | null
          platform: string | null
          status: string | null
          updated_at: string | null
          veiculo_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'estoque_publicacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'pendencias_publicacao'
            referencedColumns: ['veiculo_id']
          },
          {
            foreignKeyName: 'estoque_publicacoes_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      vw_ml_brand_mapping: {
        Row: {
          brand_ml_id: string | null
          brand_ml_name: string | null
          marca: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      auto_retry_stuck_ml_listings: { Args: never; Returns: undefined }
      cortar_modelo_versao: {
        Args: { texto_modelo: string }
        Returns: {
          modelo: string
          versao: string
        }[]
      }
      get_internal_service_secret: { Args: never; Returns: string }
      get_or_create_conversa: {
        Args: {
          p_cliente_id_externo?: string
          p_cliente_nome?: string
          p_cliente_telefone: string
          p_meta_account_id: string
          p_platform: string
        }
        Returns: string
      }
      get_platform_sync_dashboard: {
        Args: { p_platform: string }
        Returns: Json
      }
      relatorio_funil: {
        Args: { p_fim: string; p_inicio: string }
        Returns: Json
      }
      conciliar_venda: {
        Args: {
          p_data_venda: string
          p_forma_pagamento?: string
          p_lead_id?: string
          p_motivo_sem_lead?: string
          p_motivo_texto?: string
          p_troca_descricao?: string
          p_troca_valor?: number
          p_valor?: number
          p_veiculo_id: string
        }
        Returns: string
      }
      compra_venda_criar: {
        Args: { p_fichas: Json; p_lead: Json; p_lead_id?: string }
        Returns: string
      }
      compra_venda_quadro: {
        Args: never
        Returns: {
          ano: number | null
          autorizado: boolean
          comissao_pct: number | null
          criado_em: string
          disponibilidade: string | null
          id: string
          km: number | null
          lado: string
          marca: string
          modelo: string
          pendencias: string | null
          valida_ate: string | null
          valor: number | null
          versao: string | null
          pode_abrir: boolean
          lead_id: string | null
          cliente_nome: string | null
          responsavel_nome: string | null
        }[]
      }
      registrar_venda: {
        Args: {
          p_forma_pagamento: string
          p_lead_id: string
          p_motivo_sem_lead?: string
          p_motivo_texto?: string
          p_troca_descricao?: string
          p_troca_valor?: number
          p_valor: number
          p_veiculo_descricao?: string
          p_veiculo_id: string
        }
        Returns: string
      }
      reagendar_agendamento: {
        Args: {
          p_data_hora: string
          p_id: string
          p_observacoes?: string
          p_veiculo_id?: string
        }
        Returns: string
      }
      get_veiculos_publicados_plataforma: {
        Args: { p_platform: string }
        Returns: {
          tier: string
          veiculo_id: string
        }[]
      }
      get_wm_dashboard: { Args: { p_loja_id?: string }; Returns: Json }
      increment_page_view: { Args: { p_slug: string }; Returns: undefined }
      match_napista_marca: {
        Args: { texto_busca: string }
        Returns: {
          id: string
          nome: string
          score: number
        }[]
      }
      match_napista_modelo: {
        Args: { p_marca_id: string; texto_busca: string }
        Returns: {
          id: string
          nome: string
          score: number
        }[]
      }
      match_wm_marca: {
        Args: { texto_busca: string }
        Returns: {
          codigo_wm: string
          nome_wm: string
          score: number
        }[]
      }
      match_wm_modelo: {
        Args: { p_codigo_marca_wm: string; texto_busca: string }
        Returns: {
          codigo_wm: string
          nome_wm: string
          score: number
        }[]
      }
      replace_storage_url: {
        Args: { p_bucket: string; p_file_path: string }
        Returns: undefined
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { '': string }; Returns: string[] }
      slugify: { Args: { input_text: string }; Returns: string }
      unaccent: { Args: { '': string }; Returns: string }
      usuario_em_setor: { Args: { nome_setor: string }; Returns: boolean }
      usuario_tem_nivel: { Args: { niveis: string[] }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

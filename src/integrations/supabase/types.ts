export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      access_requests: {
        Row: {
          decided_at: string | null
          decided_by: string | null
          id: string
          note: string | null
          requested_at: string
          status: Database["public"]["Enums"]["access_request_status"]
          user_id: string
        }
        Insert: {
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          note?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["access_request_status"]
          user_id: string
        }
        Update: {
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          note?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["access_request_status"]
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          brand_color: string
          id: number
          link_preview_image_url: string | null
          login_bg_images: Json
          login_bg_object_fit: string
          login_bg_opacity: number
          login_bg_position_x: number
          login_bg_position_y: number
          login_bg_zoom: number
          sidebar_logo_dark_url: string | null
          sidebar_logo_url: string | null
          sidebar_symbol_url: string | null
          updated_at: string
          updated_by: string | null
          whats_new_description: string | null
          whats_new_enabled: boolean
          whats_new_published_at: string | null
          whats_new_target_action: string | null
          whats_new_target_selector: string | null
          whats_new_target_tab: string | null
          whats_new_title: string | null
          workspace_name: string
        }
        Insert: {
          brand_color?: string
          id?: number
          link_preview_image_url?: string | null
          login_bg_images?: Json
          login_bg_object_fit?: string
          login_bg_opacity?: number
          login_bg_position_x?: number
          login_bg_position_y?: number
          login_bg_zoom?: number
          sidebar_logo_dark_url?: string | null
          sidebar_logo_url?: string | null
          sidebar_symbol_url?: string | null
          updated_at?: string
          updated_by?: string | null
          whats_new_description?: string | null
          whats_new_enabled?: boolean
          whats_new_published_at?: string | null
          whats_new_target_action?: string | null
          whats_new_target_selector?: string | null
          whats_new_target_tab?: string | null
          whats_new_title?: string | null
          workspace_name?: string
        }
        Update: {
          brand_color?: string
          id?: number
          link_preview_image_url?: string | null
          login_bg_images?: Json
          login_bg_object_fit?: string
          login_bg_opacity?: number
          login_bg_position_x?: number
          login_bg_position_y?: number
          login_bg_zoom?: number
          sidebar_logo_dark_url?: string | null
          sidebar_logo_url?: string | null
          sidebar_symbol_url?: string | null
          updated_at?: string
          updated_by?: string | null
          whats_new_description?: string | null
          whats_new_enabled?: boolean
          whats_new_published_at?: string | null
          whats_new_target_action?: string | null
          whats_new_target_selector?: string | null
          whats_new_target_tab?: string | null
          whats_new_title?: string | null
          workspace_name?: string
        }
        Relationships: []
      }
      calendar_publications: {
        Row: {
          calendar_id: string
          caption: string | null
          collaborators: string[]
          client_feedback: string | null
          client_note: string | null
          client_responded_at: string | null
          content_type: Database["public"]["Enums"]["publication_content_type"]
          cover_attachment_id: string | null
          created_at: string
          deleted_at: string | null
          id: string
          instagram_creation_id: string | null
          instagram_deleted_at: string | null
          instagram_error: string | null
          instagram_media_id: string | null
          instagram_permalink: string | null
          instagram_publish_attempted_at: string | null
          instagram_published_at: string | null
          instagram_scheduled: boolean
          instagram_status: string
          internal_note: string | null
          order_index: number
          publish_date: string | null
          publish_time: string | null
          status: Database["public"]["Enums"]["publication_status"]
          task_id: string
          title: string
          updated_at: string
        }
        Insert: {
          calendar_id: string
          caption?: string | null
          collaborators?: string[]
          client_feedback?: string | null
          client_note?: string | null
          client_responded_at?: string | null
          content_type?: Database["public"]["Enums"]["publication_content_type"]
          cover_attachment_id?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          instagram_creation_id?: string | null
          instagram_deleted_at?: string | null
          instagram_error?: string | null
          instagram_media_id?: string | null
          instagram_permalink?: string | null
          instagram_publish_attempted_at?: string | null
          instagram_published_at?: string | null
          instagram_scheduled?: boolean
          instagram_status?: string
          internal_note?: string | null
          order_index?: number
          publish_date?: string | null
          publish_time?: string | null
          status?: Database["public"]["Enums"]["publication_status"]
          task_id: string
          title: string
          updated_at?: string
        }
        Update: {
          calendar_id?: string
          caption?: string | null
          collaborators?: string[]
          client_feedback?: string | null
          client_note?: string | null
          client_responded_at?: string | null
          content_type?: Database["public"]["Enums"]["publication_content_type"]
          cover_attachment_id?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          instagram_creation_id?: string | null
          instagram_deleted_at?: string | null
          instagram_error?: string | null
          instagram_media_id?: string | null
          instagram_permalink?: string | null
          instagram_publish_attempted_at?: string | null
          instagram_published_at?: string | null
          instagram_scheduled?: boolean
          instagram_status?: string
          internal_note?: string | null
          order_index?: number
          publish_date?: string | null
          publish_time?: string | null
          status?: Database["public"]["Enums"]["publication_status"]
          task_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_publications_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "publication_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_publications_cover_attachment_id_fkey"
            columns: ["cover_attachment_id"]
            isOneToOne: false
            referencedRelation: "pm_attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_publications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "pm_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      cargos: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          key: string
          label: string
          order_index: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          key: string
          label: string
          order_index?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          key?: string
          label?: string
          order_index?: number
        }
        Relationships: []
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          type: Database["public"]["Enums"]["chat_conversation_type"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          type: Database["public"]["Enums"]["chat_conversation_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          type?: Database["public"]["Enums"]["chat_conversation_type"]
          updated_at?: string
        }
        Relationships: []
      }
      chat_mentions: {
        Row: {
          created_at: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_mentions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_attachments: {
        Row: {
          created_at: string
          duration_ms: number | null
          file_name: string
          id: string
          message_id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          file_name: string
          id?: string
          message_id: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          file_name?: string
          id?: string
          message_id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_reads: {
        Row: {
          message_id: string
          read_at: string
          user_id: string
        }
        Insert: {
          message_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          message_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_reads_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string | null
          conversation_id: string
          created_at: string
          deleted_by: string | null
          edited_at: string | null
          id: string
          is_deleted: boolean
          is_pinned: boolean
          reply_to_id: string | null
          sender_id: string
        }
        Insert: {
          content?: string | null
          conversation_id: string
          created_at?: string
          deleted_by?: string | null
          edited_at?: string | null
          id?: string
          is_deleted?: boolean
          is_pinned?: boolean
          reply_to_id?: string | null
          sender_id: string
        }
        Update: {
          content?: string | null
          conversation_id?: string
          created_at?: string
          deleted_by?: string | null
          edited_at?: string | null
          id?: string
          is_deleted?: boolean
          is_pinned?: boolean
          reply_to_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_participants: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_presence: {
        Row: {
          is_online: boolean
          last_seen_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          is_online?: boolean
          last_seen_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          is_online?: boolean
          last_seen_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cleaning_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      cleaning_completions: {
        Row: {
          completed_at: string
          completed_by: string
          completed_date: string
          id: string
          schedule_id: string
        }
        Insert: {
          completed_at?: string
          completed_by: string
          completed_date: string
          id?: string
          schedule_id: string
        }
        Update: {
          completed_at?: string
          completed_by?: string
          completed_date?: string
          id?: string
          schedule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_completions_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "cleaning_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_schedules: {
        Row: {
          category_id: string
          created_at: string
          day_of_week: number
          due_time: string | null
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          category_id: string
          created_at?: string
          day_of_week: number
          due_time?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          day_of_week?: number
          due_time?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_schedules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "cleaning_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      client_cycle_stages: {
        Row: {
          completed: boolean
          completed_at: string | null
          completed_by: string | null
          created_at: string
          cycle_id: string
          id: string
          stage: Database["public"]["Enums"]["stage_type"]
          updated_at: string
        }
        Insert: {
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          cycle_id: string
          id?: string
          stage: Database["public"]["Enums"]["stage_type"]
          updated_at?: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          cycle_id?: string
          id?: string
          stage?: Database["public"]["Enums"]["stage_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_cycle_stages_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "client_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_cycles: {
        Row: {
          client_id: string
          created_at: string
          due_date: string
          id: string
          is_active: boolean
          month: number
          updated_at: string
          year: number
        }
        Insert: {
          client_id: string
          created_at?: string
          due_date: string
          id?: string
          is_active?: boolean
          month: number
          updated_at?: string
          year: number
        }
        Update: {
          client_id?: string
          created_at?: string
          due_date?: string
          id?: string
          is_active?: boolean
          month?: number
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_cycles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_squads: {
        Row: {
          client_id: string
          created_at: string
          id: string
          squad_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          squad_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          squad_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_squads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_squads_squad_id_fkey"
            columns: ["squad_id"]
            isOneToOne: false
            referencedRelation: "squads"
            referencedColumns: ["id"]
          },
        ]
      }
      client_stages: {
        Row: {
          client_id: string
          completed: boolean
          completed_at: string | null
          completed_by: string | null
          created_at: string
          id: string
          stage: Database["public"]["Enums"]["stage_type"]
          updated_at: string
        }
        Insert: {
          client_id: string
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          stage: Database["public"]["Enums"]["stage_type"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          stage?: Database["public"]["Enums"]["stage_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_stages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          appears_in_financial: boolean
          contract_start: string
          created_at: string
          end_reason: string | null
          ended_at: string | null
          has_goals: boolean
          id: string
          is_active: boolean
          is_freelancer_sentinel: boolean
          logo_url: string | null
          magic_due_date: string
          manager_id: string | null
          monthly_value: number
          name: string
          notes: string | null
          participates_magic: boolean
          participates_ranking: boolean
          paused_from: string | null
          plan_name: string | null
          resumed_from: string | null
          services: string[]
          updated_at: string
        }
        Insert: {
          appears_in_financial?: boolean
          contract_start?: string
          created_at?: string
          end_reason?: string | null
          ended_at?: string | null
          has_goals?: boolean
          id?: string
          is_active?: boolean
          is_freelancer_sentinel?: boolean
          logo_url?: string | null
          magic_due_date: string
          manager_id?: string | null
          monthly_value?: number
          name: string
          notes?: string | null
          participates_magic?: boolean
          participates_ranking?: boolean
          paused_from?: string | null
          plan_name?: string | null
          resumed_from?: string | null
          services?: string[]
          updated_at?: string
        }
        Update: {
          appears_in_financial?: boolean
          contract_start?: string
          created_at?: string
          end_reason?: string | null
          ended_at?: string | null
          has_goals?: boolean
          id?: string
          is_active?: boolean
          is_freelancer_sentinel?: boolean
          logo_url?: string | null
          magic_due_date?: string
          manager_id?: string | null
          monthly_value?: number
          name?: string
          notes?: string | null
          participates_magic?: boolean
          participates_ranking?: boolean
          paused_from?: string | null
          plan_name?: string | null
          resumed_from?: string | null
          services?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      crm_activity_log: {
        Row: {
          action: string
          created_at: string
          id: string
          lead_id: string
          payload: Json | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          lead_id: string
          payload?: Json | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          lead_id?: string
          payload?: Json | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_activity_log_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_lead_automations: {
        Row: {
          business_days: number[]
          business_hours_end: string
          business_hours_start: string
          cooldown_days: number
          created_at: string
          enabled: boolean
          followup_minutes: number
          message_template: string
          scenario: string
          updated_at: string
        }
        Insert: {
          business_days?: number[]
          business_hours_end?: string
          business_hours_start?: string
          cooldown_days?: number
          created_at?: string
          enabled?: boolean
          followup_minutes?: number
          message_template: string
          scenario: string
          updated_at?: string
        }
        Update: {
          business_days?: number[]
          business_hours_end?: string
          business_hours_start?: string
          cooldown_days?: number
          created_at?: string
          enabled?: boolean
          followup_minutes?: number
          message_template?: string
          scenario?: string
          updated_at?: string
        }
        Relationships: []
      }
      crm_lead_welcome_log: {
        Row: {
          id: string
          lead_id: string | null
          phone_key: string
          scenario: string
          sent_at: string
        }
        Insert: {
          id?: string
          lead_id?: string | null
          phone_key: string
          scenario: string
          sent_at?: string
        }
        Update: {
          id?: string
          lead_id?: string | null
          phone_key?: string
          scenario?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_lead_welcome_log_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_leads: {
        Row: {
          cidade: string | null
          created_at: string
          created_by: string | null
          empresa: string | null
          id: string
          interesse: string | null
          ja_investe_marketing: boolean | null
          last_message_at: string | null
          loss_reason: Database["public"]["Enums"]["crm_loss_reason"] | null
          nivel_interesse: number | null
          nome: string
          observacoes: string | null
          orcamento_aproximado: number | null
          origem: string | null
          phone_key: string | null
          potencial_fechamento:
            | Database["public"]["Enums"]["crm_potencial"]
            | null
          principal_problema: string | null
          responsavel_id: string | null
          segmento: string | null
          stage: Database["public"]["Enums"]["crm_stage"]
          stage_changed_at: string
          telefone: string | null
          updated_at: string
          urgencia: Database["public"]["Enums"]["crm_urgencia"] | null
          valor_estimado: number | null
          welcome_scenario: string | null
          welcome_sent_at: string | null
          whatsapp_contact_id: string | null
        }
        Insert: {
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          empresa?: string | null
          id?: string
          interesse?: string | null
          ja_investe_marketing?: boolean | null
          last_message_at?: string | null
          loss_reason?: Database["public"]["Enums"]["crm_loss_reason"] | null
          nivel_interesse?: number | null
          nome: string
          observacoes?: string | null
          orcamento_aproximado?: number | null
          origem?: string | null
          phone_key?: string | null
          potencial_fechamento?:
            | Database["public"]["Enums"]["crm_potencial"]
            | null
          principal_problema?: string | null
          responsavel_id?: string | null
          segmento?: string | null
          stage?: Database["public"]["Enums"]["crm_stage"]
          stage_changed_at?: string
          telefone?: string | null
          updated_at?: string
          urgencia?: Database["public"]["Enums"]["crm_urgencia"] | null
          valor_estimado?: number | null
          welcome_scenario?: string | null
          welcome_sent_at?: string | null
          whatsapp_contact_id?: string | null
        }
        Update: {
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          empresa?: string | null
          id?: string
          interesse?: string | null
          ja_investe_marketing?: boolean | null
          last_message_at?: string | null
          loss_reason?: Database["public"]["Enums"]["crm_loss_reason"] | null
          nivel_interesse?: number | null
          nome?: string
          observacoes?: string | null
          orcamento_aproximado?: number | null
          origem?: string | null
          phone_key?: string | null
          potencial_fechamento?:
            | Database["public"]["Enums"]["crm_potencial"]
            | null
          principal_problema?: string | null
          responsavel_id?: string | null
          segmento?: string | null
          stage?: Database["public"]["Enums"]["crm_stage"]
          stage_changed_at?: string
          telefone?: string | null
          updated_at?: string
          urgencia?: Database["public"]["Enums"]["crm_urgencia"] | null
          valor_estimado?: number | null
          welcome_scenario?: string | null
          welcome_sent_at?: string | null
          whatsapp_contact_id?: string | null
        }
        Relationships: []
      }
      crm_proposals: {
        Row: {
          arquivo_nome: string | null
          arquivo_url: string | null
          created_at: string
          created_by: string | null
          enviada_em: string | null
          id: string
          lead_id: string
          observacoes: string | null
          resultado: string | null
          status: Database["public"]["Enums"]["crm_proposal_status"]
          updated_at: string
          valor: number | null
        }
        Insert: {
          arquivo_nome?: string | null
          arquivo_url?: string | null
          created_at?: string
          created_by?: string | null
          enviada_em?: string | null
          id?: string
          lead_id: string
          observacoes?: string | null
          resultado?: string | null
          status?: Database["public"]["Enums"]["crm_proposal_status"]
          updated_at?: string
          valor?: number | null
        }
        Update: {
          arquivo_nome?: string | null
          arquivo_url?: string | null
          created_at?: string
          created_by?: string | null
          enviada_em?: string | null
          id?: string
          lead_id?: string
          observacoes?: string | null
          resultado?: string | null
          status?: Database["public"]["Enums"]["crm_proposal_status"]
          updated_at?: string
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_proposals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_tasks: {
        Row: {
          assigned_user_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          descricao: string | null
          due_at: string | null
          id: string
          lead_id: string
          status: Database["public"]["Enums"]["crm_task_status"]
          tipo: Database["public"]["Enums"]["crm_task_type"]
          titulo: string
          updated_at: string
        }
        Insert: {
          assigned_user_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          due_at?: string | null
          id?: string
          lead_id: string
          status?: Database["public"]["Enums"]["crm_task_status"]
          tipo: Database["public"]["Enums"]["crm_task_type"]
          titulo: string
          updated_at?: string
        }
        Update: {
          assigned_user_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          due_at?: string | null
          id?: string
          lead_id?: string
          status?: Database["public"]["Enums"]["crm_task_status"]
          tipo?: Database["public"]["Enums"]["crm_task_type"]
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_client_folders: {
        Row: {
          client_id: string
          created_at: string
          drive_folder_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          drive_folder_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          drive_folder_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drive_client_folders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_folder_cache: {
        Row: {
          created_at: string
          drive_folder_id: string
          name: string
          parent_id: string
        }
        Insert: {
          created_at?: string
          drive_folder_id: string
          name: string
          parent_id: string
        }
        Update: {
          created_at?: string
          drive_folder_id?: string
          name?: string
          parent_id?: string
        }
        Relationships: []
      }
      drive_oauth_token_cache: {
        Row: {
          access_token: string
          expires_at: string
          id: number
        }
        Insert: {
          access_token: string
          expires_at: string
          id?: number
        }
        Update: {
          access_token?: string
          expires_at?: string
          id?: number
        }
        Relationships: []
      }
      feature_permissions: {
        Row: {
          allowed_cargos: string[]
          allowed_roles: Database["public"]["Enums"]["app_role"][]
          area: string
          key: string
          label: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allowed_cargos?: string[]
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          area: string
          key: string
          label: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowed_cargos?: string[]
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          area?: string
          key?: string
          label?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      financial_clients: {
        Row: {
          cnpj: string | null
          contract_months: number
          contract_start: string
          created_at: string
          due_day: number | null
          end_reason: string | null
          ended_at: string | null
          id: string
          is_active: boolean
          monthly_value: number
          name: string
          notes: string | null
          paused_from: string | null
          resumed_from: string | null
          updated_at: string
        }
        Insert: {
          cnpj?: string | null
          contract_months?: number
          contract_start?: string
          created_at?: string
          due_day?: number | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          is_active?: boolean
          monthly_value?: number
          name: string
          notes?: string | null
          paused_from?: string | null
          resumed_from?: string | null
          updated_at?: string
        }
        Update: {
          cnpj?: string | null
          contract_months?: number
          contract_start?: string
          created_at?: string
          due_day?: number | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          is_active?: boolean
          monthly_value?: number
          name?: string
          notes?: string | null
          paused_from?: string | null
          resumed_from?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      financial_credit_cards: {
        Row: {
          brand: string | null
          closing_day: number
          created_at: string
          due_day: number
          id: string
          is_active: boolean
          last_digits: string | null
          name: string
          updated_at: string
        }
        Insert: {
          brand?: string | null
          closing_day?: number
          created_at?: string
          due_day?: number
          id?: string
          is_active?: boolean
          last_digits?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          brand?: string | null
          closing_day?: number
          created_at?: string
          due_day?: number
          id?: string
          is_active?: boolean
          last_digits?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      financial_expenses: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          credit_card_id: string | null
          description: string
          due_day: number | null
          id: string
          installment_current: number | null
          installment_total: number | null
          is_recurring: boolean
          month: number
          notes: string | null
          paid_at: string | null
          status: string
          updated_at: string
          year: number
        }
        Insert: {
          amount?: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          credit_card_id?: string | null
          description: string
          due_day?: number | null
          id?: string
          installment_current?: number | null
          installment_total?: number | null
          is_recurring?: boolean
          month: number
          notes?: string | null
          paid_at?: string | null
          status?: string
          updated_at?: string
          year: number
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          credit_card_id?: string | null
          description?: string
          due_day?: number | null
          id?: string
          installment_current?: number | null
          installment_total?: number | null
          is_recurring?: boolean
          month?: number
          notes?: string | null
          paid_at?: string | null
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_expenses_credit_card_id_fkey"
            columns: ["credit_card_id"]
            isOneToOne: false
            referencedRelation: "financial_credit_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_goals: {
        Row: {
          created_at: string
          expense_limit: number
          id: string
          month: number | null
          notes: string | null
          revenue_goal: number
          updated_at: string
          year: number
        }
        Insert: {
          created_at?: string
          expense_limit?: number
          id?: string
          month?: number | null
          notes?: string | null
          revenue_goal?: number
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          expense_limit?: number
          id?: string
          month?: number | null
          notes?: string | null
          revenue_goal?: number
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      financial_opening_balances: {
        Row: {
          amount: number
          created_at: string
          id: string
          month: number
          updated_at: string
          year: number
        }
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          month: number
          updated_at?: string
          year: number
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          month?: number
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      financial_revenues: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          id: string
          month: number
          notes: string | null
          paid_at: string | null
          status: string
          updated_at: string
          year: number
        }
        Insert: {
          amount?: number
          client_id: string
          created_at?: string
          id?: string
          month: number
          notes?: string | null
          paid_at?: string | null
          status?: string
          updated_at?: string
          year: number
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          id?: string
          month?: number
          notes?: string | null
          paid_at?: string | null
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_revenues_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "financial_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_transactions: {
        Row: {
          amount: number
          category: string | null
          created_at: string
          date: string
          description: string
          id: string
          notes: string | null
          source: string
          status: string
          type: string
          updated_at: string
        }
        Insert: {
          amount?: number
          category?: string | null
          created_at?: string
          date?: string
          description: string
          id?: string
          notes?: string | null
          source?: string
          status?: string
          type?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string | null
          created_at?: string
          date?: string
          description?: string
          id?: string
          notes?: string | null
          source?: string
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      health_score_tokens: {
        Row: {
          client_id: string
          created_at: string
          id: string
          month: number
          slug: string | null
          token: string
          used_at: string | null
          year: number
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          month: number
          slug?: string | null
          token?: string
          used_at?: string | null
          year: number
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          month?: number
          slug?: string | null
          token?: string
          used_at?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "health_score_tokens_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      health_scores: {
        Row: {
          alinhamento_estrategico: number
          client_id: string
          comentario_alinhamento: string | null
          comentario_comunicacao: string | null
          comentario_qualidade: string | null
          comentario_resultado: string | null
          comentario_satisfacao: string | null
          comunicacao_atendimento: number
          created_at: string
          evaluated_by: string
          id: string
          month: number
          qualidade_entregas: number
          resultado_percebido: number
          satisfacao_geral: number
          updated_at: string
          year: number
        }
        Insert: {
          alinhamento_estrategico?: number
          client_id: string
          comentario_alinhamento?: string | null
          comentario_comunicacao?: string | null
          comentario_qualidade?: string | null
          comentario_resultado?: string | null
          comentario_satisfacao?: string | null
          comunicacao_atendimento?: number
          created_at?: string
          evaluated_by: string
          id?: string
          month: number
          qualidade_entregas?: number
          resultado_percebido?: number
          satisfacao_geral?: number
          updated_at?: string
          year: number
        }
        Update: {
          alinhamento_estrategico?: number
          client_id?: string
          comentario_alinhamento?: string | null
          comentario_comunicacao?: string | null
          comentario_qualidade?: string | null
          comentario_resultado?: string | null
          comentario_satisfacao?: string | null
          comunicacao_atendimento?: number
          created_at?: string
          evaluated_by?: string
          id?: string
          month?: number
          qualidade_entregas?: number
          resultado_percebido?: number
          satisfacao_geral?: number
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "health_scores_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      help_changelog_entries: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          cta_label: string | null
          cta_target_selector: string | null
          cta_target_tab: string | null
          description: string
          id: string
          publish_as_banner: boolean
          published_at: string
          title: string
        }
        Insert: {
          category: string
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          cta_target_selector?: string | null
          cta_target_tab?: string | null
          description: string
          id?: string
          publish_as_banner?: boolean
          published_at?: string
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          cta_target_selector?: string | null
          cta_target_tab?: string | null
          description?: string
          id?: string
          publish_as_banner?: boolean
          published_at?: string
          title?: string
        }
        Relationships: []
      }
      help_faq_items: {
        Row: {
          answer: string
          category: string
          created_at: string
          created_by: string | null
          id: string
          order_index: number
          question: string
        }
        Insert: {
          answer: string
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          order_index?: number
          question: string
        }
        Update: {
          answer?: string
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          order_index?: number
          question?: string
        }
        Relationships: []
      }
      instagram_connections: {
        Row: {
          access_token: string | null
          auth_provider: string
          client_id: string
          connected_at: string
          connected_by: string | null
          facebook_page_id: string | null
          facebook_page_name: string | null
          id: string
          instagram_business_account_id: string
          instagram_username: string | null
          last_error: string | null
          status: string
          token_expires_at: string
          updated_at: string
        }
        Insert: {
          access_token?: string | null
          auth_provider?: string
          client_id: string
          connected_at?: string
          connected_by?: string | null
          facebook_page_id?: string | null
          facebook_page_name?: string | null
          id?: string
          instagram_business_account_id: string
          instagram_username?: string | null
          last_error?: string | null
          status?: string
          token_expires_at: string
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          auth_provider?: string
          client_id?: string
          connected_at?: string
          connected_by?: string | null
          facebook_page_id?: string | null
          facebook_page_name?: string | null
          id?: string
          instagram_business_account_id?: string
          instagram_username?: string | null
          last_error?: string | null
          status?: string
          token_expires_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_connections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      instagram_oauth_states: {
        Row: {
          client_id: string
          consumed_at: string | null
          created_at: string
          created_by: string | null
          pending_pages: Json | null
          provider: string
          state: string
        }
        Insert: {
          client_id: string
          consumed_at?: string | null
          created_at?: string
          created_by?: string | null
          pending_pages?: Json | null
          provider?: string
          state: string
        }
        Update: {
          client_id?: string
          consumed_at?: string | null
          created_at?: string
          created_by?: string | null
          pending_pages?: Json | null
          provider?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_oauth_states_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_dates: {
        Row: {
          color: string
          created_at: string
          created_by: string
          day_of_month: number
          icon: string
          id: string
          is_active: boolean
          is_recurring: boolean
          specific_date: string | null
          title: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          created_by: string
          day_of_month?: number
          icon?: string
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          specific_date?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string
          day_of_month?: number
          icon?: string
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          specific_date?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      internal_ops_tokens: {
        Row: {
          created_at: string
          name: string
          token: string
        }
        Insert: {
          created_at?: string
          name: string
          token: string
        }
        Update: {
          created_at?: string
          name?: string
          token?: string
        }
        Relationships: []
      }
      magic2_client_links: {
        Row: {
          agenda_client_id: string
          created_at: string
          id: string
          magic2_client_id: string
        }
        Insert: {
          agenda_client_id: string
          created_at?: string
          id?: string
          magic2_client_id: string
        }
        Update: {
          agenda_client_id?: string
          created_at?: string
          id?: string
          magic2_client_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "magic2_client_links_agenda_client_id_fkey"
            columns: ["agenda_client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic2_client_links_magic2_client_id_fkey"
            columns: ["magic2_client_id"]
            isOneToOne: true
            referencedRelation: "magic2_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      magic2_clients: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      magic2_cycle_stages: {
        Row: {
          completed: boolean
          completed_at: string | null
          completed_by: string | null
          created_at: string
          cycle_id: string
          id: string
          stage: Database["public"]["Enums"]["magic2_stage_type"]
          updated_at: string
        }
        Insert: {
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          cycle_id: string
          id?: string
          stage: Database["public"]["Enums"]["magic2_stage_type"]
          updated_at?: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          cycle_id?: string
          id?: string
          stage?: Database["public"]["Enums"]["magic2_stage_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "magic2_cycle_stages_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "magic2_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      magic2_cycles: {
        Row: {
          client_id: string
          created_at: string
          due_date: string
          id: string
          is_active: boolean
          month: number
          updated_at: string
          year: number
        }
        Insert: {
          client_id: string
          created_at?: string
          due_date: string
          id?: string
          is_active?: boolean
          month: number
          updated_at?: string
          year: number
        }
        Update: {
          client_id?: string
          created_at?: string
          due_date?: string
          id?: string
          is_active?: boolean
          month?: number
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "magic2_cycles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "magic2_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      mrr_movements: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          month: number
          type: string
          updated_at: string
          year: number
        }
        Insert: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          month: number
          type: string
          updated_at?: string
          year: number
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          month?: number
          type?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      notification_dismissals: {
        Row: {
          dismissed_at: string
          id: string
          notification_key: string
          user_id: string
        }
        Insert: {
          dismissed_at?: string
          id?: string
          notification_key: string
          user_id: string
        }
        Update: {
          dismissed_at?: string
          id?: string
          notification_key?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          id: string
          notification_key: string
          read_at: string
          user_id: string
        }
        Insert: {
          id?: string
          notification_key: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          notification_key?: string
          read_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ops_db_health_snapshots: {
        Row: {
          commits: number | null
          connections: number | null
          db_size_bytes: number | null
          deadlocks: number | null
          id: string
          max_connections: number | null
          note: string | null
          rollbacks: number | null
          snapshot_at: string
          wal_size_bytes: number | null
        }
        Insert: {
          commits?: number | null
          connections?: number | null
          db_size_bytes?: number | null
          deadlocks?: number | null
          id?: string
          max_connections?: number | null
          note?: string | null
          rollbacks?: number | null
          snapshot_at?: string
          wal_size_bytes?: number | null
        }
        Update: {
          commits?: number | null
          connections?: number | null
          db_size_bytes?: number | null
          deadlocks?: number | null
          id?: string
          max_connections?: number | null
          note?: string | null
          rollbacks?: number | null
          snapshot_at?: string
          wal_size_bytes?: number | null
        }
        Relationships: []
      }
      ops_top_queries_snapshots: {
        Row: {
          calls: number | null
          id: string
          mean_ms: number | null
          query: string | null
          queryid: number | null
          rank: number
          rows: number | null
          snapshot_at: string
          total_ms: number | null
        }
        Insert: {
          calls?: number | null
          id?: string
          mean_ms?: number | null
          query?: string | null
          queryid?: number | null
          rank: number
          rows?: number | null
          snapshot_at?: string
          total_ms?: number | null
        }
        Update: {
          calls?: number | null
          id?: string
          mean_ms?: number | null
          query?: string | null
          queryid?: number | null
          rank?: number
          rows?: number | null
          snapshot_at?: string
          total_ms?: number | null
        }
        Relationships: []
      }
      performance_scores: {
        Row: {
          ambiente_organizado: number
          aprendizado_continuo: number
          comprometimento: number
          created_at: string
          created_by: string
          id: string
          metas_prazos: number
          month: number
          padrao_qualidade_uau: number
          squad_destaque: number
          updated_at: string
          user_id: string
          video_destaque: number
          year: number
        }
        Insert: {
          ambiente_organizado?: number
          aprendizado_continuo?: number
          comprometimento?: number
          created_at?: string
          created_by: string
          id?: string
          metas_prazos?: number
          month: number
          padrao_qualidade_uau?: number
          squad_destaque?: number
          updated_at?: string
          user_id: string
          video_destaque?: number
          year: number
        }
        Update: {
          ambiente_organizado?: number
          aprendizado_continuo?: number
          comprometimento?: number
          created_at?: string
          created_by?: string
          id?: string
          metas_prazos?: number
          month?: number
          padrao_qualidade_uau?: number
          squad_destaque?: number
          updated_at?: string
          user_id?: string
          video_destaque?: number
          year?: number
        }
        Relationships: []
      }
      personal_notes: {
        Row: {
          content: string
          created_at: string
          day_of_week: number | null
          done: boolean
          id: string
          time_of_day: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content?: string
          created_at?: string
          day_of_week?: number | null
          done?: boolean
          id?: string
          time_of_day?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          day_of_week?: number | null
          done?: boolean
          id?: string
          time_of_day?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pm_activity_log: {
        Row: {
          action: string
          created_at: string
          created_by: string
          entity_id: string
          entity_type: string
          id: string
          metadata: Json | null
        }
        Insert: {
          action: string
          created_at?: string
          created_by: string
          entity_id: string
          entity_type: string
          id?: string
          metadata?: Json | null
        }
        Update: {
          action?: string
          created_at?: string
          created_by?: string
          entity_id?: string
          entity_type?: string
          id?: string
          metadata?: Json | null
        }
        Relationships: []
      }
      pm_attachments: {
        Row: {
          access_token: string | null
          category: string
          created_at: string
          drive_file_id: string | null
          drive_organized_at: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          id: string
          order_index: number
          public_url: string | null
          storage_path: string | null
          storage_provider: string
          subtask_id: string | null
          task_id: string | null
          thumbnail_url: string | null
          uploaded_by: string
        }
        Insert: {
          access_token?: string | null
          category?: string
          created_at?: string
          drive_file_id?: string | null
          drive_organized_at?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          order_index?: number
          public_url?: string | null
          storage_path?: string | null
          storage_provider?: string
          subtask_id?: string | null
          task_id?: string | null
          thumbnail_url?: string | null
          uploaded_by: string
        }
        Update: {
          access_token?: string | null
          category?: string
          created_at?: string
          drive_file_id?: string | null
          drive_organized_at?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          order_index?: number
          public_url?: string | null
          storage_path?: string | null
          storage_provider?: string
          subtask_id?: string | null
          task_id?: string | null
          thumbnail_url?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_attachments_subtask_id_fkey"
            columns: ["subtask_id"]
            isOneToOne: false
            referencedRelation: "pm_subtasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_attachments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "pm_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      pm_comments: {
        Row: {
          author_id: string
          content: string
          created_at: string
          id: string
          image_description: string | null
          image_url: string | null
          link_image: string | null
          link_title: string | null
          link_url: string | null
          subtask_id: string | null
          task_id: string | null
        }
        Insert: {
          author_id: string
          content: string
          created_at?: string
          id?: string
          image_description?: string | null
          image_url?: string | null
          link_image?: string | null
          link_title?: string | null
          link_url?: string | null
          subtask_id?: string | null
          task_id?: string | null
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          id?: string
          image_description?: string | null
          image_url?: string | null
          link_image?: string | null
          link_title?: string | null
          link_url?: string | null
          subtask_id?: string | null
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pm_comments_subtask_id_fkey"
            columns: ["subtask_id"]
            isOneToOne: false
            referencedRelation: "pm_subtasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "pm_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      pm_cronograma_feedback: {
        Row: {
          created_at: string
          feedback_text: string | null
          id: string
          status: string
          task_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          feedback_text?: string | null
          id?: string
          status?: string
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          feedback_text?: string | null
          id?: string
          status?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      pm_pdf_settings: {
        Row: {
          accent_color: string
          agency_logo_url: string | null
          agency_name: string
          agenda_layout: string
          background_color: string
          background_image_url: string | null
          blocks_enabled: Json
          blocks_order: Json
          card_caption_font_size: number
          card_date_font_size: number
          card_font_size: number
          card_image_width_pct: number
          card_proportion: string
          carousel_caption_font_size: number
          carousel_cols: number
          carousel_date_font_size: number
          carousel_image_height_pct: number
          carousel_rows: number
          carousel_title_font_size: number
          cover_logo_url: string | null
          footer_contact: string
          footer_contact_font_size: number
          footer_subtitle_font_size: number
          footer_text: string
          footer_title_font_size: number
          id: string
          layout_overrides: Json
          margin_size: number
          show_caption_on_card: boolean
          show_time_on_card: boolean
          subtitle_color: string
          subtitle_font_size: number
          title_color: string
          title_font_size: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          accent_color?: string
          agency_logo_url?: string | null
          agency_name?: string
          agenda_layout?: string
          background_color?: string
          background_image_url?: string | null
          blocks_enabled?: Json
          blocks_order?: Json
          card_caption_font_size?: number
          card_date_font_size?: number
          card_font_size?: number
          card_image_width_pct?: number
          card_proportion?: string
          carousel_caption_font_size?: number
          carousel_cols?: number
          carousel_date_font_size?: number
          carousel_image_height_pct?: number
          carousel_rows?: number
          carousel_title_font_size?: number
          cover_logo_url?: string | null
          footer_contact?: string
          footer_contact_font_size?: number
          footer_subtitle_font_size?: number
          footer_text?: string
          footer_title_font_size?: number
          id?: string
          layout_overrides?: Json
          margin_size?: number
          show_caption_on_card?: boolean
          show_time_on_card?: boolean
          subtitle_color?: string
          subtitle_font_size?: number
          title_color?: string
          title_font_size?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accent_color?: string
          agency_logo_url?: string | null
          agency_name?: string
          agenda_layout?: string
          background_color?: string
          background_image_url?: string | null
          blocks_enabled?: Json
          blocks_order?: Json
          card_caption_font_size?: number
          card_date_font_size?: number
          card_font_size?: number
          card_image_width_pct?: number
          card_proportion?: string
          carousel_caption_font_size?: number
          carousel_cols?: number
          carousel_date_font_size?: number
          carousel_image_height_pct?: number
          carousel_rows?: number
          carousel_title_font_size?: number
          cover_logo_url?: string | null
          footer_contact?: string
          footer_contact_font_size?: number
          footer_subtitle_font_size?: number
          footer_text?: string
          footer_title_font_size?: number
          id?: string
          layout_overrides?: Json
          margin_size?: number
          show_caption_on_card?: boolean
          show_time_on_card?: boolean
          subtitle_color?: string
          subtitle_font_size?: number
          title_color?: string
          title_font_size?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      pm_projects: {
        Row: {
          client_id: string
          created_at: string
          description: string | null
          id: string
          month_ref: string | null
          name: string
          updated_at: string
        }
        Insert: {
          client_id: string
          created_at?: string
          description?: string | null
          id?: string
          month_ref?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          description?: string | null
          id?: string
          month_ref?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      pm_stage_flows: {
        Row: {
          created_at: string
          created_by: string
          flow_config: Json
          id: string
          is_default: boolean
          name: string
          stage_assignees: Json | null
          transition_dates: Json | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          flow_config?: Json
          id?: string
          is_default?: boolean
          name: string
          stage_assignees?: Json | null
          transition_dates?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          flow_config?: Json
          id?: string
          is_default?: boolean
          name?: string
          stage_assignees?: Json | null
          transition_dates?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      pm_subtasks: {
        Row: {
          assignee_id: string | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          is_required: boolean
          order_index: number
          stage: Database["public"]["Enums"]["pm_stage"]
          status: Database["public"]["Enums"]["pm_subtask_status"]
          task_id: string
          title: string
          updated_at: string
        }
        Insert: {
          assignee_id?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_required?: boolean
          order_index?: number
          stage?: Database["public"]["Enums"]["pm_stage"]
          status?: Database["public"]["Enums"]["pm_subtask_status"]
          task_id: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_required?: boolean
          order_index?: number
          stage?: Database["public"]["Enums"]["pm_stage"]
          status?: Database["public"]["Enums"]["pm_subtask_status"]
          task_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_subtasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "pm_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      pm_tags: {
        Row: {
          color_key: string
          created_at: string
          created_by: string
          id: string
          name: string
        }
        Insert: {
          color_key?: string
          created_at?: string
          created_by: string
          id?: string
          name: string
        }
        Update: {
          color_key?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      pm_tasks: {
        Row: {
          assignee_id: string | null
          caption: string | null
          client_id: string
          cover_url: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          due_date: string | null
          id: string
          is_draft: boolean
          is_extra_demand: boolean
          origin_task_id: string | null
          parent_task_id: string | null
          periodic_stage_key: string | null
          post_type: string | null
          posting_date: string | null
          posting_time: string | null
          priority: Database["public"]["Enums"]["pm_priority"]
          project_id: string | null
          revision_notes: Json | null
          stage_current: Database["public"]["Enums"]["pm_stage"]
          start_date: string | null
          status_global: Database["public"]["Enums"]["pm_status"]
          tags: string[] | null
          title: string
          updated_at: string
          watchers: string[] | null
        }
        Insert: {
          assignee_id?: string | null
          caption?: string | null
          client_id: string
          cover_url?: string | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_draft?: boolean
          is_extra_demand?: boolean
          origin_task_id?: string | null
          parent_task_id?: string | null
          periodic_stage_key?: string | null
          post_type?: string | null
          posting_date?: string | null
          posting_time?: string | null
          priority?: Database["public"]["Enums"]["pm_priority"]
          project_id?: string | null
          revision_notes?: Json | null
          stage_current?: Database["public"]["Enums"]["pm_stage"]
          start_date?: string | null
          status_global?: Database["public"]["Enums"]["pm_status"]
          tags?: string[] | null
          title: string
          updated_at?: string
          watchers?: string[] | null
        }
        Update: {
          assignee_id?: string | null
          caption?: string | null
          client_id?: string
          cover_url?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_draft?: boolean
          is_extra_demand?: boolean
          origin_task_id?: string | null
          parent_task_id?: string | null
          periodic_stage_key?: string | null
          post_type?: string | null
          posting_date?: string | null
          posting_time?: string | null
          priority?: Database["public"]["Enums"]["pm_priority"]
          project_id?: string | null
          revision_notes?: Json | null
          stage_current?: Database["public"]["Enums"]["pm_stage"]
          start_date?: string | null
          status_global?: Database["public"]["Enums"]["pm_status"]
          tags?: string[] | null
          title?: string
          updated_at?: string
          watchers?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "pm_tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_tasks_origin_task_id_fkey"
            columns: ["origin_task_id"]
            isOneToOne: false
            referencedRelation: "pm_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "pm_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      problem_reports: {
        Row: {
          attachment_url: string | null
          created_at: string
          description: string
          element_info: Json | null
          id: string
          page_context: string | null
          status: string
          user_id: string
        }
        Insert: {
          attachment_url?: string | null
          created_at?: string
          description: string
          element_info?: Json | null
          id?: string
          page_context?: string | null
          status?: string
          user_id: string
        }
        Update: {
          attachment_url?: string | null
          created_at?: string
          description?: string
          element_info?: Json | null
          id?: string
          page_context?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          banner_photo_url: string | null
          created_at: string
          dashboard_layout: Json | null
          full_name: string
          id: string
          role_title: string
          role_titles: string[]
          updated_at: string
          user_id: string
          whats_new_dismissed_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          banner_photo_url?: string | null
          created_at?: string
          dashboard_layout?: Json | null
          full_name: string
          id?: string
          role_title: string
          role_titles?: string[]
          updated_at?: string
          user_id: string
          whats_new_dismissed_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          banner_photo_url?: string | null
          created_at?: string
          dashboard_layout?: Json | null
          full_name?: string
          id?: string
          role_title?: string
          role_titles?: string[]
          updated_at?: string
          user_id?: string
          whats_new_dismissed_at?: string | null
        }
        Relationships: []
      }
      publication_calendars: {
        Row: {
          client_id: string
          created_at: string
          cycle_end: string
          cycle_start: string
          id: string
          share_enabled: boolean
          share_token: string
          status: Database["public"]["Enums"]["calendar_status"]
          updated_at: string
        }
        Insert: {
          client_id: string
          created_at?: string
          cycle_end: string
          cycle_start: string
          id?: string
          share_enabled?: boolean
          share_token?: string
          status?: Database["public"]["Enums"]["calendar_status"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          cycle_end?: string
          cycle_start?: string
          id?: string
          share_enabled?: boolean
          share_token?: string
          status?: Database["public"]["Enums"]["calendar_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_calendars_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth_key: string
          created_at?: string
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reward_levels: {
        Row: {
          created_at: string
          exclusive_reward: string | null
          icon: string | null
          id: string
          level_number: number
          name: string
          updated_at: string
          xp_required: number
        }
        Insert: {
          created_at?: string
          exclusive_reward?: string | null
          icon?: string | null
          id?: string
          level_number: number
          name: string
          updated_at?: string
          xp_required: number
        }
        Update: {
          created_at?: string
          exclusive_reward?: string | null
          icon?: string | null
          id?: string
          level_number?: number
          name?: string
          updated_at?: string
          xp_required?: number
        }
        Relationships: []
      }
      reward_redemptions: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          delivered_at: string | null
          id: string
          notes: string | null
          reward_id: string
          status: Database["public"]["Enums"]["reward_redemption_status"]
          updated_at: string
          user_id: string
          xp_spent: number
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          delivered_at?: string | null
          id?: string
          notes?: string | null
          reward_id: string
          status?: Database["public"]["Enums"]["reward_redemption_status"]
          updated_at?: string
          user_id: string
          xp_spent: number
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          delivered_at?: string | null
          id?: string
          notes?: string | null
          reward_id?: string
          status?: Database["public"]["Enums"]["reward_redemption_status"]
          updated_at?: string
          user_id?: string
          xp_spent?: number
        }
        Relationships: [
          {
            foreignKeyName: "reward_redemptions_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          is_exclusive: boolean
          min_level: number
          name: string
          order_index: number
          updated_at: string
          xp_cost: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          is_exclusive?: boolean
          min_level?: number
          name: string
          order_index?: number
          updated_at?: string
          xp_cost: number
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          is_exclusive?: boolean
          min_level?: number
          name?: string
          order_index?: number
          updated_at?: string
          xp_cost?: number
        }
        Relationships: []
      }
      scoring_config: {
        Row: {
          base_points: number
          color_key: string | null
          extra_demand_multiplier: number
          id: string
          label: string
          late_penalty: number
          stage: string
          updated_at: string
          updated_by: string | null
          uses_quantity: boolean
        }
        Insert: {
          base_points?: number
          color_key?: string | null
          extra_demand_multiplier?: number
          id?: string
          label: string
          late_penalty?: number
          stage: string
          updated_at?: string
          updated_by?: string | null
          uses_quantity?: boolean
        }
        Update: {
          base_points?: number
          color_key?: string | null
          extra_demand_multiplier?: number
          id?: string
          label?: string
          late_penalty?: number
          stage?: string
          updated_at?: string
          updated_by?: string | null
          uses_quantity?: boolean
        }
        Relationships: []
      }
      squad_members: {
        Row: {
          created_at: string
          id: string
          squad_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          squad_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          squad_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "squad_members_squad_id_fkey"
            columns: ["squad_id"]
            isOneToOne: false
            referencedRelation: "squads"
            referencedColumns: ["id"]
          },
        ]
      }
      squads: {
        Row: {
          color: string
          created_at: string
          created_by: string
          icon: string
          id: string
          leader_id: string | null
          name: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          created_by: string
          icon?: string
          id?: string
          leader_id?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string
          icon?: string
          id?: string
          leader_id?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      task_activity_log: {
        Row: {
          action: string
          created_at: string
          id: string
          new_value: string | null
          old_value: string | null
          task_id: string
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id?: string
          user_id?: string
        }
        Relationships: []
      }
      task_appeals: {
        Row: {
          created_at: string
          id: string
          reason: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          task_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          reason: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          task_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          task_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      task_assignees: {
        Row: {
          added_by: string
          created_at: string
          id: string
          task_id: string
          user_id: string
        }
        Insert: {
          added_by: string
          created_at?: string
          id?: string
          task_id: string
          user_id: string
        }
        Update: {
          added_by?: string
          created_at?: string
          id?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_deadline_overrides: {
        Row: {
          created_at: string
          created_by: string
          id: string
          override_points: number
          reason: string | null
          task_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          override_points: number
          reason?: string | null
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          override_points?: number
          reason?: string | null
          task_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_user_id: string
          client_id: string
          completed_at: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          due_at: string | null
          due_date: string
          id: string
          is_extra_demand: boolean
          late_penalty_value: number | null
          point_value: number | null
          quantity: number
          stage: Database["public"]["Enums"]["stage_type"]
          status: Database["public"]["Enums"]["task_status"]
          title: string | null
          updated_at: string
        }
        Insert: {
          assigned_user_id: string
          client_id: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          due_at?: string | null
          due_date: string
          id?: string
          is_extra_demand?: boolean
          late_penalty_value?: number | null
          point_value?: number | null
          quantity?: number
          stage: Database["public"]["Enums"]["stage_type"]
          status?: Database["public"]["Enums"]["task_status"]
          title?: string | null
          updated_at?: string
        }
        Update: {
          assigned_user_id?: string
          client_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          due_at?: string | null
          due_date?: string
          id?: string
          is_extra_demand?: boolean
          late_penalty_value?: number | null
          point_value?: number | null
          quantity?: number
          stage?: Database["public"]["Enums"]["stage_type"]
          status?: Database["public"]["Enums"]["task_status"]
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          avatar_url: string | null
          banner_photo_url: string | null
          birth_date: string | null
          created_at: string
          display_name: string
          is_active: boolean
          role_title: string
          role_titles: string[]
          updated_at: string
          user_id: string
          whats_new_dismissed_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          banner_photo_url?: string | null
          birth_date?: string | null
          created_at?: string
          display_name: string
          is_active?: boolean
          role_title: string
          role_titles?: string[]
          updated_at?: string
          user_id: string
          whats_new_dismissed_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          banner_photo_url?: string | null
          birth_date?: string | null
          created_at?: string
          display_name?: string
          is_active?: boolean
          role_title?: string
          role_titles?: string[]
          updated_at?: string
          user_id?: string
          whats_new_dismissed_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_whatsapp_preferences: {
        Row: {
          created_at: string
          enabled: boolean
          notify_company: boolean
          notify_deadline: boolean
          notify_late: boolean
          notify_new_task: boolean
          notify_xp_rank: boolean
          phone_e164: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          notify_company?: boolean
          notify_deadline?: boolean
          notify_late?: boolean
          notify_new_task?: boolean
          notify_xp_rank?: boolean
          phone_e164?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          notify_company?: boolean
          notify_deadline?: boolean
          notify_late?: boolean
          notify_new_task?: boolean
          notify_xp_rank?: boolean
          phone_e164?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_xp_events: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          reason: string
          source_id: string | null
          source_type: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          reason: string
          source_id?: string | null
          source_type?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string
          source_id?: string | null
          source_type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_automations: {
        Row: {
          audience: string
          channel: string
          created_at: string
          created_by: string | null
          description: string | null
          enabled: boolean
          filters: Json
          group_phone: string | null
          id: string
          last_run_at: string | null
          last_run_slot: string | null
          message_template: string
          name: string
          schedule_days: number[] | null
          schedule_time: string | null
          trigger_key: string
          trigger_type: string
          updated_at: string
        }
        Insert: {
          audience?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          enabled?: boolean
          filters?: Json
          group_phone?: string | null
          id?: string
          last_run_at?: string | null
          last_run_slot?: string | null
          message_template: string
          name: string
          schedule_days?: number[] | null
          schedule_time?: string | null
          trigger_key: string
          trigger_type: string
          updated_at?: string
        }
        Update: {
          audience?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          enabled?: boolean
          filters?: Json
          group_phone?: string | null
          id?: string
          last_run_at?: string | null
          last_run_slot?: string | null
          message_template?: string
          name?: string
          schedule_days?: number[] | null
          schedule_time?: string | null
          trigger_key?: string
          trigger_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_contacts: {
        Row: {
          created_at: string
          id: string
          last_message_at: string | null
          last_message_preview: string | null
          name: string | null
          origin: string
          phone_e164: string
          phone_key: string | null
          profile_pic_url: string | null
          status: string
          unread_count: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          name?: string | null
          origin?: string
          phone_e164: string
          phone_key?: string | null
          profile_pic_url?: string | null
          status?: string
          unread_count?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          name?: string | null
          origin?: string
          phone_e164?: string
          phone_key?: string | null
          profile_pic_url?: string | null
          status?: string
          unread_count?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          body: string | null
          contact_phone: string
          contact_phone_key: string | null
          created_at: string
          direction: string
          id: string
          media_type: string | null
          media_url: string | null
          raw: Json | null
          sent_by_user_id: string | null
          source_ref: string | null
          source_type: string
          status: string
          zapi_message_id: string | null
        }
        Insert: {
          body?: string | null
          contact_phone: string
          contact_phone_key?: string | null
          created_at?: string
          direction: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          raw?: Json | null
          sent_by_user_id?: string | null
          source_ref?: string | null
          source_type?: string
          status?: string
          zapi_message_id?: string | null
        }
        Update: {
          body?: string | null
          contact_phone?: string
          contact_phone_key?: string | null
          created_at?: string
          direction?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          raw?: Json | null
          sent_by_user_id?: string | null
          source_ref?: string | null
          source_type?: string
          status?: string
          zapi_message_id?: string | null
        }
        Relationships: []
      }
      whatsapp_outbox: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          message: string
          notification_type: string
          processed_at: string | null
          source_ref: string | null
          status: string
          target_phone: string | null
          user_id: string | null
        }
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          message: string
          notification_type: string
          processed_at?: string | null
          source_ref?: string | null
          status?: string
          target_phone?: string | null
          user_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          message?: string
          notification_type?: string
          processed_at?: string | null
          source_ref?: string | null
          status?: string
          target_phone?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      whatsapp_ranking_state: {
        Row: {
          first_user_id: string | null
          month: number
          top3_user_ids: string[]
          updated_at: string
          year: number
        }
        Insert: {
          first_user_id?: string | null
          month: number
          top3_user_ids?: string[]
          updated_at?: string
          year: number
        }
        Update: {
          first_user_id?: string | null
          month?: number
          top3_user_ids?: string[]
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      whatsapp_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message: string
          notification_type: string
          phone_e164: string | null
          provider: Database["public"]["Enums"]["whatsapp_provider"] | null
          provider_response: Json | null
          sent_at: string | null
          source_ref: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message: string
          notification_type: string
          phone_e164?: string | null
          provider?: Database["public"]["Enums"]["whatsapp_provider"] | null
          provider_response?: Json | null
          sent_at?: string | null
          source_ref?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message?: string
          notification_type?: string
          phone_e164?: string | null
          provider?: Database["public"]["Enums"]["whatsapp_provider"] | null
          provider_response?: Json | null
          sent_at?: string | null
          source_ref?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      whatsapp_settings: {
        Row: {
          api_key_secret: string
          base_url: string | null
          default_country_code: string
          enabled: boolean
          id: number
          instance_name: string | null
          msg_broadcast_intro: string
          msg_deadline_overdue_intro: string
          msg_deadline_today_intro: string
          msg_deadline_tomorrow_intro: string
          msg_new_task_intro: string
          msg_xp_rank_intro: string
          provider: Database["public"]["Enums"]["whatsapp_provider"]
          updated_at: string
          updated_by: string | null
          zapi_client_token_secret: string | null
        }
        Insert: {
          api_key_secret?: string
          base_url?: string | null
          default_country_code?: string
          enabled?: boolean
          id?: number
          instance_name?: string | null
          msg_broadcast_intro?: string
          msg_deadline_overdue_intro?: string
          msg_deadline_today_intro?: string
          msg_deadline_tomorrow_intro?: string
          msg_new_task_intro?: string
          msg_xp_rank_intro?: string
          provider?: Database["public"]["Enums"]["whatsapp_provider"]
          updated_at?: string
          updated_by?: string | null
          zapi_client_token_secret?: string | null
        }
        Update: {
          api_key_secret?: string
          base_url?: string | null
          default_country_code?: string
          enabled?: boolean
          id?: number
          instance_name?: string | null
          msg_broadcast_intro?: string
          msg_deadline_overdue_intro?: string
          msg_deadline_today_intro?: string
          msg_deadline_tomorrow_intro?: string
          msg_new_task_intro?: string
          msg_xp_rank_intro?: string
          provider?: Database["public"]["Enums"]["whatsapp_provider"]
          updated_at?: string
          updated_by?: string | null
          zapi_client_token_secret?: string | null
        }
        Relationships: []
      }
      xp_criteria: {
        Row: {
          category: string
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
          xp_value: number
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
          xp_value?: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
          xp_value?: number
        }
        Relationships: []
      }
      xp_monthly_processing: {
        Row: {
          criterion: string
          id: string
          month: number
          processed_at: string
          processed_by: string | null
          year: number
        }
        Insert: {
          criterion: string
          id?: string
          month: number
          processed_at?: string
          processed_by?: string | null
          year: number
        }
        Update: {
          criterion?: string
          id?: string
          month?: number
          processed_at?: string
          processed_by?: string | null
          year?: number
        }
        Relationships: []
      }
      xp_settings: {
        Row: {
          id: boolean
          late_penalize_all_assignees: boolean
          rank_1_xp: number
          rank_2_xp: number
          squad_destaque_xp: number
          task_late_penalty: number
          updated_at: string
          video_destaque_roles: string[]
          video_destaque_xp: number
        }
        Insert: {
          id?: boolean
          late_penalize_all_assignees?: boolean
          rank_1_xp?: number
          rank_2_xp?: number
          squad_destaque_xp?: number
          task_late_penalty?: number
          updated_at?: string
          video_destaque_roles?: string[]
          video_destaque_xp?: number
        }
        Update: {
          id?: boolean
          late_penalize_all_assignees?: boolean
          rank_1_xp?: number
          rank_2_xp?: number
          squad_destaque_xp?: number
          task_late_penalty?: number
          updated_at?: string
          video_destaque_roles?: string[]
          video_destaque_xp?: number
        }
        Relationships: []
      }
      xp_task_penalties: {
        Row: {
          applied_at: string
          id: string
          pm_task_id: string
          user_id: string
          xp_deducted: number
        }
        Insert: {
          applied_at?: string
          id?: string
          pm_task_id: string
          user_id: string
          xp_deducted: number
        }
        Update: {
          applied_at?: string
          id?: string
          pm_task_id?: string
          user_id?: string
          xp_deducted?: number
        }
        Relationships: []
      }
      xp_video_destaque: {
        Row: {
          id: string
          month: number
          pm_task_id: string
          selected_at: string
          selected_by: string | null
          year: number
        }
        Insert: {
          id?: string
          month: number
          pm_task_id: string
          selected_at?: string
          selected_by?: string | null
          year: number
        }
        Update: {
          id?: string
          month?: number
          pm_task_id?: string
          selected_at?: string
          selected_by?: string | null
          year?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_exists: { Args: never; Returns: boolean }
      apply_msg_template: {
        Args: { _template: string; _vars: Json }
        Returns: string
      }
      calendar_cycle_bounds: {
        Args: { _ref: string }
        Returns: {
          cycle_end: string
          cycle_start: string
        }[]
      }
      chat_conversation_type: {
        Args: { _conv: string }
        Returns: Database["public"]["Enums"]["chat_conversation_type"]
      }
      chat_ensure_general_member: { Args: never; Returns: string }
      chat_get_or_create_direct: {
        Args: { _other_user: string }
        Returns: string
      }
      chat_is_participant: {
        Args: { _conv: string; _uid: string }
        Returns: boolean
      }
      chat_mark_read: { Args: { _conv: string }; Returns: undefined }
      chat_message_conversation: { Args: { _msg: string }; Returns: string }
      chat_message_sender: { Args: { _msg: string }; Returns: string }
      check_client_exists: { Args: { _name: string }; Returns: boolean }
      client_status_at: {
        Args: { p_client: string; p_month: number; p_year: number }
        Returns: string
      }
      crm_is_phoneish: { Args: { _s: string }; Returns: boolean }
      crm_render_welcome: {
        Args: {
          _lead: Database["public"]["Tables"]["crm_leads"]["Row"]
          _template: string
        }
        Returns: string
      }
      crm_should_send_welcome: { Args: { _lead_id: string }; Returns: string }
      first_valid_name: { Args: { _names: string[] }; Returns: string }
      get_performance_month_totals: {
        Args: { _year: number }
        Returns: {
          month: number
          total: number
          user_id: string
        }[]
      }
      get_performance_year_summary: {
        Args: { _year: number }
        Returns: {
          avg_month: number
          high_months: number
          total_year: number
          user_id: string
        }[]
      }
      get_user_xp_summary: {
        Args: { _user_id: string }
        Returns: {
          available: number
          current_level: number
          current_level_name: string
          next_level: number
          next_level_name: string
          next_level_xp: number
          total_earned: number
          total_spent: number
        }[]
      }
      get_vapid_config: {
        Args: never
        Returns: {
          private_key: string
          public_key: string
          subject: string
        }[]
      }
      has_feature_permission: {
        Args: { _key: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_valid_person_name: { Args: { _name: string }; Returns: boolean }
      list_users_admin: {
        Args: never
        Returns: {
          access_request_id: string
          access_status: Database["public"]["Enums"]["access_request_status"]
          avatar_url: string
          decided_at: string
          decided_by: string
          display_name: string
          email: string
          is_active: boolean
          requested_at: string
          role_title: string
          role_titles: string[]
          user_id: string
        }[]
      }
      magic2_ensure_client_link: {
        Args: { _agenda_client_id: string }
        Returns: string
      }
      magic2_seed_year: { Args: { _year: number }; Returns: undefined }
      ops_capture_snapshot: { Args: { _note?: string }; Returns: undefined }
      pm_recalc_tag_points: {
        Args: { _pm_task_id: string }
        Returns: undefined
      }
      pm_resolve_content_type: {
        Args: { p_post_type: string; p_tags: string[] }
        Returns: Database["public"]["Enums"]["publication_content_type"]
      }
      pm_resync_correction: {
        Args: { _completed_stage: string; _pm_task_id: string }
        Returns: undefined
      }
      pm_sync_stage_completion:
        | {
            Args: {
              _completed_stage: string
              _pm_task_id: string
              _user_id?: string
            }
            Returns: undefined
          }
        | {
            Args: {
              _completed_stage: string
              _pm_task_id: string
              _scoring_user_ids?: string[]
              _user_id?: string
            }
            Returns: undefined
          }
      recompute_all_scores: {
        Args: { _month: number; _user_id: string; _year: number }
        Returns: undefined
      }
      recompute_metas_prazos: {
        Args: { _month: number; _user_id: string; _year: number }
        Returns: undefined
      }
      snapshot_unscored_tasks: { Args: never; Returns: number }
      toggle_stage_tasks_checklist: {
        Args: {
          _client_id: string
          _month: number
          _stage: Database["public"]["Enums"]["stage_type"]
          _year: number
        }
        Returns: {
          affected_tasks: number
          new_status: Database["public"]["Enums"]["task_status"]
          stage_completed: boolean
        }[]
      }
      verify_instagram_cron_secret: {
        Args: { candidate: string }
        Returns: boolean
      }
      verify_push_cron_secret: { Args: { candidate: string }; Returns: boolean }
      whatsapp_check_ranking_changes: {
        Args: { _month: number; _year: number }
        Returns: undefined
      }
      whatsapp_dispatch_event: {
        Args: {
          _key: string
          _source_ref?: string
          _user_id: string
          _vars: Json
        }
        Returns: number
      }
      whatsapp_enqueue: {
        Args: {
          _message: string
          _source_ref?: string
          _type: string
          _user_id: string
        }
        Returns: string
      }
      whatsapp_enqueue_phone: {
        Args: {
          _message: string
          _phone: string
          _source_ref?: string
          _type: string
        }
        Returns: string
      }
      whatsapp_is_lid_alias: {
        Args: { _key: string; _lid: string }
        Returns: boolean
      }
      whatsapp_link_contact_to_user: {
        Args: { _phone: string; _user_id: string }
        Returns: undefined
      }
      whatsapp_phone_key: { Args: { _raw: string }; Returns: string }
      whatsapp_rebuild_contact_summary: {
        Args: { _phone_key: string }
        Returns: undefined
      }
      xp_apply_monthly_rankings: {
        Args: { _month: number; _year: number }
        Returns: undefined
      }
      xp_apply_squad_destaque: {
        Args: { _month: number; _year: number }
        Returns: undefined
      }
      xp_apply_task_late_penalties: { Args: never; Returns: number }
      xp_apply_video_destaque: {
        Args: { _month: number; _pm_task_id: string; _year: number }
        Returns: undefined
      }
      xp_process_previous_month: { Args: never; Returns: undefined }
    }
    Enums: {
      access_request_status: "pending" | "approved" | "rejected"
      app_role: "admin" | "collaborator" | "planner" | "developer"
      calendar_status:
        | "em_montagem"
        | "enviado_ao_cliente"
        | "aprovado"
        | "alteracoes_solicitadas"
      chat_conversation_type: "general" | "direct"
      crm_loss_reason:
        | "preco"
        | "sem_retorno"
        | "concorrente"
        | "sem_orcamento"
        | "nao_era_momento"
        | "sem_perfil"
      crm_potencial: "baixo" | "medio" | "alto"
      crm_proposal_status:
        | "rascunho"
        | "enviada"
        | "aceita"
        | "recusada"
        | "expirada"
      crm_stage:
        | "novo_lead"
        | "primeiro_contato"
        | "qualificacao"
        | "diagnostico"
        | "proposta_enviada"
        | "follow_up"
        | "fechado"
        | "perdido"
      crm_task_status: "pendente" | "concluida" | "cancelada"
      crm_task_type: "ligacao" | "proposta" | "follow_up" | "reuniao"
      crm_urgencia: "baixa" | "media" | "alta"
      expense_category:
        | "administrativa"
        | "operacional"
        | "financeira"
        | "comercial"
        | "investimento"
      magic2_stage_type:
        | "captacao"
        | "edicao_videos"
        | "planejamento"
        | "design"
        | "pdf"
        | "alteracoes"
        | "agendamento"
      pm_priority: "baixa" | "media" | "alta" | "urgente"
      pm_stage:
        | "planejamento"
        | "roteiro"
        | "captacao"
        | "edicao"
        | "design"
        | "revisao"
        | "entrega"
        | "edicao_videos"
        | "pdf"
        | "alteracoes"
        | "agendamento"
      pm_status:
        | "backlog"
        | "em_andamento"
        | "em_aprovacao"
        | "concluido"
        | "pausado"
        | "cancelado"
      pm_subtask_status:
        | "nao_iniciado"
        | "em_producao"
        | "aguardando"
        | "em_revisao"
        | "aprovado"
        | "concluido"
        | "bloqueado"
      publication_content_type:
        | "carrossel"
        | "reel"
        | "video"
        | "story"
        | "outro"
        | "post"
        | "foto"
        | "video_feed"
      publication_status:
        | "aguardando_aprovacao"
        | "alteracao_solicitada"
        | "aprovada"
        | "em_montagem"
      reward_redemption_status:
        | "pendente"
        | "aprovado"
        | "recusado"
        | "entregue"
      stage_type:
        | "captacao"
        | "edicao_videos"
        | "planejamento"
        | "design"
        | "revisao"
        | "pdf"
        | "entrega"
        | "alteracoes"
        | "agendamento"
      task_status: "pendente" | "em_andamento" | "concluido"
      whatsapp_provider: "evolution" | "zapi"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      access_request_status: ["pending", "approved", "rejected"],
      app_role: ["admin", "collaborator", "planner", "developer"],
      calendar_status: [
        "em_montagem",
        "enviado_ao_cliente",
        "aprovado",
        "alteracoes_solicitadas",
      ],
      chat_conversation_type: ["general", "direct"],
      crm_loss_reason: [
        "preco",
        "sem_retorno",
        "concorrente",
        "sem_orcamento",
        "nao_era_momento",
        "sem_perfil",
      ],
      crm_potencial: ["baixo", "medio", "alto"],
      crm_proposal_status: [
        "rascunho",
        "enviada",
        "aceita",
        "recusada",
        "expirada",
      ],
      crm_stage: [
        "novo_lead",
        "primeiro_contato",
        "qualificacao",
        "diagnostico",
        "proposta_enviada",
        "follow_up",
        "fechado",
        "perdido",
      ],
      crm_task_status: ["pendente", "concluida", "cancelada"],
      crm_task_type: ["ligacao", "proposta", "follow_up", "reuniao"],
      crm_urgencia: ["baixa", "media", "alta"],
      expense_category: [
        "administrativa",
        "operacional",
        "financeira",
        "comercial",
        "investimento",
      ],
      magic2_stage_type: [
        "captacao",
        "edicao_videos",
        "planejamento",
        "design",
        "pdf",
        "alteracoes",
        "agendamento",
      ],
      pm_priority: ["baixa", "media", "alta", "urgente"],
      pm_stage: [
        "planejamento",
        "roteiro",
        "captacao",
        "edicao",
        "design",
        "revisao",
        "entrega",
        "edicao_videos",
        "pdf",
        "alteracoes",
        "agendamento",
      ],
      pm_status: [
        "backlog",
        "em_andamento",
        "em_aprovacao",
        "concluido",
        "pausado",
        "cancelado",
      ],
      pm_subtask_status: [
        "nao_iniciado",
        "em_producao",
        "aguardando",
        "em_revisao",
        "aprovado",
        "concluido",
        "bloqueado",
      ],
      publication_content_type: [
        "carrossel",
        "reel",
        "video",
        "story",
        "outro",
        "post",
        "foto",
        "video_feed",
      ],
      publication_status: [
        "aguardando_aprovacao",
        "alteracao_solicitada",
        "aprovada",
        "em_montagem",
      ],
      reward_redemption_status: [
        "pendente",
        "aprovado",
        "recusado",
        "entregue",
      ],
      stage_type: [
        "captacao",
        "edicao_videos",
        "planejamento",
        "design",
        "revisao",
        "pdf",
        "entrega",
        "alteracoes",
        "agendamento",
      ],
      task_status: ["pendente", "em_andamento", "concluido"],
      whatsapp_provider: ["evolution", "zapi"],
    },
  },
} as const

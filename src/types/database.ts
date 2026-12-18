/**
 * Tipos do banco de dados Supabase.
 *
 * GERADO AUTOMATICAMENTE a partir do schema (migrations em supabase/migrations).
 * Não edite à mão. Para regenerar depois de uma migration:
 *   npx supabase gen types typescript --local --schema public > src/types/database.ts
 *   (ou --project-id gwtohygukijsdvksgsik para ler da produção)
 *
 * Os helpers `Tables`, `TablesInsert`, `TablesUpdate` e `Enums` são atalhos:
 *   Tables<"profiles">        -> linha da tabela profiles
 *   TablesInsert<"ministries"> -> payload para insert
 *   Enums<"schedule_status">  -> "pendente" | "confirmado" | "recusado"
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      agenda_reminder_log: {
        Row: {
          created_at: string;
          error: string | null;
          ok: boolean;
          profile_id: string;
          window_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          error?: string | null;
          ok?: boolean;
          profile_id: string;
          window_id: string;
        };
        Update: {
          created_at?: string;
          error?: string | null;
          ok?: boolean;
          profile_id?: string;
          window_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agenda_reminder_log_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agenda_reminder_log_window_id_fkey";
            columns: ["window_id"];
            isOneToOne: false;
            referencedRelation: "agenda_windows";
            referencedColumns: ["id"];
          },
        ];
      };
      agenda_windows: {
        Row: {
          closed_at: string | null;
          deadline: string;
          id: string;
          ministry_id: string;
          month: string;
          opened_at: string;
          opened_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          deadline: string;
          id?: string;
          ministry_id: string;
          month: string;
          opened_at?: string;
          opened_by?: string | null;
        };
        Update: {
          closed_at?: string | null;
          deadline?: string;
          id?: string;
          ministry_id?: string;
          month?: string;
          opened_at?: string;
          opened_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "agenda_windows_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agenda_windows_opened_by_fkey";
            columns: ["opened_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      availability_responses: {
        Row: {
          available: boolean;
          event_id: string;
          id: string;
          ministry_id: string;
          profile_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          available: boolean;
          event_id: string;
          id?: string;
          ministry_id: string;
          profile_id?: string;
          updated_at?: string;
        };
        Update: {
          available?: boolean;
          event_id?: string;
          id?: string;
          ministry_id?: string;
          profile_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "availability_responses_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "availability_responses_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "availability_responses_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      event_template_runs: {
        Row: {
          event_date: string;
          template_id: string;
        };
        ComputedFields: never;
        Insert: {
          event_date: string;
          template_id: string;
        };
        Update: {
          event_date?: string;
          template_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_template_runs_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "event_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      event_templates: {
        Row: {
          active: boolean;
          created_at: string;
          end_time: string | null;
          id: string;
          ministry_id: string | null;
          notes: string | null;
          start_time: string;
          title: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          end_time?: string | null;
          id?: string;
          ministry_id?: string | null;
          notes?: string | null;
          start_time: string;
          title: string;
          weekday: number;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          end_time?: string | null;
          id?: string;
          ministry_id?: string | null;
          notes?: string | null;
          start_time?: string;
          title?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "event_templates_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          arrival_time: string | null;
          created_at: string;
          created_by: string | null;
          end_time: string | null;
          event_date: string;
          id: string;
          ministry_id: string | null;
          notes: string | null;
          start_time: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          arrival_time?: string | null;
          created_at?: string;
          created_by?: string | null;
          end_time?: string | null;
          event_date: string;
          id?: string;
          ministry_id?: string | null;
          notes?: string | null;
          start_time: string;
          title: string;
        };
        Update: {
          arrival_time?: string | null;
          created_at?: string;
          created_by?: string | null;
          end_time?: string | null;
          event_date?: string;
          id?: string;
          ministry_id?: string | null;
          notes?: string | null;
          start_time?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
        ];
      };
      ministries: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          scales_enabled: boolean;
          sees_all: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          scales_enabled?: boolean;
          sees_all?: boolean;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          scales_enabled?: boolean;
          sees_all?: boolean;
        };
        Relationships: [];
      };
      ministry_member_roles: {
        Row: {
          created_at: string;
          ministry_member_id: string;
          ministry_role_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ministry_member_id: string;
          ministry_role_id: string;
        };
        Update: {
          created_at?: string;
          ministry_member_id?: string;
          ministry_role_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ministry_member_roles_ministry_member_id_fkey";
            columns: ["ministry_member_id"];
            isOneToOne: false;
            referencedRelation: "ministry_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ministry_member_roles_ministry_role_id_fkey";
            columns: ["ministry_role_id"];
            isOneToOne: false;
            referencedRelation: "ministry_roles";
            referencedColumns: ["id"];
          },
        ];
      };
      ministry_members: {
        Row: {
          created_at: string;
          id: string;
          is_leader: boolean;
          is_vice_leader: boolean;
          ministry_id: string;
          ministry_role_id: string | null;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_leader?: boolean;
          is_vice_leader?: boolean;
          ministry_id: string;
          ministry_role_id?: string | null;
          profile_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_leader?: boolean;
          is_vice_leader?: boolean;
          ministry_id?: string;
          ministry_role_id?: string | null;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ministry_members_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ministry_members_ministry_role_id_ministry_id_fkey";
            columns: ["ministry_role_id", "ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministry_roles";
            referencedColumns: ["id", "ministry_id"];
          },
          {
            foreignKeyName: "ministry_members_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ministry_roles: {
        Row: {
          created_at: string;
          id: string;
          ministry_id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          ministry_id: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          ministry_id?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ministry_roles_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_log: {
        Row: {
          channel: string;
          created_at: string;
          error: string | null;
          id: string;
          kind: string;
          ok: boolean;
          schedule_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel?: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          kind: string;
          ok?: boolean;
          schedule_id: string;
        };
        Update: {
          channel?: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          kind?: string;
          ok?: boolean;
          schedule_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_log_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_details: {
        Row: {
          address_city: string | null;
          address_complement: string | null;
          address_district: string | null;
          address_number: string | null;
          address_state: string | null;
          address_street: string | null;
          address_zip: string | null;
          baptism_date: string | null;
          baptized: boolean | null;
          birth_date: string | null;
          birth_year_unknown: boolean;
          emergency_name: string | null;
          emergency_phone: string | null;
          gender: string | null;
          marital_status: string | null;
          member_since: string | null;
          profile_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_city?: string | null;
          address_complement?: string | null;
          address_district?: string | null;
          address_number?: string | null;
          address_state?: string | null;
          address_street?: string | null;
          address_zip?: string | null;
          baptism_date?: string | null;
          baptized?: boolean | null;
          birth_date?: string | null;
          birth_year_unknown?: boolean;
          emergency_name?: string | null;
          emergency_phone?: string | null;
          gender?: string | null;
          marital_status?: string | null;
          member_since?: string | null;
          profile_id: string;
          updated_at?: string;
        };
        Update: {
          address_city?: string | null;
          address_complement?: string | null;
          address_district?: string | null;
          address_number?: string | null;
          address_state?: string | null;
          address_street?: string | null;
          address_zip?: string | null;
          baptism_date?: string | null;
          baptized?: boolean | null;
          birth_date?: string | null;
          birth_year_unknown?: boolean;
          emergency_name?: string | null;
          emergency_phone?: string | null;
          gender?: string | null;
          marital_status?: string | null;
          member_since?: string | null;
          profile_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_details_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          active: boolean;
          avatar_url: string | null;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          nickname: string | null;
          phone: string | null;
          role_global: Database["public"]["Enums"]["global_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id: string;
          nickname?: string | null;
          phone?: string | null;
          role_global?: Database["public"]["Enums"]["global_role"];
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          nickname?: string | null;
          phone?: string | null;
          role_global?: Database["public"]["Enums"]["global_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      schedules: {
        Row: {
          created_at: string;
          decline_reason: string | null;
          event_id: string;
          id: string;
          ministry_id: string;
          ministry_member_id: string;
          ministry_role_id: string;
          published: boolean;
          responded_at: string | null;
          status: Database["public"]["Enums"]["schedule_status"];
          swap_requested: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decline_reason?: string | null;
          event_id: string;
          id?: string;
          ministry_id: string;
          ministry_member_id: string;
          ministry_role_id: string;
          published?: boolean;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["schedule_status"];
          swap_requested?: boolean;
        };
        Update: {
          created_at?: string;
          decline_reason?: string | null;
          event_id?: string;
          id?: string;
          ministry_id?: string;
          ministry_member_id?: string;
          ministry_role_id?: string;
          published?: boolean;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["schedule_status"];
          swap_requested?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "schedules_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "schedules_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "schedules_ministry_member_id_ministry_id_fkey";
            columns: ["ministry_member_id", "ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministry_members";
            referencedColumns: ["id", "ministry_id"];
          },
          {
            foreignKeyName: "schedules_ministry_role_id_ministry_id_fkey";
            columns: ["ministry_role_id", "ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministry_roles";
            referencedColumns: ["id", "ministry_id"];
          },
        ];
      };
      support_request_roles: {
        Row: {
          ministry_role_id: string;
          offered: number | null;
          quantity: number;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          ministry_role_id: string;
          offered?: number | null;
          quantity: number;
          request_id: string;
        };
        Update: {
          ministry_role_id?: string;
          offered?: number | null;
          quantity?: number;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_request_roles_ministry_role_id_fkey";
            columns: ["ministry_role_id"];
            isOneToOne: false;
            referencedRelation: "ministry_roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_request_roles_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "support_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      support_requests: {
        Row: {
          created_at: string;
          dismissed_at: string | null;
          event_id: string;
          id: string;
          ministry_id: string;
          note: string | null;
          requested_by: string | null;
          respond_by: string | null;
          responded_at: string | null;
          responded_by: string | null;
          response_note: string | null;
          status: Database["public"]["Enums"]["support_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dismissed_at?: string | null;
          event_id: string;
          id?: string;
          ministry_id: string;
          note?: string | null;
          requested_by?: string | null;
          respond_by?: string | null;
          responded_at?: string | null;
          responded_by?: string | null;
          response_note?: string | null;
          status?: Database["public"]["Enums"]["support_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          dismissed_at?: string | null;
          event_id?: string;
          id?: string;
          ministry_id?: string;
          note?: string | null;
          requested_by?: string | null;
          respond_by?: string | null;
          responded_at?: string | null;
          responded_by?: string | null;
          response_note?: string | null;
          status?: Database["public"]["Enums"]["support_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_requests_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_requests_ministry_id_fkey";
            columns: ["ministry_id"];
            isOneToOne: false;
            referencedRelation: "ministries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_requests_responded_by_fkey";
            columns: ["responded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      unavailability: {
        Row: {
          created_at: string;
          ends_on: string | null;
          event_id: string | null;
          id: string;
          kind: Database["public"]["Enums"]["unavailability_kind"];
          profile_id: string;
          reason: string | null;
          starts_on: string | null;
          template_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on?: string | null;
          event_id?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["unavailability_kind"];
          profile_id?: string;
          reason?: string | null;
          starts_on?: string | null;
          template_id?: string | null;
        };
        Update: {
          created_at?: string;
          ends_on?: string | null;
          event_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["unavailability_kind"];
          profile_id?: string;
          reason?: string | null;
          starts_on?: string | null;
          template_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "unavailability_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "unavailability_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "unavailability_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "event_templates";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_user_sign_ins: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          id: string;
          last_sign_in_at: string;
        }[];
      };
      agenda_reminders_due: {
        Args: { p_today?: string };
        Returns: {
          deadline: string;
          full_name: string;
          ministry_name: string;
          month: string;
          phone: string;
          profile_id: string;
          window_id: string;
        }[];
      };
      busy_profiles: {
        Args: { p_event_id: string; p_ministry: string };
        Returns: {
          profile_id: string;
        }[];
      };
      check_schedule_conflicts: {
        Args: { p_event_id: string; p_member_id: string };
        Returns: {
          event_title: string;
          ministry_name: string;
          schedule_id: string;
          starts_at: string;
        }[];
      };
      delete_blockers: {
        Args: { p_entity: string; p_id: string };
        Returns: {
          exemplos: string;
          item: string;
          total: number;
        }[];
      };
      event_unavailability: {
        Args: { p_event_ids: string[] };
        Returns: {
          ends_on: string;
          event_id: string;
          kind: Database["public"]["Enums"]["unavailability_kind"];
          profile_id: string;
          reason: string;
          starts_on: string;
          template_title: string;
        }[];
      };
      format_phone_br: { Args: { p: string }; Returns: string };
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_any_leader: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_any_member: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_leader_of: { Args: { p_ministry: string }; Returns: boolean };
      is_main_leader_of: { Args: { p_ministry: string }; Returns: boolean };
      is_member_of: { Args: { p_ministry: string }; Returns: boolean };
      is_secretaria: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_some_leader: { Args: { p_profile: string }; Returns: boolean };
      leads_person: { Args: { p_profile: string }; Returns: boolean };
      manages_calendar: { Args: Record<PropertyKey, never>; Returns: boolean };
      materialize_fixed_events: { Args: { p_weeks?: number }; Returns: number };
      ministry_events: {
        Args: { p_from: string; p_ministry: string; p_to: string };
        Returns: {
          arrival_time: string | null;
          created_at: string;
          created_by: string | null;
          end_time: string | null;
          event_date: string;
          id: string;
          ministry_id: string | null;
          notes: string | null;
          start_time: string;
          title: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "events";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      ministry_serves_event: { Args: { p_event: string; p_ministry: string }; Returns: boolean };
      reminders_due: {
        Args: { p_now?: string };
        Returns: {
          arrival_at: string;
          email: string;
          event_title: string;
          full_name: string;
          kind: string;
          ministry_name: string;
          phone: string;
          profile_id: string;
          role_name: string;
          schedule_id: string;
          starts_at: string;
          status: Database["public"]["Enums"]["schedule_status"];
        }[];
      };
      respond_support_request: {
        Args: {
          p_note?: string;
          p_offers?: Json;
          p_request_id: string;
          p_status: Database["public"]["Enums"]["support_status"];
        };
        Returns: {
          created_at: string;
          dismissed_at: string | null;
          event_id: string;
          id: string;
          ministry_id: string;
          note: string | null;
          requested_by: string | null;
          respond_by: string | null;
          responded_at: string | null;
          responded_by: string | null;
          response_note: string | null;
          status: Database["public"]["Enums"]["support_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "support_requests";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      respond_to_schedule: {
        Args: {
          p_reason?: string;
          p_schedule_id: string;
          p_status: Database["public"]["Enums"]["schedule_status"];
          p_swap?: boolean;
        };
        Returns: {
          created_at: string;
          decline_reason: string | null;
          event_id: string;
          id: string;
          ministry_id: string;
          ministry_member_id: string;
          ministry_role_id: string;
          published: boolean;
          responded_at: string | null;
          status: Database["public"]["Enums"]["schedule_status"];
          swap_requested: boolean;
        };
        SetofOptions: {
          from: "*";
          to: "schedules";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      respond_to_schedule_as: {
        Args: {
          p_profile_id: string;
          p_reason?: string;
          p_schedule_id: string;
          p_status: Database["public"]["Enums"]["schedule_status"];
          p_swap?: boolean;
        };
        Returns: {
          created_at: string;
          decline_reason: string | null;
          event_id: string;
          id: string;
          ministry_id: string;
          ministry_member_id: string;
          ministry_role_id: string;
          published: boolean;
          responded_at: string | null;
          status: Database["public"]["Enums"]["schedule_status"];
          swap_requested: boolean;
        };
        SetofOptions: {
          from: "*";
          to: "schedules";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      serves_in: { Args: { p_ministry: string }; Returns: boolean };
      shares_ministry_with: { Args: { p_profile: string }; Returns: boolean };
      upcoming_birthdays: {
        Args: { p_days?: number };
        Returns: {
          day: number;
          days_until: number;
          month: number;
          name: string;
          profile_id: string;
        }[];
      };
    };
    Enums: {
      global_role: "admin" | "user" | "secretaria";
      schedule_status: "pendente" | "confirmado" | "recusado";
      support_status: "pendente" | "aprovado" | "recusado" | "ajuste";
      unavailability_kind: "evento" | "periodo" | "recorrente";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      global_role: ["admin", "user", "secretaria"],
      schedule_status: ["pendente", "confirmado", "recusado"],
      support_status: ["pendente", "aprovado", "recusado", "ajuste"],
      unavailability_kind: ["evento", "periodo", "recorrente"],
    },
  },
} as const;

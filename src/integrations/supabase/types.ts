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
      booking_venues: {
        Row: {
          booking_id: string
          venue_id: string
        }
        Insert: {
          booking_id: string
          venue_id: string
        }
        Update: {
          booking_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_venues_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_venues_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          booking_group_id: string | null
          created_at: string
          date: string
          end_time: string
          event_done: boolean
          id: string
          notes: string | null
          organization_id: string
          permission_pdf_path: string | null
          permission_signed: boolean
          purpose: string
          requires_report: boolean
          start_time: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
        }
        Insert: {
          booking_group_id?: string | null
          created_at?: string
          date: string
          end_time: string
          event_done?: boolean
          id?: string
          notes?: string | null
          organization_id: string
          permission_pdf_path?: string | null
          permission_signed?: boolean
          purpose: string
          requires_report?: boolean
          start_time: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Update: {
          booking_group_id?: string | null
          created_at?: string
          date?: string
          end_time?: string
          event_done?: boolean
          id?: string
          notes?: string | null
          organization_id?: string
          permission_pdf_path?: string | null
          permission_signed?: boolean
          purpose?: string
          requires_report?: boolean
          start_time?: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reports: {
        Row: {
          admin_notes: string | null
          booking_group_id: string | null
          booking_id: string
          cancellation_phrase: string | null
          club_name: string
          created_at: string
          description: string
          event_name: string
          id: string
          image_paths: string[]
          organization_id: string
          pdf_path: string | null
          pocs: string
          student_count: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          sanction_photo_path: string | null
          status: string
          submission_type: string
          updated_at: string
          video_link: string | null
        }
        Insert: {
          admin_notes?: string | null
          booking_group_id?: string | null
          booking_id: string
          cancellation_phrase?: string | null
          club_name: string
          created_at?: string
          description?: string
          event_name: string
          id?: string
          image_paths?: string[]
          organization_id: string
          pdf_path?: string | null
          pocs?: string
          student_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sanction_photo_path?: string | null
          status?: string
          submission_type?: string
          updated_at?: string
          video_link?: string | null
        }
        Update: {
          admin_notes?: string | null
          booking_group_id?: string | null
          booking_id?: string
          cancellation_phrase?: string | null
          club_name?: string
          created_at?: string
          description?: string
          event_name?: string
          id?: string
          image_paths?: string[]
          organization_id?: string
          pdf_path?: string | null
          pocs?: string
          student_count?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sanction_photo_path?: string | null
          status?: string
          submission_type?: string
          updated_at?: string
          video_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_reports_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_credentials: {
        Row: {
          organization_id: string
          password: string
          updated_at: string
          username: string
        }
        Insert: {
          organization_id: string
          password: string
          updated_at?: string
          username: string
        }
        Update: {
          organization_id?: string
          password?: string
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_credentials_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          abbreviation: string
          auth_user_id: string | null
          blacklist_reason: string | null
          blacklisted_at: string | null
          category: Database["public"]["Enums"]["org_category"]
          created_at: string
          id: string
          is_blacklisted: boolean
          name: string
        }
        Insert: {
          abbreviation: string
          auth_user_id?: string | null
          blacklist_reason?: string | null
          blacklisted_at?: string | null
          category: Database["public"]["Enums"]["org_category"]
          created_at?: string
          id?: string
          is_blacklisted?: boolean
          name: string
        }
        Update: {
          abbreviation?: string
          auth_user_id?: string | null
          blacklist_reason?: string | null
          blacklisted_at?: string | null
          category?: Database["public"]["Enums"]["org_category"]
          created_at?: string
          id?: string
          is_blacklisted?: boolean
          name?: string
        }
        Relationships: []
      }
      sanctions: {
        Row: {
          advance_amount: string
          booking_group_id: string | null
          booking_id: string | null
          club_name: string
          created_at: string
          details_signed: string
          event_date: string
          event_description: string
          event_name: string
          expenditure_items: Json
          fund_source: string
          id: string
          organization_id: string | null
          recipient_name: string
          status: string
          time_text: string
          total_amount: number
          updated_at: string
          venues: string
        }
        Insert: {
          advance_amount?: string
          booking_group_id?: string | null
          booking_id?: string | null
          club_name?: string
          created_at?: string
          details_signed?: string
          event_date?: string
          event_description?: string
          event_name?: string
          expenditure_items?: Json
          fund_source?: string
          id?: string
          organization_id?: string | null
          recipient_name?: string
          status?: string
          time_text?: string
          total_amount?: number
          updated_at?: string
          venues?: string
        }
        Update: {
          advance_amount?: string
          booking_group_id?: string | null
          booking_id?: string | null
          club_name?: string
          created_at?: string
          details_signed?: string
          event_date?: string
          event_description?: string
          event_name?: string
          expenditure_items?: Json
          fund_source?: string
          id?: string
          organization_id?: string | null
          recipient_name?: string
          status?: string
          time_text?: string
          total_amount?: number
          updated_at?: string
          venues?: string
        }
        Relationships: [
          {
            foreignKeyName: "sanctions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sanctions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      venue_access: {
        Row: {
          organization_id: string
          venue_id: string
        }
        Insert: {
          organization_id: string
          venue_id: string
        }
        Update: {
          organization_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_access_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_access_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venues: {
        Row: {
          booking_enabled: boolean
          code: string
          id: string
          label: string
          restricted: boolean
          sort_order: number
        }
        Insert: {
          booking_enabled?: boolean
          code: string
          id?: string
          label: string
          restricted?: boolean
          sort_order?: number
        }
        Update: {
          booking_enabled?: boolean
          code?: string
          id?: string
          label?: string
          restricted?: boolean
          sort_order?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cancel_booking: { Args: { _booking_id: string }; Returns: Json }
      claim_admin: { Args: never; Returns: Json }
      claim_organization: { Args: { _abbr: string }; Returns: Json }
      create_booking: {
        Args: {
          _booking_group_id?: string | null
          _date: string
          _end: string
          _organization_id: string
          _purpose: string
          _start: string
          _venue_ids: string[]
        }
        Returns: Json
      }
      get_blocking_booking: {
        Args: {
          _ignore_group_id?: string | null
          _organization_id: string
        }
        Returns: {
          admin_notes: string | null
          booking_date: string
          booking_group_id: string | null
          booking_id: string
          event_name: string
          report_id: string | null
          report_status: string | null
          submission_type: string | null
        }[]
      }
      review_event_report: {
        Args: {
          _admin_notes?: string | null
          _decision: string
          _report_id: string
        }
        Returns: Json
      }
      attach_permission_pdf: {
        Args: {
          _booking_id: string
          _pdf_path: string
        }
        Returns: Json
      }
      set_venue_booking_enabled: {
        Args: {
          _enabled: boolean
          _venue_id: string
        }
        Returns: Json
      }
      set_booking_flags: {
        Args: {
          _booking_id: string
          _event_done?: boolean | null
          _permission_signed?: boolean | null
        }
        Returns: Json
      }
      set_org_blacklist: {
        Args: {
          _blacklisted: boolean
          _organization_id: string
          _reason?: string | null
        }
        Returns: Json
      }
      submit_event_cancellation: {
        Args: {
          _booking_id: string
          _phrase: string
        }
        Returns: Json
      }
      submit_event_report: {
        Args: {
          _booking_id: string
          _description: string
          _image_paths: string[]
          _pdf_path: string
          _pocs: string
          _sanction_photo_path?: string | null
          _video_link?: string | null
        }
        Returns: Json
      }
      current_org_id: { Args: never; Returns: string }
      delete_booking: { Args: { _booking_id: string }; Returns: Json }
      find_conflicts: {
        Args: {
          _date: string
          _end: string
          _exclude_booking?: string
          _start: string
          _venue_ids: string[]
        }
        Returns: {
          end_time: string
          org_abbr: string
          start_time: string
          venue_code: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      list_organizations: {
        Args: { _only_unclaimed?: boolean }
        Returns: {
          abbreviation: string
          category: Database["public"]["Enums"]["org_category"]
          name: string
        }[]
      }
      org_can_book: {
        Args: { _organization_id: string; _venue_ids: string[] }
        Returns: boolean
      }
      restore_booking: { Args: { _booking_id: string }; Returns: Json }
      update_booking: {
        Args: {
          _booking_id: string
          _date: string
          _end: string
          _purpose: string
          _start: string
          _venue_ids: string[]
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "org"
      booking_status: "confirmed" | "cancelled"
      org_category: "club" | "society"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "org"],
      booking_status: ["confirmed", "cancelled"],
      org_category: ["club", "society"],
    },
  },
} as const

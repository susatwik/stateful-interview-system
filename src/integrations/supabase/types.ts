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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      ai_responses: {
        Row: {
          category: string
          confidence: number
          created_at: string
          focus_mode: string
          id: string
          latency_ms: number | null
          low_reliability: boolean
          prompt: string
          response: Json | null
          resume_hash: string
          resume_updated_at: string
          role: string
          session_id: string | null
          status: string
          tokens_used: number | null
          user_id: string
          version: number
        }
        Insert: {
          category: string
          confidence?: number
          created_at?: string
          focus_mode: string
          id?: string
          latency_ms?: number | null
          low_reliability?: boolean
          prompt: string
          response?: Json | null
          resume_hash: string
          resume_updated_at?: string
          role: string
          session_id?: string | null
          status: string
          tokens_used?: number | null
          user_id: string
          version?: number
        }
        Update: {
          category?: string
          confidence?: number
          created_at?: string
          focus_mode?: string
          id?: string
          latency_ms?: number | null
          low_reliability?: boolean
          prompt?: string
          response?: Json | null
          resume_hash?: string
          resume_updated_at?: string
          role?: string
          session_id?: string | null
          status?: string
          tokens_used?: number | null
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_responses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      analysis_history: {
        Row: {
          created_at: string
          id: string
          job_description: string
          matched_keywords: string[] | null
          missing_keywords: string[] | null
          overall_feedback: string | null
          resume_text: string
          score: number
          sections: Json | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          job_description: string
          matched_keywords?: string[] | null
          missing_keywords?: string[] | null
          overall_feedback?: string | null
          resume_text: string
          score: number
          sections?: Json | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_description?: string
          matched_keywords?: string[] | null
          missing_keywords?: string[] | null
          overall_feedback?: string | null
          resume_text?: string
          score?: number
          sections?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "analysis_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      interview_history: {
        Row: {
          ai_model: string | null
          ai_tokens_input: number | null
          ai_tokens_output: number | null
          communication_score: number | null
          completed_at: string | null
          confidence_score: number | null
          created_at: string
          estimated_ai_cost_usd: number | null
          feedback: string | null
          id: string
          improvements: string[] | null
          interview_role: string | null
          is_public: boolean
          job_description: string | null
          messages: Json | null
          overall_score: number | null
          requests_count: number | null
          session_id: string | null
          share_token: string | null
          signals: Json | null
          strengths: string[] | null
          technical_score: number | null
          total_turns: number | null
          user_id: string
          verdict: string | null
        }
        Insert: {
          ai_model?: string | null
          ai_tokens_input?: number | null
          ai_tokens_output?: number | null
          communication_score?: number | null
          completed_at?: string | null
          confidence_score?: number | null
          created_at?: string
          estimated_ai_cost_usd?: number | null
          feedback?: string | null
          id?: string
          improvements?: string[] | null
          interview_role?: string | null
          is_public?: boolean
          job_description?: string | null
          messages?: Json | null
          overall_score?: number | null
          requests_count?: number | null
          session_id?: string | null
          share_token?: string | null
          signals?: Json | null
          strengths?: string[] | null
          technical_score?: number | null
          total_turns?: number | null
          user_id: string
          verdict?: string | null
        }
        Update: {
          ai_model?: string | null
          ai_tokens_input?: number | null
          ai_tokens_output?: number | null
          communication_score?: number | null
          completed_at?: string | null
          confidence_score?: number | null
          created_at?: string
          estimated_ai_cost_usd?: number | null
          feedback?: string | null
          id?: string
          improvements?: string[] | null
          interview_role?: string | null
          is_public?: boolean
          job_description?: string | null
          messages?: Json | null
          overall_score?: number | null
          requests_count?: number | null
          session_id?: string | null
          share_token?: string | null
          signals?: Json | null
          strengths?: string[] | null
          technical_score?: number | null
          total_turns?: number | null
          user_id?: string
          verdict?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interview_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      product_errors: {
        Row: {
          created_at: string
          error_type: string
          id: string
          metadata: Json
          route: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          error_type: string
          id?: string
          metadata?: Json
          route: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_type?: string
          id?: string
          metadata?: Json
          route?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_errors_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      product_events: {
        Row: {
          created_at: string
          event: string
          id: string
          metadata: Json
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event: string
          id?: string
          metadata?: Json
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          metadata?: Json
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      product_feedback: {
        Row: {
          created_at: string
          feedback_text: string | null
          helpful: boolean
          id: string
          interview_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          feedback_text?: string | null
          helpful: boolean
          id?: string
          interview_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          feedback_text?: string | null
          helpful?: boolean
          id?: string
          interview_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_feedback_interview_id_fkey"
            columns: ["interview_id"]
            isOneToOne: false
            referencedRelation: "interview_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          college: string | null
          created_at: string
          display_name: string | null
          graduation_year: number | null
          id: string
          target_role: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          college?: string | null
          created_at?: string
          display_name?: string | null
          graduation_year?: number | null
          id?: string
          target_role?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          college?: string | null
          created_at?: string
          display_name?: string | null
          graduation_year?: number | null
          id?: string
          target_role?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      resume_versions: {
        Row: {
          created_at: string
          id: string
          job_description: string | null
          optimized_text: string | null
          original_text: string
          user_id: string
          version_name: string
        }
        Insert: {
          created_at?: string
          id?: string
          job_description?: string | null
          optimized_text?: string | null
          original_text: string
          user_id: string
          version_name?: string
        }
        Update: {
          created_at?: string
          id?: string
          job_description?: string | null
          optimized_text?: string | null
          original_text?: string
          user_id?: string
          version_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "resume_versions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const

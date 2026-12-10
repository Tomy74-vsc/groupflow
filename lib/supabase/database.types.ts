
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "email_outbox": {
                  Row: {
                    "attempts": number,"id": string,"inquiry_id": string,"message_kind": string,"next_attempt_at": string,"recipient": string | null,"status": Database["public"]['Enums']["delivery_status"],"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"id"?: string,"inquiry_id": string,"message_kind": string,"next_attempt_at"?: string,"recipient"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"tenant_id": string
                  }
                  Update: {
                    "attempts"?: number,"id"?: string,"inquiry_id"?: string,"message_kind"?: string,"next_attempt_at"?: string,"recipient"?: string | null,"status"?: Database["public"]['Enums']["delivery_status"],"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_outbox_tenant_id_inquiry_id_fkey"
      columns: ["tenant_id","inquiry_id"]
isOneToOne: false
      referencedRelation: "inquiries"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"establishment_presentations": {
                  Row: {
                    "presentation": NonNullable<Json>,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "presentation": NonNullable<Json>,"tenant_id": string
                  }
                  Update: {
                    "presentation"?: NonNullable<Json>,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "establishment_presentations_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"inquiries": {
                  Row: {
                    "contact_email": string,"created_at": string,"date_flexible": boolean,"id": string,"party_size": number,"request_key": string,"requested_date": string | null,"status": Database["public"]['Enums']["inquiry_status"],"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_email": string,"created_at"?: string,"date_flexible"?: boolean,"id"?: string,"party_size": number,"request_key"?: string,"requested_date"?: string | null,"status"?: Database["public"]['Enums']["inquiry_status"],"tenant_id": string
                  }
                  Update: {
                    "contact_email"?: string,"created_at"?: string,"date_flexible"?: boolean,"id"?: string,"party_size"?: number,"request_key"?: string,"requested_date"?: string | null,"status"?: Database["public"]['Enums']["inquiry_status"],"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inquiries_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"inquiry_events": {
                  Row: {
                    "created_at": string,"event_type": string,"id": string,"inquiry_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_type": string,"id"?: string,"inquiry_id": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_type"?: string,"id"?: string,"inquiry_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inquiry_events_tenant_id_inquiry_id_fkey"
      columns: ["tenant_id","inquiry_id"]
isOneToOne: false
      referencedRelation: "inquiries"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"inquiry_notes": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"inquiry_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"inquiry_id": string,"tenant_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"inquiry_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inquiry_notes_tenant_id_inquiry_id_fkey"
      columns: ["tenant_id","inquiry_id"]
isOneToOne: false
      referencedRelation: "inquiries"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "role": string,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "role"?: string,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "role"?: string,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_settings": {
                  Row: {
                    "notification_email": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "notification_email"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "notification_email"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "active": boolean,"id": string,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: string,"name": string,"slug": string
                  }
                  Update: {
                    "active"?: boolean,"id"?: string,"name"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "prepare_invite":
{ Args: { "actor": string,"recipient": string,"target": string }; Returns: string
                           }
          }
          Enums: {
            "delivery_status": "pending"|"sent"|"failed","inquiry_status": "new"|"in_progress"|"closed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "delivery_status": ["pending", "sent", "failed"],"inquiry_status": ["new", "in_progress", "closed"]
          }
        }
} as const

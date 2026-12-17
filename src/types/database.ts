export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_settings: {
        Row: {
          approval_threshold: number;
          id: number;
          resort_name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approval_threshold?: number;
          id?: number;
          resort_name?: string;
          updated_at?: string;
        };
        Update: {
          approval_threshold?: number;
          id?: number;
          resort_name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          actor: string | null;
          at: string;
          id: number;
          new_data: Json | null;
          old_data: Json | null;
          row_id: string;
          table_name: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor?: string | null;
          at?: string;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          row_id: string;
          table_name: string;
        };
        Update: {
          action?: string;
          actor?: string | null;
          at?: string;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          row_id?: string;
          table_name?: string;
        };
        Relationships: [];
      };
      departments: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [];
      };
      doc_counters: {
        Row: {
          last_value: number;
          period: string;
          prefix: string;
        };
        ComputedFields: never;
        Insert: {
          last_value?: number;
          period: string;
          prefix: string;
        };
        Update: {
          last_value?: number;
          period?: string;
          prefix?: string;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          account_id: string | null;
          amount: number;
          approved_at: string | null;
          approved_by: string | null;
          category_id: string;
          created_at: string;
          created_by: string | null;
          department_id: string;
          description: string;
          expense_date: string;
          id: string;
          number: string;
          payment_method_id: string | null;
          reject_reason: string | null;
          status: Database["public"]["Enums"]["expense_status"];
          supplier_name: string | null;
          updated_at: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          amount: number;
          approved_at?: string | null;
          approved_by?: string | null;
          category_id: string;
          created_at?: string;
          created_by?: string | null;
          department_id: string;
          description: string;
          expense_date: string;
          id?: string;
          number?: string;
          payment_method_id?: string | null;
          reject_reason?: string | null;
          status?: Database["public"]["Enums"]["expense_status"];
          supplier_name?: string | null;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          account_id?: string | null;
          amount?: number;
          approved_at?: string | null;
          approved_by?: string | null;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          department_id?: string;
          description?: string;
          expense_date?: string;
          id?: string;
          number?: string;
          payment_method_id?: string | null;
          reject_reason?: string | null;
          status?: Database["public"]["Enums"]["expense_status"];
          supplier_name?: string | null;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "money_account_balances";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "money_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_payment_method_id_fkey";
            columns: ["payment_method_id"];
            isOneToOne: false;
            referencedRelation: "payment_methods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      income_categories: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      incomes: {
        Row: {
          account_id: string;
          amount: number;
          category_id: string;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          income_date: string;
          invoice_id: string | null;
          number: string;
          payment_method_id: string;
          updated_at: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount: number;
          category_id: string;
          created_at?: string;
          created_by?: string | null;
          description: string;
          id?: string;
          income_date: string;
          invoice_id?: string | null;
          number?: string;
          payment_method_id: string;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          account_id?: string;
          amount?: number;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          income_date?: string;
          invoice_id?: string | null;
          number?: string;
          payment_method_id?: string;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "incomes_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "money_account_balances";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incomes_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "money_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incomes_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "income_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incomes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incomes_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incomes_payment_method_id_fkey";
            columns: ["payment_method_id"];
            isOneToOne: false;
            referencedRelation: "payment_methods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incomes_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_lines: {
        Row: {
          amount: number | null;
          description: string;
          id: string;
          invoice_id: string;
          kind: Database["public"]["Enums"]["invoice_line_kind"];
          position: number;
          quantity: number;
          unit_price: number;
        };
        ComputedFields: never;
        Insert: {
          amount?: never;
          description: string;
          id?: string;
          invoice_id: string;
          kind: Database["public"]["Enums"]["invoice_line_kind"];
          position: number;
          quantity: number;
          unit_price: number;
        };
        Update: {
          amount?: never;
          description?: string;
          id?: string;
          invoice_id?: string;
          kind?: Database["public"]["Enums"]["invoice_line_kind"];
          position?: number;
          quantity?: number;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: {
          booking_code: string | null;
          created_at: string;
          created_by: string | null;
          guest_name: string;
          id: string;
          issued_on: string;
          note: string | null;
          number: string;
          paid: number;
          status: Database["public"]["Enums"]["invoice_status"] | null;
          total: number;
          updated_at: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          booking_code?: string | null;
          created_at?: string;
          created_by?: string | null;
          guest_name: string;
          id?: string;
          issued_on: string;
          note?: string | null;
          number?: string;
          paid?: number;
          status?: never;
          total?: number;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          booking_code?: string | null;
          created_at?: string;
          created_by?: string | null;
          guest_name?: string;
          id?: string;
          issued_on?: string;
          note?: string | null;
          number?: string;
          paid?: number;
          status?: never;
          total?: number;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "invoices_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      money_accounts: {
        Row: {
          account_no: string | null;
          bank_name: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["account_kind"];
          name: string;
          opening_balance: number;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          account_no?: string | null;
          bank_name?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind: Database["public"]["Enums"]["account_kind"];
          name: string;
          opening_balance?: number;
          sort_order?: number;
        };
        Update: {
          account_no?: string | null;
          bank_name?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["account_kind"];
          name?: string;
          opening_balance?: number;
          sort_order?: number;
        };
        Relationships: [];
      };
      payment_methods: {
        Row: {
          code: string;
          created_at: string;
          default_account_id: string | null;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["payment_kind"];
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          default_account_id?: string | null;
          id?: string;
          is_active?: boolean;
          kind: Database["public"]["Enums"]["payment_kind"];
          name: string;
          sort_order?: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          default_account_id?: string | null;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["payment_kind"];
          name?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "payment_methods_default_account_id_fkey";
            columns: ["default_account_id"];
            isOneToOne: false;
            referencedRelation: "money_account_balances";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_methods_default_account_id_fkey";
            columns: ["default_account_id"];
            isOneToOne: false;
            referencedRelation: "money_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          last_sign_in_at: string | null;
          phone: string | null;
          requested_role: Database["public"]["Enums"]["user_role"] | null;
          role: Database["public"]["Enums"]["user_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id: string;
          is_active?: boolean;
          last_sign_in_at?: string | null;
          phone?: string | null;
          requested_role?: Database["public"]["Enums"]["user_role"] | null;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          last_sign_in_at?: string | null;
          phone?: string | null;
          requested_role?: Database["public"]["Enums"]["user_role"] | null;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      finance_entries: {
        Row: {
          account: string | null;
          account_id: string | null;
          amount: number | null;
          category: string | null;
          department: string | null;
          description: string | null;
          entry_date: string | null;
          id: string | null;
          kind: string | null;
          number: string | null;
          payment_method: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      money_account_balances: {
        Row: {
          account_no: string | null;
          balance: number | null;
          bank_name: string | null;
          id: string | null;
          is_active: boolean | null;
          kind: Database["public"]["Enums"]["account_kind"] | null;
          name: string | null;
          opening_balance: number | null;
          sort_order: number | null;
          total_in: number | null;
          total_out: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      can_read_finance: { Args: Record<PropertyKey, never>; Returns: boolean };
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["user_role"];
      };
      is_manager: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      next_doc_number: {
        Args: { p_date: string; p_prefix: string };
        Returns: string;
      };
      refresh_invoice_paid: {
        Args: { p_invoice_id: string };
        Returns: undefined;
      };
      save_invoice: {
        Args: { p_invoice: Json; p_lines: Json };
        Returns: string;
      };
    };
    Enums: {
      account_kind: "cash" | "bank" | "ewallet" | "clearing";
      expense_status:
        | "draft"
        | "pending_approval"
        | "approved"
        | "paid"
        | "rejected"
        | "void";
      invoice_line_kind: "room" | "service" | "discount" | "other";
      invoice_status: "unpaid" | "partial" | "paid" | "void";
      payment_kind: "cash" | "bank" | "card" | "ewallet" | "ota" | "credit";
      user_role: "guest" | "receptionist" | "housekeeping" | "manager";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_kind: ["cash", "bank", "ewallet", "clearing"],
      expense_status: [
        "draft",
        "pending_approval",
        "approved",
        "paid",
        "rejected",
        "void",
      ],
      invoice_line_kind: ["room", "service", "discount", "other"],
      invoice_status: ["unpaid", "partial", "paid", "void"],
      payment_kind: ["cash", "bank", "card", "ewallet", "ota", "credit"],
      user_role: ["guest", "receptionist", "housekeeping", "manager"],
    },
  },
} as const;

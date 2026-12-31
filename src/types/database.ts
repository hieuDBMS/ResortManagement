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
          sale_stock_from: string;
          sale_warehouse_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approval_threshold?: number;
          id?: number;
          resort_name?: string;
          sale_stock_from?: string;
          sale_warehouse_id?: string | null;
          updated_at?: string;
        };
        Update: {
          approval_threshold?: number;
          id?: number;
          resort_name?: string;
          sale_stock_from?: string;
          sale_warehouse_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "app_settings_sale_warehouse_id_fkey";
            columns: ["sale_warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance_codes: {
        Row: {
          category: Database["public"]["Enums"]["attendance_category"];
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          paid_days: number;
          sort_order: number;
          work_days: number;
        };
        ComputedFields: never;
        Insert: {
          category: Database["public"]["Enums"]["attendance_category"];
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          paid_days: number;
          sort_order?: number;
          work_days: number;
        };
        Update: {
          category?: Database["public"]["Enums"]["attendance_category"];
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          paid_days?: number;
          sort_order?: number;
          work_days?: number;
        };
        Relationships: [];
      };
      attendance_days: {
        Row: {
          code_id: string;
          employee_id: string;
          id: string;
          note: string | null;
          overtime_kind: Database["public"]["Enums"]["overtime_kind"] | null;
          overtime_minutes: number;
          time_in: string | null;
          time_out: string | null;
          updated_at: string;
          updated_by: string | null;
          version: number;
          work_date: string;
        };
        ComputedFields: never;
        Insert: {
          code_id: string;
          employee_id: string;
          id?: string;
          note?: string | null;
          overtime_kind?: Database["public"]["Enums"]["overtime_kind"] | null;
          overtime_minutes?: number;
          time_in?: string | null;
          time_out?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
          work_date: string;
        };
        Update: {
          code_id?: string;
          employee_id?: string;
          id?: string;
          note?: string | null;
          overtime_kind?: Database["public"]["Enums"]["overtime_kind"] | null;
          overtime_minutes?: number;
          time_in?: string | null;
          time_out?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
          work_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_days_code_id_fkey";
            columns: ["code_id"];
            isOneToOne: false;
            referencedRelation: "attendance_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_days_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_days_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance_periods: {
        Row: {
          closed_at: string | null;
          closed_by: string | null;
          closed_by_name: string | null;
          id: string;
          month: string;
          payroll: Json | null;
          people: Json | null;
          reopen_reason: string | null;
          reopened_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          closed_by?: string | null;
          closed_by_name?: string | null;
          id?: string;
          month: string;
          payroll?: Json | null;
          people?: Json | null;
          reopen_reason?: string | null;
          reopened_at?: string | null;
        };
        Update: {
          closed_at?: string | null;
          closed_by?: string | null;
          closed_by_name?: string | null;
          id?: string;
          month?: string;
          payroll?: Json | null;
          people?: Json | null;
          reopen_reason?: string | null;
          reopened_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_periods_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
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
          book: Database["public"]["Enums"]["finance_book"];
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          book?: Database["public"]["Enums"]["finance_book"];
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
        };
        Update: {
          book?: Database["public"]["Enums"]["finance_book"];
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
      employee_pay: {
        Row: {
          created_at: string;
          daily_wage: number | null;
          days_off: number | null;
          employee_id: string;
          from_month: string;
          half_day: boolean;
          id: string;
          monthly_salary: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          daily_wage?: number | null;
          days_off?: number | null;
          employee_id: string;
          from_month: string;
          half_day?: boolean;
          id?: string;
          monthly_salary?: number | null;
        };
        Update: {
          created_at?: string;
          daily_wage?: number | null;
          days_off?: number | null;
          employee_id?: string;
          from_month?: string;
          half_day?: boolean;
          id?: string;
          monthly_salary?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "employee_pay_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
        ];
      };
      employees: {
        Row: {
          code: string;
          created_at: string;
          department_id: string;
          end_date: string | null;
          full_name: string;
          id: string;
          job_title: string | null;
          phone: string | null;
          start_date: string;
          updated_at: string;
          usual_day_off: number | null;
        };
        ComputedFields: never;
        Insert: {
          code?: string;
          created_at?: string;
          department_id: string;
          end_date?: string | null;
          full_name: string;
          id?: string;
          job_title?: string | null;
          phone?: string | null;
          start_date: string;
          updated_at?: string;
          usual_day_off?: number | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          department_id?: string;
          end_date?: string | null;
          full_name?: string;
          id?: string;
          job_title?: string | null;
          phone?: string | null;
          start_date?: string;
          updated_at?: string;
          usual_day_off?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "employees_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_categories: {
        Row: {
          book: Database["public"]["Enums"]["finance_book"];
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          book?: Database["public"]["Enums"]["finance_book"];
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
        };
        Update: {
          book?: Database["public"]["Enums"]["finance_book"];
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
          items: NonNullable<Json>;
          number: string;
          payment_method_id: string | null;
          reject_reason: string | null;
          status: Database["public"]["Enums"]["expense_status"];
          stock_document_id: string | null;
          supplier_id: string | null;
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
          items?: NonNullable<Json>;
          number?: string;
          payment_method_id?: string | null;
          reject_reason?: string | null;
          status?: Database["public"]["Enums"]["expense_status"];
          stock_document_id?: string | null;
          supplier_id?: string | null;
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
          items?: NonNullable<Json>;
          number?: string;
          payment_method_id?: string | null;
          reject_reason?: string | null;
          status?: Database["public"]["Enums"]["expense_status"];
          stock_document_id?: string | null;
          supplier_id?: string | null;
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
            foreignKeyName: "expenses_stock_document_id_fkey";
            columns: ["stock_document_id"];
            isOneToOne: false;
            referencedRelation: "stock_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "supplier_totals";
            referencedColumns: ["supplier_id"];
          },
          {
            foreignKeyName: "expenses_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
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
      fish_baskets: {
        Row: {
          box_id: string;
          changed_ms: number;
          created_at: string;
          deleted_at: string | null;
          first_kg: number;
          id: string;
          kg: number;
          updated_at: string;
          weighed_at: string;
        };
        ComputedFields: never;
        Insert: {
          box_id: string;
          changed_ms: number;
          created_at?: string;
          deleted_at?: string | null;
          first_kg: number;
          id: string;
          kg: number;
          updated_at?: string;
          weighed_at: string;
        };
        Update: {
          box_id?: string;
          changed_ms?: number;
          created_at?: string;
          deleted_at?: string | null;
          first_kg?: number;
          id?: string;
          kg?: number;
          updated_at?: string;
          weighed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fish_baskets_box_id_fkey";
            columns: ["box_id"];
            isOneToOne: false;
            referencedRelation: "fish_boxes";
            referencedColumns: ["id"];
          },
        ];
      };
      fish_boxes: {
        Row: {
          created_at: string;
          grade: string;
          id: string;
          lot_id: string;
          position: number;
          price: number | null;
          trader_baskets: number | null;
          trader_kg: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          grade?: string;
          id: string;
          lot_id: string;
          position: number;
          price?: number | null;
          trader_baskets?: number | null;
          trader_kg?: number | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          grade?: string;
          id?: string;
          lot_id?: string;
          position?: number;
          price?: number | null;
          trader_baskets?: number | null;
          trader_kg?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fish_boxes_lot_id_fkey";
            columns: ["lot_id"];
            isOneToOne: false;
            referencedRelation: "fish_lots";
            referencedColumns: ["id"];
          },
        ];
      };
      fish_crops: {
        Row: {
          created_at: string;
          ended_on: string | null;
          id: string;
          lessons: string | null;
          pond_id: string;
          sale_price: number | null;
          seed_cost: number | null;
          seed_source: string | null;
          species: string;
          started_on: string;
          stocked_count: number | null;
          stocked_grams: number | null;
          stocked_on: string | null;
          survival_pct: number;
          target_grams: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ended_on?: string | null;
          id?: string;
          lessons?: string | null;
          pond_id: string;
          sale_price?: number | null;
          seed_cost?: number | null;
          seed_source?: string | null;
          species?: string;
          started_on: string;
          stocked_count?: number | null;
          stocked_grams?: number | null;
          stocked_on?: string | null;
          survival_pct?: number;
          target_grams?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ended_on?: string | null;
          id?: string;
          lessons?: string | null;
          pond_id?: string;
          sale_price?: number | null;
          seed_cost?: number | null;
          seed_source?: string | null;
          species?: string;
          started_on?: string;
          stocked_count?: number | null;
          stocked_grams?: number | null;
          stocked_on?: string | null;
          survival_pct?: number;
          target_grams?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fish_crops_pond_id_fkey";
            columns: ["pond_id"];
            isOneToOne: false;
            referencedRelation: "fish_ponds";
            referencedColumns: ["id"];
          },
        ];
      };
      fish_entries: {
        Row: {
          alkalinity: number | null;
          ammonia: number | null;
          amount: number | null;
          at: string | null;
          clarity: number | null;
          created_at: string;
          created_by: string | null;
          crop_id: string;
          day: string;
          fish_count: number | null;
          id: string;
          iron: number | null;
          item: string | null;
          kind: Database["public"]["Enums"]["fish_entry_kind"];
          lot_id: string | null;
          nitrite: number | null;
          note: string | null;
          oxygen: number | null;
          ph: number | null;
          step: string | null;
          temperature: number | null;
          unit: string | null;
          unit_price: number | null;
          updated_at: string;
          withdrawal_days: number | null;
        };
        ComputedFields: never;
        Insert: {
          alkalinity?: number | null;
          ammonia?: number | null;
          amount?: number | null;
          at?: string | null;
          clarity?: number | null;
          created_at?: string;
          created_by?: string | null;
          crop_id: string;
          day: string;
          fish_count?: number | null;
          id?: string;
          iron?: number | null;
          item?: string | null;
          kind: Database["public"]["Enums"]["fish_entry_kind"];
          lot_id?: string | null;
          nitrite?: number | null;
          note?: string | null;
          oxygen?: number | null;
          ph?: number | null;
          step?: string | null;
          temperature?: number | null;
          unit?: string | null;
          unit_price?: number | null;
          updated_at?: string;
          withdrawal_days?: number | null;
        };
        Update: {
          alkalinity?: number | null;
          ammonia?: number | null;
          amount?: number | null;
          at?: string | null;
          clarity?: number | null;
          created_at?: string;
          created_by?: string | null;
          crop_id?: string;
          day?: string;
          fish_count?: number | null;
          id?: string;
          iron?: number | null;
          item?: string | null;
          kind?: Database["public"]["Enums"]["fish_entry_kind"];
          lot_id?: string | null;
          nitrite?: number | null;
          note?: string | null;
          oxygen?: number | null;
          ph?: number | null;
          step?: string | null;
          temperature?: number | null;
          unit?: string | null;
          unit_price?: number | null;
          updated_at?: string;
          withdrawal_days?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "fish_entries_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fish_entries_crop_id_fkey";
            columns: ["crop_id"];
            isOneToOne: false;
            referencedRelation: "fish_crops";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fish_entries_lot_id_fkey";
            columns: ["lot_id"];
            isOneToOne: true;
            referencedRelation: "fish_lots";
            referencedColumns: ["id"];
          },
        ];
      };
      fish_lots: {
        Row: {
          advance: number;
          box_rule: Database["public"]["Enums"]["fish_box_rule"];
          box_size: number;
          buyer_name: string | null;
          buyer_phone: string | null;
          checks: NonNullable<Json>;
          closed_at: string | null;
          cost: number;
          created_at: string;
          deleted_at: string | null;
          id: string;
          income_id: string | null;
          lot_date: string;
          note: string | null;
          number: string;
          pond: string | null;
          pricing: NonNullable<Json>;
          reset_at: string | null;
          shrink_pct: number;
          tare_kg: number;
          updated_at: string;
          vehicle: string | null;
          fish_lot_json: Json | null;
        };
        ComputedFields: "fish_lot_json";
        Insert: {
          advance?: number;
          box_rule?: Database["public"]["Enums"]["fish_box_rule"];
          box_size?: number;
          buyer_name?: string | null;
          buyer_phone?: string | null;
          checks?: NonNullable<Json>;
          closed_at?: string | null;
          cost?: number;
          created_at?: string;
          deleted_at?: string | null;
          id: string;
          income_id?: string | null;
          lot_date: string;
          note?: string | null;
          number?: string;
          pond?: string | null;
          pricing?: NonNullable<Json>;
          reset_at?: string | null;
          shrink_pct?: number;
          tare_kg?: number;
          updated_at?: string;
          vehicle?: string | null;
        };
        Update: {
          advance?: number;
          box_rule?: Database["public"]["Enums"]["fish_box_rule"];
          box_size?: number;
          buyer_name?: string | null;
          buyer_phone?: string | null;
          checks?: NonNullable<Json>;
          closed_at?: string | null;
          cost?: number;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          income_id?: string | null;
          lot_date?: string;
          note?: string | null;
          number?: string;
          pond?: string | null;
          pricing?: NonNullable<Json>;
          reset_at?: string | null;
          shrink_pct?: number;
          tare_kg?: number;
          updated_at?: string;
          vehicle?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "fish_lots_income_id_fkey";
            columns: ["income_id"];
            isOneToOne: false;
            referencedRelation: "incomes";
            referencedColumns: ["id"];
          },
        ];
      };
      fish_ponds: {
        Row: {
          acid: Database["public"]["Enums"]["pond_acid"];
          area_m2: number;
          created_at: string;
          depth_m: number;
          id: string;
          is_active: boolean;
          name: string;
          note: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          acid?: Database["public"]["Enums"]["pond_acid"];
          area_m2: number;
          created_at?: string;
          depth_m?: number;
          id?: string;
          is_active?: boolean;
          name: string;
          note?: string | null;
          updated_at?: string;
        };
        Update: {
          acid?: Database["public"]["Enums"]["pond_acid"];
          area_m2?: number;
          created_at?: string;
          depth_m?: number;
          id?: string;
          is_active?: boolean;
          name?: string;
          note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      holidays: {
        Row: {
          created_at: string;
          day: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          day: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          day?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      income_categories: {
        Row: {
          book: Database["public"]["Enums"]["finance_book"];
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          book?: Database["public"]["Enums"]["finance_book"];
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
        };
        Update: {
          book?: Database["public"]["Enums"]["finance_book"];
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
          items: NonNullable<Json>;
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
          items?: NonNullable<Json>;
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
          items?: NonNullable<Json>;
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
      item_categories: {
        Row: {
          created_at: string;
          expense_category_id: string | null;
          id: string;
          is_active: boolean;
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expense_category_id?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          expense_category_id?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "item_categories_expense_category_id_fkey";
            columns: ["expense_category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      items: {
        Row: {
          base_unit: string;
          category_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          min_stock: number;
          name: string;
          note: string | null;
          sku: string;
          track_expiry: boolean;
          units: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          base_unit: string;
          category_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          min_stock?: number;
          name: string;
          note?: string | null;
          sku?: string;
          track_expiry?: boolean;
          units?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          base_unit?: string;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          min_stock?: number;
          name?: string;
          note?: string | null;
          sku?: string;
          track_expiry?: boolean;
          units?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "items_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "item_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_categories: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: NonNullable<Json>;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: NonNullable<Json>;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: NonNullable<Json>;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      menu_items: {
        Row: {
          category_id: string;
          created_at: string;
          description: NonNullable<Json>;
          id: string;
          image_path: string | null;
          is_active: boolean;
          is_available: boolean;
          name: NonNullable<Json>;
          options: NonNullable<Json>;
          price: number;
          sort_order: number;
          tags: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          created_at?: string;
          description?: NonNullable<Json>;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          is_available?: boolean;
          name: NonNullable<Json>;
          options?: NonNullable<Json>;
          price: number;
          sort_order?: number;
          tags?: string[];
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          created_at?: string;
          description?: NonNullable<Json>;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          is_available?: boolean;
          name?: NonNullable<Json>;
          options?: NonNullable<Json>;
          price?: number;
          sort_order?: number;
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "menu_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_orders: {
        Row: {
          cancel_reason: string | null;
          created_at: string;
          currency: string | null;
          done_at: string | null;
          guest_name: string | null;
          handled_by: string | null;
          id: string;
          language: string;
          lines: NonNullable<Json>;
          note: string | null;
          number: number;
          order_day: string;
          place_id: string;
          place_kind: Database["public"]["Enums"]["menu_place_kind"];
          place_label: string;
          printed_at: string | null;
          request_id: string;
          status: Database["public"]["Enums"]["menu_order_status"];
          total: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancel_reason?: string | null;
          created_at?: string;
          currency?: string | null;
          done_at?: string | null;
          guest_name?: string | null;
          handled_by?: string | null;
          id?: string;
          language?: string;
          lines: NonNullable<Json>;
          note?: string | null;
          number: number;
          order_day?: string;
          place_id: string;
          place_kind: Database["public"]["Enums"]["menu_place_kind"];
          place_label: string;
          printed_at?: string | null;
          request_id: string;
          status?: Database["public"]["Enums"]["menu_order_status"];
          total: number;
          updated_at?: string;
        };
        Update: {
          cancel_reason?: string | null;
          created_at?: string;
          currency?: string | null;
          done_at?: string | null;
          guest_name?: string | null;
          handled_by?: string | null;
          id?: string;
          language?: string;
          lines?: NonNullable<Json>;
          note?: string | null;
          number?: number;
          order_day?: string;
          place_id?: string;
          place_kind?: Database["public"]["Enums"]["menu_place_kind"];
          place_label?: string;
          printed_at?: string | null;
          request_id?: string;
          status?: Database["public"]["Enums"]["menu_order_status"];
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_orders_handled_by_fkey";
            columns: ["handled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "menu_orders_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: false;
            referencedRelation: "menu_places";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_places: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["menu_place_kind"];
          label: string;
          sort_order: number;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind: Database["public"]["Enums"]["menu_place_kind"];
          label: string;
          sort_order?: number;
          token?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["menu_place_kind"];
          label?: string;
          sort_order?: number;
          token?: string;
        };
        Relationships: [];
      };
      menu_settings: {
        Row: {
          id: number;
          ordering_open: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: number;
          ordering_open?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: number;
          ordering_open?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      money_accounts: {
        Row: {
          account_no: string | null;
          bank_name: string | null;
          book: Database["public"]["Enums"]["finance_book"] | null;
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
          book?: Database["public"]["Enums"]["finance_book"] | null;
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
          book?: Database["public"]["Enums"]["finance_book"] | null;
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
      payroll_rules: {
        Row: {
          created_at: string;
          days_off: number;
          days_off_paid: boolean;
          from_month: string;
          hours_per_day: number;
          id: string;
          ot_holiday: number;
          ot_normal: number;
          ot_rest_day: number;
          unused_day_off_rate: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          days_off: number;
          days_off_paid?: boolean;
          from_month: string;
          hours_per_day: number;
          id?: string;
          ot_holiday: number;
          ot_normal: number;
          ot_rest_day: number;
          unused_day_off_rate?: number;
        };
        Update: {
          created_at?: string;
          days_off?: number;
          days_off_paid?: boolean;
          from_month?: string;
          hours_per_day?: number;
          id?: string;
          ot_holiday?: number;
          ot_normal?: number;
          ot_rest_day?: number;
          unused_day_off_rate?: number;
        };
        Relationships: [];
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
      purchase_requests: {
        Row: {
          created_at: string;
          created_by: string | null;
          created_by_name: string | null;
          decided_at: string | null;
          decided_by: string | null;
          decided_by_name: string | null;
          decision_note: string | null;
          department_id: string | null;
          id: string;
          items: NonNullable<Json>;
          needed_by: string | null;
          number: string;
          reason: string | null;
          request_date: string;
          status: Database["public"]["Enums"]["purchase_request_status"];
          title: string;
          total_amount: number;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          created_by_name?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          decided_by_name?: string | null;
          decision_note?: string | null;
          department_id?: string | null;
          id?: string;
          items: NonNullable<Json>;
          needed_by?: string | null;
          number?: string;
          reason?: string | null;
          request_date?: string;
          status?: Database["public"]["Enums"]["purchase_request_status"];
          title: string;
          total_amount?: number;
          updated_at?: string;
          version?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          created_by_name?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          decided_by_name?: string | null;
          decision_note?: string | null;
          department_id?: string | null;
          id?: string;
          items?: NonNullable<Json>;
          needed_by?: string | null;
          number?: string;
          reason?: string | null;
          request_date?: string;
          status?: Database["public"]["Enums"]["purchase_request_status"];
          title?: string;
          total_amount?: number;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_requests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      receipt_files: {
        Row: {
          created_at: string;
          created_by: string | null;
          drive_id: string;
          id: string;
          mime_type: string;
          name: string;
          size: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          drive_id: string;
          id: string;
          mime_type: string;
          name: string;
          size: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          drive_id?: string;
          id?: string;
          mime_type?: string;
          name?: string;
          size?: number;
        };
        Relationships: [
          {
            foreignKeyName: "receipt_files_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      receipt_links: {
        Row: {
          created_at: string;
          document_id: string | null;
          expense_id: string | null;
          file_id: string;
          id: string;
          income_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          document_id?: string | null;
          expense_id?: string | null;
          file_id: string;
          id?: string;
          income_id?: string | null;
        };
        Update: {
          created_at?: string;
          document_id?: string | null;
          expense_id?: string | null;
          file_id?: string;
          id?: string;
          income_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "receipt_links_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "stock_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_links_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: false;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_links_file_id_fkey";
            columns: ["file_id"];
            isOneToOne: false;
            referencedRelation: "receipt_files";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_links_income_id_fkey";
            columns: ["income_id"];
            isOneToOne: false;
            referencedRelation: "incomes";
            referencedColumns: ["id"];
          },
        ];
      };
      sale_items: {
        Row: {
          item_id: string | null;
          key: string;
          name: string;
          quantity: number;
          unit: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          item_id?: string | null;
          key: string;
          name: string;
          quantity?: number;
          unit?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          item_id?: string | null;
          key?: string;
          name?: string;
          quantity?: number;
          unit?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sale_items_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sale_items_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_document_lines: {
        Row: {
          base_quantity: number;
          booked_quantity: number | null;
          document_id: string;
          expiry_date: string | null;
          factor: number;
          id: string;
          item_id: string;
          lot_no: string | null;
          position: number;
          quantity: number;
          unit: string;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          base_quantity: number;
          booked_quantity?: number | null;
          document_id: string;
          expiry_date?: string | null;
          factor: number;
          id?: string;
          item_id: string;
          lot_no?: string | null;
          position: number;
          quantity: number;
          unit: string;
          value?: number;
        };
        Update: {
          base_quantity?: number;
          booked_quantity?: number | null;
          document_id?: string;
          expiry_date?: string | null;
          factor?: number;
          id?: string;
          item_id?: string;
          lot_no?: string | null;
          position?: number;
          quantity?: number;
          unit?: string;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_document_lines_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "stock_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_document_lines_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_documents: {
        Row: {
          created_at: string;
          created_by: string | null;
          department_id: string | null;
          doc_date: string;
          id: string;
          income_id: string | null;
          note: string | null;
          number: string;
          reason: string | null;
          replaces: string | null;
          request_hash: string;
          supplier_id: string | null;
          to_warehouse_id: string | null;
          total_value: number;
          type: Database["public"]["Enums"]["stock_document_type"];
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          warehouse_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          department_id?: string | null;
          doc_date: string;
          id?: string;
          income_id?: string | null;
          note?: string | null;
          number: string;
          reason?: string | null;
          replaces?: string | null;
          request_hash: string;
          supplier_id?: string | null;
          to_warehouse_id?: string | null;
          total_value?: number;
          type: Database["public"]["Enums"]["stock_document_type"];
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          warehouse_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          department_id?: string | null;
          doc_date?: string;
          id?: string;
          income_id?: string | null;
          note?: string | null;
          number?: string;
          reason?: string | null;
          replaces?: string | null;
          request_hash?: string;
          supplier_id?: string | null;
          to_warehouse_id?: string | null;
          total_value?: number;
          type?: Database["public"]["Enums"]["stock_document_type"];
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          warehouse_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_documents_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_documents_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_documents_income_id_fkey";
            columns: ["income_id"];
            isOneToOne: false;
            referencedRelation: "incomes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_documents_replaces_fkey";
            columns: ["replaces"];
            isOneToOne: true;
            referencedRelation: "stock_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_documents_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "supplier_totals";
            referencedColumns: ["supplier_id"];
          },
          {
            foreignKeyName: "stock_documents_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_documents_to_warehouse_id_fkey";
            columns: ["to_warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_documents_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_documents_warehouse_id_fkey";
            columns: ["warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          created_at: string;
          direction: string;
          document_id: string;
          expiry_date: string | null;
          id: number;
          is_reversal: boolean;
          item_id: string;
          line_id: string;
          lot_no: string | null;
          movement_date: string;
          quantity: number;
          value: number;
          warehouse_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          direction: string;
          document_id: string;
          expiry_date?: string | null;
          id?: never;
          is_reversal?: boolean;
          item_id: string;
          line_id: string;
          lot_no?: string | null;
          movement_date: string;
          quantity: number;
          value: number;
          warehouse_id: string;
        };
        Update: {
          created_at?: string;
          direction?: string;
          document_id?: string;
          expiry_date?: string | null;
          id?: never;
          is_reversal?: boolean;
          item_id?: string;
          line_id?: string;
          lot_no?: string | null;
          movement_date?: string;
          quantity?: number;
          value?: number;
          warehouse_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "stock_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_line_id_fkey";
            columns: ["line_id"];
            isOneToOne: false;
            referencedRelation: "stock_document_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_warehouse_id_fkey";
            columns: ["warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["id"];
          },
        ];
      };
      suppliers: {
        Row: {
          address: string | null;
          contact_name: string | null;
          created_at: string;
          created_by: string | null;
          email: string | null;
          id: string;
          is_active: boolean;
          name: string;
          note: string | null;
          payment_terms_days: number | null;
          phone: string | null;
          tax_code: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          contact_name?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          note?: string | null;
          payment_terms_days?: number | null;
          phone?: string | null;
          tax_code?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          contact_name?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          note?: string | null;
          payment_terms_days?: number | null;
          phone?: string | null;
          tax_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "suppliers_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      warehouses: {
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
    };
    Views: {
      finance_entries: {
        Row: {
          account: string | null;
          account_id: string | null;
          amount: number | null;
          book: Database["public"]["Enums"]["finance_book"] | null;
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
          book: Database["public"]["Enums"]["finance_book"] | null;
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
      stock_balances: {
        Row: {
          item_id: string | null;
          quantity: number | null;
          value: number | null;
          warehouse_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_movements_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_warehouse_id_fkey";
            columns: ["warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_lots: {
        Row: {
          expiry_date: string | null;
          item_id: string | null;
          lot_no: string | null;
          quantity: number | null;
          warehouse_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_movements_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_warehouse_id_fkey";
            columns: ["warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_totals: {
        Row: {
          oldest_unpaid: string | null;
          owed: number | null;
          purchased: number | null;
          supplier_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          oldest_unpaid?: never;
          owed?: never;
          purchased?: never;
          supplier_id?: string | null;
        };
        Update: {
          oldest_unpaid?: never;
          owed?: never;
          purchased?: never;
          supplier_id?: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      assert_stock: { Args: { p_items: string[] }; Returns: undefined };
      attendance_month: { Args: { p_month: string }; Returns: Json };
      can_approve_purchases: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      can_handle_orders: { Args: Record<PropertyKey, never>; Returns: boolean };
      can_read_finance: { Args: Record<PropertyKey, never>; Returns: boolean };
      can_read_people: { Args: Record<PropertyKey, never>; Returns: boolean };
      can_request_purchases: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      claim_menu_order: { Args: { p_id: string }; Returns: boolean };
      close_attendance: { Args: { p_month: string }; Returns: undefined };
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["user_role"];
      };
      days_off_carried: { Args: { p_month: string }; Returns: Json };
      expense_items_valid: {
        Args: { p_amount: number; p_items: Json };
        Returns: boolean;
      };
      fish_book: { Args: Record<PropertyKey, never>; Returns: Json };
      fish_crop_board: { Args: { p_crop?: string }; Returns: Json };
      fish_lot_json: {
        Args: {
          p_lot: Omit<
            Database["public"]["Tables"]["fish_lots"]["Row"],
            Database["public"]["Tables"]["fish_lots"]["ComputedFields"]
          >;
        };
        Returns: Json;
      };
      fish_lot_stays_closed: {
        Args: {
          p_lot_id: string;
          p_synced_lot_id: string;
          p_synced_was_closed: boolean;
        };
        Returns: boolean;
      };
      is_fish_figure: {
        Args: { p_max: number; p_value: Json };
        Returns: boolean;
      };
      is_fish_pricing: { Args: { p_pricing: Json }; Returns: boolean };
      is_manager: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_menu_options: { Args: { p_options: Json }; Returns: boolean };
      is_menu_text: {
        Args: { p_required: boolean; p_text: Json };
        Returns: boolean;
      };
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      item_units_valid: {
        Args: { p_base_unit: string; p_units: Json };
        Returns: boolean;
      };
      lock_attendance_month: {
        Args: { p_month: string };
        Returns: {
          closed_at: string | null;
          closed_by: string | null;
          closed_by_name: string | null;
          id: string;
          month: string;
          payroll: Json | null;
          people: Json | null;
          reopen_reason: string | null;
          reopened_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "attendance_periods";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      menu_line_choices: {
        Args: { p_language: string; p_options: Json; p_wanted: Json };
        Returns: Json;
      };
      menu_order_status: {
        Args: { p_ids: string[]; p_token: string };
        Returns: {
          cancel_reason: string;
          created_at: string;
          guest_name: string;
          id: string;
          lines: Json;
          note: string;
          number: number;
          status: Database["public"]["Enums"]["menu_order_status"];
          total: number;
        }[];
      };
      menu_place: {
        Args: { p_token: string };
        Returns: {
          kind: Database["public"]["Enums"]["menu_place_kind"];
          label: string;
          ordering_open: boolean;
        }[];
      };
      merge_fish_lots: {
        Args: { p_from: string; p_into: string };
        Returns: undefined;
      };
      next_doc_number: {
        Args: { p_date: string; p_prefix: string };
        Returns: string;
      };
      payroll_month: { Args: { p_month: string }; Returns: Json };
      payroll_rates: { Args: { p_month: string }; Returns: Json };
      payroll_terms: { Args: { p_month: string }; Returns: Json };
      place_menu_order: {
        Args: {
          p_currency?: string;
          p_guest_name?: string;
          p_language?: string;
          p_lines: Json;
          p_note?: string;
          p_request_id: string;
          p_token: string;
        };
        Returns: {
          id: string;
          number: number;
          status: Database["public"]["Enums"]["menu_order_status"];
          total: number;
        }[];
      };
      post_stock_document: { Args: { p: Json }; Returns: Json };
      purchase_items_total: { Args: { p_items: Json }; Returns: number };
      reopen_attendance: {
        Args: { p_month: string; p_reason: string };
        Returns: undefined;
      };
      reverse_stock_document: {
        Args: {
          p_doc: Omit<
            Database["public"]["Tables"]["stock_documents"]["Row"],
            Database["public"]["Tables"]["stock_documents"]["ComputedFields"]
          >;
          p_full: boolean;
        };
        Returns: undefined;
      };
      save_attendance: {
        Args: { p_changes: Json; p_month: string };
        Returns: Json;
      };
      set_income_stock: {
        Args: { p_income: string; p_lines: Json };
        Returns: Json;
      };
      set_menu_item_available: {
        Args: { p_available: boolean; p_id: string };
        Returns: undefined;
      };
      set_menu_order_status: {
        Args: {
          p_id: string;
          p_reason?: string;
          p_status: Database["public"]["Enums"]["menu_order_status"];
        };
        Returns: {
          cancel_reason: string | null;
          created_at: string;
          currency: string | null;
          done_at: string | null;
          guest_name: string | null;
          handled_by: string | null;
          id: string;
          language: string;
          lines: NonNullable<Json>;
          note: string | null;
          number: number;
          order_day: string;
          place_id: string;
          place_kind: Database["public"]["Enums"]["menu_place_kind"];
          place_label: string;
          printed_at: string | null;
          request_id: string;
          status: Database["public"]["Enums"]["menu_order_status"];
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "menu_orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_menu_ordering_open: { Args: { p_open: boolean }; Returns: undefined };
      settle_replaced_receipt: {
        Args: { p_new: string; p_old: string };
        Returns: undefined;
      };
      sold_item_totals: {
        Args: {
          p_book?: Database["public"]["Enums"]["finance_book"];
          p_from: string;
          p_to: string;
        };
        Returns: {
          amount: number;
          name: string;
          quantity: number;
          source: string;
          times: number;
          unit: string;
        }[];
      };
      split_fish_lot: {
        Args: { p_box_ids: string[]; p_lot_id: string; p_new_lot_id: string };
        Returns: undefined;
      };
      stock_quantity_text: {
        Args: { p_quantity: number; p_unit: string };
        Returns: string;
      };
      stock_report: {
        Args: { p_from: string; p_to: string; p_warehouse?: string };
        Returns: {
          closing_quantity: number;
          closing_value: number;
          in_quantity: number;
          in_value: number;
          item_id: string;
          opening_quantity: number;
          opening_value: number;
          out_quantity: number;
          out_value: number;
        }[];
      };
      stock_usage: {
        Args: { p_from: string; p_to: string; p_warehouse?: string };
        Returns: {
          department: string;
          reason: string;
          value: number;
        }[];
      };
      sync_fish_lot: {
        Args: {
          p_baskets?: Json;
          p_boxes?: Json;
          p_lot?: Json;
          p_lot_id: string;
          p_since?: string;
        };
        Returns: Json;
      };
      take_stock: {
        Args: {
          p_date: string;
          p_exact_lot: boolean;
          p_line: Omit<
            Database["public"]["Tables"]["stock_document_lines"]["Row"],
            Database["public"]["Tables"]["stock_document_lines"]["ComputedFields"]
          >;
          p_quantity: number;
          p_warehouse: string;
        };
        Returns: number;
      };
      void_stock_document: {
        Args: { p_delete_expense?: boolean; p_id: string; p_reason: string };
        Returns: undefined;
      };
    };
    Enums: {
      account_kind: "cash" | "bank" | "ewallet" | "clearing";
      attendance_category:
        | "work"
        | "paid_leave"
        | "holiday"
        | "rest"
        | "sick"
        | "unpaid"
        | "absent";
      expense_status:
        | "draft"
        | "pending_approval"
        | "approved"
        | "paid"
        | "rejected"
        | "void";
      finance_book: "resort" | "fish" | "garden" | "field" | "poultry";
      fish_box_rule: "kg" | "baskets" | "manual";
      fish_entry_kind:
        | "prepare"
        | "feed"
        | "medicine"
        | "treatment"
        | "water"
        | "loss"
        | "sample"
        | "rain"
        | "harvest"
        | "cost"
        | "note";
      menu_order_status: "new" | "printed" | "done" | "cancelled";
      menu_place_kind: "table" | "room";
      overtime_kind: "normal" | "rest_day" | "holiday";
      payment_kind: "cash" | "bank" | "card" | "ewallet" | "ota" | "credit";
      pond_acid: "heavy" | "light";
      purchase_request_status: "pending" | "approved" | "rejected";
      stock_document_type: "receipt" | "issue" | "transfer" | "count";
      user_role:
        "guest" | "receptionist" | "housekeeping" | "manager" | "director";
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
      attendance_category: [
        "work",
        "paid_leave",
        "holiday",
        "rest",
        "sick",
        "unpaid",
        "absent",
      ],
      expense_status: [
        "draft",
        "pending_approval",
        "approved",
        "paid",
        "rejected",
        "void",
      ],
      finance_book: ["resort", "fish", "garden", "field", "poultry"],
      fish_box_rule: ["kg", "baskets", "manual"],
      fish_entry_kind: [
        "prepare",
        "feed",
        "medicine",
        "treatment",
        "water",
        "loss",
        "sample",
        "rain",
        "harvest",
        "cost",
        "note",
      ],
      menu_order_status: ["new", "printed", "done", "cancelled"],
      menu_place_kind: ["table", "room"],
      overtime_kind: ["normal", "rest_day", "holiday"],
      payment_kind: ["cash", "bank", "card", "ewallet", "ota", "credit"],
      pond_acid: ["heavy", "light"],
      purchase_request_status: ["pending", "approved", "rejected"],
      stock_document_type: ["receipt", "issue", "transfer", "count"],
      user_role: [
        "guest",
        "receptionist",
        "housekeeping",
        "manager",
        "director",
      ],
    },
  },
} as const;

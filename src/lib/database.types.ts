export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      categories: {
        Row: {
          active: boolean;
          id: string;
          name: string;
          parent_id: string | null;
          position: number;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          id?: string;
          name: string;
          parent_id?: string | null;
          position?: number;
          slug: string;
        };
        Update: {
          active?: boolean;
          id?: string;
          name?: string;
          parent_id?: string | null;
          position?: number;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      cities: {
        Row: {
          country_code: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          country_code: string;
          id?: string;
          name: string;
        };
        Update: {
          country_code?: string;
          id?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cities_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
        ];
      };
      contacts: {
        Row: {
          channel: string;
          client_id: string | null;
          created_at: string;
          id: string;
          invited_at: string | null;
          product_id: string | null;
          seller_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel?: string;
          client_id?: string | null;
          created_at?: string;
          id?: string;
          invited_at?: string | null;
          product_id?: string | null;
          seller_id: string;
        };
        Update: {
          channel?: string;
          client_id?: string | null;
          created_at?: string;
          id?: string;
          invited_at?: string | null;
          product_id?: string | null;
          seller_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contacts_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contacts_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "sellers";
            referencedColumns: ["id"];
          },
        ];
      };
      countries: {
        Row: {
          accepted_id_types: string[];
          code: string;
          currency: string;
          featured_slots: number;
          languages: string[];
          name: string;
          opened_at: string | null;
          phase: number;
          phone_prefix: string;
          product_quota: number;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_id_types?: string[];
          code: string;
          currency?: string;
          featured_slots?: number;
          languages?: string[];
          name: string;
          opened_at?: string | null;
          phase?: number;
          phone_prefix: string;
          product_quota?: number;
          status?: string;
        };
        Update: {
          accepted_id_types?: string[];
          code?: string;
          currency?: string;
          featured_slots?: number;
          languages?: string[];
          name?: string;
          opened_at?: string | null;
          phase?: number;
          phone_prefix?: string;
          product_quota?: number;
          status?: string;
        };
        Relationships: [];
      };
      favorites: {
        Row: {
          created_at: string;
          product_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          product_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          product_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "favorites_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "favorites_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      featured_sellers: {
        Row: {
          clicks: number;
          country_code: string;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          position: number;
          seller_id: string;
          source: string;
          starts_at: string | null;
          status: string;
          views: number;
        };
        ComputedFields: never;
        Insert: {
          clicks?: number;
          country_code: string;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          position: number;
          seller_id: string;
          source: string;
          starts_at?: string | null;
          status?: string;
          views?: number;
        };
        Update: {
          clicks?: number;
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          position?: number;
          seller_id?: string;
          source?: string;
          starts_at?: string | null;
          status?: string;
          views?: number;
        };
        Relationships: [
          {
            foreignKeyName: "featured_sellers_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "featured_sellers_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "sellers";
            referencedColumns: ["id"];
          },
        ];
      };
      follows: {
        Row: {
          created_at: string;
          seller_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          seller_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          seller_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "follows_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "sellers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follows_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      markets: {
        Row: {
          active: boolean;
          city_id: string;
          id: string;
          lat: number | null;
          lng: number | null;
          name: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          city_id: string;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          name: string;
          slug: string;
        };
        Update: {
          active?: boolean;
          city_id?: string;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          name?: string;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: "markets_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          kind: string;
          link: string | null;
          read_at: string | null;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          link?: string | null;
          read_at?: string | null;
          title: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string | null;
          read_at?: string | null;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      product_images: {
        Row: {
          height: number | null;
          id: string;
          position: number;
          product_id: string;
          storage_key: string;
          width: number | null;
        };
        ComputedFields: never;
        Insert: {
          height?: number | null;
          id?: string;
          position: number;
          product_id: string;
          storage_key: string;
          width?: number | null;
        };
        Update: {
          height?: number | null;
          id?: string;
          position?: number;
          product_id?: string;
          storage_key?: string;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_stats_daily: {
        Row: {
          contacts: number;
          day: string;
          product_id: string;
          views: number;
        };
        ComputedFields: never;
        Insert: {
          contacts?: number;
          day: string;
          product_id: string;
          views?: number;
        };
        Update: {
          contacts?: number;
          day?: string;
          product_id?: string;
          views?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_stats_daily_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          category_id: string;
          colors: string[];
          condition: string;
          created_at: string;
          currency: string;
          deleted_at: string | null;
          description: string | null;
          id: string;
          price: number | null;
          price_negotiable: boolean;
          rating_avg: number;
          rating_count: number;
          search: unknown;
          seller_id: string;
          sizes: string[];
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          colors?: string[];
          condition?: string;
          created_at?: string;
          currency?: string;
          deleted_at?: string | null;
          description?: string | null;
          id?: string;
          price?: number | null;
          price_negotiable?: boolean;
          rating_avg?: number;
          rating_count?: number;
          search?: unknown;
          seller_id: string;
          sizes?: string[];
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          colors?: string[];
          condition?: string;
          created_at?: string;
          currency?: string;
          deleted_at?: string | null;
          description?: string | null;
          id?: string;
          price?: number | null;
          price_negotiable?: boolean;
          rating_avg?: number;
          rating_count?: number;
          search?: unknown;
          seller_id?: string;
          sizes?: string[];
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "sellers";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          city_id: string | null;
          country_code: string | null;
          created_at: string;
          deleted_at: string | null;
          first_name: string | null;
          id: string;
          language: string;
          status: string;
          terms_accepted_at: string;
          terms_version: string | null;
        };
        ComputedFields: never;
        Insert: {
          city_id?: string | null;
          country_code?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          first_name?: string | null;
          id: string;
          language?: string;
          status?: string;
          terms_accepted_at?: string;
          terms_version?: string | null;
        };
        Update: {
          city_id?: string | null;
          country_code?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          first_name?: string | null;
          id?: string;
          language?: string;
          status?: string;
          terms_accepted_at?: string;
          terms_version?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_city_in_country";
            columns: ["city_id", "country_code"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id", "country_code"];
          },
          {
            foreignKeyName: "profiles_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
        ];
      };
      report_reasons: {
        Row: {
          id: number;
          label: string;
          severity: number;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          label: string;
          severity: number;
        };
        Update: {
          id?: never;
          label?: string;
          severity?: number;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          comment: string | null;
          country_code: string | null;
          created_at: string;
          handled_at: string | null;
          handled_by: string | null;
          id: string;
          reason_id: number;
          reporter_id: string | null;
          resolution: string | null;
          status: string;
          target_id: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          comment?: string | null;
          country_code?: string | null;
          created_at?: string;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          reason_id: number;
          reporter_id?: string | null;
          resolution?: string | null;
          status?: string;
          target_id: string;
          target_type: string;
        };
        Update: {
          comment?: string | null;
          country_code?: string | null;
          created_at?: string;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          reason_id?: number;
          reporter_id?: string | null;
          resolution?: string | null;
          status?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "reports_reason_id_fkey";
            columns: ["reason_id"];
            isOneToOne: false;
            referencedRelation: "report_reasons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          author_name: string | null;
          comment: string | null;
          created_at: string;
          id: string;
          product_id: string;
          rating: number;
          seller_id: string;
          seller_reply: string | null;
          seller_reply_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          author_name?: string | null;
          comment?: string | null;
          created_at?: string;
          id?: string;
          product_id: string;
          rating: number;
          seller_id: string;
          seller_reply?: string | null;
          seller_reply_at?: string | null;
          status?: string;
        };
        Update: {
          author_name?: string | null;
          comment?: string | null;
          created_at?: string;
          id?: string;
          product_id?: string;
          rating?: number;
          seller_id?: string;
          seller_reply?: string | null;
          seller_reply_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "sellers";
            referencedColumns: ["id"];
          },
        ];
      };
      seller_stats_daily: {
        Row: {
          contact_clicks: number;
          day: string;
          new_followers: number;
          seller_id: string;
          shop_views: number;
        };
        ComputedFields: never;
        Insert: {
          contact_clicks?: number;
          day: string;
          new_followers?: number;
          seller_id: string;
          shop_views?: number;
        };
        Update: {
          contact_clicks?: number;
          day?: string;
          new_followers?: number;
          seller_id?: string;
          shop_views?: number;
        };
        Relationships: [
          {
            foreignKeyName: "seller_stats_daily_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "sellers";
            referencedColumns: ["id"];
          },
        ];
      };
      sellers: {
        Row: {
          country_code: string;
          created_at: string;
          deleted_at: string | null;
          description: string | null;
          followers_count: number;
          id: string;
          logo_key: string | null;
          main_category_id: string | null;
          market_id: string | null;
          opening_hours: Json | null;
          products_count: number;
          rating_avg: number;
          rating_count: number;
          shop_name: string;
          slug: string;
          stall_location: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country_code: string;
          created_at?: string;
          deleted_at?: string | null;
          description?: string | null;
          followers_count?: number;
          id?: string;
          logo_key?: string | null;
          main_category_id?: string | null;
          market_id?: string | null;
          opening_hours?: Json | null;
          products_count?: number;
          rating_avg?: number;
          rating_count?: number;
          shop_name: string;
          slug: string;
          stall_location?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          country_code?: string;
          created_at?: string;
          deleted_at?: string | null;
          description?: string | null;
          followers_count?: number;
          id?: string;
          logo_key?: string | null;
          main_category_id?: string | null;
          market_id?: string | null;
          opening_hours?: Json | null;
          products_count?: number;
          rating_avg?: number;
          rating_count?: number;
          shop_name?: string;
          slug?: string;
          stall_location?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sellers_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "sellers_main_category_id_fkey";
            columns: ["main_category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sellers_market_id_fkey";
            columns: ["market_id"];
            isOneToOne: false;
            referencedRelation: "markets";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_country: {
        Args: { p_code: string; p_currency: string; p_languages: string[]; p_name: string; p_prefix: string };
        Returns: undefined;
      };
      begin_code: { Args: { p_channel: string; p_ip: string; p_target: string }; Returns: undefined };
      begin_verify: { Args: { p_ip: string; p_target: string }; Returns: boolean };
      cancel_invite: { Args: { p_user: string }; Returns: undefined };
      change_shop_identity: {
        Args: { p_market: string; p_name: string; p_user: string; p_whatsapp: string; p_whatsapp_hmac: string };
        Returns: string;
      };
      close_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      contact_seller: {
        Args: { p_product?: string; p_seller: string };
        Returns: {
          currency: string;
          price: number;
          product_title: string;
          whatsapp_enc: string;
        }[];
      };
      create_first_admin: { Args: { p_name: string; p_user: string }; Returns: undefined };
      create_my_shop: {
        Args: {
          p_category: string;
          p_country: string;
          p_id: string;
          p_market: string;
          p_name: string;
          p_stall: string;
          p_user: string;
          p_whatsapp: string;
          p_whatsapp_hmac: string;
        };
        Returns: string;
      };
      create_report: {
        Args: { p_comment?: string; p_reason: number; p_target: string; p_type: string };
        Returns: undefined;
      };
      create_review: { Args: { p_comment?: string; p_product: string; p_rating: number }; Returns: string };
      dashboard: { Args: { p_country: string; p_days: number }; Returns: Json };
      decide_seller: { Args: { p_decision: string; p_reason?: string; p_seller: string }; Returns: undefined };
      decide_seller_seen: {
        Args: { p_decision: string; p_reason: string; p_seen: string; p_seller: string };
        Returns: undefined;
      };
      delete_role: { Args: { p_id: string }; Returns: undefined };
      delete_seller: { Args: { p_confirm_name: string; p_reason: string; p_seller: string }; Returns: undefined };
      end_featured: { Args: { p_id: string }; Returns: undefined };
      photos_purged: { Args: { p_keys: string[] }; Returns: undefined };
      photos_to_purge: { Args: Record<PropertyKey, never>; Returns: Json };
      erase_closed_accounts: { Args: Record<PropertyKey, never>; Returns: number };
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json };
      get_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      handle_report: { Args: { p_report: string; p_resolution?: string; p_status: string }; Returns: undefined };
      housekeeping: { Args: Record<PropertyKey, never>; Returns: Json };
      identities_to_purge: {
        Args: Record<PropertyKey, never>;
        Returns: {
          back_key: string;
          front_key: string;
          id: string;
          selfie_key: string;
        }[];
      };
      identity_purged: { Args: { p_id: string }; Returns: undefined };
      invite_reviews: { Args: Record<PropertyKey, never>; Returns: number };
      invite_staff: {
        Args: { p_countries: string[]; p_language: string; p_name: string; p_role: string; p_user: string };
        Returns: undefined;
      };
      list_roles: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          is_super: boolean;
          members: number;
          name: string;
          permissions: string[];
        }[];
      };
      list_staff: {
        Args: Record<PropertyKey, never>;
        Returns: {
          countries: string[];
          email: string;
          full_name: string;
          is_super: boolean;
          language: string;
          last_sign_in_at: string;
          role: string;
          role_id: string;
          status: string;
          user_id: string;
        }[];
      };
      log_my_device: { Args: { p_added: boolean }; Returns: undefined };
      log_my_password_reset: { Args: Record<PropertyKey, never>; Returns: undefined };
      log_search: {
        Args: { p_country: string; p_ip_hash: string; p_query: string; p_results: number };
        Returns: undefined;
      };
      market_list: {
        Args: { p_country: string };
        Returns: {
          city: string;
          id: string;
          name: string;
          sellers: number;
          slug: string;
        }[];
      };
      moderate_product: { Args: { p_product: string; p_reason: string; p_remove: boolean }; Returns: undefined };
      moderate_review: { Args: { p_hide: boolean; p_reason: string; p_review: string }; Returns: undefined };
      my_contacts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          can_rate: boolean;
          comment: string;
          contacted_at: string;
          product_id: string;
          rating: number;
          shop_name: string;
          shop_slug: string;
          title: string;
          visible: boolean;
        }[];
      };
      my_session: { Args: Record<PropertyKey, never>; Returns: Json };
      my_shop: {
        Args: Record<PropertyKey, never>;
        Returns: {
          rejection_reason: string;
          seller_id: string;
          status: string;
          whatsapp_enc: string;
        }[];
      };
      my_shop_location: {
        Args: Record<PropertyKey, never>;
        Returns: {
          address_enc: string;
          location_enc: string;
        }[];
      };
      my_shop_stats: { Args: { p_days: number }; Returns: Json };
      my_test_account: { Args: Record<PropertyKey, never>; Returns: boolean };
      open_identity: {
        Args: { p_seller: string };
        Returns: {
          back_key: string;
          decision: string;
          front_key: string;
          id_expiry: string;
          id_number_enc: string;
          id_type: string;
          selfie_key: string;
          submitted_at: string;
          whatsapp_enc: string;
        }[];
      };
      open_shop_location: {
        Args: { p_seller: string };
        Returns: {
          address_enc: string;
          location_enc: string;
        }[];
      };
      platform_status: { Args: Record<PropertyKey, never>; Returns: Json };
      purge_old_logs: { Args: Record<PropertyKey, never>; Returns: undefined };
      read_audit: {
        Args: { p_before: number; p_country: string; p_limit: number };
        Returns: {
          action: string;
          actor: string;
          country_code: string;
          created_at: string;
          details: Json;
          entity_id: string;
          entity_type: string;
          id: number;
        }[];
      };
      record_consent: { Args: { p_kind: string; p_user: string; p_version: string }; Returns: undefined };
      record_views: { Args: { p_ip: string; p_products: string[]; p_shops: string[] }; Returns: undefined };
      register_push_token: { Args: { p_platform: string; p_token: string }; Returns: undefined };
      remove_push_token: { Args: { p_token: string }; Returns: undefined };
      reopen_my_account: { Args: Record<PropertyKey, never>; Returns: boolean };
      reply_review: { Args: { p_reply: string; p_review: string }; Returns: undefined };
      reset_staff_access: { Args: { p_user: string }; Returns: undefined };
      save_category: {
        Args: { p_active: boolean; p_id: string; p_name: string; p_position: number; p_slug: string };
        Returns: string;
      };
      save_country: {
        Args: {
          p_code: string;
          p_featured_slots: number;
          p_id_types: string[];
          p_phase: number;
          p_product_quota: number;
          p_status: string;
        };
        Returns: undefined;
      };
      save_market: {
        Args: {
          p_active: boolean;
          p_city: string;
          p_country: string;
          p_id: string;
          p_lat: number;
          p_lng: number;
          p_name: string;
          p_slug: string;
        };
        Returns: string;
      };
      save_role: { Args: { p_id: string; p_name: string; p_permissions: string[] }; Returns: string };
      search_products: {
        Args: {
          p_after_at?: string;
          p_after_id?: string;
          p_after_price?: number;
          p_category?: string;
          p_color?: string;
          p_condition?: string;
          p_country: string;
          p_limit?: number;
          p_market?: string;
          p_price_max?: number;
          p_price_min?: number;
          p_query?: string;
          p_size?: string;
          p_sort?: string;
        };
        Returns: {
          condition: string;
          country_code: string;
          created_at: string;
          currency: string;
          id: string;
          image_key: string;
          market_name: string;
          price: number;
          price_negotiable: boolean;
          seller_id: string;
          shop_name: string;
          shop_slug: string;
          status: string;
          title: string;
        }[];
      };
      search_summary: {
        Args: { p_category?: string; p_country: string; p_query?: string };
        Returns: {
          name: string;
          products: number;
          slug: string;
        }[];
      };
      seller_card: { Args: { p_seller: string }; Returns: Json };
      send_broadcast: {
        Args: { p_audience: string; p_channel: string; p_country: string; p_message: string };
        Returns: number;
      };
      set_featured: { Args: { p_days: number; p_position: number; p_seller: string }; Returns: string };
      set_my_language: { Args: { p_language: string }; Returns: undefined };
      set_shop_location: { Args: { p_address: string; p_location: string; p_user: string }; Returns: string };
      set_staff: {
        Args: { p_countries: string[]; p_role: string; p_status: string; p_user: string };
        Returns: undefined;
      };
      staff_context: { Args: Record<PropertyKey, never>; Returns: Json };
      submit_identity: {
        Args: {
          p_back: string;
          p_expiry: string;
          p_front: string;
          p_key_version: number;
          p_number_enc: string;
          p_number_hmac: string;
          p_selfie: string;
          p_seller: string;
          p_type: string;
          p_user: string;
        };
        Returns: undefined;
      };
      take_code_channel: { Args: { p_target: string }; Returns: string };
      update_setting: { Args: { p_key: string; p_value: Json }; Returns: undefined };
      verify_ok: { Args: { p_target: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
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
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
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
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
    Enums: {},
  },
} as const;

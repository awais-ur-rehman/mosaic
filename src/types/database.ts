export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_public_id: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_public_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          avatar_public_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          host_id: string;
          name: string;
          event_date: string | null;
          upload_close_at: string;
          cover_public_id: string | null;
          join_code: string;
          max_guests: number | null;
          guest_count: number;
          photo_count: number;
          reveal_notified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          host_id: string;
          name: string;
          event_date?: string | null;
          upload_close_at: string;
          cover_public_id?: string | null;
          join_code: string;
          max_guests?: number | null;
          guest_count?: number;
          photo_count?: number;
          reveal_notified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          host_id?: string;
          name?: string;
          event_date?: string | null;
          upload_close_at?: string;
          cover_public_id?: string | null;
          join_code?: string;
          max_guests?: number | null;
          guest_count?: number;
          photo_count?: number;
          reveal_notified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      guests: {
        Row: {
          id: string;
          event_id: string;
          user_id: string;
          display_name: string;
          photo_count: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          user_id: string;
          display_name: string;
          photo_count?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          event_id?: string;
          user_id?: string;
          display_name?: string;
          photo_count?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      photos: {
        Row: {
          id: string;
          event_id: string;
          guest_id: string;
          public_id: string;
          version: number | null;
          format: string | null;
          width: number | null;
          height: number | null;
          bytes: number | null;
          delivery_type: string;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          guest_id: string;
          public_id: string;
          version?: number | null;
          format?: string | null;
          width?: number | null;
          height?: number | null;
          bytes?: number | null;
          delivery_type?: string;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          event_id?: string;
          guest_id?: string;
          public_id?: string;
          version?: number | null;
          format?: string | null;
          width?: number | null;
          height?: number | null;
          bytes?: number | null;
          delivery_type?: string;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          id: string;
          guest_id: string | null;
          host_id: string | null;
          expo_token: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          guest_id?: string | null;
          host_id?: string | null;
          expo_token: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          guest_id?: string | null;
          host_id?: string | null;
          expo_token?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      join_event: {
        Args: { p_join_code: string };
        Returns: {
          id: string;
          event_id: string;
          user_id: string;
          display_name: string;
          photo_count: number;
          created_at: string;
        };
      };
      get_event_by_code: {
        Args: { p_join_code: string };
        Returns: {
          id: string;
          name: string;
          cover_public_id: string | null;
          upload_close_at: string;
          is_full: boolean;
          has_ended: boolean;
        }[];
      };
      list_album_photos: {
        Args: {
          p_event_id: string;
          p_after?: string | null;
          p_limit?: number;
        };
        Returns: {
          id: string;
          event_id: string;
          guest_id: string;
          public_id: string;
          version: number | null;
          format: string | null;
          width: number | null;
          height: number | null;
          bytes: number | null;
          delivery_type: string;
          note: string | null;
          created_at: string;
          display_name: string;
        }[];
      };
      delete_my_photo: {
        Args: { p_photo_id: string };
        Returns: undefined;
      };
      update_photo_note: {
        Args: { p_photo_id: string; p_note: string };
        Returns: undefined;
      };
      register_push_token: {
        Args: {
          p_event_id: string;
          p_expo_token: string;
        };
        Returns: undefined;
      };
      insert_photo: {
        Args: {
          p_event_id: string;
          p_public_id: string;
          p_version: number;
          p_format: string;
          p_width: number;
          p_height: number;
          p_bytes: number;
          p_note?: string | null;
        };
        Returns: {
          id: string;
          event_id: string;
          guest_id: string;
          public_id: string;
          version: number | null;
          format: string | null;
          width: number | null;
          height: number | null;
          bytes: number | null;
          delivery_type: string;
          note: string | null;
          created_at: string;
        };
      };
    };
  };
}

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Event = Database['public']['Tables']['events']['Row'];
export type Guest = Database['public']['Tables']['guests']['Row'];
export type Photo = Database['public']['Tables']['photos']['Row'];
export type PushToken = Database['public']['Tables']['push_tokens']['Row'];

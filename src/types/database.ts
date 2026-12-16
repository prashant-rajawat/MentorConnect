export type UserRole = 'mentor' | 'student';
export type SessionStatus = 'upcoming' | 'in_progress' | 'completed' | 'cancelled' | 'scheduled';
export type CodeLanguage = 'javascript' | 'python';
export type MentorshipRequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: UserRole;
          display_name: string;
          bio: string | null;
          avatar_url: string | null;
          timezone: string | null;
          skills: string[] | null;
          headline?: string | null;
          expertise?: string[] | null;
          years_experience?: number | null;
          availability_notes?: string | null;
          is_discoverable?: boolean | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role?: UserRole;
          display_name?: string;
          bio?: string | null;
          avatar_url?: string | null;
          timezone?: string | null;
          skills?: string[] | null;
          headline?: string | null;
          expertise?: string[] | null;
          years_experience?: number | null;
          availability_notes?: string | null;
          is_discoverable?: boolean | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string;
          bio?: string | null;
          avatar_url?: string | null;
          timezone?: string | null;
          skills?: string[] | null;
          headline?: string | null;
          expertise?: string[] | null;
          years_experience?: number | null;
          availability_notes?: string | null;
          is_discoverable?: boolean | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      mentorship_sessions: {
        Row: {
          id: string;
          mentor_id: string;
          student_id: string;
          title: string;
          description: string | null;
          scheduled_start: string;
          scheduled_end: string;
          status: string;
          completed_at?: string | null;
          ended_by?: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          mentor_id: string;
          student_id: string;
          title: string;
          description?: string | null;
          scheduled_start: string;
          scheduled_end: string;
          status?: string;
          completed_at?: string | null;
          ended_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          student_id?: string;
          title?: string;
          description?: string | null;
          scheduled_start?: string;
          scheduled_end?: string;
          status?: string;
          completed_at?: string | null;
          ended_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'mentorship_sessions_mentor_id_fkey';
            columns: ['mentor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'mentorship_sessions_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      session_participants: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          participant_role: UserRole;
          joined_at: string | null;
          left_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          participant_role: UserRole;
          joined_at?: string | null;
          left_at?: string | null;
          created_at?: string;
        };
        Update: {
          participant_role?: UserRole;
          joined_at?: string | null;
          left_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'session_participants_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'mentorship_sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      session_messages: {
        Row: {
          id: string;
          session_id: string;
          sender_id: string;
          message_type: string;
          content: string;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          sender_id: string;
          message_type?: string;
          content: string;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          content?: string;
          metadata?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'session_messages_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'mentorship_sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      session_code: {
        Row: {
          session_id: string;
          language: CodeLanguage;
          code: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          session_id: string;
          language: CodeLanguage;
          code?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          language?: CodeLanguage;
          code?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_code_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: true;
            referencedRelation: 'mentorship_sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      mentorship_requests: {
        Row: {
          id: string;
          student_id: string;
          mentor_id: string;
          message: string;
          status: MentorshipRequestStatus;
          response_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          mentor_id: string;
          message?: string;
          status?: MentorshipRequestStatus;
          response_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: MentorshipRequestStatus;
          response_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      session_feedback: {
        Row: {
          id: string;
          session_id: string;
          reviewer_id: string;
          reviewee_id: string;
          rating: number;
          comment: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          reviewer_id: string;
          reviewee_id: string;
          rating: number;
          comment?: string;
          created_at?: string;
        };
        Update: {
          rating?: number;
          comment?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          link: string | null;
          metadata: Json;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          link?: string | null;
          metadata?: Json;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          is_read?: boolean;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      emit_mentorship_notification: {
        Args: {
          p_recipient_id: string;
          p_type: string;
          p_title: string;
          p_body: string;
          p_link?: string | null;
          p_metadata?: Json;
        };
        Returns: Database['public']['Tables']['notifications']['Row'];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type UserRole = 'mentor' | 'student';

export interface UserProfile {
  id: string;
  role: UserRole;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  timezone: string;
  skills: string[];
  headline: string;
  expertise: string[];
  yearsExperience: number | null;
  availabilityNotes: string;
  isDiscoverable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileUpdateInput {
  displayName: string;
  bio: string;
  timezone: string;
  skills: string[];
  avatarUrl?: string | null;
  headline?: string;
  expertise?: string[];
  yearsExperience?: number | null;
  availabilityNotes?: string;
  isDiscoverable?: boolean;
}

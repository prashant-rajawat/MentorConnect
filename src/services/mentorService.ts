import type { MentorshipRequest } from '../types/session';
import type { UserProfile } from '../types/user';

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim() ?? '';
  return configured ? configured.replace(/\/$/, '') : '';
}

export class MigrationRequiredError extends Error {
  readonly migrationFile: string;

  constructor(message: string, migrationFile: string) {
    super(message);
    this.name = 'MigrationRequiredError';
    this.migrationFile = migrationFile;
  }
}

async function parseErrorResponse(response: Response, fallbackMessage: string): Promise<never> {
  const payload = (await response.json().catch(() => ({}))) as {
    code?: string;
    migrationFile?: string;
    error?: string;
  };
  if (payload.code === 'MIGRATION_REQUIRED') {
    throw new MigrationRequiredError(
      payload.error ?? fallbackMessage,
      payload.migrationFile ?? 'backend/supabase/migrations/20261215_mentorconnect_complete.sql'
    );
  }
  throw new Error(payload.error ?? fallbackMessage);
}

export interface MentorFilters {
  q?: string;
  expertise?: string;
  minExperience?: number;
}

export const mentorService = {
  async listMentors(accessToken: string, filters: MentorFilters = {}): Promise<UserProfile[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.expertise?.trim()) params.set('expertise', filters.expertise.trim());
    if (typeof filters.minExperience === 'number' && filters.minExperience > 0) {
      params.set('minExperience', String(filters.minExperience));
    }

    const queryString = params.toString();
    const url = `${getApiBaseUrl()}/api/mentors${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      await parseErrorResponse(response, 'Unable to load mentor directory.');
    }

    const payload = (await response.json()) as { mentors?: UserProfile[] };
    return payload.mentors ?? [];
  },

  async getMentorDetails(
    accessToken: string,
    mentorId: string
  ): Promise<{ mentor: UserProfile; existingRequest: MentorshipRequest | null }> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/mentors/${encodeURIComponent(mentorId)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      await parseErrorResponse(response, 'Unable to load mentor profile.');
    }

    const payload = (await response.json()) as {
      mentor: UserProfile;
      existingRequest: MentorshipRequest | null;
    };
    return payload;
  },

  async listMentorshipRequests(accessToken: string): Promise<MentorshipRequest[]> {
    const response = await fetch(`${getApiBaseUrl()}/api/mentorship-requests`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      await parseErrorResponse(response, 'Unable to load mentorship requests.');
    }

    const payload = (await response.json()) as { requests?: MentorshipRequest[] };
    return payload.requests ?? [];
  },

  async sendMentorshipRequest(
    accessToken: string,
    mentorId: string,
    message: string
  ): Promise<MentorshipRequest> {
    const response = await fetch(`${getApiBaseUrl()}/api/mentorship-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ mentorId, message }),
    });

    if (!response.ok) {
      await parseErrorResponse(response, 'Unable to send mentorship request.');
    }

    const payload = (await response.json()) as { request: MentorshipRequest };
    return payload.request;
  },

  async respondToMentorshipRequest(
    accessToken: string,
    requestId: string,
    status: 'accepted' | 'rejected' | 'cancelled',
    responseNote?: string
  ): Promise<MentorshipRequest> {
    const response = await fetch(
      `${getApiBaseUrl()}/api/mentorship-requests/${encodeURIComponent(requestId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status, responseNote }),
      }
    );

    if (!response.ok) {
      await parseErrorResponse(response, 'Unable to update mentorship request.');
    }

    const payload = (await response.json()) as { request: MentorshipRequest };
    return payload.request;
  },
};

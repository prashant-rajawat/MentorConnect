import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { profileService } from '../../services/profileService';
import { Avatar } from '../common/Avatar';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

export function ProfileSection() {
  const { user, profile, refreshProfile } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [timezone, setTimezone] = useState(profile?.timezone ?? 'UTC');
  const [skillsText, setSkillsText] = useState((profile?.skills ?? []).join(', '));
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setTimezone(profile.timezone || 'UTC');
    setSkillsText((profile.skills ?? []).join(', '));
    setBio(profile.bio ?? '');
  }, [profile]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !profile) return;

    setFeedback(null);
    setSaving(true);

    try {
      const skills = skillsText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      await profileService.updateProfile(user.id, {
        displayName,
        timezone,
        skills,
        bio,
      });
      await refreshProfile();
      setFeedback({ type: 'success', text: 'Profile updated in Supabase.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update profile.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="border-b border-slate-100">
        <div className="flex items-center gap-4">
          <Avatar
            src={profile?.avatarUrl ?? null}
            name={displayName || user?.email || 'User'}
            size="lg"
          />
          <div className="min-w-0">
            <CardTitle>Profile Settings</CardTitle>
            <CardDescription className="truncate">
              {user?.email} · Role: {profile?.role ?? 'user'}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-display-name">Display name</Label>
              <Input
                id="profile-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-timezone">Timezone</Label>
              <Input
                id="profile-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-skills">Skills (comma-separated)</Label>
            <Input
              id="profile-skills"
              placeholder="JavaScript, Python, SQL"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-bio">
              {profile?.role === 'mentor' ? 'Mentorship bio' : 'Learning goals & bio'}
            </Label>
            <Textarea id="profile-bio" value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>

          {feedback ? (
            <p
              role="status"
              className={
                feedback.type === 'error'
                  ? 'text-xs font-medium text-red-700'
                  : 'text-xs font-medium text-blue-800'
              }
            >
              {feedback.text}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" disabled={saving || !user}>
              {saving ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, KeyRound, LogOut, Trash2 } from 'lucide-react';
import { Avatar } from '../components/common/Avatar';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { validatePasswordStrength } from '../lib/validation';
import { profileService } from '../services/profileService';

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function ProfileSettingsPage() {
  const { user, profile, refreshProfile, updatePassword, signOut } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const roleView = profile?.role === 'mentor' ? 'mentor' : 'student';
  const isMentor = roleView === 'mentor';

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [timezone, setTimezone] = useState(profile?.timezone ?? 'UTC');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [skillsText, setSkillsText] = useState((profile?.skills ?? []).join(', '));

  const [headline, setHeadline] = useState(profile?.headline ?? '');
  const [expertiseText, setExpertiseText] = useState((profile?.expertise ?? []).join(', '));
  const [yearsExperience, setYearsExperience] = useState(
    profile?.yearsExperience !== null && profile?.yearsExperience !== undefined
      ? String(profile.yearsExperience)
      : ''
  );
  const [availabilityNotes, setAvailabilityNotes] = useState(profile?.availabilityNotes ?? '');
  const [isDiscoverable, setIsDiscoverable] = useState(profile?.isDiscoverable !== false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setTimezone(profile.timezone || 'UTC');
    setBio(profile.bio);
    setSkillsText(profile.skills.join(', '));
    setHeadline(profile.headline);
    setExpertiseText(profile.expertise.join(', '));
    setYearsExperience(
      profile.yearsExperience !== null ? String(profile.yearsExperience) : ''
    );
    setAvailabilityNotes(profile.availabilityNotes);
    setIsDiscoverable(profile.isDiscoverable);
  }, [profile]);

  async function handleAvatarSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !user) return;
    event.target.value = '';

    setUploadingAvatar(true);
    setProfileError(null);
    setProfileFeedback(null);
    try {
      await profileService.uploadAvatar(user.id, file);
      await refreshProfile();
      setProfileFeedback('Profile photo uploaded and saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!user) return;
    setUploadingAvatar(true);
    setProfileError(null);
    setProfileFeedback(null);
    try {
      await profileService.removeAvatar(user.id);
      await refreshProfile();
      setProfileFeedback('Profile photo removed.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to remove profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;

    if (!displayName.trim()) {
      setProfileError('Display name is required.');
      return;
    }

    const parsedYears =
      yearsExperience.trim() === ''
        ? null
        : Math.max(0, Math.min(60, Number.parseInt(yearsExperience, 10)));

    if (yearsExperience.trim() !== '' && Number.isNaN(parsedYears)) {
      setProfileError('Years of experience must be a valid whole number.');
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileFeedback(null);

    const parsedSkills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedExpertise = expertiseText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await profileService.updateProfile(user.id, {
        displayName,
        timezone,
        bio,
        skills: parsedSkills,
        ...(isMentor
          ? {
              headline,
              expertise: parsedExpertise,
              yearsExperience: parsedYears,
              availabilityNotes,
              isDiscoverable,
            }
          : {}),
      });
      await refreshProfile();
      setProfileFeedback('Profile and directory settings saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordFeedback(null);

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      setPasswordError(strengthError);
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const result = await updatePassword(newPassword);
      if (!result.success) {
        setPasswordError(result.message);
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback(result.message);
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate('/login');
  }

  const timezoneOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  return (
    <DashboardLayout roleView={roleView} breadcrumb="Dashboard / Profile & Settings">
      <div className="space-y-8">
        <div className="border-b border-slate-200 pb-6">
          <p className="text-sm font-medium text-blue-700">Account &amp; Profile</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F1B38] sm:text-3xl">
            Profile &amp; Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your avatar, public mentorship bio, skills, timezone, and account security.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Profile Photo & Bio Form */}
          <div className="space-y-8 lg:col-span-8">
            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Public Profile &amp; Photo</CardTitle>
                <CardDescription>
                  Information shown to assigned {isMentor ? 'students' : 'mentors'} and across the
                  session workspace.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">
                {profileFeedback ? (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>{profileFeedback}</span>
                  </div>
                ) : null}

                {profileError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                  >
                    {profileError}
                  </div>
                ) : null}

                {/* Avatar Upload */}
                <div className="flex flex-col gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center">
                  <Avatar
                    src={profile?.avatarUrl ?? null}
                    name={displayName || user?.email || 'User'}
                    size="lg"
                  />
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-[#0F1B38]">Profile Photo</p>
                    <p className="text-xs text-slate-500">
                      JPG, PNG, or WEBP up to 2 MB. Stored securely in Supabase Storage.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => void handleAvatarSelect(e)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
                      </Button>
                      {profile?.avatarUrl ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={uploadingAvatar}
                          onClick={() => void handleRemoveAvatar()}
                          className="text-red-700 hover:bg-red-50 hover:text-red-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>

                <form onSubmit={(e) => void handleProfileSubmit(e)} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="settings-display-name">Full name</Label>
                      <Input
                        id="settings-display-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="settings-timezone">Timezone</Label>
                      <select
                        id="settings-timezone"
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        {timezoneOptions.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {isMentor ? (
                    <>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label htmlFor="settings-headline">Mentor headline</Label>
                          <Input
                            id="settings-headline"
                            placeholder="e.g., Staff Backend Engineer · Distributed Systems & Go"
                            value={headline}
                            onChange={(e) => setHeadline(e.target.value)}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="settings-years">Years of experience</Label>
                          <Input
                            id="settings-years"
                            type="number"
                            min={0}
                            max={60}
                            placeholder="e.g., 7"
                            value={yearsExperience}
                            onChange={(e) => setYearsExperience(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="settings-expertise">
                          Mentorship expertise areas (comma-separated)
                        </Label>
                        <Input
                          id="settings-expertise"
                          placeholder="System Design, Code Reviews, Career Growth, React"
                          value={expertiseText}
                          onChange={(e) => setExpertiseText(e.target.value)}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="settings-availability">Availability notes</Label>
                        <Input
                          id="settings-availability"
                          placeholder="e.g., Tue/Thu evenings EST, flexible weekend mornings"
                          value={availabilityNotes}
                          onChange={(e) => setAvailabilityNotes(e.target.value)}
                        />
                      </div>
                    </>
                  ) : null}

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-skills">
                      Technical skills &amp; stack (comma-separated)
                    </Label>
                    <Input
                      id="settings-skills"
                      placeholder="TypeScript, React, Python, PostgreSQL"
                      value={skillsText}
                      onChange={(e) => setSkillsText(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-bio">
                      {isMentor ? 'Mentorship bio & coaching style' : 'Learning goals & background'}
                    </Label>
                    <Textarea
                      id="settings-bio"
                      rows={4}
                      placeholder={
                        isMentor
                          ? 'Describe your engineering background and how you structure 1-on-1 mentorship...'
                          : 'Describe what you are currently building and what skills you want to grow...'
                      }
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                    />
                  </div>

                  {isMentor ? (
                    <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isDiscoverable}
                        onChange={(e) => setIsDiscoverable(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span className="text-xs text-slate-700">
                        <span className="block font-semibold text-[#0F1B38]">
                          List profile in Mentor Directory
                        </span>
                        Allow students to discover your profile and send mentorship connection
                        requests.
                      </span>
                    </label>
                  ) : null}

                  <div className="pt-2">
                    <Button type="submit" variant="primary" disabled={savingProfile}>
                      {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Account & Security Sidebar */}
          <div className="space-y-8 lg:col-span-4">
            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Account Details</CardTitle>
                <CardDescription>Verified Supabase Auth identity.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5 text-sm">
                <div>
                  <p className="text-xs font-medium text-slate-500">Email</p>
                  <p className="mt-0.5 font-medium text-[#0F1B38] break-all">
                    {user?.email || 'Unknown'}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-3">
                  <p className="text-xs font-medium text-slate-500">Account Role</p>
                  <p className="mt-0.5 font-medium capitalize text-[#0F1B38]">{roleView}</p>
                </div>
                <div className="border-t border-slate-100 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleSignOut()}
                    className="w-full"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign Out Securely
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  Change Password
                </CardTitle>
                <CardDescription>
                  Update your password using a minimum of 8 characters with letters and numbers.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                {passwordFeedback ? (
                  <div
                    role="status"
                    className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
                  >
                    {passwordFeedback}
                  </div>
                ) : null}

                {passwordError ? (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                  >
                    {passwordError}
                  </div>
                ) : null}

                <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-new-password">New password</Label>
                    <Input
                      id="settings-new-password"
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-confirm-password">Confirm new password</Label>
                    <Input
                      id="settings-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={savingPassword}
                    className="w-full"
                  >
                    {savingPassword ? 'Updating...' : 'Update Password'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

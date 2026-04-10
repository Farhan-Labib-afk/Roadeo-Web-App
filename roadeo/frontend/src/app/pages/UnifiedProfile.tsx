import { Link, useNavigate, useLocation } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Car,
  Check,
  ChevronDown,
  Edit3,
  GraduationCap,
  Inbox,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Save,
  Shield,
  ShieldCheck,
  Star,
  User as UserIcon,
  UserCircle2,
  X,
} from 'lucide-react';
import { gsap } from 'gsap';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { useAuth } from '../context/authShared';
import { toast } from 'sonner';
import {
  fetchConversations,
  type MessagingParticipantContext,
} from '../services/messagingService';
import { buildInboxPath } from '../services/messagingNavigation';
import { readAuthToken } from '../services/authStorage';
import {
  fetchMe,
  patchMe,
  fetchMePreferences,
  patchMePreferences,
  fetchOwnerStatus,
  patchMePassword,
} from '../services/profileService';
import { fetchUserReviews } from '../services/reviewService';
import type {
  UnifiedPreferences,
  UpdateProfilePayload,
  RenteeDriverPreference,
  RenteeTravelZonePreference,
  RenteeDistanceBand,
  OwnerTravelZoneDefault,
} from '../services/profileService';

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

type ProfileTab = 'personal' | 'preferences' | 'security';

function formatMemberSince(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Member';
  return `Member since ${new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(parsed)}`;
}

function driverModeLabel(value: RenteeDriverPreference): string {
  return value === 'with' ? 'With driver' : 'Without driver';
}

function travelZoneLabel(value: RenteeTravelZonePreference | OwnerTravelZoneDefault): string {
  if (value === 'city') return 'City only';
  if (value === 'province') return 'Province-wide';
  if (value === 'cross-province') return 'Cross-province';
  if (value === 'canada') return 'Canada-wide';
  return value;
}

function distanceBandLabel(value: RenteeDistanceBand): string {
  if (value === 'under_100') return 'Under 100 km/day';
  if (value === '100_250') return '100 - 250 km/day';
  if (value === '250_plus') return '250+ km/day';
  return value;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
}

export function UnifiedProfile() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, logout, isAuthReady } = useAuth();

  const [isScrolled, setIsScrolled] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTab, setActiveTab] = useState<ProfileTab>('personal');
  const [isEditing, setIsEditing] = useState(false);
  const [studentEmailInput, setStudentEmailInput] = useState(''); // [STUDENT FEATURE] State for student verification email input and loading
  const [studentVerifyLoading, setStudentVerifyLoading] = useState(false);

  // Password change form state
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');

  // Form state for editing
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLocation, setEditLocation] = useState('');

  // Figure out which role context we're in based on route
  const isRenterContext = location.pathname.startsWith('/renter') || user?.role === 'renter';
  const dashboardPath = isRenterContext ? '/renter/dashboard' : '/rentee/dashboard';
  const inboxPath = buildInboxPath(isRenterContext ? 'renter' : 'rentee');
  const roleLabel = isRenterContext ? 'Renter' : 'Rentee';
  const participantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!user) return null;

    return {
      currentUserId: user.id,
      currentUserName: user.name,
      activeRole: isRenterContext ? 'renter' : 'rentee',
    };
  }, [isRenterContext, user]);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login');
  }, [isAuthReady, navigate, user]);

  // Scroll tracking
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Unread messages count
  useEffect(() => {
    if (!participantContext) {
      Promise.resolve().then(() => setUnreadCount(0));
      return;
    }

    if (!readAuthToken()) {
      Promise.resolve().then(() => setUnreadCount(0));
      return;
    }

    let cancelled = false;
    const updateUnread = async () => {
      try {
        const conversations = await fetchConversations({ participantContext });
        if (cancelled) return;

        setUnreadCount(
          conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0)
        );
      } catch {
        // Keep the last successful unread count if background refresh fails.
      }
    };

    void updateUnread();
    const intervalId = window.setInterval(() => {
      void updateUnread();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [participantContext]);

  // Queries
  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchMe(user!.id),
    enabled: !!user,
  });

  const prefsQuery = useQuery({
    queryKey: ['profile_prefs', user?.id],
    queryFn: () => fetchMePreferences(user!.id),
    enabled: !!user,
  });

  const ownerStatusQuery = useQuery({
    queryKey: ['owner_status', user?.id],
    queryFn: () => fetchOwnerStatus(user!.id),
    enabled: !!user,
  });

  const myReviewsQuery = useQuery({
    queryKey: ['my_reviews', user?.id],
    queryFn: () => fetchUserReviews(user!.id),
    enabled: !!user,
  });

  const profile = profileQuery.data;
  const prefs = prefsQuery.data;
  const ownerStatus = ownerStatusQuery.data;
  const myReviews = myReviewsQuery.data;

  // Mutations
  const profileMutation = useMutation({
    mutationFn: (payload: UpdateProfilePayload) => patchMe(user!.id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', user?.id] });
      setIsEditing(false);
      toast.success('Profile updated');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to update profile'));
    },
  });

  const prefsMutation = useMutation({
    mutationFn: (updates: Partial<UnifiedPreferences>) => patchMePreferences(user!.id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile_prefs', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['owner_status', user?.id] });
      toast.success('Preferences saved');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to save preferences'));
    },
  });

  const passwordMutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      patchMePassword(currentPassword, newPassword),
    onSuccess: () => {
      setIsChangingPassword(false);
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
      toast.success('Password updated successfully');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to update password'));
    },
  });

  const handleChangePassword = () => {
    if (!pwCurrent) { toast.error('Current password is required'); return; }
    if (pwNew.length < 8) { toast.error('New password must be at least 8 characters'); return; }
    if (pwNew !== pwConfirm) { toast.error('Passwords do not match'); return; }
    passwordMutation.mutate({ currentPassword: pwCurrent, newPassword: pwNew });
  };

  // Populate edit form when profile loads or when entering edit mode
  useEffect(() => {
    if (!profile || !isEditing) return;
    const timer = setTimeout(() => {
      setEditName(profile.name);
      setEditEmail(profile.email);
      setEditPhone(profile.phone || '');
      setEditLocation(profile.location);
    }, 0);
    return () => clearTimeout(timer);
  }, [profile, isEditing]);

  // Entrance animation
  useEffect(() => {
    if (profileQuery.isLoading) return;
    const ctx = gsap.context(() => {
      gsap.from('.profile-item', {
        y: 18,
        opacity: 0,
        duration: 0.6,
        stagger: 0.06,
        ease: 'power3.out',
      });
    }, pageRef);
    return () => ctx.revert();
  }, [profileQuery.isLoading, activeTab]);

  const initials = useMemo(() => {
    if (!user?.name) return 'U';
    const parts = user.name.split(' ').filter(Boolean).slice(0, 2);
    return parts.map((p) => p[0].toUpperCase()).join('');
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleSaveProfile = () => {
    if (!editName.trim()) {
      toast.error('Name is required');
      return;
    }
    if (!editEmail.trim()) {
      toast.error('Email is required');
      return;
    }
    profileMutation.mutate({
      name: editName,
      email: editEmail,
      phone: editPhone || undefined,
      location: editLocation,
    });
  };

  const handleUpdateRenteePrefs = (updates: Partial<UnifiedPreferences['rentee']>) => {
    if (!prefs) return;
    prefsMutation.mutate({ rentee: { ...prefs.rentee, ...updates } });
  };

  const handleUpdateOwnerPrefs = (updates: Partial<UnifiedPreferences['owner']>) => {
    if (!prefs) return;
    prefsMutation.mutate({ owner: { ...prefs.owner, ...updates } });
  };

  const handleToggleNotifications = () => {
    if (!prefs) return;
    prefsMutation.mutate({ notificationsEnabled: !prefs.notificationsEnabled });
  };

  const toggleTrackClass = (enabled: boolean) =>
    `relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-[2px] transition-colors duration-200 ${
      enabled
        ? 'border-[#D85C2F]/40 bg-[#D85C2F]'
        : 'border-[#2C2F33]/12 bg-[#2C2F33]/18'
    }`;

  const toggleThumbClass = (enabled: boolean) =>
    `absolute left-[2px] top-1/2 h-[22px] w-[22px] -translate-y-1/2 rounded-full bg-white shadow-[0_2px_8px_rgba(18,20,23,0.16)] transition-transform duration-200 ${
      enabled ? 'translate-x-[22px] -translate-y-1/2' : 'translate-x-0 -translate-y-1/2'
    }`;

  if (!user) return null;

  const isLoading = profileQuery.isLoading || prefsQuery.isLoading;

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply"
        style={{ backgroundImage: NOISE_TEXTURE }}
      />

      <div className="relative z-20 pb-20">
        {/* Nav bar */}
        <nav
          className="pointer-events-none fixed left-1/2 top-6 z-50 w-[90%] max-w-6xl -translate-x-1/2 transition-all duration-700"
          style={{ transitionTimingFunction: 'cubic-bezier(0.87, 0, 0.13, 1)' }}
        >
          <div
            className={`pointer-events-auto relative flex items-center justify-between rounded-full px-4 py-3 transition-all duration-700 sm:px-6 ${
              isScrolled
                ? 'border border-[#2C2F33]/12 bg-[#F4EFE8]/80 text-[#121417] shadow-[0_20px_50px_rgba(18,20,23,0.2)] backdrop-blur-xl'
                : 'border border-[#2C2F33]/12 bg-white/80 text-[#121417] backdrop-blur-xl'
            }`}
            style={{ transitionTimingFunction: 'cubic-bezier(0.87, 0, 0.13, 1)' }}
          >
            <Link
              to={dashboardPath}
              className="flex items-center gap-2 text-sm font-semibold tracking-[0.14em]"
            >
              <Car className="size-5" />
              ROADEO
            </Link>

            <div className="flex items-center gap-2">
              <Link
                to={dashboardPath}
                className="inline-flex h-10 items-center justify-center rounded-full border border-current/25 bg-white/10 px-4 text-sm font-medium transition hover:scale-[1.03]"
              >
                Dashboard
              </Link>
              {isRenterContext && (
                <Link
                  to="/renter/earnings"
                  className="inline-flex h-10 items-center justify-center rounded-full border border-current/25 bg-white/10 px-4 text-sm font-medium transition hover:scale-[1.03]"
                >
                  Earnings
                </Link>
              )}
              <Link
                to={inboxPath}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-current/25 bg-white/10 px-4 text-sm font-medium transition hover:scale-[1.03]"
                aria-label="Messages"
              >
                <Inbox className="size-4" />
                <span>Messages</span>
              </Link>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/25 bg-white/10 transition hover:scale-[1.03]"
                    aria-label="Notifications"
                  >
                    <Bell className="size-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-72 rounded-2xl border-[#2C2F33]/12 bg-[#FFF7EF]/95 p-2 text-[#121417] shadow-[0_18px_44px_rgba(18,20,23,0.18)] backdrop-blur-xl"
                >
                  <DropdownMenuLabel className="rounded-xl border border-[#2C2F33]/10 bg-white/70 px-3 py-2">
                    Notifications
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                  {unreadCount > 0 ? (
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate(inboxPath)}
                    >
                      {unreadCount} unread message{unreadCount > 1 ? 's' : ''}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      className="cursor-default rounded-xl px-3 py-2 text-sm font-medium text-[#2C2F33]/64 focus:bg-transparent focus:text-[#2C2F33]/64"
                      onSelect={(e) => e.preventDefault()}
                    >
                      No new notifications
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-10 items-center gap-1 rounded-full border border-current/25 bg-white/10 px-2.5 transition hover:scale-[1.02]"
                    aria-label="Profile menu"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#121417] text-xs font-semibold text-[#F4EFE8]">
                      {initials}
                    </span>
                    <ChevronDown className="size-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-60 rounded-2xl border-[#2C2F33]/12 bg-[#FFF7EF]/95 p-2 text-[#121417] shadow-[0_18px_44px_rgba(18,20,23,0.18)] backdrop-blur-xl"
                >
                  <DropdownMenuLabel className="rounded-xl border border-[#2C2F33]/10 bg-white/70 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <UserCircle2 className="size-4" />
                      <div>
                        <p>{user.name || 'Roadeo user'}</p>
                        <p className="text-xs text-muted-foreground">{roleLabel}</p>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                  <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#D85C2F] focus:bg-[#D85C2F]/14 focus:text-[#D85C2F]"
                    onSelect={handleLogout}
                  >
                    <LogOut className="mr-2 size-4" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </nav>

        {/* Page content */}
        <div className="mx-auto w-[min(94%,900px)] pt-28">
          {/* Header */}
          <div className="profile-item mb-2">
            <button
              type="button"
              onClick={() => navigate(dashboardPath)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2C2F33]/64 transition hover:text-[#121417]"
            >
              <ArrowLeft className="size-4" />
              Back to Dashboard
            </button>
          </div>

          <div className="profile-item mb-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#121417] text-xl font-semibold text-[#F4EFE8]">
                {initials}
              </div>
              <div>
                <h1 className="text-2xl font-semibold sm:text-3xl">{profile?.name || user.name}</h1>
                <p className="text-sm text-[#2C2F33]/64">
                  {profile ? formatMemberSince(profile.createdAt) : ''}
                </p>
              </div>
            </div>
          </div>

          {/* Tab navigation */}
          <div className="profile-item mb-8 flex gap-1 rounded-full border border-[#2C2F33]/12 bg-white/60 p-1 backdrop-blur">
            {(['personal', 'preferences', 'security'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => { setActiveTab(tab); setIsEditing(false); }}
                className={`flex-1 rounded-full px-4 py-2.5 text-sm font-medium transition ${
                  activeTab === tab
                    ? 'bg-[#121417] text-[#F4EFE8] shadow'
                    : 'text-[#2C2F33]/72 hover:text-[#121417]'
                }`}
              >
                {tab === 'personal' ? 'Personal Info' : tab === 'preferences' ? 'Preferences' : 'Security'}
              </button>
            ))}
          </div>
          {/* [STUDENT FEATURE] Student Discount Card — shows verified badge or email input form */}
          {user?.role === 'rentee' && (
          <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
            <div className="mb-4 flex items-center gap-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#D85C2F]/10 text-[#D85C2F]">
                <GraduationCap className="size-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">Student Discount</h2>
                <p className="text-xs text-[#2C2F33]/60">20% off all bookings for verified UofC students</p>
              </div>
            </div>

            {profile?.verification.studentVerified ? (
              <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
                <Check className="size-4 text-green-600" />
                <div>
                  <p className="text-sm font-medium text-green-700">Student status verified</p>
                  <p className="text-xs text-green-600/70">{profile?.verification.studentEmail}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-[#2C2F33]/60">
                  Enter your <span className="font-medium text-[#121417]">@ucalgary.ca</span> email to receive a verification link.
                </p>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={studentEmailInput}
                    onChange={(e) => setStudentEmailInput(e.target.value)}
                    placeholder="yourname@ucalgary.ca"
                    className="flex-1 rounded-full border border-[#2C2F33]/16 bg-[#F4EFE8]/60 px-4 py-2 text-sm outline-none transition focus:border-[#D85C2F]/50"
                  />
                  <button
                    type="button"
                    disabled={studentVerifyLoading || !studentEmailInput.endsWith('@ucalgary.ca')}
                    onClick={async () => {
                      setStudentVerifyLoading(true);
                      try {
                        const token = readAuthToken();
                        const apiBase = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? 'http://localhost:4000';
                        const res = await fetch(`${apiBase}/api/student/verify-request`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                          body: JSON.stringify({ studentEmail: studentEmailInput }),
                        });
                        if (!res.ok) {
                          const err = await res.json();
                          toast.error(err?.error?.message ?? 'Failed to send verification email');
                        } else {
                          toast.success('Verification email sent — check your UofC inbox!');
                          setStudentEmailInput('');
                        }
                      } catch (err) {
                        console.error('Student verify error:', err);
                        toast.error('Something went wrong. Please try again.');
                      } finally {
                        setStudentVerifyLoading(false);
                      }
                    }}
                    className="rounded-full border border-[#D85C2F] bg-[#D85C2F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#C04D24] disabled:opacity-40"
                  >
                    {studentVerifyLoading ? 'Sending...' : 'Verify'}
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Loading state */}
          {isLoading && (
            <div className="flex items-center justify-center py-20">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2C2F33]/20 border-t-[#D85C2F]" />
            </div>
          )}

          {/* Personal Info Tab */}
          {!isLoading && activeTab === 'personal' && profile && (
            <div className="space-y-6">
              {/* Profile Details Card */}
              <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <div className="mb-6 flex items-center justify-between">
                  <h2 className="text-lg font-semibold">Profile Details</h2>
                  {!isEditing ? (
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#2C2F33]/16 px-4 py-2 text-sm font-medium transition hover:border-[#D85C2F]/40 hover:text-[#D85C2F]"
                    >
                      <Edit3 className="size-3.5" />
                      Edit
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#2C2F33]/16 px-4 py-2 text-sm font-medium transition hover:border-red-400 hover:text-red-500"
                      >
                        <X className="size-3.5" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveProfile}
                        disabled={profileMutation.isPending}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#C04D24] disabled:opacity-50"
                      >
                        <Save className="size-3.5" />
                        {profileMutation.isPending ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-5">
                  <ProfileField
                    icon={UserIcon}
                    label="Full Name"
                    value={profile.name}
                    editing={isEditing}
                    inputValue={editName}
                    onInputChange={setEditName}
                  />
                  <ProfileField
                    icon={Mail}
                    label="Email"
                    value={profile.email}
                    editing={isEditing}
                    inputValue={editEmail}
                    onInputChange={setEditEmail}
                    inputType="email"
                  />
                  <ProfileField
                    icon={Phone}
                    label="Phone"
                    value={profile.phone || 'Not provided'}
                    editing={isEditing}
                    inputValue={editPhone}
                    onInputChange={setEditPhone}
                    inputType="tel"
                    placeholder="Enter phone number"
                  />
                  <ProfileField
                    icon={MapPin}
                    label="Location"
                    value={profile.location}
                    editing={isEditing}
                    inputValue={editLocation}
                    onInputChange={setEditLocation}
                    placeholder="City, Province"
                  />
                </div>
              </div>

              {/* Verification Status Card */}
              <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <h2 className="mb-6 text-lg font-semibold">Verification Status</h2>
                <div className="space-y-4">
                  <VerificationRow
                    label="Email"
                    verified={profile.verification.emailVerified}
                  />
                  <VerificationRow
                    label="Phone number"
                    verified={profile.verification.phoneVerified}
                  />
                  <VerificationRow
                    label="Government ID"
                    verified={profile.verification.idVerified}
                  />
                </div>
              </div>

              {/* Owner Status Card */}
              {ownerStatus && (
                <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                  <h2 className="mb-4 text-lg font-semibold">Owner Status</h2>
                  <div className="flex items-center gap-3">
                    <div className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${ownerStatus.ownerEnabled ? 'bg-[#D85C2F]/14 text-[#D85C2F]' : 'bg-[#2C2F33]/10 text-[#2C2F33]/50'}`}>
                      <Car className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {ownerStatus.ownerEnabled ? 'Owner mode enabled' : 'Owner mode disabled'}
                      </p>
                      <p className="text-xs text-[#2C2F33]/60">
                        {ownerStatus.listingCount > 0
                          ? `${ownerStatus.listingCount} active listing${ownerStatus.listingCount > 1 ? 's' : ''}`
                          : 'No listings yet'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* My Reviews Card */}
              <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <div className="mb-5 flex items-center justify-between">
                  <h2 className="text-lg font-semibold">My Reviews</h2>
                  {(myReviews?.ratingCount ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF7EF] px-3 py-1 text-sm font-medium">
                      <Star className="size-4 fill-[#D85C2F] text-[#D85C2F]" />
                      {myReviews!.ratingAvg.toFixed(1)}
                      <span className="text-[#2C2F33]/50">({myReviews!.ratingCount})</span>
                    </span>
                  )}
                </div>

                {!myReviews || myReviews.reviews.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#2C2F33]/14 bg-[#FFF7EF]/40 px-5 py-6 text-center">
                    <p className="text-sm text-[#2C2F33]/50">No reviews yet. Complete a trip to receive your first review!</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myReviews.reviews.slice(0, 5).map((review) => (
                      <div key={review.id} className="rounded-xl border border-[#2C2F33]/10 bg-[#FFF7EF]/60 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#121417]">{review.reviewerName}</p>
                          <div className="flex items-center gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`size-3 ${i < review.rating ? 'fill-[#D85C2F] text-[#D85C2F]' : 'fill-[#2C2F33]/10 text-[#2C2F33]/10'}`}
                              />
                            ))}
                          </div>
                        </div>
                        {review.carTitle && (
                          <p className="mt-0.5 text-xs text-[#2C2F33]/45">{review.carTitle}</p>
                        )}
                        <p className="mt-0.5 text-xs text-[#2C2F33]/40">
                          {new Date(review.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </p>
                        {review.comment && (
                          <p className="mt-2 text-sm text-[#2C2F33]/72">{review.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Preferences Tab */}
          {!isLoading && activeTab === 'preferences' && prefs && (
            <div className="space-y-6">
              {/* General Preferences */}
              <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <h2 className="mb-6 text-lg font-semibold">General</h2>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#2C2F33]/8">
                      <Bell className="size-5 text-[#2C2F33]/72" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">Notifications</p>
                      <p className="text-xs text-[#2C2F33]/60">Receive booking and message alerts</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleNotifications}
                    aria-pressed={prefs.notificationsEnabled}
                    className={toggleTrackClass(prefs.notificationsEnabled)}
                  >
                    <span
                      className={toggleThumbClass(prefs.notificationsEnabled)}
                    />
                  </button>
                </div>
              </div>

              {/* Rentee Preferences */}
              <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <h2 className="mb-6 text-lg font-semibold">Rentee Preferences</h2>
                <div className="space-y-5">
                  <PreferenceSelector
                    label="Default driver mode"
                    value={driverModeLabel(prefs.rentee.defaultDriverMode)}
                    options={[
                      { label: 'Without driver', value: 'without' as const },
                      { label: 'With driver', value: 'with' as const },
                    ]}
                    onSelect={(value) => handleUpdateRenteePrefs({ defaultDriverMode: value as RenteeDriverPreference })}
                  />
                  <PreferenceSelector
                    label="Preferred travel zone"
                    value={travelZoneLabel(prefs.rentee.preferredTravelZone)}
                    options={[
                      { label: 'City only', value: 'city' as const },
                      { label: 'Province-wide', value: 'province' as const },
                      { label: 'Cross-province', value: 'cross-province' as const },
                    ]}
                    onSelect={(value) => handleUpdateRenteePrefs({ preferredTravelZone: value as RenteeTravelZonePreference })}
                  />
                  <PreferenceSelector
                    label="Typical daily distance"
                    value={distanceBandLabel(prefs.rentee.typicalDailyDistanceBand)}
                    options={[
                      { label: 'Under 100 km/day', value: 'under_100' as const },
                      { label: '100 - 250 km/day', value: '100_250' as const },
                      { label: '250+ km/day', value: '250_plus' as const },
                    ]}
                    onSelect={(value) => handleUpdateRenteePrefs({ typicalDailyDistanceBand: value as RenteeDistanceBand })}
                  />
                </div>
              </div>

              {/* Owner Preferences */}
              <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <h2 className="mb-6 text-lg font-semibold">Owner Preferences</h2>
                <div className="space-y-5">
                  <PreferenceSelector
                    label="Default travel zone allowed"
                    value={travelZoneLabel(prefs.owner.defaultTravelZoneAllowed)}
                    options={[
                      { label: 'City only', value: 'city' as const },
                      { label: 'Province-wide', value: 'province' as const },
                      { label: 'Canada-wide', value: 'canada' as const },
                    ]}
                    onSelect={(value) => handleUpdateOwnerPrefs({ defaultTravelZoneAllowed: value as OwnerTravelZoneDefault })}
                  />
                  <div className="flex items-center justify-between rounded-xl border border-[#2C2F33]/8 bg-[#F4EFE8]/60 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium">Daily km included</p>
                      <p className="text-xs text-[#2C2F33]/60">{prefs.owner.defaultDailyKmIncluded} km per day</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateOwnerPrefs({ defaultDailyKmIncluded: Math.max(50, prefs.owner.defaultDailyKmIncluded - 50) })}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#2C2F33]/16 text-sm font-semibold transition hover:border-[#D85C2F]/40"
                      >
                        -
                      </button>
                      <span className="w-12 text-center text-sm font-semibold">{prefs.owner.defaultDailyKmIncluded}</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateOwnerPrefs({ defaultDailyKmIncluded: prefs.owner.defaultDailyKmIncluded + 50 })}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#2C2F33]/16 text-sm font-semibold transition hover:border-[#D85C2F]/40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[#2C2F33]/8 bg-[#F4EFE8]/60 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium">Offer driver option</p>
                      <p className="text-xs text-[#2C2F33]/60">Allow renters to book with a driver</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateOwnerPrefs({ withDriverOffering: !prefs.owner.withDriverOffering })}
                      aria-pressed={prefs.owner.withDriverOffering}
                      className={toggleTrackClass(prefs.owner.withDriverOffering)}
                    >
                      <span
                        className={toggleThumbClass(prefs.owner.withDriverOffering)}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Security Tab */}
          {!isLoading && activeTab === 'security' && (
            <div className="space-y-6">
              <div className="profile-item rounded-[1.6rem] border border-[#2C2F33]/10 bg-white/70 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <h2 className="mb-6 text-lg font-semibold">Account Security</h2>
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#2C2F33]/8 bg-[#F4EFE8]/60 px-4 py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#2C2F33]/8">
                          <Shield className="size-5 text-[#2C2F33]/72" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">Password</p>
                          <p className="text-xs text-[#2C2F33]/60">Change your account password</p>
                        </div>
                      </div>
                      {!isChangingPassword && (
                        <button
                          type="button"
                          className="rounded-full border border-[#2C2F33]/16 px-4 py-2 text-sm font-medium transition hover:border-[#D85C2F]/40 hover:text-[#D85C2F]"
                          onClick={() => setIsChangingPassword(true)}
                        >
                          Change
                        </button>
                      )}
                    </div>
                    {isChangingPassword && (
                      <div className="mt-4 space-y-3">
                        <input
                          type="password"
                          placeholder="Current password"
                          value={pwCurrent}
                          onChange={(e) => setPwCurrent(e.target.value)}
                          className="w-full rounded-xl border border-[#2C2F33]/16 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#D85C2F]/60 focus:ring-1 focus:ring-[#D85C2F]/30"
                        />
                        <input
                          type="password"
                          placeholder="New password (min 8 characters)"
                          value={pwNew}
                          onChange={(e) => setPwNew(e.target.value)}
                          className="w-full rounded-xl border border-[#2C2F33]/16 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#D85C2F]/60 focus:ring-1 focus:ring-[#D85C2F]/30"
                        />
                        <input
                          type="password"
                          placeholder="Confirm new password"
                          value={pwConfirm}
                          onChange={(e) => setPwConfirm(e.target.value)}
                          className="w-full rounded-xl border border-[#2C2F33]/16 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#D85C2F]/60 focus:ring-1 focus:ring-[#D85C2F]/30"
                        />
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={passwordMutation.isPending}
                            onClick={handleChangePassword}
                            className="flex-1 rounded-full bg-[#2C2F33] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#D85C2F] disabled:opacity-50"
                          >
                            {passwordMutation.isPending ? 'Saving…' : 'Save password'}
                          </button>
                          <button
                            type="button"
                            disabled={passwordMutation.isPending}
                            onClick={() => { setIsChangingPassword(false); setPwCurrent(''); setPwNew(''); setPwConfirm(''); }}
                            className="rounded-full border border-[#2C2F33]/16 px-4 py-2 text-sm font-medium transition hover:border-[#D85C2F]/40 hover:text-[#D85C2F] disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[#2C2F33]/8 bg-[#F4EFE8]/60 px-4 py-4">
                    <div className="flex items-center gap-3">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#2C2F33]/8">
                        <ShieldCheck className="size-5 text-[#2C2F33]/72" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">Two-factor authentication</p>
                        <p className="text-xs text-[#2C2F33]/60">Not enabled</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="rounded-full border border-[#2C2F33]/16 px-4 py-2 text-sm font-medium transition hover:border-[#D85C2F]/40 hover:text-[#D85C2F]"
                      onClick={() => toast.info('Two-factor authentication will be available once backend is connected')}
                    >
                      Enable
                    </button>
                  </div>
                </div>
              </div>

              <div className="profile-item rounded-[1.6rem] border border-red-200/60 bg-red-50/40 p-6 shadow-[0_8px_24px_rgba(18,20,23,0.05)] backdrop-blur sm:p-8">
                <h2 className="mb-4 text-lg font-semibold text-red-700">Danger Zone</h2>
                <p className="mb-4 text-sm text-red-600/80">
                  Permanently delete your account and all associated data. This action cannot be undone.
                </p>
                <button
                  type="button"
                  className="rounded-full border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
                  onClick={() => toast.info('Account deletion will be available once backend is connected')}
                >
                  Delete Account
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Helper components

function ProfileField({
  icon: Icon,
  label,
  value,
  editing,
  inputValue,
  onInputChange,
  inputType = 'text',
  placeholder,
}: {
  icon: typeof UserIcon;
  label: string;
  value: string;
  editing: boolean;
  inputValue: string;
  onInputChange: (value: string) => void;
  inputType?: string;
  placeholder?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#2C2F33]/8 bg-[#F4EFE8]/60 px-4 py-3">
      <div className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2C2F33]/8">
        <Icon className="size-4 text-[#2C2F33]/72" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-xs font-medium uppercase tracking-[0.1em] text-[#2C2F33]/56">{label}</p>
        {editing ? (
          <input
            type={inputType}
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder={placeholder || label}
            className="w-full rounded-lg border border-[#2C2F33]/16 bg-white px-3 py-1.5 text-sm outline-none transition focus:border-[#D85C2F]/50"
          />
        ) : (
          <p className={`text-sm font-medium ${value === 'Not provided' ? 'text-[#2C2F33]/40' : ''}`}>{value}</p>
        )}
      </div>
    </div>
  );
}

function VerificationRow({ label, verified }: { label: string; verified: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#2C2F33]/8 bg-[#F4EFE8]/60 px-4 py-3">
      <span className="text-sm font-medium">{label}</span>
      {verified ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
          <Check className="size-3" />
          Verified
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2C2F33]/12 bg-[#F4EFE8] px-3 py-1 text-xs font-medium text-[#2C2F33]/60">
          Not verified
        </span>
      )}
    </div>
  );
}

function PreferenceSelector<T extends string>({
  label,
  value,
  options,
  onSelect,
}: {
  label: string;
  value: string;
  options: { label: string; value: T }[];
  onSelect: (value: T) => void;
}) {
  return (
    <div className="rounded-xl border border-[#2C2F33]/8 bg-[#F4EFE8]/60 px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-[#2C2F33]/60">{value}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onSelect(option.value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              value === option.label
                ? 'bg-[#121417] text-[#F4EFE8] shadow'
                : 'border border-[#2C2F33]/14 bg-white text-[#2C2F33]/72 hover:border-[#D85C2F]/30 hover:text-[#D85C2F]'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useLocation, useParams } from 'react-router';
import {
  ArrowLeft,
  Bell,
  Car,
  ChevronDown,
  Clock,
  LifeBuoy,
  MessageCircle,
  Search,
  Send,
  UserCircle2,
  X,
} from 'lucide-react';
import { gsap } from 'gsap';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { useAuth } from '../context/authShared';
import { clearStoredDraft, readStoredDraft, writeStoredDraft } from '../services/draftStorage';
import {
  fetchOwnerBookings,
  fetchRenteeBookings,
} from '../services/bookingService';
import {
  applyConversationReadToSummaries,
  buildSendConversationMessagePayloadForConversation,
  fetchConversationMessages,
  fetchConversations,
  markConversationRead,
  sendConversationMessage,
  type MessagingParticipantContext,
} from '../services/messagingService';
import {
  buildInboxPath,
  readInboxCarId,
  readLegacyInboxConversationId,
} from '../services/messagingNavigation';
import type { Booking, Conversation, Message, UserRole } from '../types';
import { toast } from 'sonner';

/* ── filter types ─────────────────────────────────────────── */
type ConversationFilter = 'all' | 'unread' | 'pending' | 'approved';
const INBOX_DRAFT_STORAGE_PREFIX = 'roadeo_message_draft';

/* ── noise overlay shared across all owner-studio pages ──── */
const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

/* ── helpers ──────────────────────────────────────────────── */

/** Deterministic initials from a full name, falls back to "U" */
function initialsFromName(name?: string): string {
  if (!name) return 'U';
  const parts = name.split(' ').filter(Boolean).slice(0, 2);
  return parts.map((p) => p[0].toUpperCase()).join('') || 'U';
}

/** Format an ISO timestamp to a short time string (e.g. "2:34 PM") */
function shortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
}

/** Format an ISO timestamp to a relative or absolute day label for separators */
function dayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffMs = today.getTime() - target.getTime();
  const diffDays = Math.round(diffMs / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

/** Relative time like "2m ago", "3h ago", "Yesterday" for the conversation list */
function relativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = Date.now();
  const diffSec = Math.floor((now - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 172_800) return 'Yesterday';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
}

/** Determine the active role based on the current URL path */
function roleFromPath(pathname: string): UserRole {
  return pathname.startsWith('/renter') ? 'renter' : 'rentee';
}

function formatSavedAt(savedAt: string | null): string | null {
  if (!savedAt) return null;

  const parsed = new Date(savedAt);
  if (Number.isNaN(parsed.getTime())) return null;

  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

/* ─────────────────────────────────────────────────────────── */
/*  Main component                                            */
/* ─────────────────────────────────────────────────────────── */

export function InboxPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);
  const conversationsLoadIdRef = useRef(0);
  const messagesLoadIdRef = useRef(0);
  const draftHydratedRef = useRef(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { threadId: routeThreadId } = useParams<{ threadId?: string }>();
  const { user, logout, isAuthReady } = useAuth();
  const { isOnline } = useOnlineStatus();
  const userId = user?.id;

  // Determine whether this is the renter or rentee view
  const activeRole = roleFromPath(location.pathname);
  const isRenter = activeRole === 'renter';
  const dashboardPath = isRenter ? '/renter/dashboard' : '/rentee/dashboard';
  const messagesPath = buildInboxPath(activeRole);
  const legacyThreadId = useMemo(
    () => readLegacyInboxConversationId(location.search),
    [location.search],
  );
  const selectedCarId = useMemo(
    () => readInboxCarId(location.search),
    [location.search],
  );
  const resolvedThreadId = routeThreadId?.trim() || legacyThreadId;

  /* ── state ────────────────────────────────────────────── */
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(resolvedThreadId ?? null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  const participantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!userId) {
      return null;
    }

    return {
      currentUserId: userId,
      currentUserName: user?.name,
      activeRole,
    };
  }, [activeRole, user?.name, userId]);
  const messageDraftStorageKey = userId && selectedConvId
    ? `${INBOX_DRAFT_STORAGE_PREFIX}:${activeRole}:${userId}:${selectedConvId}`
    : null;

  /* ── redirect if not authenticated ───────────────────── */
  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login');
  }, [isAuthReady, navigate, user]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  /* ── load data from storage ──────────────────────────── */
  const loadInboxData = useCallback(
    async ({
      showLoader = false,
      showError = false,
      resetOnError = false,
    }: {
      showLoader?: boolean;
      showError?: boolean;
      resetOnError?: boolean;
    } = {}) => {
      if (!participantContext) {
        return;
      }

      const loadId = conversationsLoadIdRef.current + 1;
      conversationsLoadIdRef.current = loadId;

      if (showLoader) {
        setIsLoading(true);
      }

      try {
        const [nextConversations, nextBookings] = await Promise.all([
          fetchConversations({ participantContext }),
          isRenter ? fetchOwnerBookings() : fetchRenteeBookings(),
        ]);

        if (!isMountedRef.current || conversationsLoadIdRef.current !== loadId) {
          return;
        }

        setConversations(nextConversations);
        setBookings(nextBookings);
      } catch (error) {
        if (!isMountedRef.current || conversationsLoadIdRef.current !== loadId) {
          return;
        }

        if (resetOnError) {
          setConversations([]);
          setBookings([]);
        }

        if (showError) {
          console.error(error);
          toast.error('Unable to load conversations right now');
        }
      } finally {
        if (
          showLoader &&
          isMountedRef.current &&
          conversationsLoadIdRef.current === loadId
        ) {
          setIsLoading(false);
        }
      }
    },
    [isRenter, participantContext],
  );

  const loadSelectedThread = useCallback(
    async (
      conversationId: string,
      {
        markAsRead = true,
        showError = false,
        resetOnError = false,
      }: {
        markAsRead?: boolean;
        showError?: boolean;
        resetOnError?: boolean;
      } = {},
    ) => {
      if (!conversationId) {
        messagesLoadIdRef.current += 1;
        setMessages([]);
        return;
      }

      const loadId = messagesLoadIdRef.current + 1;
      messagesLoadIdRef.current = loadId;

      try {
        const result = await fetchConversationMessages(conversationId);
        if (!isMountedRef.current || messagesLoadIdRef.current !== loadId) {
          return;
        }

        setMessages(result.messages);

        if (!markAsRead) {
          return;
        }

        try {
          await markConversationRead(conversationId);
        } catch (error) {
          console.error(error);
        }

        if (!isMountedRef.current || messagesLoadIdRef.current !== loadId) {
          return;
        }

        setConversations((current) =>
          applyConversationReadToSummaries(current, conversationId),
        );
      } catch (error) {
        if (!isMountedRef.current || messagesLoadIdRef.current !== loadId) {
          return;
        }

        if (resetOnError) {
          setMessages([]);
        }

        if (showError) {
          console.error(error);
          toast.error('Unable to load messages right now');
        }
      }
    },
    [],
  );

  // Initial data load with a brief skeleton delay
  useEffect(() => {
    if (!participantContext) return;
    const timer = window.setTimeout(() => {
      void loadInboxData({
        showLoader: true,
        showError: true,
        resetOnError: true,
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [loadInboxData, participantContext]);

  // Poll for new conversations every 5 seconds
  useEffect(() => {
    if (!participantContext) return;
    const interval = window.setInterval(() => {
      void loadInboxData();

      if (selectedConvId) {
        void loadSelectedThread(selectedConvId);
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, [loadInboxData, loadSelectedThread, participantContext, selectedConvId]);

  useEffect(() => {
    if (!legacyThreadId || routeThreadId) return;

    navigate(
      buildInboxPath(activeRole, legacyThreadId, {
        carId: selectedCarId,
      }),
      { replace: true },
    );
  }, [activeRole, legacyThreadId, navigate, routeThreadId, selectedCarId]);

  /* ── load messages when the selected thread changes ──── */
  useEffect(() => {
    if (!selectedConvId) {
      messagesLoadIdRef.current += 1;
      setMessages([]);
      return;
    }

    void loadSelectedThread(selectedConvId, {
      markAsRead: true,
      showError: true,
      resetOnError: true,
    });
  }, [loadSelectedThread, selectedConvId]);

  useEffect(() => {
    draftHydratedRef.current = false;
    setDraftRestored(false);
    setDraftSavedAt(null);

    if (!messageDraftStorageKey) {
      setDraft('');
      return;
    }

    const storedDraft = readStoredDraft<string>(messageDraftStorageKey);
    if (storedDraft) {
      setDraft(storedDraft.value);
      setDraftRestored(true);
      setDraftSavedAt(storedDraft.savedAt);
    } else {
      setDraft('');
    }

    draftHydratedRef.current = true;
  }, [messageDraftStorageKey]);

  useEffect(() => {
    if (!messageDraftStorageKey || !draftHydratedRef.current) {
      return;
    }

    if (!draft.trim()) {
      clearStoredDraft(messageDraftStorageKey);
      setDraftSavedAt(null);
      return;
    }

    const storedDraft = writeStoredDraft(messageDraftStorageKey, draft);
    if (storedDraft) {
      setDraftSavedAt(storedDraft.savedAt);
    }
  }, [draft, messageDraftStorageKey]);

  // Sync the canonical thread route (and legacy query fallback) → selected conversation
  useEffect(() => {
    const timer = setTimeout(() => {
      setSelectedConvId((prev) =>
        prev === (resolvedThreadId ?? null) ? prev : (resolvedThreadId ?? null),
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [resolvedThreadId]);

  /* ── auto-scroll to latest message ───────────────────── */
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length]);

  /* ── scroll-aware sticky nav ─────────────────────────── */
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /* ── entrance animation ──────────────────────────────── */
  useEffect(() => {
    if (isLoading) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.inbox-reveal', { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.62, stagger: 0.08, ease: 'power3.out' });
    }, pageRef);
    return () => ctx.revert();
  }, [isLoading]);

  /* ── derived: partner name for each conversation ─────── */
  const partnerName = useCallback(
    (conv: Conversation) =>
      isRenter ? conv.participants.renteeName : conv.participants.renterName,
    [isRenter],
  );

  const displayedConversations = useMemo(
    () =>
      selectedConvId
        ? applyConversationReadToSummaries(conversations, selectedConvId)
        : conversations,
    [conversations, selectedConvId],
  );

  /* ── filter & search conversations ───────────────────── */
  const filteredConversations = useMemo(() => {
    const query = search.trim().toLowerCase();

    // Build a set of carIds associated with each booking status
    const pendingCarIds = new Set(bookings.filter((b) => b.status === 'pending').map((b) => b.carId));
    const approvedCarIds = new Set(bookings.filter((b) => b.status === 'approved').map((b) => b.carId));

    return displayedConversations.filter((conv) => {
      // Apply status filter
      if (filter === 'unread' && conv.unreadCount === 0) return false;
      if (filter === 'pending' && !pendingCarIds.has(conv.carId)) return false;
      if (filter === 'approved' && !approvedCarIds.has(conv.carId)) return false;

      // Apply text search across partner name and car info
      if (query) {
        const haystack = [partnerName(conv), conv.carInfo].join(' ').toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [bookings, displayedConversations, filter, partnerName, search]);

  /* ── selected conversation object ────────────────────── */
  const selectedConv = useMemo(
    () => displayedConversations.find((conversation) => conversation.id === selectedConvId) ?? null,
    [displayedConversations, selectedConvId],
  );

  /* ── booking context for the selected conversation ───── */
  const threadBooking = useMemo(() => {
    if (!selectedConv) return null;

    const matchingBookings = bookings
      .filter(
        (booking) =>
          booking.carId === selectedConv.carId &&
          booking.ownerId === selectedConv.participants.renterId &&
          booking.renteeId === selectedConv.participants.renteeId,
      )
      .sort(
        (left, right) =>
          new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
      );

    return matchingBookings[0] ?? null;
  }, [bookings, selectedConv]);

  /* ── total unread badge count ────────────────────────── */
  const unreadTotal = useMemo(
    () => displayedConversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0),
    [displayedConversations],
  );

  const pendingConversationCount = useMemo(() => {
    const pendingCarIds = new Set(bookings.filter((booking) => booking.status === 'pending').map((booking) => booking.carId));
    return displayedConversations.filter((conversation) => pendingCarIds.has(conversation.carId)).length;
  }, [bookings, displayedConversations]);

  const approvedConversationCount = useMemo(() => {
    const approvedCarIds = new Set(bookings.filter((booking) => booking.status === 'approved').map((booking) => booking.carId));
    return displayedConversations.filter((conversation) => approvedCarIds.has(conversation.carId)).length;
  }, [bookings, displayedConversations]);

  const handleNotificationClick = () => {
    setSelectedConvId(null);

    if (unreadTotal > 0) {
      setFilter('unread');
      return;
    }

    if (pendingConversationCount > 0) {
      setFilter('pending');
      return;
    }

    if (approvedConversationCount > 0) {
      setFilter('approved');
      return;
    }

    setFilter('all');
  };

  /* ── group messages by day for separator rendering ───── */
  const messageGroups = useMemo(() => {
    const groups: { label: string; messages: Message[] }[] = [];
    let currentLabel = '';
    for (const msg of messages) {
      const label = dayLabel(msg.createdAt);
      if (label !== currentLabel) {
        currentLabel = label;
        groups.push({ label, messages: [msg] });
      } else {
        groups[groups.length - 1].messages.push(msg);
      }
    }
    return groups;
  }, [messages]);

  /* ── actions ─────────────────────────────────────────── */
  const handleSelectConversation = (convId: string) => {
    const selectedConversation = displayedConversations.find(
      (conversation) => conversation.id === convId,
    );

    navigate(
      buildInboxPath(activeRole, convId, {
        carId: selectedConversation?.carId,
      }),
    );
  };

  const handleBack = () => {
    navigate(messagesPath);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !selectedConv || !participantContext) return;
    if (!isOnline) {
      toast.error('You are offline. Your draft is saved locally until you reconnect.');
      return;
    }

    setIsSending(true);

    try {
      const sentMessage = await sendConversationMessage(
        buildSendConversationMessagePayloadForConversation(
          selectedConv,
          participantContext,
          draft,
          {
            bookingId: threadBooking?.id,
            carId: selectedConv.carId || undefined,
          },
        ),
      );

      setMessages((current) => {
        if (current.some((message) => message.id === sentMessage.id)) {
          return current;
        }

        return [...current, sentMessage].sort(
          (left, right) =>
            new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
        );
      });
      if (messageDraftStorageKey) {
        clearStoredDraft(messageDraftStorageKey);
      }
      setDraft('');
      setDraftRestored(false);
      setDraftSavedAt(null);
      toast.success('Message sent');
      void loadInboxData();

      // Refocus input for quick follow-up messages
      window.setTimeout(() => inputRef.current?.focus(), 50);
    } catch (error) {
      console.error(error);
      toast.error('Unable to send your message right now');
    } finally {
      setIsSending(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  /* ── guard: wait for auth ────────────────────────────── */
  if (!user) return null;
  const initials = initialsFromName(user.name);
  const formattedDraftSavedAt = formatSavedAt(draftSavedAt);

  /* ── decide mobile visibility ────────────────────────── */
  const hasActiveThread = selectedConvId !== null;

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      {/* Noise overlay */}
      <div className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply" style={{ backgroundImage: NOISE_TEXTURE }} />

      <div className="relative z-20 flex min-h-screen flex-col">
        {/* ── Navigation bar ─────────────────────────────── */}
        <InboxNav
          isScrolled={isScrolled}
          isRenter={isRenter}
          initials={initials}
          userName={user.name}
          unreadTotal={unreadTotal}
          pendingCount={pendingConversationCount}
          approvedCount={approvedConversationCount}
          dashboardPath={dashboardPath}
          messagesPath={messagesPath}
          onLogout={handleLogout}
          onNavigate={navigate}
          onFilterSelect={setFilter}
          onNotificationClick={handleNotificationClick}
        />

        {/* ── Page body ──────────────────────────────────── */}
        <div className="flex-1 px-4 pt-36 sm:px-6 sm:pt-40">
          <div className="mx-auto w-[min(100%,1200px)] pb-12">
            {/* Header card */}
            <div className="inbox-reveal rounded-[2.6rem] border border-[#2C2F33]/12 bg-white/76 p-6 shadow-[0_24px_58px_rgba(18,20,23,0.12)] backdrop-blur-xl sm:p-8">
              <p className="text-xs uppercase tracking-[0.15em] text-[#2C2F33]/64">Conversation hub</p>
              <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-[2.8rem]">Messages</h1>
              <p className="mt-3 max-w-2xl text-sm text-[#2C2F33]/74 sm:text-base">
                Pickup timing, owner approvals, and trip details in one calm workspace.
              </p>
            </div>

            {/* Main split-panel area */}
            <div className="inbox-reveal mt-6 grid gap-0 overflow-hidden rounded-[2.4rem] border border-[#2C2F33]/12 bg-white shadow-[0_22px_54px_rgba(18,20,23,0.11)] lg:grid-cols-[380px_1fr]" style={{ minHeight: '620px' }}>
              {/* ─ Left: Conversation list ─ */}
              <div className={`flex flex-col border-r border-[#2C2F33]/10 ${hasActiveThread ? 'hidden lg:flex' : 'flex'}`}>
                {/* Search + filters */}
                <div className="border-b border-[#2C2F33]/10 p-4">
                  <label className="relative block">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#2C2F33]/55" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search conversations"
                      className="h-10 w-full rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8]/60 pl-10 pr-9 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/45 focus:border-[#D85C2F]/45"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#2C2F33]/60 transition-colors hover:bg-[#2C2F33]/10"
                        aria-label="Clear search"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </label>

                  {/* Filter pills */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(['all', 'unread', 'pending', 'approved'] as ConversationFilter[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFilter(f)}
                        className={`inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold capitalize transition-colors ${
                          filter === f
                            ? 'border-[#D85C2F]/34 bg-[#D85C2F]/15 text-[#D85C2F]'
                            : 'border-[#2C2F33]/14 bg-[#F4EFE8]/50 text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white'
                        }`}
                      >
                        {f === 'all' ? 'All' : f}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Conversation items */}
                <div className="flex-1 overflow-y-auto">
                  {isLoading ? (
                    <div className="space-y-1 p-3">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <ConversationSkeleton key={i} />
                      ))}
                    </div>
                  ) : filteredConversations.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                      <div className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#2C2F33]/8">
                        <MessageCircle className="size-6 text-[#2C2F33]/40" />
                      </div>
                      <p className="mt-4 text-sm font-semibold text-[#121417]">No conversations found</p>
                      <p className="mt-1 text-xs text-[#2C2F33]/60">
                        {filter !== 'all'
                          ? 'Try a different filter or search keyword.'
                          : isRenter
                            ? 'Conversations appear when rentees message you about a listing.'
                            : 'Start a conversation by requesting a trip on a car listing.'}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#2C2F33]/8">
                      {filteredConversations.map((conv) => {
                        const isActive = conv.id === selectedConvId;
                        const partner = partnerName(conv);
                        return (
                          <button
                            key={conv.id}
                            type="button"
                            onClick={() => handleSelectConversation(conv.id)}
                            className={`group w-full px-4 py-3.5 text-left transition-colors ${
                              isActive ? 'bg-[#D85C2F]/8' : 'hover:bg-[#F4EFE8]/70'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              {/* Avatar */}
                              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#121417] text-xs font-semibold text-[#F4EFE8]">
                                {initialsFromName(partner)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className={`truncate text-sm ${conv.unreadCount > 0 ? 'font-bold' : 'font-medium'}`}>
                                    {partner}
                                  </p>
                                  <span className="shrink-0 text-[10px] text-[#2C2F33]/55">
                                    {conv.lastMessage ? relativeTime(conv.lastMessage.createdAt) : ''}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-xs text-[#2C2F33]/60">{conv.carInfo}</p>
                                {conv.lastMessage && (
                                  <p className={`mt-1 truncate text-xs ${conv.unreadCount > 0 ? 'font-medium text-[#121417]' : 'text-[#2C2F33]/65'}`}>
                                    {conv.lastMessage.senderId === userId ? 'You: ' : ''}
                                    {conv.lastMessage.content}
                                  </p>
                                )}
                              </div>
                              {/* Unread badge */}
                              {conv.unreadCount > 0 && (
                                <span className="mt-1 inline-flex min-h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#D85C2F] px-1.5 text-[10px] font-semibold text-white">
                                  {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* ─ Right: Active thread or empty state ─ */}
              <div className={`flex flex-col ${!hasActiveThread ? 'hidden lg:flex' : 'flex'}`}>
                {selectedConv ? (
                  <>
                    {/* Thread header */}
                    <div className="flex items-center gap-3 border-b border-[#2C2F33]/10 px-4 py-3.5 sm:px-5">
                      {/* Back button – mobile only */}
                      <button
                        type="button"
                        onClick={handleBack}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#2C2F33]/14 text-[#2C2F33]/80 transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white lg:hidden"
                        aria-label="Back to conversations"
                      >
                        <ArrowLeft className="size-4" />
                      </button>

                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#121417] text-xs font-semibold text-[#F4EFE8]">
                        {initialsFromName(partnerName(selectedConv))}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{partnerName(selectedConv)}</p>
                        <p className="truncate text-xs text-[#2C2F33]/60">{selectedConv.carInfo}</p>
                      </div>
                    </div>

                    {/* Booking context card – shows inline trip info when a booking exists */}
                    {threadBooking && (
                      <BookingContextCard booking={threadBooking} carInfo={selectedConv.carInfo} />
                    )}

                    {/* Messages area */}
                    <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
                      {messages.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-center">
                          <div>
                            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#2C2F33]/8">
                              <MessageCircle className="size-5 text-[#2C2F33]/40" />
                            </div>
                            <p className="mt-3 text-sm font-medium text-[#2C2F33]/70">No messages yet</p>
                            <p className="mt-1 text-xs text-[#2C2F33]/50">Send the first message to start the conversation.</p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {messageGroups.map((group) => (
                            <div key={group.label}>
                              {/* Day separator */}
                              <div className="my-4 flex items-center gap-3">
                                <div className="h-px flex-1 bg-[#2C2F33]/10" />
                                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#2C2F33]/45">{group.label}</span>
                                <div className="h-px flex-1 bg-[#2C2F33]/10" />
                              </div>

                              {/* Message bubbles */}
                              {group.messages.map((msg) => {
                                const isMine = msg.senderId === userId;
                                return (
                                  <div key={msg.id} className={`mb-2 flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                                    <div
                                      className={`max-w-[75%] rounded-2xl px-4 py-2.5 sm:max-w-[65%] ${
                                        isMine
                                          ? 'rounded-br-md bg-[#121417] text-[#F4EFE8]'
                                          : 'rounded-bl-md bg-[#F4EFE8] text-[#121417]'
                                      }`}
                                    >
                                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{msg.content}</p>
                                      <p className={`mt-1 text-right text-[10px] ${isMine ? 'text-[#F4EFE8]/50' : 'text-[#2C2F33]/45'}`}>
                                        {shortTime(msg.createdAt)}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                          <div ref={messagesEndRef} />
                        </div>
                      )}
                    </div>

                    {/* Message input */}
                    <div className="border-t border-[#2C2F33]/10 px-4 py-3 sm:px-5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#2C2F33]/64">
                        <p>
                          {!isOnline
                            ? 'Offline right now. This thread draft is saved locally until you reconnect.'
                            : draftRestored
                              ? 'Draft restored from this device.'
                              : 'Message drafts save locally on this device.'}
                        </p>
                        {formattedDraftSavedAt && <span>Saved at {formattedDraftSavedAt}</span>}
                      </div>
                      <form onSubmit={handleSend} className="flex items-center gap-2">
                        <input
                          ref={inputRef}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          placeholder="Type your message..."
                          className="h-11 flex-1 rounded-full border border-[#2C2F33]/14 bg-[#F4EFE8]/60 px-4 text-sm text-[#121417] outline-none transition-colors placeholder:text-[#2C2F33]/45 focus:border-[#D85C2F]/45"
                        />
                        <button
                          type="submit"
                          disabled={!draft.trim() || isSending || !isOnline}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#D85C2F] text-white transition-colors hover:bg-[#121417] disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Send message"
                        >
                          <Send className="size-4" />
                        </button>
                      </form>
                    </div>
                  </>
                ) : (
                  /* ─ Empty state: no conversation selected ─ */
                  <div className="flex flex-1 items-center justify-center px-8 py-20">
                    <div className="text-center">
                      <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#2C2F33]/8">
                        <Clock className="size-7 text-[#2C2F33]/36" />
                      </div>
                      <p className="mt-5 text-lg font-semibold">No conversations yet.</p>
                      <p className="mt-2 max-w-xs text-sm text-[#2C2F33]/65">
                        Once a request is sent or approved, your trip conversation appears here.
                      </p>
                      <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <Link
                          to={isRenter ? '/renter/listings' : '/rentee/search'}
                          className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                        >
                          {isRenter ? 'Manage Listings' : 'Search Cars'}
                        </Link>
                        <Link
                          to={dashboardPath}
                          className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                        >
                          Back to Dashboard
                        </Link>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/*  Sub-components                                            */
/* ─────────────────────────────────────────────────────────── */

function getBookingContextCarLabel(booking: Booking, carInfo?: string): string {
  if (carInfo?.trim()) {
    return carInfo.trim();
  }

  if (booking.car) {
    return `${booking.car.year} ${booking.car.make} ${booking.car.model}`;
  }

  return 'Vehicle';
}

/** Inline booking context card shown at the top of a thread */
function BookingContextCard({ booking, carInfo }: { booking: Booking; carInfo?: string }) {
  const statusColors: Record<string, string> = {
    pending: 'border-amber-200 bg-amber-50 text-amber-700',
    approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    rejected: 'border-red-200 bg-red-50 text-red-700',
    completed: 'border-blue-200 bg-blue-50 text-blue-700',
    cancelled: 'border-[#2C2F33]/20 bg-[#F4EFE8] text-[#2C2F33]',
  };

  const startDate = new Date(booking.startDate);
  const endDate = new Date(booking.endDate);
  const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

  return (
    <div className="border-b border-[#2C2F33]/10 bg-[#FFF7EF]/60 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[#2C2F33]/70">
          <Car className="size-3.5" />
          <span className="font-medium text-[#121417]">
            {getBookingContextCarLabel(booking, carInfo)}
          </span>
          <span className="text-[#2C2F33]/40">·</span>
          <span>{dateFormatter.format(startDate)} – {dateFormatter.format(endDate)}</span>
          <span className="text-[#2C2F33]/40">·</span>
          <span>${booking.totalPrice} total</span>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold capitalize ${statusColors[booking.status] || statusColors.cancelled}`}>
          {booking.status}
        </span>
      </div>
    </div>
  );
}

/** Loading skeleton for a single conversation list item */
function ConversationSkeleton() {
  return (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#2C2F33]/10" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-28 animate-pulse rounded-full bg-[#2C2F33]/10" />
        <div className="h-3 w-36 animate-pulse rounded-full bg-[#2C2F33]/10" />
        <div className="h-3 w-48 animate-pulse rounded-full bg-[#2C2F33]/10" />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/*  Navigation bar (shared structure with RenterListings)     */
/* ─────────────────────────────────────────────────────────── */

interface InboxNavProps {
  isScrolled: boolean;
  isRenter: boolean;
  initials: string;
  userName: string;
  unreadTotal: number;
  pendingCount: number;
  approvedCount: number;
  dashboardPath: string;
  messagesPath: string;
  onLogout: () => void;
  onNavigate: (path: string) => void;
  onFilterSelect: (filter: ConversationFilter) => void;
  onNotificationClick: () => void;
}

function InboxNav({ isScrolled, isRenter, initials, userName, unreadTotal, pendingCount, approvedCount, dashboardPath, messagesPath, onLogout, onNavigate, onFilterSelect, onNotificationClick }: InboxNavProps) {
  // Build nav links based on whether this is the renter or rentee view
  const navLinks = isRenter
    ? [
        { to: '/renter/dashboard', label: 'Dashboard' },
        { to: '/renter/listings', label: 'Listings' },
        { to: '/renter/bookings', label: 'Bookings' },
        { to: '/renter/messages', label: 'Messages', active: true },
        { to: '/renter/earnings', label: 'Earnings' },
      ]
    : [
        { to: '/rentee/dashboard', label: 'Dashboard' },
        { to: '/rentee/search', label: 'Browse' },
        { to: '/rentee/trips', label: 'Trips' },
        { to: '/rentee/messages', label: 'Messages', active: true },
      ];

  return (
    <nav className="pointer-events-none fixed left-1/2 top-5 z-50 w-[94%] max-w-[1240px] -translate-x-1/2 transition-all duration-700">
      <div
        className={`pointer-events-auto rounded-[2.6rem] border px-4 py-3 transition-all duration-700 sm:px-6 ${
          isScrolled
            ? 'border-[#2C2F33]/12 bg-[#F4EFE8]/84 text-[#121417] shadow-[0_24px_56px_rgba(18,20,23,0.22)] backdrop-blur-xl'
            : 'border-[#2C2F33]/12 bg-white/78 text-[#121417] backdrop-blur-xl'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          {/* Logo */}
          <Link to={dashboardPath} className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em]">
            <Car className="size-5" />
            ROADEO
            {isRenter && (
              <span className="rounded-full border border-current/25 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em]">Owner Studio</span>
            )}
          </Link>

          {/* Desktop nav links */}
          <div className="hidden items-center gap-5 lg:flex">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`text-sm font-medium transition-colors ${link.active ? 'text-[#D85C2F]' : 'hover:text-[#D85C2F]'}`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Right-side controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notification bell */}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/25 bg-white/10 transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  aria-label="Notifications"
                >
                  <Bell className="size-4" />
                  {unreadTotal > 0 && (
                    <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                      {unreadTotal > 9 ? '9+' : unreadTotal}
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
                {unreadTotal > 0 && (
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                    onSelect={() => onNotificationClick()}
                  >
                    {unreadTotal} unread message{unreadTotal > 1 ? 's' : ''}
                  </DropdownMenuItem>
                )}
                {pendingCount > 0 && (
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                    onSelect={() => onFilterSelect('pending')}
                  >
                    {pendingCount} pending conversation{pendingCount > 1 ? 's' : ''}
                  </DropdownMenuItem>
                )}
                {approvedCount > 0 && (
                  <DropdownMenuItem
                    className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                    onSelect={() => onFilterSelect('approved')}
                  >
                    {approvedCount} approved conversation{approvedCount > 1 ? 's' : ''}
                  </DropdownMenuItem>
                )}
                {unreadTotal === 0 && pendingCount === 0 && approvedCount === 0 && (
                  <DropdownMenuItem
                    className="cursor-default rounded-xl px-3 py-2 text-sm font-medium text-[#2C2F33]/64 focus:bg-transparent focus:text-[#2C2F33]/64"
                    onSelect={(event) => event.preventDefault()}
                  >
                    No new notifications
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Profile dropdown */}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-10 items-center gap-1 rounded-full border border-current/25 bg-white/10 px-2.5 transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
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
                      <p>{userName || 'Roadeo user'}</p>
                      <p className="text-xs text-[#2C2F33]/70 capitalize">{isRenter ? 'Renter' : 'Rentee'}</p>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                <DropdownMenuItem className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]" onSelect={() => onNavigate('/profile')}>Profile</DropdownMenuItem>
                <DropdownMenuItem className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]" onSelect={() => onNavigate(dashboardPath)}>Dashboard</DropdownMenuItem>
                <DropdownMenuItem className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]" onSelect={() => onNavigate(messagesPath)}>Messages</DropdownMenuItem>
                {isRenter && (
                  <DropdownMenuItem className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]" onSelect={() => onNavigate('/renter/earnings')}>
                    Earnings
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium focus:bg-[#D85C2F]/14 focus:text-[#121417]" onSelect={() => onNavigate(`${dashboardPath}#support`)}>
                  <LifeBuoy className="mr-2 size-4" />
                  Support
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                <DropdownMenuItem className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#D85C2F] focus:bg-[#D85C2F]/14 focus:text-[#D85C2F]" onSelect={onLogout}>
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Mobile nav pills */}
        <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`inline-flex shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium tracking-wide ${
                link.active
                  ? 'border-[#D85C2F]/38 bg-[#D85C2F]/16 text-[#D85C2F]'
                  : 'border-current/24 bg-white/10'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}

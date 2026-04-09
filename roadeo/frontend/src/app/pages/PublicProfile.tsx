import { useParams, Link, useNavigate } from 'react-router';
import { useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  MapPin,
  ShieldCheck,
  Star,
  UserCircle2,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchPublicProfile } from '../services/profileService';
import { fetchUserReviews, type UserReviewsResponse } from '../services/reviewService';
import { useAuth } from '../context/authShared';

function formatMemberSince(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Member';
  return `Member since ${new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(parsed)}`;
}

function formatReviewDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed);
}

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`size-4 ${i < rating ? 'fill-amber-400 text-amber-400' : 'text-[#2C2F33]/20'}`}
        />
      ))}
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto w-[min(100%,720px)] animate-pulse space-y-8 px-4 py-12">
      <div className="flex items-center gap-5">
        <div className="size-20 rounded-full bg-[#2C2F33]/10" />
        <div className="space-y-2">
          <div className="h-6 w-48 rounded bg-[#2C2F33]/10" />
          <div className="h-4 w-32 rounded bg-[#2C2F33]/10" />
        </div>
      </div>
      <div className="h-40 rounded-2xl bg-[#2C2F33]/8" />
      <div className="space-y-4">
        <div className="h-5 w-24 rounded bg-[#2C2F33]/10" />
        <div className="h-28 rounded-2xl bg-[#2C2F33]/8" />
        <div className="h-28 rounded-2xl bg-[#2C2F33]/8" />
      </div>
    </div>
  );
}

export function PublicProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAuthReady } = useAuth();

  useEffect(() => {
    if (isAuthReady && !user) navigate('/login');
  }, [isAuthReady, navigate, user]);

  const profileQuery = useQuery({
    queryKey: ['public_profile', id],
    queryFn: () => fetchPublicProfile(id!),
    enabled: !!id && !!user,
  });

  const reviewsQuery = useQuery({
    queryKey: ['user_reviews', id],
    queryFn: () => fetchUserReviews(id!),
    enabled: !!id && !!user,
  });

  const profile = profileQuery.data;
  const reviews = reviewsQuery.data;

  const initials = useMemo(() => {
    if (!profile?.name) return '?';
    return profile.name
      .split(' ')
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }, [profile?.name]);

  if (!id) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4EFE8]">
        <p className="text-[#2C2F33]/60">Invalid user ID.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4EFE8]">
      <header className="sticky top-0 z-30 border-b border-[#2C2F33]/8 bg-[#F4EFE8]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-[min(100%,720px)] items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex size-9 items-center justify-center rounded-full text-[#2C2F33]/60 transition hover:bg-[#2C2F33]/8 hover:text-[#121417]"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="text-sm font-semibold text-[#121417]">Profile</h1>
        </div>
      </header>

      {profileQuery.isLoading ? (
        <ProfileSkeleton />
      ) : profileQuery.isError ? (
        <div className="mx-auto w-[min(100%,720px)] px-4 py-20 text-center">
          <p className="text-lg font-semibold text-[#121417]">User not found</p>
          <p className="mt-2 text-sm text-[#2C2F33]/60">This profile doesn't exist or is unavailable.</p>
          <Link
            to="/"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-6 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#121417]"
          >
            Go Home
          </Link>
        </div>
      ) : profile ? (
        <main className="mx-auto w-[min(100%,720px)] space-y-8 px-4 py-10">
          {/* Profile Header */}
          <div className="flex items-center gap-5">
            <div className="flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-[#D85C2F] to-[#D85C2F]/70 text-2xl font-bold text-white shadow-lg">
              {initials}
            </div>
            <div>
              <h2 className="text-2xl font-semibold text-[#121417]">{profile.name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-[#2C2F33]/68">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5 text-[#D85C2F]" />
                  {profile.location}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarRange className="size-3.5 text-[#D85C2F]" />
                  {formatMemberSince(profile.createdAt)}
                </span>
              </div>
              {profile.verification.idVerified && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="size-3.5" />
                  ID Verified
                </span>
              )}
            </div>
          </div>

          {/* Rating Summary */}
          <div className="rounded-2xl border border-[#2C2F33]/10 bg-white p-6 shadow-sm">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[#2C2F33]/50">Rating Overview</h3>
            {reviews && reviews.ratingCount > 0 ? (
              <div className="mt-4 flex items-center gap-4">
                <span className="text-4xl font-bold text-[#121417]">{reviews.ratingAvg.toFixed(1)}</span>
                <div>
                  <StarRating rating={Math.round(reviews.ratingAvg)} />
                  <p className="mt-1 text-sm text-[#2C2F33]/60">
                    {reviews.ratingCount} review{reviews.ratingCount !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#2C2F33]/50">No reviews yet.</p>
            )}
          </div>

          {/* Reviews List */}
          <div>
            <h3 className="text-lg font-semibold text-[#121417]">Reviews</h3>
            {reviewsQuery.isLoading ? (
              <div className="mt-4 space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="animate-pulse rounded-2xl border border-[#2C2F33]/8 bg-white p-5">
                    <div className="h-4 w-32 rounded bg-[#2C2F33]/10" />
                    <div className="mt-2 h-4 w-full rounded bg-[#2C2F33]/8" />
                  </div>
                ))}
              </div>
            ) : reviews && reviews.reviews.length > 0 ? (
              <div className="mt-4 space-y-4">
                {reviews.reviews.map((review) => (
                  <article
                    key={review.id}
                    className="rounded-2xl border border-[#2C2F33]/10 bg-white p-5 shadow-sm transition hover:shadow-md"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-full bg-[#D85C2F]/10 text-xs font-semibold text-[#D85C2F]">
                          {review.reviewerName.split(' ').map((w) => w[0]?.toUpperCase()).join('').slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#121417]">{review.reviewerName}</p>
                          {review.carTitle && (
                            <p className="text-xs text-[#2C2F33]/50">{review.carTitle}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <StarRating rating={review.rating} />
                        <p className="mt-0.5 text-xs text-[#2C2F33]/40">{formatReviewDate(review.createdAt)}</p>
                      </div>
                    </div>
                    {review.comment && (
                      <p className="mt-3 text-sm leading-relaxed text-[#2C2F33]/80">{review.comment}</p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-[#2C2F33]/16 bg-white/60 px-6 py-10 text-center">
                <UserCircle2 className="mx-auto size-10 text-[#2C2F33]/20" />
                <p className="mt-3 text-sm font-medium text-[#2C2F33]/50">No reviews yet</p>
                <p className="mt-1 text-xs text-[#2C2F33]/40">Reviews will appear after completed trips.</p>
              </div>
            )}
          </div>
        </main>
      ) : null}
    </div>
  );
}

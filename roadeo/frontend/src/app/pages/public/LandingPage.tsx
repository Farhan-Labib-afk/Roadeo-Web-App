import { fetchCarInventory } from "../../services/carInventoryService";
import { Link } from "react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  CalendarDays,
  Car,
  CheckCircle2,
  Key,
  Map,
  MapPin,
  Menu,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  Star,
} from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Car as CarType } from "../../types";

gsap.registerPlugin(ScrollTrigger);

type FeaturedCardVM = {
  id: string;
  imageUrl: string;
  title: string;
  location: string;
  pricePerDay: number;
  rating: number;
  reviews: number;
};

type TrustItem = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

type JourneyStep = {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

type HowItWorksStep = {
  id: string;
  title: string;
  desc: string;
  bgClass: string;
  textClass: string;
};

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>",
)}")`;

const FALLBACK_FEATURED: FeaturedCardVM[] = [
  {
    id: "fallback_1",
    imageUrl:
      "https://images.unsplash.com/photo-1616455263449-0bd3aac04029?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",
    title: "BMW M3",
    location: "Financial District",
    pricePerDay: 120,
    rating: 4.9,
    reviews: 144,
  },
  {
    id: "fallback_2",
    imageUrl:
      "https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",
    title: "Tesla Model 3",
    location: "SoMa",
    pricePerDay: 85,
    rating: 4.8,
    reviews: 98,
  },
  {
    id: "fallback_3",
    imageUrl:
      "https://images.unsplash.com/photo-1645099383164-319a0925f8bc?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",
    title: "Honda CR-V",
    location: "Marina District",
    pricePerDay: 65,
    rating: 4.7,
    reviews: 72,
  },
];

const TRUST_ITEMS: TrustItem[] = [
  {
    id: "verified",
    title: "Verified owners",
    description: "Profiles and listings are reviewed before vehicles go live.",
    icon: ShieldCheck,
  },
  {
    id: "booking",
    title: "Secure booking requests",
    description: "Every trip starts with request and owner approval.",
    icon: CheckCircle2,
  },
  {
    id: "rules",
    title: "Dimension-based cargo fit",
    description:
      "Find cars that fit your luggage, stroller, and travel gear before you request.",
    icon: MapPin,
  },
  {
    id: "support",
    title: "Support when plans change",
    description: "Get help from the Roadeo team throughout your trip.",
    icon: MessageCircle,
  },
];

const BOOKING_JOURNEY: JourneyStep[] = [
  {
    id: "select",
    label: "Select dates",
    description: "Pick your trip window and compare nearby options.",
    icon: CalendarDays,
  },
  {
    id: "request",
    label: "Send request",
    description: "Share your trip details with the owner in one tap.",
    icon: Send,
  },
  {
    id: "approve",
    label: "Owner approves",
    description: "Get confirmation and prepare for pickup.",
    icon: CheckCircle2,
  },
];

const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    id: "step1",
    title: "Search & Discover",
    desc: "Filter by location, price, and vehicle type. Find exactly what you need for your weekend getaway or city commute from local hosts.",
    bgClass: "bg-[#121417]",
    textClass: "text-[#F4EFE8]",
  },
  {
    id: "step2",
    title: "Request & Approval",
    desc: "Send a quick booking request. Introduce yourself to the owner. Most hosts reply and approve trips within minutes.",
    bgClass: "bg-[#F4EFE8]",
    textClass: "text-[#121417]",
  },
  {
    id: "step3",
    title: "Pick up & Drive",
    desc: "Meet the owner, do a quick walkaround, grab the keys, and hit the road. It's that simple.",
    bgClass: "bg-[#D85C2F]",
    textClass: "text-[#F4EFE8]",
  },
];

function hashFromId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(hash);
}

function ratingFromId(value: string): { rating: number; reviews: number } {
  const hash = hashFromId(value);
  const ratingStep = hash % 4;
  const rating = Number((4.6 + ratingStep * 0.1).toFixed(1));
  const reviews = 24 + (hash % 157);
  return { rating, reviews };
}

function toFeaturedCard(car: CarType): FeaturedCardVM {
  const { rating, reviews } = ratingFromId(car.id);
  return {
    id: car.id,
    imageUrl: car.imageUrl,
    title: `${car.make} ${car.model}`,
    location: car.location || car.city,
    pricePerDay: car.pricePerDay,
    rating,
    reviews,
  };
}

export function LandingPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const storyTextureRef = useRef<HTMLDivElement | null>(null);

  const [isNavSolid, setIsNavSolid] = useState(false);
  const [availableCount, setAvailableCount] = useState(0);
  const [featuredStack, setFeaturedStack] =
    useState<FeaturedCardVM[]>(FALLBACK_FEATURED);

  useEffect(() => {
    const onScroll = () => {
      setIsNavSolid(window.scrollY > 50);
    };
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setFeaturedStack((previous) => {
        if (previous.length < 2) return previous;
        const next = [...previous];
        const last = next.pop();
        if (last) next.unshift(last);
        return next;
      });
    }, 3000);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const ctx = gsap.context(() => {
      if (!reduceMotion) {
        gsap.from(".hero-text", {
          y: 36,
          opacity: 0,
          duration: 0.95,
          stagger: 0.12,
          ease: "power3.out",
        });
      }

      gsap.from(".story-reveal", {
        yPercent: 22,
        opacity: 0,
        duration: 0.9,
        stagger: 0.14,
        ease: "power3.out",
        scrollTrigger: {
          trigger: "#story",
          start: "top 72%",
        },
      });

      gsap.from(".trust-item", {
        y: 12,
        opacity: 0,
        duration: 0.7,
        stagger: 0.1,
        ease: "power2.out",
        scrollTrigger: {
          trigger: "#safety",
          start: "top 76%",
        },
      });

      if (storyTextureRef.current) {
        gsap.to(storyTextureRef.current, {
          backgroundPosition: "50% 64%",
          ease: "none",
          scrollTrigger: {
            trigger: "#story",
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        });
      }

      if (!reduceMotion) {
        const cards = gsap.utils.toArray<HTMLElement>(".protocol-card");
        cards.forEach((card, index) => {
          if (index === 0) return;
          const previousCard = cards[index - 1];

          ScrollTrigger.create({
            trigger: card,
            start: "top top+=40",
            end: "top top",
            scrub: true,
            animation: gsap.to(previousCard, {
              scale: 0.92,
              opacity: 0.4,
              filter: "blur(10px)",
              ease: "none",
            }),
          });
        });
      }
    }, pageRef);

    const refreshId = window.setTimeout(() => ScrollTrigger.refresh(), 220);
    return () => {
      window.clearTimeout(refreshId);
      ctx.revert();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    fetchCarInventory({ driverMode: "without", sort: "recommended" })
      .then((result) => {
        if (!isMounted) return;

        setAvailableCount(result.totalAvailable);

        if (result.compatible.length > 0) {
          setFeaturedStack(
            result.compatible
              .slice(0, 3)
              .map((item) => toFeaturedCard(item.car)),
          );
        } else {
          setFeaturedStack(FALLBACK_FEATURED);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setAvailableCount(0);
        setFeaturedStack(FALLBACK_FEATURED);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const stats = useMemo(() => {
    const available = availableCount || 247;
    return { available };
  }, [availableCount]);

  return (
    <div
      ref={pageRef}
      className="relative overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]"
    >
      <div
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply"
        style={{ backgroundImage: NOISE_TEXTURE }}
      />

      <div className="relative z-20">
        <nav
          className="pointer-events-none fixed left-1/2 top-6 z-50 w-[90%] max-w-6xl -translate-x-1/2 transition-all duration-700"
          style={{ transitionTimingFunction: "cubic-bezier(0.87, 0, 0.13, 1)" }}
        >
          <div
            className={`pointer-events-auto flex items-center justify-between rounded-full px-8 py-4 transition-all duration-700 ${
              isNavSolid
                ? "border border-[#2C2F33]/10 bg-[#F4EFE8]/90 text-[#121417] shadow-xl backdrop-blur-xl"
                : "border border-transparent bg-transparent text-[#F4EFE8]"
            }`}
            style={{
              transitionTimingFunction: "cubic-bezier(0.87, 0, 0.13, 1)",
            }}
          >
            <Link
              to="/"
              className="flex items-center gap-2 text-sm font-semibold tracking-[0.14em]"
            >
              <Car className="size-5" />
              ROADEO
            </Link>

            <div className="[font-family:'Plus_Jakarta_Sans',sans-serif] hidden items-center gap-8 text-sm font-medium tracking-wide md:flex">
              <Link
                to="/rentee/search"
                className="transition-colors hover:text-[#D85C2F]"
              >
                Browse Cars
              </Link>
              <a
                href="#how-it-works"
                className="transition-colors hover:text-[#D85C2F]"
              >
                How it Works
              </a>
              <a
                href="#why-renters"
                className="transition-colors hover:text-[#D85C2F]"
              >
                Why Roadeo
              </a>
              <Link
                to="/about"
                className="transition-colors hover:text-[#D85C2F]"
              >
                About
              </Link>
            </div>

            <div className="flex items-center gap-4">
              <Link
                to="/owner"
                className={`hidden text-sm font-medium transition-colors md:block ${
                  isNavSolid
                    ? "text-[#121417] hover:text-[#D85C2F]"
                    : "text-[#F4EFE8] hover:text-[#D85C2F]"
                }`}
              >
                List Your Car
              </Link>

              <Link
                to="/login?mode=rent"
                className={`group relative hidden overflow-hidden rounded-full px-6 py-2.5 text-sm font-bold tracking-wide transition-all duration-500 md:block ${
                  isNavSolid
                    ? "bg-[#121417] text-[#F4EFE8] hover:bg-[#2C2F33]"
                    : "bg-[#F4EFE8] text-[#121417] hover:bg-white"
                }`}
              >
                <span className="relative z-10">Login</span>
              </Link>

              <button
                type="button"
                className="md:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-6 w-6" />
              </button>
            </div>
          </div>
        </nav>

        <section
          id="top"
          className="relative flex h-[100dvh] w-full items-end overflow-hidden"
        >
          <div
            className="absolute inset-0 h-full w-full bg-cover bg-center"
            style={{
              backgroundImage:
                'url("https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?q=80&w=1283&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D")',
            }}
          />

          <div className="absolute inset-0 bg-[#121417]/60 mix-blend-multiply" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121417] via-[#121417]/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#121417]/80 via-[#121417]/20 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-tr from-[#D85C2F]/10 via-transparent to-transparent mix-blend-overlay" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-8 pb-32">
            <div className="max-w-3xl">
              <div className="overflow-hidden">
                <h1 className="hero-text mb-2 text-4xl font-medium tracking-tight text-[#F4EFE8] md:text-5xl">
                  Find the perfect car,
                </h1>
              </div>
              <div className="overflow-hidden">
                <h2 className="hero-text mb-6 pr-4 text-6xl font-light italic leading-[0.9] text-[#F4EFE8] md:text-8xl [font-family:'Cormorant_Garamond',serif]">
                  from people nearby.
                </h2>
              </div>
              <div className="overflow-hidden">
                <p className="hero-text mb-12 max-w-xl text-lg font-light text-[#F4EFE8]/80 md:text-xl">
                  Local availability, verified owner approval, and transparent
                  rules. The premium peer-to-peer car rental experience.
                </p>
              </div>

              <div className="hero-text flex flex-col items-start gap-8 md:flex-row md:items-center">
                <div className="flex items-center gap-4 rounded-full border border-white/20 bg-white/10 p-2 backdrop-blur-md">
                  <div className="flex items-center gap-2 pl-4 pr-2">
                    <MapPin className="h-5 w-5 text-[#D85C2F]" />
                    <input
                      type="text"
                      placeholder="Where to?"
                      className="w-32 border-none bg-transparent font-sans text-[#F4EFE8] placeholder:text-[#F4EFE8]/50 focus:outline-none md:w-48"
                    />
                  </div>
                  <Link
                    to="/rentee/search"
                    className="flex items-center gap-2 rounded-full bg-[#D85C2F] px-6 py-3 text-sm font-bold tracking-wide text-[#F4EFE8] transition-colors duration-500 hover:bg-white hover:text-[#121417]"
                  >
                    <Search className="h-4 w-4" />
                    Search Cars
                  </Link>
                </div>

                <div className="flex gap-8">
                  <div className="flex flex-col">
                    <span className="mb-1 text-xs uppercase tracking-widest text-[#F4EFE8]/60">
                      Available Nearby
                    </span>
                    <span className="text-lg font-bold text-[#F4EFE8]">
                      {stats.available}+
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="mb-1 text-xs uppercase tracking-widest text-[#F4EFE8]/60">
                      Owner Response
                    </span>
                    <span className="text-lg font-bold text-[#F4EFE8]">
                      &lt; 15 min
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="px-4 py-24 sm:px-6">
          <div className="mx-auto w-[min(100%,1160px)]">
            <p className="mb-4 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">
              Browse with confidence
            </p>
            <h2 className="mb-10 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">
              Discover nearby cars, trust owners quickly, and start your trip in
              minutes.
            </h2>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_20px_58px_rgba(18,20,23,0.08)]">
                <p className="mb-1 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">
                  Featured cars near you
                </p>
                <h3 className="mb-5 text-xl font-semibold">
                  Live browse preview
                </h3>
                <FeaturedCarsStack cards={featuredStack} />
              </div>

              <div
                id="safety"
                className="rounded-[2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_20px_58px_rgba(18,20,23,0.08)]"
              >
                <p className="mb-1 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">
                  Trust and safety
                </p>
                <h3 className="mb-5 text-xl font-semibold">
                  Built for confident renting
                </h3>
                <TrustWidget />
              </div>

              <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-[#FFF7EF] p-6 shadow-[0_20px_58px_rgba(18,20,23,0.08)]">
                <p className="mb-1 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">
                  Booking journey
                </p>
                <h3 className="mb-5 text-xl font-semibold">
                  Fast request to approval
                </h3>
                <BookingStepsWidget />
              </div>
            </div>
          </div>
        </section>

        <section
          id="story"
          className="relative mt-6 overflow-hidden bg-[#121417] px-4 py-28 text-[#FFF7EF] sm:px-6"
        >
          <div
            ref={storyTextureRef}
            className="absolute inset-0 opacity-[0.34]"
            style={{
              backgroundImage:
                "url('https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1800&q=80')",
              backgroundPosition: "50% 35%",
              backgroundSize: "cover",
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#121417]/95 via-[#121417]/84 to-[#121417]/95" />

          <div className="relative mx-auto w-[min(100%,1160px)]">
            <p className="mb-5 text-xs uppercase tracking-[0.14em] text-[#FFF7EF]/72">
              A better way to rent
            </p>
            <div className="grid gap-8 md:grid-cols-2">
              <p className="story-reveal text-4xl leading-[1.03] sm:text-5xl">
                Big rental desks feel rigid.
              </p>
              <p className="story-reveal text-4xl leading-[1.03] sm:text-5xl">
                Roadeo is flexible
                <br />
                <span className="[font-family:'Cormorant_Garamond',serif] text-[#D85C2F] italic">
                  and local.
                </span>
              </p>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="relative w-full bg-[#F4EFE8] pb-32"
        >
          <div className="mx-auto max-w-7xl px-8 py-32 text-center md:text-left">
            <h2 className="mb-4 text-4xl font-bold tracking-tight text-[#121417] md:text-6xl">
              Your Trip, Simplified.
            </h2>
            <p className="max-w-2xl text-xl text-[#2C2F33]/70">
              From searching to hitting the road, we make peer-to-peer rentals
              effortless.
            </p>
          </div>

          <style>{`
            @keyframes fade-in {
              from { opacity: 0; transform: translateY(10px); }
              to { opacity: 1; transform: translateY(0); }
            }
          `}</style>

          <div className="relative mx-auto max-w-6xl px-4 md:px-8">
            {HOW_IT_WORKS_STEPS.map((step, index) => (
              <div
                key={step.id}
                className={`origin-top protocol-card sticky top-10 flex min-h-[70vh] w-full flex-col items-center justify-between gap-16 rounded-t-[3rem] border border-black/5 p-8 shadow-2xl md:flex-row md:p-20 ${step.bgClass} ${step.textClass}`}
                style={{
                  zIndex: index * 10,
                  marginTop: index === 0 ? "0" : "-2rem",
                }}
              >
                <div className="max-w-xl flex-1 text-center md:text-left">
                  <span className="mb-6 block text-sm font-bold uppercase tracking-widest opacity-60">
                    Step 0{index + 1}
                  </span>
                  <h3 className="mb-6 text-4xl italic md:text-6xl [font-family:'Cormorant_Garamond',serif]">
                    {step.title}
                  </h3>
                  <p className="text-lg font-light leading-relaxed opacity-90 md:text-xl">
                    {step.desc}
                  </p>
                </div>

                <div className="flex w-full flex-1 items-center justify-center">
                  <HowItWorksArtifact stepId={step.id} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="why-renters" className="px-4 py-24 sm:px-6">
          <div className="mx-auto w-[min(100%,1160px)]">
            <p className="mb-4 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">
              Why renters love Roadeo
            </p>
            <h2 className="mb-10 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">
              Built around real trips, real owners, and clear expectations.
            </h2>

            <div className="grid gap-6 lg:grid-cols-3">
              <BenefitCard
                title="Local choices, real owners"
                copy="Find cars nearby with personality and practical options for daily drives or weekend plans."
                quote="I found a clean SUV two blocks away and got approved in under an hour."
                person="Ava, San Francisco"
              />
              <BenefitCard
                title="Transparent rules before you request"
                copy="Mileage limits, zones, and trip details are visible early, so there are no surprises."
                quote="The listing made pickup rules super clear before I sent my request."
                person="Marcus, Oakland"
              />
              <BenefitCard
                title="Support when plans change"
                copy="If your timing shifts, Roadeo support and messaging keep everyone aligned."
                quote="My pickup time changed and support helped us adjust without stress."
                person="Rina, San Jose"
              />
            </div>

            <div className="mt-16 text-center">
              <Link
                to="/rentee/search"
                className="inline-flex rounded-full bg-[#121417] px-10 py-4 text-sm font-bold tracking-wide text-[#F4EFE8] shadow-xl shadow-[#121417]/20 transition-colors duration-300 hover:bg-[#D85C2F]"
              >
                Browse All Vehicles
              </Link>
            </div>
          </div>
        </section>

        <footer className="mt-16 rounded-t-[4rem] bg-[#121417] px-4 py-16 text-[#FFF7EF] sm:px-6">
          <div className="mx-auto grid w-[min(100%,1160px)] gap-10 md:grid-cols-4">
            <div>
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-[0.14em]">
                <Car className="size-5" />
                ROADEO
              </div>
              <p className="text-sm text-[#FFF7EF]/72">
                A premium peer-to-peer marketplace for local car rentals.
              </p>
            </div>

            <FooterColumn
              title="Renters"
              links={[
                {
                  label: "Browse Cars",
                  href: "/rentee/search",
                  external: false,
                },
                {
                  label: "How It Works",
                  href: "#how-it-works",
                  external: true,
                },
                { label: "Safety", href: "#safety", external: true },
                { label: "Support", href: "#top", external: true },
              ]}
            />

            <FooterColumn
              title="Coverage"
              links={[
                { label: "Insurance & Coverage", href: "#top", external: true },
                { label: "Terms", href: "#top", external: true },
                { label: "Privacy", href: "#top", external: true },
                { label: "Contact", href: "#top", external: true },
              ]}
            />

            <div>
              <p className="mb-4 text-xs uppercase tracking-[0.14em] text-[#FFF7EF]/72">
                Owners & status
              </p>
              <Link
                to="/owner"
                className="mb-6 inline-flex rounded-full border border-[#FFF7EF]/30 px-4 py-2 text-sm transition hover:border-[#D85C2F] hover:text-[#D85C2F]"
              >
                List your car
              </Link>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#2C2F33] bg-[#2C2F33]/45 px-4 py-2 text-sm">
                <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
                Support online
              </div>
              <p className="text-xs text-[#FFF7EF]/62">Bookings live now</p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

function HowItWorksArtifact({ stepId }: { stepId: string }) {
  if (stepId === "step1") {
    return (
      <div className="relative flex h-64 w-64 items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-white/5">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/20" />
        <div className="absolute right-5 top-5 rounded-full bg-white/15 p-2">
          <Map className="size-5 text-white/90" />
        </div>
        <div className="relative z-10 rounded-full bg-white p-4 shadow-2xl animate-[bounce_3s_infinite]">
          <Search className="size-8 text-[#D85C2F]" />
        </div>
        <div
          className="absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 opacity-20 animate-ping"
          style={{ animationDuration: "3s" }}
        />
      </div>
    );
  }

  if (stepId === "step2") {
    return (
      <div className="relative flex h-48 w-64 flex-col justify-center rounded-2xl border border-[#2C2F33]/10 bg-white p-6 shadow-xl">
        <div className="mb-6 flex gap-4 opacity-0 animate-[fade-in_2s_forwards]">
          <div className="h-8 w-8 shrink-0 rounded-full bg-[#D85C2F]" />
          <div className="flex-1 rounded-2xl rounded-tl-sm bg-[#F4EFE8] p-3 text-xs text-[#121417]">
            &quot;Hi, I&apos;d love to rent your SUV for a trip to the mountains
            this weekend!&quot;
          </div>
        </div>
        <div
          className="flex justify-end gap-4 opacity-0 animate-[fade-in_2s_forwards]"
          style={{ animationDelay: "700ms" }}
        >
          <div className="rounded-2xl rounded-tr-sm border border-emerald-200 bg-emerald-100 p-3 text-xs font-medium text-emerald-900">
            Trip Approved! See you Friday.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-64 w-64 items-center justify-center">
      <div className="relative flex h-32 w-32 items-center justify-center rounded-full border-4 border-[#F4EFE8]/30">
        <div className="absolute inset-0 rounded-full border-4 border-white border-t-transparent animate-spin [animation-duration:4s]" />
        <Key className="size-12 text-white" />
      </div>
    </div>
  );
}

function FeaturedCarsStack({ cards }: { cards: FeaturedCardVM[] }) {
  return (
    <div className="relative h-72">
      {cards.map((card, index) => (
        <article
          key={card.id}
          className="absolute inset-x-0 overflow-hidden rounded-[1.3rem] border border-[#2C2F33]/12 bg-white shadow-[0_12px_28px_rgba(18,20,23,0.12)] transition-[transform,opacity] duration-700 [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)]"
          style={{
            zIndex: 20 - index,
            transform: `translateY(${index * 18}px) scale(${1 - index * 0.06})`,
            opacity: 1 - index * 0.16,
          }}
        >
          <img
            src={card.imageUrl}
            alt={card.title}
            className="h-28 w-full object-cover"
          />
          <div className="space-y-1 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">{card.title}</h4>
              <span className="text-sm font-semibold text-[#D85C2F]">
                ${card.pricePerDay}/day
              </span>
            </div>
            <p className="text-xs text-[#2C2F33]/72">{card.location}</p>
            <div className="flex items-center gap-1 text-xs text-[#2C2F33]/76">
              <Star className="size-3 fill-[#D85C2F] text-[#D85C2F]" />
              <span>{card.rating.toFixed(1)}</span>
              <span>({card.reviews})</span>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function TrustWidget() {
  return (
    <div className="space-y-3">
      {TRUST_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.id}
            className="trust-item rounded-xl border border-[#2C2F33]/10 bg-[#FFF7EF] px-3 py-3"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-full bg-[#D85C2F]/12 p-2 text-[#D85C2F]">
                <Icon className="size-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="text-xs text-[#2C2F33]/72">{item.description}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BookingStepsWidget() {
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setActiveStep((current) => (current + 1) % BOOKING_JOURNEY.length);
    }, 1900);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <div className="rounded-[1.4rem] border border-[#2C2F33]/12 bg-white p-4">
      <div className="mb-3 h-2 rounded-full bg-[#2C2F33]/10">
        <div
          className="h-2 rounded-full bg-[#D85C2F] transition-all duration-500"
          style={{
            width: `${((activeStep + 1) / BOOKING_JOURNEY.length) * 100}%`,
          }}
        />
      </div>

      <div className="space-y-2">
        {BOOKING_JOURNEY.map((step, index) => {
          const Icon = step.icon;
          const active = index === activeStep;
          return (
            <div
              key={step.id}
              className={`rounded-xl border px-3 py-3 transition ${
                active
                  ? "border-[#D85C2F]/40 bg-[#D85C2F]/8"
                  : "border-[#2C2F33]/10 bg-[#FFF7EF]"
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 rounded-full p-2 ${
                    active
                      ? "bg-[#D85C2F] text-white"
                      : "bg-[#121417]/10 text-[#121417]"
                  }`}
                >
                  <Icon className="size-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{step.label}</p>
                  <p className="text-xs text-[#2C2F33]/72">
                    {step.description}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BenefitCard({
  title,
  copy,
  quote,
  person,
}: {
  title: string;
  copy: string;
  quote: string;
  person: string;
}) {
  return (
    <article className="rounded-[2rem] border border-[#2C2F33]/12 bg-white p-6 shadow-[0_18px_48px_rgba(18,20,23,0.08)]">
      <h3 className="text-xl font-semibold">{title}</h3>
      <p className="mt-3 text-sm text-[#2C2F33]/76">{copy}</p>
      <p className="mt-5 [font-family:'Cormorant_Garamond',serif] text-lg italic text-[#121417]/86">
        &quot;{quote}&quot;
      </p>
      <p className="mt-2 text-xs text-[#2C2F33]/68">{person}</p>
    </article>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: Array<{ label: string; href: string; external: boolean }>;
}) {
  return (
    <div>
      <p className="mb-4 text-xs uppercase tracking-[0.14em] text-[#FFF7EF]/72">
        {title}
      </p>
      <ul className="space-y-2 text-sm text-[#FFF7EF]/78">
        {links.map((link) => (
          <li key={link.label}>
            {link.external ? (
              <a href={link.href} className="transition hover:text-[#D85C2F]">
                {link.label}
              </a>
            ) : (
              <Link to={link.href} className="transition hover:text-[#D85C2F]">
                {link.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

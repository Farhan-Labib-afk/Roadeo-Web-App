import { fetchCarInventory } from "../services/carInventoryService";
import { Link } from "react-router";
import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  Camera,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  UserCircle,
  Wallet,
} from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Car as CarType } from "../types";

gsap.registerPlugin(ScrollTrigger);

type OwnerListingCard = {
  id: string;
  imageUrl: string;
  title: string;
  pricePerDay: number;
  kmPerDay: number;
  zone: string;
  tag: string;
};

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>",
)}")`;

const FALLBACK_LISTINGS: OwnerListingCard[] = [
  {
    id: "owner_fallback_1",
    imageUrl:
      "https://images.unsplash.com/photo-1616455263449-0bd3aac04029?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",
    title: "BMW 3 Series",
    pricePerDay: 95,
    kmPerDay: 180,
    zone: "City",
    tag: "City-Friendly",
  },
  {
    id: "owner_fallback_2",
    imageUrl:
      "https://images.unsplash.com/photo-1605494540548-deb0474f970a?q=80&w=733&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",
    title: "Audi Q5",
    pricePerDay: 128,
    kmPerDay: 240,
    zone: "Province",
    tag: "Weekend Escape",
  },
  {
    id: "owner_fallback_3",
    imageUrl:
      "https://images.unsplash.com/photo-1551830820-330a71b99659?auto=format&fit=crop&w=900&q=80",
    title: "Mercedes C-Class",
    pricePerDay: 112,
    kmPerDay: 160,
    zone: "City",
    tag: "With Driver Option",
  },
];

const OWNER_PROCESS_STEPS: Array<{
  icon: LucideIcon;
  title: string;
  desc: string;
}> = [
  {
    icon: Camera,
    title: "1. Create Listing",
    desc: "Upload quality photos and describe your car's best features.",
  },
  {
    icon: SlidersHorizontal,
    title: "2. Set Rules",
    desc: "Define daily km limits, travel zones, and your preferred pricing.",
  },
  {
    icon: CheckCircle2,
    title: "3. Review & Approve",
    desc: "Get notified of trip requests. Check renter profiles and approve.",
  },
  {
    icon: Wallet,
    title: "4. Hand Off & Earn",
    desc: "Meet the renter, hand over the keys, and receive your payout.",
  },
];

const OWNER_JOURNEY_STEPS: Array<{
  id: string;
  title: string;
  desc: string;
  colorClass: string;
  textClass: string;
}> = [
  {
    id: "j1",
    title: "List & Price",
    desc: "Create your listing in minutes. Use our dynamic pricing tool to maximize earnings on weekends and holidays, or set a flat daily rate.",
    colorClass: "bg-[#121417]",
    textClass: "text-[#F4EFE8]",
  },
  {
    id: "j2",
    title: "Approve Requests",
    desc: "When a verified renter wants your car, you get an alert. Review their profile, destination, and trip length. Approve if it fits your schedule.",
    colorClass: "bg-[#F4EFE8]",
    textClass: "text-[#121417]",
  },
  {
    id: "j3",
    title: "Trip Complete & Earn",
    desc: "The renter returns your car. We process the payment instantly, and your earnings are deposited directly to your bank account.",
    colorClass: "bg-[#D85C2F]",
    textClass: "text-[#F4EFE8]",
  },
];

const FAQS = [
  {
    q: "Can I pause my listing anytime?",
    a: "Yes. You can pause availability from your owner controls whenever you need.",
  },
  {
    q: "Do I approve every trip request?",
    a: "Yes. Every booking request is reviewed by you before a trip is confirmed.",
  },
  {
    q: "Can I set mileage limits and travel zones?",
    a: "Yes. Configure km/day caps and allowed travel zones before requests arrive.",
  },
  {
    q: "What if plans change before pickup?",
    a: "Roadeo support helps coordinate changes with clear communication.",
  },
];

const OWNER_ASSURANCES = [
  {
    title: "Identity Verification",
    desc: "Every renter goes through a rigorous multi-point ID and license check before they can request a trip.",
  },
  {
    title: "Damage Handling",
    desc: "Our $2M premium host guarantee and dedicated support team are here if incidents occur.",
  },
  {
    title: "Cancellation Safeguard",
    desc: "If a renter cancels last minute, you are compensated according to clear, fair policy tiers.",
  },
  {
    title: "Overage Fees Covered",
    desc: "Set your km limit. If they go over, automatic billing ensures you are paid exactly what you are owed.",
  },
];

function splitText(text: string, className: string) {
  return text.split(" ").map((word, i) => (
    <span
      key={`${word}_${i}`}
      className="relative inline-block overflow-hidden"
    >
      <span className={`inline-block ${className}`}>{word}&nbsp;</span>
    </span>
  ));
}

function hashFromId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 100000;
  }
  return Math.abs(hash);
}

function toOwnerListing(car: CarType, index: number): OwnerListingCard {
  const hash = hashFromId(car.id);
  const zones: Array<"City" | "Province" | "Canada"> = [
    "City",
    "Province",
    "Canada",
  ];
  const tags = ["City-Friendly", "Weekend Escape", "With Driver Option"];
  return {
    id: car.id,
    imageUrl: car.imageUrl,
    title: `${car.make} ${car.model}`,
    pricePerDay: car.pricePerDay,
    kmPerDay: 150 + (hash % 170),
    zone: zones[hash % zones.length],
    tag: tags[index % tags.length],
  };
}

export function OwnerLanding() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const faqSectionRef = useRef<HTMLElement | null>(null);

  const [isNavSolid, setIsNavSolid] = useState(false);
  const [listingStack, setListingStack] =
    useState<OwnerListingCard[]>(FALLBACK_LISTINGS);
  const [showFaqs, setShowFaqs] = useState(false);

  // Fetch real cars from the public inventory API
  useEffect(() => {
    let cancelled = false;
    const apiBase = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:4000';

    fetch(`${apiBase}/api/inventory?limit=6&sort=newest`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('fetch failed'))))
      .then((data: { cars?: CarType[] }) => {
        if (cancelled) return;
        const cars = data.cars ?? [];
        if (cars.length > 0) {
          setListingStack(cars.slice(0, 3).map(toOwnerListing));
        }
      })
      .catch(() => { /* keep fallback listings */ });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const onScroll = () => setIsNavSolid(window.scrollY > 50);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setListingStack((prev) => {
        if (prev.length < 2) return prev;
        const next = [...prev];
        const last = next.pop();
        if (last) next.unshift(last);
        return next;
      });
    }, 3000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    let isMounted = true;

    fetchCarInventory({ driverMode: "without", sort: "recommended" })
      .then((result) => {
        if (!isMounted) return;

        if (result.compatible.length > 0) {
          setListingStack(
            result.compatible
              .slice(0, 3)
              .map((item, index) => toOwnerListing(item.car, index)),
          );
        } else {
          setListingStack(FALLBACK_LISTINGS);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setListingStack(FALLBACK_LISTINGS);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const ctx = gsap.context(() => {
      if (!reduceMotion) {
        gsap.from(".hero-text", {
          y: 60,
          opacity: 0,
          duration: 1.4,
          stagger: 0.2,
          ease: "power4.out",
          delay: 0.2,
        });

        gsap.from(".section-header", {
          scrollTrigger: {
            trigger: "#browse",
            start: "top 80%",
          },
          y: 20,
          opacity: 0,
          duration: 0.8,
          ease: "power2.out",
        });

        gsap.from(".feature-card", {
          scrollTrigger: {
            trigger: "#browse",
            start: "top 70%",
          },
          y: 40,
          opacity: 0,
          duration: 1,
          stagger: 0.2,
          ease: "power3.out",
        });
      }

      gsap.from(".step-card", {
        y: 40,
        opacity: 0,
        duration: 0.8,
        stagger: 0.2,
        ease: "power2.out",
        scrollTrigger: { trigger: "#how-it-works", start: "top 70%" },
      });

      gsap.to(".texture-bg", {
        yPercent: 20,
        ease: "none",
        scrollTrigger: {
          trigger: "#protection",
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      });

      const protectionTl = gsap.timeline({
        scrollTrigger: {
          trigger: "#protection",
          start: "top 60%",
        },
      });

      protectionTl
        .from(".valuable-word", {
          y: "110%",
          opacity: 0,
          rotation: 3,
          duration: 1.2,
          stagger: 0.05,
          ease: "power3.out",
        })
        .from(
          ".rules-word",
          {
            y: "110%",
            opacity: 0,
            scale: 0.95,
            duration: 1.2,
            stagger: 0.08,
            ease: "power3.out",
          },
          "-=0.8",
        );

      gsap.from(".assurance-card", {
        y: 30,
        opacity: 0,
        duration: 1,
        stagger: 0.2,
        ease: "power2.out",
        scrollTrigger: {
          trigger: ".assurance-grid",
          start: "top 80%",
        },
      });

      gsap.from(".faq-item", {
        y: 12,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: "power2.out",
        scrollTrigger: { trigger: "#faqs", start: "top 80%" },
      });

      if (!reduceMotion) {
        const cards = gsap.utils.toArray<HTMLElement>(".owner-card");
        cards.forEach((card, index) => {
          if (index === 0) return;
          const previous = cards[index - 1];
          if (!previous) return;

          ScrollTrigger.create({
            trigger: card,
            start: "top top+=40",
            end: "top top",
            scrub: true,
            animation: gsap.to(previous, {
              scale: 0.92,
              opacity: 0.4,
              filter: "blur(12px)",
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
    if (!showFaqs || !faqSectionRef.current) return;

    gsap.fromTo(
      faqSectionRef.current,
      { y: 26, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.7, ease: "power2.out" },
    );
  }, [showFaqs]);

  const revealFaqs = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const scrollDelay = showFaqs ? 0 : 230;

    if (!showFaqs) {
      setShowFaqs(true);
    }

    window.setTimeout(() => {
      faqSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, scrollDelay);
  };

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
            className={`pointer-events-auto flex items-center justify-between rounded-full px-5 py-3 transition-all duration-700 md:px-8 md:py-4 ${
              isNavSolid
                ? "border border-[#2C2F33]/10 bg-[#F4EFE8]/90 text-[#121417] shadow-xl backdrop-blur-xl"
                : "border border-transparent bg-transparent text-[#FFF7EF]"
            }`}
            style={{
              transitionTimingFunction: "cubic-bezier(0.87, 0, 0.13, 1)",
            }}
          >
            <Link
              to="/owner"
              className="flex items-center gap-2 text-sm font-semibold tracking-[0.14em]"
            >
              <Car className="size-5" />
              ROADEO
              <span
                className={`font-sans px-2 py-0.5 text-xs font-medium tracking-widest rounded-full border transition-colors ${
                  isNavSolid
                    ? "border-[#121417]/20 text-[#121417]"
                    : "border-[#F4EFE8]/40 text-[#F4EFE8]"
                }`}
              >
                OWNER
              </span>
            </Link>

            <div className="hidden items-center gap-8 text-sm font-medium tracking-wide md:flex">
              <a
                href="#earnings"
                className="transition-colors hover:text-[#D85C2F]"
              >
                Earnings
              </a>
              <a
                href="#how-it-works"
                className="transition-colors hover:text-[#D85C2F]"
              >
                How it Works
              </a>
              <a
                href="#protection"
                className="transition-colors hover:text-[#D85C2F]"
              >
                Protection
              </a>
              <a
                href="#faqs"
                onClick={revealFaqs}
                className="transition-colors hover:text-[#D85C2F]"
              >
                FAQs
              </a>
            </div>

            <div className="flex items-center gap-3 md:gap-4">
              <Link
                to="/"
                className={`hidden text-sm font-medium transition-colors md:block ${
                  isNavSolid
                    ? "text-[#121417] hover:text-[#D85C2F]"
                    : "text-[#FFF7EF] hover:text-[#D85C2F]"
                }`}
              >
                Switch to Renting
              </Link>

              <Link
                to="/login?mode=list"
                className={`hidden rounded-full px-6 py-2.5 text-sm font-bold tracking-wide transition-colors md:block ${
                  isNavSolid
                    ? "bg-[#121417] text-[#F4EFE8] hover:bg-[#D85C2F]"
                    : "bg-[#F4EFE8] text-[#121417] hover:bg-white"
                }`}
              >
                Login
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
                'url("https://images.unsplash.com/photo-1549488344-c7ab2a25567a?q=80&w=2000&auto=format&fit=crop")',
            }}
          />
          <div className="absolute inset-0 bg-[#121417]/70 mix-blend-multiply" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121417] via-[#121417]/50 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#121417]/90 via-[#121417]/30 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-tr from-[#D85C2F]/15 via-transparent to-transparent mix-blend-overlay" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-8 pb-32">
            <div className="max-w-4xl">
              <div className="overflow-hidden">
                <h1 className="hero-text mb-2 text-4xl font-medium tracking-tight text-[#F4EFE8] md:text-5xl">
                  Turn your car into
                </h1>
              </div>
              <div className="overflow-hidden">
                <h2 className="hero-text mb-6 pr-4 text-7xl font-light italic leading-[0.9] text-[#D85C2F] md:text-9xl [font-family:'Cormorant_Garamond',serif]">
                  Earnings.
                </h2>
              </div>
              <div className="overflow-hidden">
                <p className="hero-text mb-12 max-w-2xl text-lg font-light leading-relaxed text-[#F4EFE8]/80 md:text-xl">
                  You approve every request. Set your rules. Choose with-driver
                  or without-driver. Earn on your schedule, protected by our
                  premium $2M host guarantee.
                </p>
              </div>
              <div className="hero-text flex flex-col items-start gap-6 md:flex-row md:items-center">
                <Link
                  to="/owner/listings/new"
                  className="inline-flex items-center gap-3 rounded-full bg-[#D85C2F] px-8 py-4 text-sm font-bold tracking-wide text-[#F4EFE8] transition-colors duration-500 hover:bg-white hover:text-[#121417]"
                >
                  Start Listing
                  <ArrowRight className="size-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="px-4 py-3 text-sm font-medium text-[#F4EFE8]/70 transition-colors hover:text-white"
                >
                  See how it works
                </a>
              </div>
            </div>
          </div>
        </section>

        <OwnerProofStrip />

        <section
          id="browse"
          className="relative z-20 mx-auto max-w-[85rem] px-8 py-32"
        >
          <div className="mx-auto w-full">
            <div className="section-header mx-auto mb-20 max-w-2xl text-center">
              <h3 className="mb-4 font-sans text-sm font-bold uppercase tracking-widest text-[#D85C2F]">
                The Creator Studio
              </h3>
              <h2 className="font-sans text-4xl font-bold tracking-tight text-[#121417] md:text-5xl">
                Complete{" "}
                <span className="[font-family:'Cormorant_Garamond',serif] font-light italic">
                  control
                </span>{" "}
                over your asset.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              <div className="feature-card flex flex-col gap-6">
                <OwnerListingStack cards={listingStack} />
                <div className="text-center md:text-left">
                  <h4 className="mb-2 font-sans text-lg font-bold text-[#121417]">
                    Premium Showcasing
                  </h4>
                  <p className="font-sans text-sm leading-relaxed text-[#2C2F33]/70">
                    Your vehicle deserves to look its best. Our listing
                    templates highlight your car to pre-screened, quality
                    renters.
                  </p>
                </div>
              </div>

              <div className="feature-card flex flex-col gap-6">
                <RulesControlPanel />
                <div className="text-center md:text-left">
                  <h4 className="mb-2 font-sans text-lg font-bold text-[#121417]">
                    Dynamic Rule Engine
                  </h4>
                  <p className="font-sans text-sm leading-relaxed text-[#2C2F33]/70">
                    Dial in your exact preferences. Cap daily kilometers,
                    restrict travel zones, and instantly adjust pricing for
                    weekends.
                  </p>
                </div>
              </div>

              <div className="feature-card flex flex-col gap-6">
                <RequestSnapshot />
                <div className="text-center md:text-left">
                  <h4 className="mb-2 font-sans text-lg font-bold text-[#121417]">
                    You Decide Who Drives
                  </h4>
                  <p className="font-sans text-sm leading-relaxed text-[#2C2F33]/70">
                    Review renter profiles, trip history, and intended
                    destinations before approving. It&apos;s your car, your
                    call.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="relative z-20 mx-auto max-w-[85rem] px-8 py-24"
        >
          <div className="mb-16 text-center">
            <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-[#D85C2F]">
              The Process
            </h3>
            <h2 className="text-4xl font-bold tracking-tight text-[#121417] md:text-5xl">
              Four steps to{" "}
              <span className="[font-family:'Cormorant_Garamond',serif] text-5xl font-light italic text-[#D85C2F] md:text-6xl">
                Earnings
              </span>
              .
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {OWNER_PROCESS_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.title}
                  className="step-card group rounded-3xl border border-[#2C2F33]/5 bg-white p-8 shadow-sm transition-shadow duration-300 hover:shadow-xl"
                >
                  <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4EFE8] text-[#D85C2F] transition-transform duration-300 group-hover:scale-110">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h4 className="mb-3 text-lg font-bold text-[#121417]">
                    {step.title}
                  </h4>
                  <p className="text-sm leading-relaxed text-[#2C2F33]/70">
                    {step.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
        <section
          id="protection"
          className="relative flex min-h-[90vh] w-full flex-col items-center justify-center overflow-hidden bg-[#121417] py-32"
        >
          <div
            className="texture-bg absolute inset-0 h-[150%] w-full bg-cover bg-center opacity-20 mix-blend-overlay"
            style={{
              backgroundImage:
                'url("https://images.unsplash.com/photo-1549488344-c7ab2a25567a?q=80&w=2670&auto=format&fit=crop")',
              filter: "grayscale(80%) sepia(20%)",
            }}
          />
          <div className="absolute inset-0 z-10 bg-gradient-to-b from-[#121417] via-[#121417]/90 to-[#121417]" />

          <div className="relative z-20 mx-auto flex w-full max-w-6xl flex-col items-center gap-20 px-8">
            <div className="text-center">
              <h2 className="mb-6 text-3xl font-light tracking-tight text-[#F4EFE8]/60 md:text-5xl">
                {splitText("Your car is", "valuable-word")}
                <span className="pl-2 [font-family:'Cormorant_Garamond',serif] italic opacity-80">
                  {splitText("valuable.", "valuable-word")}
                </span>
              </h2>

              <h3 className="text-4xl font-bold tracking-tight text-[#F4EFE8] md:text-7xl">
                {splitText("Your rules", "rules-word")}
                <br className="mb-2 md:mb-4" />
                <span className="[font-family:'Cormorant_Garamond',serif] font-light italic text-[#D85C2F] drop-shadow-lg">
                  {splitText("protect it.", "rules-word")}
                </span>
              </h3>
            </div>

            <div className="assurance-grid grid w-full grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              {OWNER_ASSURANCES.map((item) => (
                <article
                  key={item.title}
                  className="assurance-card rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm transition-colors hover:bg-white/10"
                >
                  <h4 className="mb-3 text-[15px] font-bold text-[#F4EFE8]">
                    {item.title}
                  </h4>
                  <p className="text-xs font-light leading-relaxed text-[#F4EFE8]/60">
                    {item.desc}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="journey" className="relative w-full bg-[#121417] pb-32">
          <div className="mx-auto max-w-7xl px-8 py-32 text-center md:text-left">
            <h2 className="mb-4 text-4xl font-bold tracking-tight text-[#F4EFE8] md:text-6xl">
              Listing to Payout.
            </h2>
            <p className="max-w-2xl text-xl font-light text-[#F4EFE8]/60">
              We handle the logistics. You stay in control and collect the
              earnings.
            </p>
          </div>

          <div className="relative mx-auto max-w-6xl px-4 md:px-8">
            {OWNER_JOURNEY_STEPS.map((step, index) => (
              <div
                key={step.id}
                className={`owner-card sticky top-10 flex min-h-[75vh] w-full flex-col items-center justify-between gap-16 rounded-t-[3rem] border-t border-white/5 p-8 shadow-2xl origin-top md:flex-row md:p-20 ${step.colorClass} ${step.textClass}`}
                style={{
                  zIndex: index * 10,
                  marginTop: index === 0 ? "0" : "-3rem",
                }}
              >
                <div className="max-w-xl flex-1 text-center md:text-left">
                  <span className="mb-6 block text-sm font-bold uppercase tracking-widest opacity-50">
                    0{index + 1} // Owner Journey
                  </span>
                  <h3 className="[font-family:'Cormorant_Garamond',serif] mb-6 text-5xl italic md:text-7xl">
                    {step.title}
                  </h3>
                  <p className="text-lg font-light leading-relaxed opacity-80 md:text-xl">
                    {step.desc}
                  </p>
                </div>

                <div className="flex w-full flex-1 items-center justify-center">
                  <OwnerJourneyArtifact stepId={step.id} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          id="cta"
          className="relative z-10 mx-auto max-w-[85rem] px-8 py-24 text-center"
        >
          <div className="relative overflow-hidden rounded-[3rem] border border-[#2C2F33]/5 bg-white p-12 shadow-[0_20px_60px_rgba(0,0,0,0.06)] md:p-24">
            <div className="pointer-events-none absolute right-0 top-0 h-96 w-96 translate-x-1/2 -translate-y-1/2 rounded-full bg-[#D85C2F]/5 blur-3xl" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-64 w-64 -translate-x-1/2 translate-y-1/2 rounded-full bg-[#F4EFE8]/80 blur-2xl" />

            <div className="relative z-10 mx-auto max-w-3xl">
              <h2 className="mb-6 text-4xl font-bold tracking-tight text-[#121417] md:text-6xl">
                Ready to list your car?
              </h2>
              <p className="mx-auto mb-12 max-w-xl text-xl font-light text-[#2C2F33]/70">
                Join thousands of owners earning securely on the Roadeo
                marketplace. You can pause or delist your vehicle at any time.
              </p>

              <div className="flex flex-col items-center justify-center gap-6 sm:flex-row">
                <Link
                  to="/owner/listings/new"
                  className="flex w-full items-center justify-center gap-3 rounded-full bg-[#D85C2F] px-10 py-4 text-sm font-bold tracking-wide text-[#F4EFE8] shadow-xl shadow-[#D85C2F]/20 transition-colors duration-500 hover:bg-[#121417] sm:w-auto"
                >
                  Start Listing
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#faqs"
                  onClick={revealFaqs}
                  className="w-full rounded-full border border-[#2C2F33]/10 bg-white px-10 py-4 text-sm font-bold tracking-wide text-[#121417] transition-colors duration-300 hover:bg-[#F4EFE8] sm:w-auto"
                >
                  Read Owner FAQs
                </a>
              </div>

              <p className="[font-family:'Space_Mono',monospace] mt-8 text-[10px] uppercase tracking-widest text-[#2C2F33]/50">
                No upfront fees • $2M Host Guarantee included
              </p>
            </div>
          </div>
        </section>

        {showFaqs && (
          <section
            ref={faqSectionRef}
            id="faqs"
            className="px-4 pb-20 pt-10 sm:px-6"
          >
            <div className="mx-auto w-[min(100%,1160px)]">
              <p className="mb-4 text-xs uppercase tracking-[0.14em] text-[#2C2F33]/70">
                Owner FAQs
              </p>
              <h2 className="mb-8 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">
                Common questions before you publish your first listing.
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {FAQS.map((item) => (
                  <article
                    key={item.q}
                    className="faq-item rounded-[1.6rem] border border-[#2C2F33]/12 bg-white p-5 shadow-[0_14px_38px_rgba(18,20,23,0.07)]"
                  >
                    <p className="text-base font-semibold">{item.q}</p>
                    <p className="mt-2 text-sm text-[#2C2F33]/74">{item.a}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        <footer className="mt-8 rounded-t-[4rem] bg-[#121417] px-4 py-16 text-[#FFF7EF] sm:px-6">
          <div className="mx-auto grid w-[min(100%,1160px)] gap-10 md:grid-cols-4">
            <div>
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-[0.14em]">
                <Car className="size-5" />
                ROADEO
              </div>
              <p className="text-sm text-[#FFF7EF]/72">
                Premium peer-to-peer marketplace for owners who want earnings
                with control.
              </p>
            </div>

            <FooterColumn
              title="Owners"
              links={[
                {
                  label: "Listing guide",
                  href: "#how-it-works",
                  external: true,
                },
                { label: "Owner FAQs", href: "#faqs", external: true },
                {
                  label: "Start listing",
                  href: "/owner/listings/new",
                  external: false,
                },
              ]}
            />
            <FooterColumn
              title="Support"
              links={[
                { label: "Coverage", href: "#protection", external: true },
                { label: "Support", href: "#top", external: true },
                { label: "Terms", href: "#top", external: true },
                { label: "Privacy", href: "#top", external: true },
              ]}
            />

            <div>
              <p className="mb-4 text-xs uppercase tracking-[0.14em] text-[#FFF7EF]/72">
                Marketplace state
              </p>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#2C2F33] bg-[#2C2F33]/45 px-4 py-2 text-sm">
                <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
                Marketplace live
              </div>
              <p className="[font-family:'Space_Mono',monospace] text-xs text-[#FFF7EF]/62">
                owners active now
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

function OwnerProofStrip() {
  const metrics = [
    {
      icon: <DollarSign className="h-5 w-5" />,
      title: "Avg. owner earnings",
      value: "Up to $1,400/mo",
      desc: "Based on 12 days booked per month.",
      color: "text-[#D85C2F]",
    },
    {
      icon: <Clock className="h-5 w-5" />,
      title: "Typical approval time",
      value: "~ 5 minutes",
      desc: "Instant notifications to keep you responsive.",
      color: "text-green-500",
    },
    {
      icon: <SlidersHorizontal className="h-5 w-5" />,
      title: "Owner controls",
      value: "100% Flexible",
      desc: "Set km/day caps, travel zones, and schedules.",
      color: "text-blue-500",
    },
  ];

  return (
    <section id="earnings" className="w-full px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-8">
          {metrics.map((metric, i) => (
            <div
              key={i}
              className="flex flex-col justify-between rounded-3xl border border-[#2C2F33]/10 bg-[#F4EFE8]/90 p-6 shadow-xl backdrop-blur-xl transition-transform duration-300 hover:-translate-y-1"
            >
              <div className="mb-6 flex items-center gap-3">
                <div
                  className={`rounded-xl border border-[#2C2F33]/5 bg-white p-2 shadow-sm ${metric.color}`}
                >
                  {metric.icon}
                </div>
                <h4 className="font-sans text-sm font-bold uppercase tracking-wider text-[#121417]">
                  {metric.title}
                </h4>
              </div>

              <div>
                <div className="[font-family:'Cormorant_Garamond',serif] mb-2 text-3xl italic text-[#121417]">
                  {metric.value}
                </div>
                <p className="font-sans max-w-[80%] text-xs leading-relaxed text-[#2C2F33]/70">
                  {metric.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function OwnerListingStack({ cards }: { cards: OwnerListingCard[] }) {
  return (
    <div className="relative flex min-h-[340px] w-full flex-col rounded-[2rem] border border-[#2C2F33]/10 bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-8">
      <div className="relative h-[260px] w-full">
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
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#2C2F33]/72">
                <span className="rounded-full bg-[#FFF7EF] px-2 py-1">
                  {card.tag}
                </span>
                <span>{card.kmPerDay} km/day</span>
                <span>-</span>
                <span>{card.zone}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function RulesControlPanel() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 2 });

      tl.to(".km-slider", {
        width: "75%",
        duration: 1.5,
        ease: "power2.inOut",
      })
        .to(
          ".driver-toggle",
          {
            x: "100%",
            backgroundColor: "#D85C2F",
            duration: 0.4,
            ease: "back.out(1.7)",
          },
          "-=0.5",
        )
        .to(
          ".toggle-bg",
          {
            backgroundColor: "#fed7aa",
            duration: 0.4,
          },
          "<",
        )
        .to(".zone-btn", {
          backgroundColor: "#121417",
          color: "#F4EFE8",
          scale: 1.05,
          duration: 0.3,
          ease: "power2.out",
        })
        .to(".km-slider", {
          width: "30%",
          duration: 1,
          delay: 2,
          ease: "power2.inOut",
        })
        .to(
          ".driver-toggle",
          {
            x: "0%",
            backgroundColor: "#ffffff",
            duration: 0.4,
            ease: "power2.inOut",
          },
          "<",
        )
        .to(
          ".toggle-bg",
          {
            backgroundColor: "#e5e7eb",
            duration: 0.4,
          },
          "<",
        )
        .to(
          ".zone-btn",
          {
            backgroundColor: "transparent",
            color: "#6b7280",
            scale: 1,
            duration: 0.3,
          },
          "<",
        );
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-[340px] w-full flex-col rounded-[2rem] border border-[#2C2F33]/10 bg-[#F4EFE8] p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-8"
    >
      <div className="mb-4 flex items-center justify-between">
        <h4 className="flex items-center gap-2 text-lg font-bold text-[#121417]">
          <Sliders className="h-5 w-5 text-[#D85C2F]" />
          Rule Studio
        </h4>
        <span className="[font-family:'Space_Mono',monospace] rounded-full border border-[#2C2F33]/5 bg-white px-2 py-1 text-[10px] uppercase tracking-widest text-[#2C2F33]/50">
          Live Sync
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-5 sm:gap-6">
        <div className="rounded-2xl border border-[#2C2F33]/5 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-end justify-between">
            <span className="text-xs font-bold text-[#121417]">
              Daily Allowance
            </span>
            <span className="[font-family:'Space_Mono',monospace] text-xs font-bold text-[#D85C2F]">
              300 km
            </span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#F4EFE8]">
            <div className="km-slider absolute left-0 top-0 h-full w-[30%] rounded-full bg-[#121417]" />
          </div>
        </div>

        <div className="rounded-2xl border border-[#2C2F33]/5 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-1 text-xs font-bold text-[#121417]">
              <MapPin className="h-3 w-3 text-[#2C2F33]/50" />
              Travel Bounds
            </span>
          </div>
          <div className="flex gap-2">
            <div className="zone-btn flex-1 rounded-lg border border-[#2C2F33]/10 py-2 text-center text-[10px] font-bold uppercase tracking-wider text-[#6b7280] transition-colors">
              Province
            </div>
            <div className="flex-1 rounded-lg border border-[#2C2F33]/10 bg-[#F4EFE8] py-2 text-center text-[10px] font-bold uppercase tracking-wider text-[#121417]">
              City Only
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-[#2C2F33]/5 bg-white p-4 shadow-sm">
          <div>
            <span className="block text-sm font-bold text-[#121417]">
              With Driver
            </span>
            <span className="text-[10px] text-[#2C2F33]/50">
              Require host to drive
            </span>
          </div>
          <div className="toggle-bg relative h-6 w-10 rounded-full bg-gray-200 p-1 transition-colors">
            <div className="driver-toggle h-4 w-4 rounded-full bg-white shadow-md" />
          </div>
        </div>
      </div>
    </div>
  );
}

function RequestSnapshot() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const badge = containerRef.current?.querySelector(".status-badge");
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 2 });

      tl.to(".approve-btn", {
        scale: 1.05,
        backgroundColor: "#10B981",
        boxShadow: "0 10px 25px -5px rgba(16, 185, 129, 0.4)",
        duration: 0.3,
        ease: "power2.out",
        delay: 1,
      })
        .to(".approve-text", { x: -5, duration: 0.2 }, "<")
        .to(".approve-icon", { opacity: 1, x: 0, duration: 0.2 }, "<")
        .to(".approve-btn", {
          scale: 0.95,
          duration: 0.1,
          yoyo: true,
          repeat: 1,
        })
        .to(
          ".request-card",
          {
            borderColor: "#10B981",
            backgroundColor: "#ecfdf5",
            duration: 0.4,
          },
          "+=0.1",
        )
        .call(() => {
          if (badge) badge.textContent = "APPROVED";
        })
        .to(
          ".status-badge",
          {
            backgroundColor: "#10B981",
            color: "#ffffff",
            duration: 0.2,
          },
          "<",
        )
        .to(".request-card", {
          borderColor: "rgba(44, 47, 51, 0.05)",
          backgroundColor: "#ffffff",
          duration: 0.5,
          delay: 2,
        })
        .to(
          ".approve-btn",
          {
            scale: 1,
            backgroundColor: "#121417",
            boxShadow: "none",
            duration: 0.4,
          },
          "<",
        )
        .to(".approve-text", { x: 0, duration: 0.2 }, "<")
        .to(".approve-icon", { opacity: 0, x: -10, duration: 0.2 }, "<")
        .call(() => {
          if (badge) badge.textContent = "Pending";
        })
        .to(
          ".status-badge",
          {
            backgroundColor: "#fff7ed",
            color: "#ea580c",
            duration: 0.2,
          },
          "<",
        );
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className="flex h-[340px] w-full flex-col justify-center rounded-[2rem] border border-[#2C2F33]/5 bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]"
    >
      <div className="request-card relative w-full rounded-2xl border border-[#2C2F33]/5 bg-white p-5 shadow-lg transition-colors">
        <div className="status-badge absolute -top-3 right-4 rounded-full border border-orange-100/50 bg-orange-50 px-3 py-1 text-[9px] font-bold uppercase tracking-widest text-orange-600">
          Pending
        </div>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F4EFE8]">
            <UserCircle className="h-6 w-6 text-[#2C2F33]/40" />
          </div>
          <div>
            <h5 className="flex items-center gap-1 text-sm font-bold text-[#121417]">
              Michael T.
              <ShieldCheck className="h-3 w-3 text-blue-500" />
            </h5>
            <div className="flex items-center gap-2 text-[10px] text-[#2C2F33]/60">
              <span>★ 5.0 (12 trips)</span>
              <span>•</span>
              <span>Verified Identity</span>
            </div>
          </div>
        </div>

        <div className="mb-5 rounded-xl border border-[#2C2F33]/5 bg-[#F4EFE8]/30 p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-[#121417]">
            <Calendar className="h-3.5 w-3.5 text-[#D85C2F]" />
            Oct 12 - Oct 15 (3 days)
          </div>
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#2C2F33]/60">
            <span>Est. Earnings</span>
            <span className="text-sm font-bold text-[#121417]">$345.00</span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            className="flex-1 rounded-xl border border-[#2C2F33]/10 py-2.5 text-xs font-bold text-[#2C2F33]/60 transition-colors hover:bg-[#F4EFE8]"
          >
            Decline
          </button>
          <button
            type="button"
            className="approve-btn flex-[2] items-center justify-center gap-1 rounded-xl bg-[#121417] py-2.5 text-xs font-bold text-[#F4EFE8] transition-all flex"
          >
            <span className="approve-text">Approve Trip</span>
            <Check className="approve-icon h-3.5 w-3.5 -translate-x-2 opacity-0" />
          </button>
        </div>
      </div>
    </div>
  );
}

function OwnerJourneyArtifact({ stepId }: { stepId: string }) {
  if (stepId === "j1") {
    return (
      <div className="relative flex h-64 w-64 flex-col items-center justify-center rounded-[2rem] border border-white/10 bg-white/5 p-6 shadow-2xl">
        <div className="absolute right-4 top-4 rounded-full bg-[#D85C2F] px-2 py-1 text-[10px] font-bold text-white animate-pulse">
          Smart Pricing On
        </div>
        <div className="[font-family:'Cormorant_Garamond',serif] mb-2 text-6xl italic text-[#F4EFE8]">
          $145
        </div>
        <div className="mb-6 text-xs uppercase tracking-widest text-[#F4EFE8]/50">
          Per Day
        </div>

        <div className="relative h-8 w-full overflow-hidden rounded-full bg-black/40 p-1">
          <div className="absolute inset-y-0 left-0 w-full bg-[#D85C2F]/20" />
          <div className="absolute inset-y-1 left-1 w-[80%] rounded-full bg-gradient-to-r from-[#D85C2F] to-amber-500 shadow-[0_0_15px_rgba(216,92,47,0.5)] animate-[pulse-width_4s_ease-in-out_infinite]" />
          <div className="absolute inset-y-1 right-[20%] h-6 w-6 rounded-full bg-white shadow-md animate-[pulse-thumb_4s_ease-in-out_infinite]" />
        </div>
        <style>{`
          @keyframes pulse-width {
            0% { width: 60%; }
            50% { width: 85%; }
            100% { width: 60%; }
          }
          @keyframes pulse-thumb {
            0% { right: 40%; }
            50% { right: 15%; }
            100% { right: 40%; }
          }
        `}</style>
      </div>
    );
  }

  if (stepId === "j2") {
    return (
      <div className="relative flex h-64 w-64 flex-col items-center justify-center rounded-[2rem] border border-[#2C2F33]/10 bg-white p-6 shadow-xl">
        <div
          className="relative mb-4 flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#121417] text-[#F4EFE8] shadow-lg animate-bounce"
          style={{ animationDuration: "3s" }}
        >
          <Search className="h-6 w-6" />
          <div className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-white bg-[#D85C2F]" />
        </div>
        <div className="mb-2 h-3 w-3/4 rounded-full bg-[#2C2F33]/10" />
        <div className="mb-6 h-3 w-1/2 rounded-full bg-[#2C2F33]/10" />
        <div className="flex w-full gap-2">
          <div className="h-8 flex-1 rounded-lg border border-[#2C2F33]/10 bg-[#F4EFE8]/30" />
          <div className="h-8 flex-[2] rounded-lg bg-[#121417] opacity-90" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-64 w-64 flex-col items-center justify-center">
      <div className="relative flex h-32 w-32 items-center justify-center rounded-full border border-white/20 bg-white/10 shadow-[0_0_40px_rgba(255,255,255,0.2)] backdrop-blur-md">
        <Wallet className="h-12 w-12 text-white" />
        <div className="absolute -right-4 -top-4 rounded-full border border-green-200 bg-green-400 px-3 py-1 text-sm font-bold text-green-900 shadow-lg animate-[bounce_2s_infinite]">
          +$320.00
        </div>
      </div>
      <div className="absolute left-1/2 top-1/2 h-[150%] w-[150%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 opacity-40 animate-[ping_3s_cubic-bezier(0,0,0.2,1)_infinite]" />
    </div>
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

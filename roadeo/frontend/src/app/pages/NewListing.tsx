import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  Bell,
  Car,
  ChevronDown,
  ImagePlus,
  LifeBuoy,
  LoaderCircle,
  Trash2,
  Upload,
  UserCircle2,
  Wand2,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { useAuth } from '../context/authShared';
import type { Booking, Car as CarType, Conversation, DriverOption } from '../types';
import { toast } from 'sonner';
import { CARGO_PRESET_OPTIONS, inferCargoSpecsFromCar, sanitizeCargoSpecs, type CargoSpecs } from '../utils/cargoFit';
import { fetchOwnerBookings } from '../services/bookingService';
import {
  fetchConversations,
  type MessagingParticipantContext,
} from '../services/messagingService';
import {
  createOwnerListing,
  estimateCargoFromVehicle,
  estimateFeaturesFromVehicle,
  fetchOwnerListingDetail,
  updateOwnerListing,
} from '../services/listingService';
import { clearStoredDraft, readStoredDraft, writeStoredDraft } from '../services/draftStorage';

const FEATURE_OPTIONS = [
  'Bluetooth',
  'Backup Camera',
  'USB Charging',
  'Air Conditioning',
  'Apple CarPlay',
  'Android Auto',
  'Heated Seats',
  'Sunroof',
  'Parking Sensors',
  'Cruise Control',
  'GPS Navigation',
  'Leather Seats',
];

const MIN_IMAGES = 3;
const MAX_IMAGES = 6;
const MAX_IMAGE_EDGE = 1400;
const TARGET_DATA_URL_LENGTH = 650_000;
const MIN_CARGO_VOLUME_L = 120;
const MAX_CARGO_VOLUME_L = 1200;
const MIN_DIMENSION_CM = 40;
const MAX_DIMENSION_CM = 240;
const LISTING_DRAFT_STORAGE_PREFIX = 'roadeo_listing_draft';

const NOISE_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>"
)}")`;

const DEFAULT_LISTING_FORM_DATA = {
  make: '',
  model: '',
  year: new Date().getFullYear(),
  pricePerDay: '',
  location: '',
  city: 'Calgary',
  transmission: 'automatic' as 'automatic' | 'manual',
  fuelType: 'petrol' as 'petrol' | 'diesel' | 'electric' | 'hybrid',
  seats: 5,
  driverOption: 'both' as DriverOption,
  description: '',
  features: [] as string[],
  images: [] as string[],
  cargoVolumeL: 430,
  trunkDepthCm: 90,
  trunkWidthCm: 104,
  trunkHeightCm: 50,
  seatsFoldFlat: false,
};

type ListingFormData = typeof DEFAULT_LISTING_FORM_DATA;
type ListingDraftData = Omit<ListingFormData, 'images'>;

function parseDate(value: string): Date | undefined {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function floorDay(value: Date): Date {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function initialsFromName(name?: string): string {
  if (!name) return 'OS';
  const parts = name.split(' ').filter(Boolean).slice(0, 2);
  return parts.map((part) => part[0].toUpperCase()).join('') || 'OS';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }
      reject(new Error('Could not read image file'));
    };
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Image could not be loaded'));
    image.src = src;
  });
}

async function compressImageDataUrl(sourceDataUrl: string): Promise<string> {
  const image = await loadImageElement(sourceDataUrl);
  const longestEdge = Math.max(image.width, image.height);
  const ratio = longestEdge > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE / longestEdge : 1;

  const targetWidth = Math.max(1, Math.round(image.width * ratio));
  const targetHeight = Math.max(1, Math.round(image.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not process image');

  context.drawImage(image, 0, 0, targetWidth, targetHeight);

  let quality = 0.82;
  let output = canvas.toDataURL('image/jpeg', quality);

  while (output.length > TARGET_DATA_URL_LENGTH && quality > 0.45) {
    quality -= 0.08;
    output = canvas.toDataURL('image/jpeg', quality);
  }

  return output;
}

async function fileToCompressedDataUrl(file: File): Promise<string> {
  const sourceDataUrl = await readFileAsDataUrl(file);
  return compressImageDataUrl(sourceDataUrl);
}

function normalizeListingImages(images: string[]): string[] {
  return Array.from(
    new Set(
      images
        .map((image) => image.trim())
        .filter((image) => Boolean(image)),
    ),
  ).slice(0, MAX_IMAGES);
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

export function NewListing() {
  const { user, logout, isAuthReady } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isScrolled, setIsScrolled] = useState(false);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isEstimating, setIsEstimating] = useState(false);
  const [isEstimatingFeatures, setIsEstimatingFeatures] = useState(false);
  const [listingDraftRestored, setListingDraftRestored] = useState(false);
  const [listingDraftSavedAt, setListingDraftSavedAt] = useState<string | null>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ownerConversations, setOwnerConversations] = useState<Conversation[]>([]);
  const listingDraftHydratedRef = useRef(false);

  const participantContext = useMemo<MessagingParticipantContext | null>(() => {
    if (!user) return null;

    return {
      currentUserId: user.id,
      currentUserName: user.name,
      activeRole: 'renter',
    };
  }, [user]);

  const [formData, setFormData] = useState(DEFAULT_LISTING_FORM_DATA);
  const listingDraftStorageKey = !isEditMode && user?.id
    ? `${LISTING_DRAFT_STORAGE_PREFIX}:${user.id}`
    : null;

  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) navigate('/login?mode=list');
  }, [isAuthReady, navigate, user]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!user || !participantContext) return;

    let cancelled = false;

    const loadOwnerContext = async () => {
      try {
        const [ownerBookings, conversations] = await Promise.all([
          fetchOwnerBookings(),
          fetchConversations({ participantContext }),
        ]);

        if (cancelled) return;
        setBookings(ownerBookings);
        setOwnerConversations(conversations);
      } catch {
        if (cancelled) return;
        setBookings([]);
        setOwnerConversations([]);
      }
    };

    void loadOwnerContext();
    const intervalId = window.setInterval(() => {
      void loadOwnerContext();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [participantContext, user]);

  useEffect(() => {
    if (!isEditMode || !id || !user) return;

    let cancelled = false;

    void (async () => {
      try {
        const existingCar = await fetchOwnerListingDetail(id);
        if (cancelled) return;

        if (existingCar.ownerId !== user.id) {
          toast.error('You can only edit your own listing');
          navigate('/renter/listings');
          return;
        }

        const sourceImages = [
          ...(existingCar.imageUrls ?? []),
          existingCar.imageUrl,
        ]
          .map((url) => url?.trim())
          .filter((url): url is string => Boolean(url));

        const uniqueImages = normalizeListingImages(sourceImages);

        const inferredCargo = inferCargoSpecsFromCar(existingCar);
        const normalizedCargo = sanitizeCargoSpecs(
          {
            cargoVolumeL: existingCar.cargoVolumeL,
            trunkDepthCm: existingCar.trunkDepthCm,
            trunkWidthCm: existingCar.trunkWidthCm,
            trunkHeightCm: existingCar.trunkHeightCm,
            seatsFoldFlat: existingCar.seatsFoldFlat,
          },
          inferredCargo
        );

        setFormData({
          make: existingCar.make,
          model: existingCar.model,
          year: existingCar.year,
          pricePerDay: String(existingCar.pricePerDay),
          location: existingCar.location,
          city: existingCar.city || 'Calgary',
          transmission: existingCar.transmission,
          fuelType: existingCar.fuelType,
          seats: existingCar.seats,
          driverOption: existingCar.driverOption || 'both',
          description: existingCar.description,
          features: existingCar.features || [],
          images: uniqueImages,
          cargoVolumeL: normalizedCargo.cargoVolumeL,
          trunkDepthCm: normalizedCargo.trunkDepthCm,
          trunkWidthCm: normalizedCargo.trunkWidthCm,
          trunkHeightCm: normalizedCargo.trunkHeightCm,
          seatsFoldFlat: normalizedCargo.seatsFoldFlat,
        });
      } catch {
        if (cancelled) return;
        toast.error('Listing not found');
        navigate('/renter/listings');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, isEditMode, navigate, user]);

  useEffect(() => {
    listingDraftHydratedRef.current = false;
    setListingDraftRestored(false);
    setListingDraftSavedAt(null);

    if (!listingDraftStorageKey) {
      return;
    }

    const storedDraft = readStoredDraft<ListingDraftData>(listingDraftStorageKey);
    if (storedDraft) {
      setFormData((current) => ({
        ...DEFAULT_LISTING_FORM_DATA,
        ...storedDraft.value,
        images: current.images,
      }));
      setListingDraftRestored(true);
      setListingDraftSavedAt(storedDraft.savedAt);
    }

    listingDraftHydratedRef.current = true;
  }, [listingDraftStorageKey]);

  useEffect(() => {
    if (!listingDraftStorageKey || !listingDraftHydratedRef.current) {
      return;
    }

    const draftValue: ListingDraftData = {
      make: formData.make,
      model: formData.model,
      year: formData.year,
      pricePerDay: formData.pricePerDay,
      location: formData.location,
      city: formData.city,
      transmission: formData.transmission,
      fuelType: formData.fuelType,
      seats: formData.seats,
      driverOption: formData.driverOption,
      description: formData.description,
      features: formData.features,
      cargoVolumeL: formData.cargoVolumeL,
      trunkDepthCm: formData.trunkDepthCm,
      trunkWidthCm: formData.trunkWidthCm,
      trunkHeightCm: formData.trunkHeightCm,
      seatsFoldFlat: formData.seatsFoldFlat,
    };
    const storedDraft = writeStoredDraft(listingDraftStorageKey, draftValue);
    if (storedDraft) {
      setListingDraftSavedAt(storedDraft.savedAt);
    }
  }, [formData, listingDraftStorageKey]);

  const ownerBookings = useMemo(
    () => bookings.filter((booking) => booking.ownerId === user?.id),
    [bookings, user?.id]
  );

  const unreadCount = useMemo(
    () => ownerConversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0),
    [ownerConversations]
  );

  const pendingCount = useMemo(
    () => ownerBookings.filter((booking) => booking.status === 'pending').length,
    [ownerBookings]
  );

  const upcomingCount = useMemo(() => {
    const today = floorDay(new Date());
    return ownerBookings.filter((booking) => {
      if (booking.status !== 'approved') return false;
      const end = parseDate(booking.endDate);
      return end ? floorDay(end) >= today : false;
    }).length;
  }, [ownerBookings]);

  const normalizedImages = useMemo(
    () => normalizeListingImages(formData.images),
    [formData.images],
  );

  const isImageCountValid = normalizedImages.length >= MIN_IMAGES && normalizedImages.length <= MAX_IMAGES;

  const isBaseFormValid =
    formData.make.trim().length > 0 &&
    formData.model.trim().length > 0 &&
    formData.location.trim().length > 0 &&
    formData.city.trim().length > 0 &&
    formData.description.trim().length > 0 &&
    Number(formData.pricePerDay) > 0 &&
    formData.year >= 1990 &&
    formData.year <= new Date().getFullYear() + 1 &&
    formData.seats >= 2 &&
    formData.seats <= 9 &&
    formData.cargoVolumeL >= MIN_CARGO_VOLUME_L &&
    formData.cargoVolumeL <= MAX_CARGO_VOLUME_L &&
    formData.trunkDepthCm >= MIN_DIMENSION_CM &&
    formData.trunkDepthCm <= MAX_DIMENSION_CM &&
    formData.trunkWidthCm >= MIN_DIMENSION_CM &&
    formData.trunkWidthCm <= MAX_DIMENSION_CM &&
    formData.trunkHeightCm >= MIN_DIMENSION_CM &&
    formData.trunkHeightCm <= MAX_DIMENSION_CM;

  const canSubmit = isBaseFormValid && isImageCountValid && !isProcessingImages && !isSaving;

  const updateField = <K extends keyof typeof formData>(key: K, value: (typeof formData)[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const toggleFeature = (feature: string) => {
    setFormData((prev) => ({
      ...prev,
      features: prev.features.includes(feature)
        ? prev.features.filter((item) => item !== feature)
        : [...prev.features, feature],
    }));
  };

  const applyCargoPreset = (preset: CargoSpecs) => {
    setFormData((prev) => ({
      ...prev,
      cargoVolumeL: preset.cargoVolumeL,
      trunkDepthCm: preset.trunkDepthCm,
      trunkWidthCm: preset.trunkWidthCm,
      trunkHeightCm: preset.trunkHeightCm,
      seatsFoldFlat: preset.seatsFoldFlat,
    }));
  };

  const isCargoPresetSelected = (preset: CargoSpecs) =>
    formData.cargoVolumeL === preset.cargoVolumeL &&
    formData.trunkDepthCm === preset.trunkDepthCm &&
    formData.trunkWidthCm === preset.trunkWidthCm &&
    formData.trunkHeightCm === preset.trunkHeightCm &&
    formData.seatsFoldFlat === preset.seatsFoldFlat;

  const removeImageAt = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, imageIndex) => imageIndex !== index),
    }));
  };

  const setCoverImage = (index: number) => {
    if (index <= 0) return;
    setFormData((prev) => {
      const nextImages = [...prev.images];
      const [coverImage] = nextImages.splice(index, 1);
      nextImages.unshift(coverImage);
      return { ...prev, images: nextImages };
    });
  };

  const processFiles = async (incomingFiles: File[]) => {
    if (!incomingFiles.length) return;

    const imageFiles = incomingFiles.filter((file) => file.type.startsWith('image/'));
    if (!imageFiles.length) {
      toast.error('Please upload image files only.');
      return;
    }

    if (imageFiles.length !== incomingFiles.length) {
      toast.error('Some files were skipped because they are not images.');
    }

    const remainingSlots = MAX_IMAGES - normalizedImages.length;
    if (remainingSlots <= 0) {
      toast.error(`You can upload up to ${MAX_IMAGES} images.`);
      return;
    }

    const filesToProcess = imageFiles.slice(0, remainingSlots);
    if (imageFiles.length > remainingSlots) {
      toast.error(`Only ${remainingSlots} more image${remainingSlots > 1 ? 's' : ''} can be added.`);
    }

    setIsProcessingImages(true);

    try {
      const processedImages: string[] = [];

      for (const file of filesToProcess) {
        try {
          const compressed = await fileToCompressedDataUrl(file);
          processedImages.push(compressed);
        } catch {
          toast.error(`Could not process ${file.name}. Try another image.`);
        }
      }

      if (!processedImages.length) return;

      setFormData((prev) => ({
        ...prev,
        images: normalizeListingImages([...prev.images, ...processedImages]),
      }));

      toast.success(`${processedImages.length} image${processedImages.length > 1 ? 's' : ''} added.`);
    } finally {
      setIsProcessingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const onFileInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files ? Array.from(event.target.files) : [];
    await processFiles(selectedFiles);
  };

  const onDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragActive(false);
    const droppedFiles = Array.from(event.dataTransfer.files || []);
    await processFiles(droppedFiles);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!user) {
      toast.error('You must be logged in to create a listing');
      return;
    }

    if (normalizedImages.length < MIN_IMAGES) {
      toast.error(`Please upload at least ${MIN_IMAGES} images before saving.`);
      return;
    }

    if (normalizedImages.length > MAX_IMAGES) {
      toast.error(`You can upload at most ${MAX_IMAGES} images.`);
      return;
    }

    setIsSaving(true);

    try {
      if (normalizedImages.length < MIN_IMAGES) {
        toast.error(`Please upload at least ${MIN_IMAGES} valid images before saving.`);
        return;
      }

      const normalizedPrice = Number(formData.pricePerDay);
      if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
        toast.error('Please provide a valid daily price.');
        return;
      }

      const normalizedCargo = sanitizeCargoSpecs(
        {
          cargoVolumeL: formData.cargoVolumeL,
          trunkDepthCm: formData.trunkDepthCm,
          trunkWidthCm: formData.trunkWidthCm,
          trunkHeightCm: formData.trunkHeightCm,
          seatsFoldFlat: formData.seatsFoldFlat,
        },
        inferCargoSpecsFromCar({
          make: formData.make.trim(),
          model: formData.model.trim(),
          seats: formData.seats,
        } as Pick<CarType, 'make' | 'model' | 'seats'>)
      );

      const listingPayload = {
        make: formData.make.trim(),
        model: formData.model.trim(),
        year: formData.year,
        imageUrl: normalizedImages[0],
        imageUrls: normalizedImages,
        pricePerDay: normalizedPrice.toFixed(2),
        location: formData.location.trim(),
        city: formData.city.trim(),
        transmission: formData.transmission,
        fuelType: formData.fuelType,
        seats: formData.seats,
        driverOption: formData.driverOption,
        cargoVolumeL: normalizedCargo.cargoVolumeL,
        trunkDepthCm: normalizedCargo.trunkDepthCm,
        trunkWidthCm: normalizedCargo.trunkWidthCm,
        trunkHeightCm: normalizedCargo.trunkHeightCm,
        seatsFoldFlat: normalizedCargo.seatsFoldFlat,
        description: formData.description.trim(),
        features: formData.features,
      };

      if (isEditMode && id) {
        await updateOwnerListing(id, listingPayload);
        toast.success('Car listing updated successfully!');
        navigate('/renter/listings');
        return;
      }

      await createOwnerListing({
        ...listingPayload,
        available: true,
      });
      if (listingDraftStorageKey) {
        clearStoredDraft(listingDraftStorageKey);
        setListingDraftRestored(false);
        setListingDraftSavedAt(null);
      }
      toast.success('Car listing created successfully!');
      navigate('/renter/listings');
    } catch (error) {
      const quotaExceeded =
        error instanceof DOMException &&
        (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');

      if (quotaExceeded) {
        toast.error('Image storage is full. Try fewer or smaller photos.');
      } else {
        toast.error('Could not save listing right now. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const onLogout = () => {
    logout();
    navigate('/login?mode=list');
  };

  if (!user) return null;

  const initials = initialsFromName(user.name);
  const formattedListingDraftSavedAt = formatSavedAt(listingDraftSavedAt);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F4EFE8] text-[#121417] [font-family:'Plus_Jakarta_Sans','Outfit',sans-serif]">
      <div className="pointer-events-none fixed inset-0 z-[1] opacity-[0.04] mix-blend-multiply" style={{ backgroundImage: NOISE_TEXTURE }} />

      <div className="relative z-20 pb-20">
        <nav className="pointer-events-none fixed left-1/2 top-5 z-50 w-[94%] max-w-[1240px] -translate-x-1/2 transition-all duration-700">
          <div
            className={`pointer-events-auto rounded-[2.6rem] border px-4 py-3 transition-all duration-700 sm:px-6 ${
              isScrolled
                ? 'border-[#2C2F33]/12 bg-[#F4EFE8]/84 text-[#121417] shadow-[0_24px_56px_rgba(18,20,23,0.22)] backdrop-blur-xl'
                : 'border-[#2C2F33]/12 bg-white/78 text-[#121417] backdrop-blur-xl'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <Link to="/renter/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em]">
                <Car className="size-5" />
                ROADEO
                <span className="rounded-full border border-current/25 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em]">Owner Studio</span>
              </Link>

              <div className="hidden items-center gap-5 lg:flex">
                <Link to="/renter/dashboard" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Dashboard</Link>
                <Link to="/renter/bookings" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Requests</Link>
                <Link to="/renter/listings" className="text-sm font-medium text-[#D85C2F]">Listings</Link>
                <Link to="/renter/bookings" className="text-sm font-medium transition-colors hover:text-[#D85C2F]">Bookings</Link>
                <Link to="/renter/messages" className="relative inline-flex text-sm font-medium transition-colors hover:text-[#D85C2F]">
                  Messages
                  {unreadCount > 0 && (
                    <span className="absolute -right-4 -top-2 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[9px] font-semibold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <Link
                  to="/rentee/dashboard"
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#D85C2F]/36 bg-[#D85C2F]/16 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#D85C2F] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                >
                  Rent a Car
                </Link>

                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/25 bg-white/10 transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                      aria-label="Notifications"
                    >
                      <Bell className="size-4" />
                      {pendingCount + upcomingCount > 0 && (
                        <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[10px] font-semibold text-white">
                          {pendingCount + upcomingCount > 9 ? '9+' : pendingCount + upcomingCount}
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
                    {pendingCount > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => navigate('/renter/bookings')}
                      >
                        {pendingCount} request{pendingCount > 1 ? 's' : ''} need approval
                      </DropdownMenuItem>
                    )}
                    {upcomingCount > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                        onSelect={() => navigate('/renter/bookings')}
                      >
                        {upcomingCount} upcoming approved booking{upcomingCount > 1 ? 's' : ''}
                      </DropdownMenuItem>
                    )}
                    {pendingCount === 0 && upcomingCount === 0 && (
                      <DropdownMenuItem
                        className="cursor-default rounded-xl px-3 py-2 text-sm font-medium text-[#2C2F33]/64 focus:bg-transparent focus:text-[#2C2F33]/64"
                        onSelect={(event) => event.preventDefault()}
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
                          <p>{user.name || 'Roadeo user'}</p>
                          <p className="text-xs text-[#2C2F33]/70">Renter</p>
                        </div>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/profile')}
                    >
                      Profile
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/dashboard')}
                    >
                      Dashboard
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/listings')}
                    >
                      Listings
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/messages')}
                    >
                      Messages
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#121417] focus:bg-[#D85C2F]/14 focus:text-[#121417]"
                      onSelect={() => navigate('/renter/dashboard#support')}
                    >
                      <LifeBuoy className="mr-2 size-4" />
                      Support
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="my-2 bg-[#2C2F33]/12" />
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3 py-2 text-sm font-medium text-[#D85C2F] focus:bg-[#D85C2F]/14 focus:text-[#D85C2F]"
                      onSelect={onLogout}
                    >
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
              <Link to="/renter/dashboard" className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">Dashboard</Link>
              <Link to="/renter/bookings" className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">Requests</Link>
              <Link to="/renter/listings" className="inline-flex shrink-0 rounded-full border border-[#D85C2F]/38 bg-[#D85C2F]/16 px-3 py-1.5 text-xs font-medium tracking-wide text-[#D85C2F]">Listings</Link>
              <Link to="/renter/bookings" className="inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">Bookings</Link>
              <Link to="/renter/messages" className="relative inline-flex shrink-0 rounded-full border border-current/24 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide">
                Messages
                {unreadCount > 0 && (
                  <span className="absolute -right-2 -top-2 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-[#D85C2F] px-1 text-[9px] font-semibold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </nav>

        <section className="px-4 pt-36 sm:px-6 sm:pt-40">
          <div className="mx-auto w-[min(100%,1200px)]">
            <div className="rounded-[2.6rem] border border-[#2C2F33]/12 bg-white/78 p-6 shadow-[0_24px_58px_rgba(18,20,23,0.12)] backdrop-blur-xl sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-[#2C2F33]/64">Owner listing studio</p>
                  <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-[2.8rem]">
                    {isEditMode ? 'Update your listing' : 'List your car'}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm text-[#2C2F33]/74 sm:text-base">
                    Add complete details and upload at least {MIN_IMAGES} photos so rentees can book with confidence.
                  </p>
                  {!isEditMode && (
                    <>
                      <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-full border border-[#D85C2F]/28 bg-[#FFF7EF] px-3 py-2 text-xs font-semibold text-[#121417]">
                        <span className="rounded-full bg-[#D85C2F]/12 px-2.5 py-1 text-[#D85C2F]">
                          {listingDraftRestored ? 'Draft restored' : 'Autosaves locally'}
                        </span>
                        <span>
                          {formattedListingDraftSavedAt
                            ? `Last saved at ${formattedListingDraftSavedAt}`
                            : 'Vehicle details stay on this device if the internet drops.'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-[#2C2F33]/62">
                        Text, pricing, cargo specs, and features restore after a reconnect or refresh. Re-add photos after a full reload if needed.
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/renter/listings')}
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                  >
                    Back to listings
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/renter/dashboard#support')}
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D85C2F] bg-[#D85C2F] px-5 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417]"
                  >
                    Need help?
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="px-4 pb-20 pt-8 sm:px-6">
          <div className="mx-auto w-[min(100%,1200px)]">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-white/86 p-5 shadow-[0_20px_48px_rgba(18,20,23,0.1)] sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-2xl font-semibold">Photos</h2>
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${isImageCountValid ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-[#D85C2F]/34 bg-[#D85C2F]/12 text-[#D85C2F]'}`}>
                    {normalizedImages.length}/{MAX_IMAGES} images | minimum {MIN_IMAGES}
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  id="listing-images"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={onFileInputChange}
                />

                <div
                  onDragEnter={(event) => {
                    event.preventDefault();
                    if (!isProcessingImages) setIsDragActive(true);
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={(event) => {
                    event.preventDefault();
                    setIsDragActive(false);
                  }}
                  onDrop={onDrop}
                  className={`rounded-[1.6rem] border border-dashed p-6 transition-colors ${
                    isDragActive ? 'border-[#D85C2F] bg-[#D85C2F]/10' : 'border-[#2C2F33]/18 bg-[#FFF7EF]'
                  }`}
                >
                  <div className="flex flex-col items-center justify-center text-center">
                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#D85C2F]/16 text-[#D85C2F]">
                      <ImagePlus className="size-6" />
                    </div>
                    <p className="mt-4 text-base font-semibold text-[#121417]">Upload 3 to 6 car photos</p>
                    <p className="mt-2 text-sm text-[#2C2F33]/70">Drag and drop or choose photos from your device. First photo becomes the cover image.</p>
                    <button
                      type="button"
                      disabled={isProcessingImages || normalizedImages.length >= MAX_IMAGES}
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#2C2F33]/14 bg-white px-5 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {isProcessingImages ? (
                        <>
                          <LoaderCircle className="size-4 animate-spin" />
                          Processing images...
                        </>
                      ) : (
                        <>
                          <Upload className="size-4" />
                          Choose images
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {!!formData.images.length && (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {formData.images.map((image, index) => (
                      <article key={`${image.slice(0, 32)}-${index}`} className="overflow-hidden rounded-[1.4rem] border border-[#2C2F33]/12 bg-white">
                        <div className="relative h-40">
                          <img src={image} alt={`Listing ${index + 1}`} className="h-full w-full object-cover" loading="lazy" />
                          {index === 0 && (
                            <span className="absolute left-3 top-3 rounded-full border border-[#D85C2F]/36 bg-[#D85C2F]/86 px-2.5 py-1 text-[11px] font-semibold text-white">
                              Cover
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 px-3 py-3">
                          <p className="text-xs font-medium text-[#2C2F33]/72">Photo {index + 1}</p>
                          <div className="flex items-center gap-2">
                            {index > 0 && (
                              <button
                                type="button"
                                onClick={() => setCoverImage(index)}
                                className="inline-flex min-h-8 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-3 text-[11px] font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                              >
                                Make cover
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeImageAt(index)}
                              className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                              aria-label={`Remove photo ${index + 1}`}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {!isImageCountValid && (
                  <p className="mt-4 text-sm font-medium text-[#D85C2F]">At least {MIN_IMAGES} photos are required before saving this listing.</p>
                )}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-white/86 p-5 shadow-[0_20px_48px_rgba(18,20,23,0.1)] sm:p-6">
                  <h2 className="text-2xl font-semibold">Basic Information</h2>
                  <div className="mt-4 grid gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="make">Make *</Label>
                      <Input id="make" placeholder="Toyota" value={formData.make} onChange={(event) => updateField('make', event.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="model">Model *</Label>
                      <Input id="model" placeholder="Camry" value={formData.model} onChange={(event) => updateField('model', event.target.value)} required />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="year">Year *</Label>
                        <Input
                          id="year"
                          type="number"
                          min="1990"
                          max={new Date().getFullYear() + 1}
                          value={formData.year}
                          onChange={(event) => {
                            const nextYear = Number(event.target.value);
                            if (!Number.isNaN(nextYear)) updateField('year', nextYear);
                          }}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="pricePerDay">Price per day ($) *</Label>
                        <Input
                          id="pricePerDay"
                          type="number"
                          min="1"
                          step="0.01"
                          placeholder="68"
                          value={formData.pricePerDay}
                          onChange={(event) => updateField('pricePerDay', event.target.value)}
                          required
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-white/86 p-5 shadow-[0_20px_48px_rgba(18,20,23,0.1)] sm:p-6">
                  <h2 className="text-2xl font-semibold">Location</h2>
                  <div className="mt-4 grid gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="city">City *</Label>
                      <Input id="city" placeholder="Calgary" value={formData.city} onChange={(event) => updateField('city', event.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="location">Specific location *</Label>
                      <Input id="location" placeholder="Downtown, Beltline" value={formData.location} onChange={(event) => updateField('location', event.target.value)} required />
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-white/86 p-5 shadow-[0_20px_48px_rgba(18,20,23,0.1)] sm:p-6">
                <h2 className="text-2xl font-semibold">Vehicle Specifications</h2>
                <div className="mt-4 grid gap-4 md:grid-cols-4">
                  <div className="space-y-2">
                    <Label htmlFor="transmission">Transmission *</Label>
                    <Select value={formData.transmission} onValueChange={(value: 'automatic' | 'manual') => updateField('transmission', value)}>
                      <SelectTrigger id="transmission"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="automatic">Automatic</SelectItem>
                        <SelectItem value="manual">Manual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="fuelType">Fuel type *</Label>
                    <Select value={formData.fuelType} onValueChange={(value: 'petrol' | 'diesel' | 'electric' | 'hybrid') => updateField('fuelType', value)}>
                      <SelectTrigger id="fuelType"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="petrol">Petrol</SelectItem>
                        <SelectItem value="diesel">Diesel</SelectItem>
                        <SelectItem value="electric">Electric</SelectItem>
                        <SelectItem value="hybrid">Hybrid</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="seats">Seats *</Label>
                    <Input
                      id="seats"
                      type="number"
                      min="2"
                      max="9"
                      value={formData.seats}
                      onChange={(event) => {
                        const nextSeats = Number(event.target.value);
                        if (!Number.isNaN(nextSeats)) updateField('seats', nextSeats);
                      }}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="driverOption">Driver option *</Label>
                    <Select value={formData.driverOption} onValueChange={(value: DriverOption) => updateField('driverOption', value)}>
                      <SelectTrigger id="driverOption"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="both">With or without driver</SelectItem>
                        <SelectItem value="with">With driver only</SelectItem>
                        <SelectItem value="without">Without driver only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-white/86 p-5 shadow-[0_20px_48px_rgba(18,20,23,0.1)] sm:p-6">
                <h2 className="text-2xl font-semibold">Cargo & Dimensions</h2>
                <p className="mt-2 text-sm text-[#2C2F33]/72">
                  Add owner-provided trunk dimensions so renters can quickly match luggage and gear needs.
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {CARGO_PRESET_OPTIONS.map((preset) => {
                    const selected = isCargoPresetSelected(preset.suggested);
                    return (
                      <button
                        key={preset.preset}
                        type="button"
                        onClick={() => applyCargoPreset(preset.suggested)}
                        className={`inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-semibold transition duration-300 ${
                          selected
                            ? 'scale-[1.01] border-[#D85C2F]/45 bg-[#D85C2F]/10 text-[#D85C2F] shadow-[0_12px_24px_rgba(216,92,47,0.16)]'
                            : 'border-[#2C2F33]/14 bg-white text-[#121417] hover:border-[#D85C2F]/32 hover:bg-[#FFF7EF]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={!formData.make.trim() || !formData.model.trim() || isEstimating}
                    onClick={async () => {
                      setIsEstimating(true);
                      try {
                        const result = await estimateCargoFromVehicle({
                          make: formData.make.trim(),
                          model: formData.model.trim(),
                          year: formData.year,
                          seats: formData.seats,
                        });
                        applyCargoPreset(result);
                        if (result.source === 'fallback') {
                          toast.warning(`Used generic estimates for ${result.vehicleLabel} (AI unavailable: ${result.fallbackReason})`);
                        } else {
                          toast.success(`AI-estimated for ${result.vehicleLabel} — adjust if needed`);
                        }
                      } catch {
                        toast.error('Could not estimate cargo dimensions. Please enter them manually.');
                      } finally {
                        setIsEstimating(false);
                      }
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-dashed border-[#2C2F33]/20 bg-white px-4 text-xs font-semibold text-[#2C2F33]/72 transition duration-300 hover:border-[#D85C2F]/40 hover:bg-[#FFF7EF] hover:text-[#D85C2F] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#2C2F33]/20 disabled:hover:bg-white disabled:hover:text-[#2C2F33]/72"
                  >
                    {isEstimating ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    {isEstimating ? 'Estimating...' : 'Estimate from vehicle'}
                  </button>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-4">
                  <div className="space-y-2">
                    <Label htmlFor="cargoVolumeL">Cargo volume (L) *</Label>
                    <Input
                      id="cargoVolumeL"
                      type="number"
                      min={MIN_CARGO_VOLUME_L}
                      max={MAX_CARGO_VOLUME_L}
                      value={formData.cargoVolumeL}
                      onChange={(event) => {
                        const nextValue = Number(event.target.value);
                        if (!Number.isNaN(nextValue)) updateField('cargoVolumeL', nextValue);
                      }}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="trunkDepthCm">Trunk depth (cm) *</Label>
                    <Input
                      id="trunkDepthCm"
                      type="number"
                      min={MIN_DIMENSION_CM}
                      max={MAX_DIMENSION_CM}
                      value={formData.trunkDepthCm}
                      onChange={(event) => {
                        const nextValue = Number(event.target.value);
                        if (!Number.isNaN(nextValue)) updateField('trunkDepthCm', nextValue);
                      }}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="trunkWidthCm">Trunk width (cm) *</Label>
                    <Input
                      id="trunkWidthCm"
                      type="number"
                      min={MIN_DIMENSION_CM}
                      max={MAX_DIMENSION_CM}
                      value={formData.trunkWidthCm}
                      onChange={(event) => {
                        const nextValue = Number(event.target.value);
                        if (!Number.isNaN(nextValue)) updateField('trunkWidthCm', nextValue);
                      }}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="trunkHeightCm">Trunk height (cm) *</Label>
                    <Input
                      id="trunkHeightCm"
                      type="number"
                      min={MIN_DIMENSION_CM}
                      max={MAX_DIMENSION_CM}
                      value={formData.trunkHeightCm}
                      onChange={(event) => {
                        const nextValue = Number(event.target.value);
                        if (!Number.isNaN(nextValue)) updateField('trunkHeightCm', nextValue);
                      }}
                      required
                    />
                  </div>
                </div>

                <label className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-2 text-sm text-[#121417]">
                  <Checkbox
                    checked={formData.seatsFoldFlat}
                    onCheckedChange={(checked) => updateField('seatsFoldFlat', Boolean(checked))}
                  />
                  <span>Seats fold flat</span>
                </label>

                <p className="mt-3 text-xs text-[#2C2F33]/66">
                  Required ranges: {MIN_CARGO_VOLUME_L}-{MAX_CARGO_VOLUME_L}L cargo volume and {MIN_DIMENSION_CM}-{MAX_DIMENSION_CM} cm dimensions.
                </p>
              </div>

              <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-white/86 p-5 shadow-[0_20px_48px_rgba(18,20,23,0.1)] sm:p-6">
                <h2 className="text-2xl font-semibold">Description</h2>
                <div className="mt-4 space-y-2">
                  <Label htmlFor="description">Describe your car *</Label>
                  <Textarea
                    id="description"
                    rows={5}
                    placeholder="Describe condition, comfort, and anything rentees should know before booking."
                    value={formData.description}
                    onChange={(event) => updateField('description', event.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="rounded-[2rem] border border-[#2C2F33]/12 bg-white/86 p-5 shadow-[0_20px_48px_rgba(18,20,23,0.1)] sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-2xl font-semibold">Features</h2>
                  <button
                    type="button"
                    disabled={!formData.make.trim() || !formData.model.trim() || isEstimatingFeatures}
                    onClick={async () => {
                      setIsEstimatingFeatures(true);
                      try {
                        const result = await estimateFeaturesFromVehicle({
                          make: formData.make.trim(),
                          model: formData.model.trim(),
                          year: formData.year,
                          seats: formData.seats,
                        });
                        setFormData((prev) => ({ ...prev, features: result.features }));
                        if (result.source === 'fallback') {
                          toast.warning(`Used generic features for ${result.vehicleLabel} (AI unavailable: ${result.fallbackReason})`);
                        } else {
                          toast.success(`AI-estimated features for ${result.vehicleLabel} — adjust as needed`);
                        }
                      } catch {
                        toast.error('Could not estimate features. Please select them manually.');
                      } finally {
                        setIsEstimatingFeatures(false);
                      }
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-[#2C2F33]/20 bg-white px-3.5 text-xs font-semibold text-[#2C2F33]/72 transition duration-300 hover:border-[#D85C2F]/40 hover:bg-[#FFF7EF] hover:text-[#D85C2F] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#2C2F33]/20 disabled:hover:bg-white disabled:hover:text-[#2C2F33]/72"
                  >
                    {isEstimatingFeatures ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    {isEstimatingFeatures ? 'Estimating...' : 'Estimate from vehicle'}
                  </button>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {FEATURE_OPTIONS.map((feature) => (
                    <label key={feature} className="flex min-h-11 items-center gap-2 rounded-xl border border-[#2C2F33]/12 bg-[#FFF7EF] px-3 py-2 text-sm text-[#121417]">
                      <Checkbox checked={formData.features.includes(feature)} onCheckedChange={() => toggleFeature(feature)} />
                      <span>{feature}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D85C2F] bg-[#D85C2F] px-6 text-sm font-semibold text-white transition-colors hover:border-[#121417] hover:bg-[#121417] disabled:cursor-not-allowed disabled:border-[#2C2F33]/20 disabled:bg-[#2C2F33]/20 disabled:text-white/70"
                >
                  {isSaving ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    isEditMode ? 'Update listing' : 'Create listing'
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/renter/listings')}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2C2F33]/14 bg-white px-6 text-sm font-semibold text-[#121417] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export type CarRecordShape = {
  id: string;
  ownerId: string;
  ownerNameSnapshot: string;
  make: string;
  model: string;
  year: number;
  imageUrl: string;
  imageUrls: unknown;
  pricePerDay: string | number;
  location: string;
  city: string;
  transmission: string;
  fuelType: string;
  seats: number;
  driverOption: string | null;
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
  seatsFoldFlat: boolean;
  description: string;
  available: boolean;
  adminStatus?: string;
  adminStatusReason?: string;
  featuredByAdmin?: boolean;
  features: unknown;
  createdAt: Date;
  updatedAt?: Date;
};

export function mapCarRecordToApiCar(car: CarRecordShape, ownerName = car.ownerNameSnapshot) {
  return {
    id: car.id,
    ownerId: car.ownerId,
    ownerName,
    make: car.make,
    model: car.model,
    year: car.year,
    imageUrl: car.imageUrl,
    imageUrls: toStringArray(car.imageUrls),
    pricePerDay: Number(car.pricePerDay),
    location: car.location,
    city: car.city,
    transmission: car.transmission,
    fuelType: car.fuelType,
    seats: car.seats,
    driverOption: car.driverOption ?? undefined,
    cargoVolumeL: car.cargoVolumeL,
    trunkDepthCm: car.trunkDepthCm,
    trunkWidthCm: car.trunkWidthCm,
    trunkHeightCm: car.trunkHeightCm,
    seatsFoldFlat: car.seatsFoldFlat,
    description: car.description,
    available: car.available,
    adminStatus: car.adminStatus ?? 'approved',
    adminStatusReason: car.adminStatusReason ?? '',
    featuredByAdmin: car.featuredByAdmin ?? false,
    features: toStringArray(car.features),
    createdAt: car.createdAt.toISOString(),
    ...(car.updatedAt ? { updatedAt: car.updatedAt.toISOString() } : {}),
  };
}

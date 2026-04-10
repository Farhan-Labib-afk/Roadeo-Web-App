// Type definitions for Roadeo application

export type UserRole = 'renter' | 'rentee' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type AdminListingStatus = 'approved' | 'review' | 'hidden';
export type DriverOption = 'with' | 'without' | 'both';
export type CargoPreset = 'carry_on_2' | 'suitcase_large_3' | 'stroller';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  accountStatus?: AccountStatus;
  accountStatusReason?: string;
  phone?: string;
  createdAt: string;
}

export interface Car {
  id: string;
  ownerId: string;
  ownerName: string;
  make: string;
  model: string;
  year: number;
  imageUrl: string;
  imageUrls?: string[];
  pricePerDay: number;
  location: string;
  city: string;
  transmission: 'automatic' | 'manual';
  fuelType: 'petrol' | 'diesel' | 'electric' | 'hybrid';
  seats: number;
  driverOption?: DriverOption;
  cargoVolumeL: number;
  trunkDepthCm: number;
  trunkWidthCm: number;
  trunkHeightCm: number;
  seatsFoldFlat: boolean;
  description: string;
  available: boolean;
  adminStatus?: AdminListingStatus;
  adminStatusReason?: string;
  featuredByAdmin?: boolean;
  features: string[];
  createdAt: string;
}

export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'completed' | 'cancelled';

export interface Booking {
  id: string;
  carId: string;
  car?: Car;
  renteeId: string;
  renteeName: string;
  renteeEmail: string;
  ownerId: string;
  startDate: string;
  endDate: string;
  totalPrice: number;
  status: BookingStatus;
  message?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  receiverId: string;
  receiverName: string;
  content: string;
  bookingId?: string;
  carId?: string;
  read: boolean;
  createdAt: string;
}

export interface Review {
  id: string;
  bookingId: string;
  reviewerId: string;
  reviewerName: string;
  reviewedUserId: string;
  carId: string;
  rating: number;
  comment: string;
  createdAt: string;
  carTitle?: string;
}

export interface Conversation {
  id: string;
  participants: {
    renterId: string;
    renterName: string;
    renteeId: string;
    renteeName: string;
  };
  carId: string;
  carInfo: string;
  lastMessage?: Message;
  unreadCount: number;
  updatedAt: string;
}

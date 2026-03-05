import type { Booking, Car, Conversation, Message, User, UserRole } from "../types";

export const STORAGE_KEYS = {
  users: "roadeo_users",
  user: "roadeo_user",
  cars: "roadeo_cars",
  bookings: "roadeo_bookings",
  messages: "roadeo_messages",
} as const;

const seedUsers: User[] = [
  {
    id: "user_1",
    email: "sarah@example.com",
    name: "Sarah Johnson",
    role: "renter",
    phone: "+1 555-0123",
    createdAt: "2026-01-15T10:00:00Z",
  },
  {
    id: "user_2",
    email: "alex@example.com",
    name: "Alex Chen",
    role: "rentee",
    phone: "+1 555-0456",
    createdAt: "2026-02-01T14:30:00Z",
  },
];

const seedCars: Car[] = [
  {
    id: "car_1",
    ownerId: "user_1",
    ownerName: "Sarah Johnson",
    make: "Toyota",
    model: "Camry",
    year: 2022,
    imageUrl:
      "https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=1200&q=80",
    imageUrls: [
      "https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=1200&q=80",
    ],
    pricePerDay: 49,
    location: "Downtown Calgary, Beltline",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "petrol",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 430,
    trunkDepthCm: 92,
    trunkWidthCm: 104,
    trunkHeightCm: 50,
    seatsFoldFlat: false,
    description: "Comfortable city sedan for Calgary commutes and weekend trips across Alberta.",
    available: true,
    features: ["Bluetooth", "Backup Camera", "USB Charging", "Air Conditioning"],
    createdAt: "2026-02-10T08:00:00Z",
  },
  {
    id: "car_2",
    ownerId: "user_1",
    ownerName: "Sarah Johnson",
    make: "Honda",
    model: "CR-V",
    year: 2023,
    imageUrl:
      "https://images.unsplash.com/photo-1645099383164-319a0925f8bc?q=80&w=1170&auto=format&fit=crop",
    imageUrls: [
      "https://images.unsplash.com/photo-1645099383164-319a0925f8bc?q=80&w=1170&auto=format&fit=crop",
    ],
    pricePerDay: 68,
    location: "Kensington, Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "with",
    cargoVolumeL: 560,
    trunkDepthCm: 102,
    trunkWidthCm: 118,
    trunkHeightCm: 58,
    seatsFoldFlat: true,
    description: "Balanced SUV for city driving, Banff day trips, and family routes.",
    available: true,
    features: ["All-Wheel Drive", "Apple CarPlay", "Heated Seats", "Sunroof"],
    createdAt: "2026-02-15T10:30:00Z",
  },
  {
    id: "car_3",
    ownerId: "mock_owner_1",
    ownerName: "Michael Brown",
    make: "Volkswagen",
    model: "Golf",
    year: 2021,
    imageUrl:
      "https://images.unsplash.com/photo-1571388429034-9ce53dbf0047?q=80&w=1170&auto=format&fit=crop",
    imageUrls: [
      "https://images.unsplash.com/photo-1571388429034-9ce53dbf0047?q=80&w=1170&auto=format&fit=crop",
    ],
    pricePerDay: 44,
    location: "17th Ave SW, Calgary",
    city: "Calgary",
    transmission: "manual",
    fuelType: "petrol",
    seats: 5,
    driverOption: "without",
    cargoVolumeL: 380,
    trunkDepthCm: 82,
    trunkWidthCm: 98,
    trunkHeightCm: 46,
    seatsFoldFlat: true,
    description: "Compact hatchback ideal for inner-city Calgary routes and quick errands.",
    available: true,
    features: ["Bluetooth", "USB Charging", "Sport Mode"],
    createdAt: "2026-01-20T14:00:00Z",
  },
  {
    id: "car_4",
    ownerId: "mock_owner_2",
    ownerName: "Emily Davis",
    make: "Tesla",
    model: "Model 3",
    year: 2024,
    imageUrl:
      "https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop",
    imageUrls: [
      "https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop",
    ],
    pricePerDay: 92,
    location: "East Village, Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "electric",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 542,
    trunkDepthCm: 95,
    trunkWidthCm: 110,
    trunkHeightCm: 50,
    seatsFoldFlat: true,
    description: "Premium EV with smooth acceleration and ideal range for Alberta highways.",
    available: true,
    features: ["Autopilot", "Premium Sound", "Glass Roof", "Fast Charging"],
    createdAt: "2026-02-05T12:00:00Z",
  },
];

const seedBookings: Booking[] = [
  {
    id: "seed_pending_booking_user_1",
    carId: "car_1",
    renteeId: "user_2",
    renteeName: "Alex Chen",
    renteeEmail: "alex@example.com",
    ownerId: "user_1",
    startDate: "2026-03-12T09:00:00Z",
    endDate: "2026-03-15T18:00:00Z",
    totalPrice: 147,
    status: "pending",
    message: "Can I pick up around 9 AM?",
    createdAt: "2026-03-01T10:00:00Z",
    updatedAt: "2026-03-01T10:00:00Z",
  },
];

const seedMessages: Message[] = [
  {
    id: "seed_msg_1",
    conversationId: "conv_seed_owner_rentee",
    senderId: "user_2",
    senderName: "Alex Chen",
    senderRole: "rentee",
    receiverId: "user_1",
    receiverName: "Sarah Johnson",
    bookingId: "seed_pending_booking_user_1",
    carId: "car_1",
    content: "Hi Sarah, is 9 AM pickup still okay?",
    read: false,
    createdAt: "2026-03-01T10:05:00Z",
  },
];

function parseArrayFromStorage<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function oppositeRole(role: UserRole): UserRole {
  return role === "renter" ? "rentee" : "renter";
}

function isParticipantForRole(message: Message, userId: string, activeRole?: UserRole): boolean {
  if (!activeRole) {
    return message.senderId === userId || message.receiverId === userId;
  }

  if (message.senderId === userId) {
    return message.senderRole === activeRole;
  }

  if (message.receiverId === userId) {
    return oppositeRole(message.senderRole) === activeRole;
  }

  return false;
}

export function initializeMockData(): void {
  const users = parseArrayFromStorage<User>(STORAGE_KEYS.users);
  if (users.length === 0) {
    localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(seedUsers));
  }

  const cars = parseArrayFromStorage<Car>(STORAGE_KEYS.cars);
  if (cars.length === 0) {
    localStorage.setItem(STORAGE_KEYS.cars, JSON.stringify(seedCars));
  }

  const bookings = parseArrayFromStorage<Booking>(STORAGE_KEYS.bookings);
  if (bookings.length === 0) {
    localStorage.setItem(STORAGE_KEYS.bookings, JSON.stringify(seedBookings));
  }

  const messages = parseArrayFromStorage<Message>(STORAGE_KEYS.messages);
  if (messages.length === 0) {
    localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(seedMessages));
  }
}

export function getCars(): Car[] {
  return parseArrayFromStorage<Car>(STORAGE_KEYS.cars);
}

export function getCarById(id: string): Car | undefined {
  return getCars().find((car) => car.id === id);
}

export function saveCar(car: Car): void {
  const cars = getCars();
  const existingIndex = cars.findIndex((current) => current.id === car.id);

  if (existingIndex >= 0) {
    cars[existingIndex] = car;
  } else {
    cars.push(car);
  }

  localStorage.setItem(STORAGE_KEYS.cars, JSON.stringify(cars));
}

export function deleteCar(id: string): void {
  const filteredCars = getCars().filter((car) => car.id !== id);
  localStorage.setItem(STORAGE_KEYS.cars, JSON.stringify(filteredCars));
}

export function getBookings(): Booking[] {
  return parseArrayFromStorage<Booking>(STORAGE_KEYS.bookings);
}

export function saveBooking(booking: Booking): void {
  const bookings = getBookings();
  const existingIndex = bookings.findIndex((current) => current.id === booking.id);

  if (existingIndex >= 0) {
    bookings[existingIndex] = booking;
  } else {
    bookings.push(booking);
  }

  localStorage.setItem(STORAGE_KEYS.bookings, JSON.stringify(bookings));
}

export function getMessages(): Message[] {
  return parseArrayFromStorage<Message>(STORAGE_KEYS.messages);
}

export function getConversations(userId: string, activeRole?: UserRole): Conversation[] {
  const messages = getMessages();
  const cars = getCars();
  const conversations = new Map<string, Conversation>();

  messages.forEach((message) => {
    if (!isParticipantForRole(message, userId, activeRole)) {
      return;
    }

    const existingConversation = conversations.get(message.conversationId);
    if (!existingConversation) {
      const car = cars.find((currentCar) => currentCar.id === message.carId);
      const conversation: Conversation = {
        id: message.conversationId,
        participants: {
          renterId: message.senderRole === "renter" ? message.senderId : message.receiverId,
          renterName: message.senderRole === "renter" ? message.senderName : message.receiverName,
          renteeId: message.senderRole === "rentee" ? message.senderId : message.receiverId,
          renteeName:
            message.senderRole === "rentee" ? message.senderName : message.receiverName,
        },
        carId: message.carId ?? "",
        carInfo: car ? `${car.make} ${car.model} ${car.year}` : "Unknown Car",
        lastMessage: message,
        unreadCount: 0,
        updatedAt: message.createdAt,
      };
      conversations.set(message.conversationId, conversation);
      return;
    }

    if (new Date(message.createdAt) > new Date(existingConversation.updatedAt)) {
      existingConversation.lastMessage = message;
      existingConversation.updatedAt = message.createdAt;
    }
  });

  conversations.forEach((conversation) => {
    conversation.unreadCount = messages.filter(
      (message) =>
        message.conversationId === conversation.id &&
        message.receiverId === userId &&
        !message.read &&
        isParticipantForRole(message, userId, activeRole),
    ).length;
  });

  return Array.from(conversations.values()).sort(
    (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );
}

export function getConversationMessages(conversationId: string): Message[] {
  return getMessages()
    .filter((message) => message.conversationId === conversationId)
    .sort((left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime());
}

export function saveMessage(message: Message): void {
  const messages = getMessages();
  messages.push(message);
  localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(messages));
}

export function markMessagesAsRead(conversationId: string, userId: string): void {
  const updatedMessages = getMessages().map((message) =>
    message.conversationId === conversationId && message.receiverId === userId
      ? { ...message, read: true }
      : message,
  );
  localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(updatedMessages));
}

export function getOrCreateConversationId(
  renterId: string,
  renteeId: string,
  carId: string,
): string {
  const existingConversation = getMessages().find(
    (message) =>
      message.carId === carId &&
      ((message.senderId === renterId && message.receiverId === renteeId) ||
        (message.senderId === renteeId && message.receiverId === renterId)),
  );

  if (existingConversation) {
    return existingConversation.conversationId;
  }

  return `conv_${carId}_${Date.now()}`;
}

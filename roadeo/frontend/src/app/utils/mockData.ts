
import type { Car, Booking, User } from '../types'; // type
import type { Message, Conversation, UserRole } from '../types';
import { inferCargoSpecsFromCar, sanitizeCargoSpecs, type CargoSpecs } from './cargoFit';

export const STORAGE_KEYS = {
  users: 'roadeo_users',
  user: 'roadeo_user',
  cars: 'roadeo_cars',
  bookings: 'roadeo_bookings',
  messages: 'roadeo_messages',
} as const;

type CargoFieldKeys = 'cargoVolumeL' | 'trunkDepthCm' | 'trunkWidthCm' | 'trunkHeightCm' | 'seatsFoldFlat';
type CarSeedInput = Omit<Car, CargoFieldKeys> & Partial<Pick<Car, CargoFieldKeys>>;

const SEED_CARGO_BY_ID: Record<string, CargoSpecs> = {
  car_1: { cargoVolumeL: 430, trunkDepthCm: 92, trunkWidthCm: 104, trunkHeightCm: 50, seatsFoldFlat: false },
  car_2: { cargoVolumeL: 560, trunkDepthCm: 102, trunkWidthCm: 118, trunkHeightCm: 58, seatsFoldFlat: true },
  car_3: { cargoVolumeL: 380, trunkDepthCm: 82, trunkWidthCm: 98, trunkHeightCm: 46, seatsFoldFlat: true },
  car_4: { cargoVolumeL: 542, trunkDepthCm: 95, trunkWidthCm: 110, trunkHeightCm: 50, seatsFoldFlat: true },
  car_5: { cargoVolumeL: 480, trunkDepthCm: 90, trunkWidthCm: 104, trunkHeightCm: 48, seatsFoldFlat: false },
  car_6: { cargoVolumeL: 915, trunkDepthCm: 125, trunkWidthCm: 132, trunkHeightCm: 64, seatsFoldFlat: true },
  car_7: { cargoVolumeL: 522, trunkDepthCm: 105, trunkWidthCm: 114, trunkHeightCm: 57, seatsFoldFlat: true },
  car_8: { cargoVolumeL: 760, trunkDepthCm: 132, trunkWidthCm: 140, trunkHeightCm: 62, seatsFoldFlat: true },
  car_9: { cargoVolumeL: 402, trunkDepthCm: 88, trunkWidthCm: 102, trunkHeightCm: 48, seatsFoldFlat: false },
  car_10: { cargoVolumeL: 595, trunkDepthCm: 110, trunkWidthCm: 122, trunkHeightCm: 60, seatsFoldFlat: true },
  car_11: { cargoVolumeL: 520, trunkDepthCm: 100, trunkWidthCm: 116, trunkHeightCm: 56, seatsFoldFlat: true },
  car_12: { cargoVolumeL: 560, trunkDepthCm: 102, trunkWidthCm: 118, trunkHeightCm: 58, seatsFoldFlat: true },
  car_13: { cargoVolumeL: 410, trunkDepthCm: 87, trunkWidthCm: 101, trunkHeightCm: 47, seatsFoldFlat: false },
  car_14: { cargoVolumeL: 520, trunkDepthCm: 100, trunkWidthCm: 115, trunkHeightCm: 56, seatsFoldFlat: true },
  car_15: { cargoVolumeL: 580, trunkDepthCm: 106, trunkWidthCm: 118, trunkHeightCm: 58, seatsFoldFlat: true },
  car_16: { cargoVolumeL: 722, trunkDepthCm: 118, trunkWidthCm: 128, trunkHeightCm: 62, seatsFoldFlat: true },
  seed_owner_car_1: { cargoVolumeL: 540, trunkDepthCm: 102, trunkWidthCm: 116, trunkHeightCm: 58, seatsFoldFlat: true },
};

function withCargoSpecs(car: CarSeedInput): Car {
  const fallback = SEED_CARGO_BY_ID[car.id] || inferCargoSpecsFromCar(car);
  const normalized = sanitizeCargoSpecs(
    {
      cargoVolumeL: car.cargoVolumeL,
      trunkDepthCm: car.trunkDepthCm,
      trunkWidthCm: car.trunkWidthCm,
      trunkHeightCm: car.trunkHeightCm,
      seatsFoldFlat: car.seatsFoldFlat,
    },
    fallback
  );

  return {
    ...car,
    ...normalized,
  };
}

function withCargoSpecsForCars(cars: CarSeedInput[]): Car[] {
  return cars.map((car) => withCargoSpecs(car));
}

export const initializeMockData = () => {
  // Initialize mock users
  const existingUsers = localStorage.getItem('roadeo_users');
  if (!existingUsers) {
    const mockUsers: User[] = [
      {
        id: 'user_1',
        email: 'sarah@example.com',
        name: 'Sarah Johnson',
        role: 'renter',
        phone: '+1 555-0123',
        createdAt: '2026-01-15T10:00:00Z',
      },
      {
        id: 'user_2',
        email: 'alex@example.com',
        name: 'Alex Chen',
        role: 'rentee',
        phone: '+1 555-0456',
        createdAt: '2026-02-01T14:30:00Z',
      },
    ];
    localStorage.setItem('roadeo_users', JSON.stringify(mockUsers));
  }

  // Initialize mock cars
  const existingCars = localStorage.getItem('roadeo_cars');
  const albertaSeedCars: Car[] = withCargoSpecsForCars([
    {
      id: 'car_1',
      ownerId: 'user_1',
      ownerName: 'Sarah Johnson',
      make: 'Toyota',
      model: 'Camry',
      year: 2022,
      imageUrl:
        'https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=1200&q=80',
      pricePerDay: 49,
      location: 'Downtown Calgary, Beltline',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'Comfortable city sedan for Calgary commutes and weekend trips across Alberta.',
      available: true,
      features: ['Bluetooth', 'Backup Camera', 'USB Charging', 'Air Conditioning'],
      createdAt: '2026-02-10T08:00:00Z',
    },
    {
      id: 'car_2',
      ownerId: 'user_1',
      ownerName: 'Sarah Johnson',
      make: 'Honda',
      model: 'CR-V',
      year: 2023,
      imageUrl:
        'https://images.unsplash.com/photo-1645099383164-319a0925f8bc?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      pricePerDay: 68,
      location: 'Kensington, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      description: 'Balanced SUV for city driving, Banff day trips, and family routes.',
      available: true,
      features: ['All-Wheel Drive', 'Apple CarPlay', 'Heated Seats', 'Sunroof', 'Parking Sensors'],
      createdAt: '2026-02-15T10:30:00Z',
    },
    {
      id: 'car_3',
      ownerId: 'mock_owner_1',
      ownerName: 'Michael Brown',
      make: 'Volkswagen',
      model: 'Golf',
      year: 2021,
      imageUrl:
        'https://images.unsplash.com/photo-1571388429034-9ce53dbf0047?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1571388429034-9ce53dbf0047?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 44,
      location: '17th Ave SW, Calgary',
      city: 'Calgary',
      transmission: 'manual',
      fuelType: 'petrol',
      seats: 5,
      description: 'Compact hatchback ideal for inner-city Calgary routes and quick errands.',
      available: true,
      features: ['Bluetooth', 'USB Charging', 'Sport Mode'],
      createdAt: '2026-01-20T14:00:00Z',
    },
    {
      id: 'car_4',
      ownerId: 'mock_owner_2',
      ownerName: 'Emily Davis',
      make: 'Tesla',
      model: 'Model 3',
      year: 2024,
      imageUrl:
        'https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 92,
      location: 'East Village, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'electric',
      seats: 5,
      description: 'Premium EV with smooth acceleration and ideal range for Alberta highways.',
      available: true,
      features: ['Autopilot', 'Premium Sound', 'Glass Roof', 'Fast Charging', 'Mobile App Control'],
      createdAt: '2026-02-05T12:00:00Z',
    },
    {
      id: 'car_5',
      ownerId: 'mock_owner_3',
      ownerName: 'David Wilson',
      make: 'BMW',
      model: 'M3',
      year: 2023,
      imageUrl:
        'https://images.unsplash.com/photo-1616455263449-0bd3aac04029?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1616455263449-0bd3aac04029?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 128,
      location: 'Mission, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 4,
      description: 'High-performance sports sedan built for spirited drives and premium comfort.',
      available: true,
      features: ['Sport Suspension', 'Premium Leather', 'M Sport Package', 'Harman Kardon Audio'],
      createdAt: '2026-02-12T16:00:00Z',
    },
    {
      id: 'car_6',
      ownerId: 'mock_owner_4',
      ownerName: 'Lisa Martinez',
      make: 'Chrysler',
      model: 'Pacifica',
      year: 2022,
      imageUrl:
        'https://images.unsplash.com/photo-1698095421420-1f928d67e0a5?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1698095421420-1f928d67e0a5?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 79,
      location: 'Bridgeland, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 7,
      description: 'Family-focused minivan with roomy seating for airport and mountain runs.',
      available: true,
      features: ['Rear Entertainment', 'Power Sliding Doors', 'Tri-Zone Climate', 'Parking Sensors'],
      createdAt: '2026-01-28T11:00:00Z',
    },
    {
      id: 'car_7',
      ownerId: 'mock_owner_5',
      ownerName: 'Noah Patel',
      make: 'Subaru',
      model: 'Outback',
      year: 2022,
      imageUrl:
        'https://images.unsplash.com/photo-1632995100596-6e4d13bc0a7a?q=80&w=1074&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1632995100596-6e4d13bc0a7a?q=80&w=1074&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 74,
      location: 'Banff Trail, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'All-weather wagon built for city use and mountain getaway routes.',
      available: true,
      features: ['AWD', 'Roof Rails', 'Apple CarPlay', 'Adaptive Cruise Control'],
      createdAt: '2026-02-03T09:20:00Z',
    },
    {
      id: 'car_8',
      ownerId: 'mock_owner_6',
      ownerName: 'Priya Singh',
      make: 'Ford',
      model: 'F-150',
      year: 2021,
      imageUrl:
        'https://images.unsplash.com/photo-1673734582668-48c01579432b?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1673734582668-48c01579432b?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 88,
      location: 'Airdrie North',
      city: 'Airdrie',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'Durable pickup for work gear, road trips, and longer Alberta drives.',
      available: true,
      features: ['4x4', 'Tow Package', 'Bluetooth', 'Backup Camera'],
      createdAt: '2026-02-06T10:00:00Z',
    },
    {
      id: 'car_9',
      ownerId: 'mock_owner_7',
      ownerName: 'Ethan Clark',
      make: 'Hyundai',
      model: 'Elantra',
      year: 2023,
      imageUrl:
        'https://images.unsplash.com/photo-1707325653284-49057765e44c?q=80&w=1074&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1707325653284-49057765e44c?q=80&w=1074&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 46,
      location: 'ICE District, Edmonton',
      city: 'Edmonton',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'Efficient sedan with low daily cost and easy urban handling.',
      available: true,
      features: ['Lane Assist', 'Bluetooth', 'USB-C Charging', 'Heated Seats'],
      createdAt: '2026-02-04T13:00:00Z',
    },
    {
      id: 'car_10',
      ownerId: 'mock_owner_8',
      ownerName: 'Olivia Roberts',
      make: 'Kia',
      model: 'Telluride',
      year: 2024,
      imageUrl:
        'https://images.unsplash.com/photo-1651041940745-9f04e2f72a1a?q=80&w=2071&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1651041940745-9f04e2f72a1a?q=80&w=2071&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 97,
      location: 'Canmore Town Centre',
      city: 'Canmore',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 7,
      description: 'Large SUV for group travel, ski weekends, and luggage-heavy trips.',
      available: true,
      features: ['AWD', '3rd Row Seating', 'Apple CarPlay', 'Panoramic Roof'],
      createdAt: '2026-02-01T11:10:00Z',
    },
    {
      id: 'car_11',
      ownerId: 'mock_owner_9',
      ownerName: 'Lucas Green',
      make: 'Nissan',
      model: 'Rogue',
      year: 2022,
      imageUrl:
        'https://images.unsplash.com/photo-1630861825105-cefce2a4720a?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1630861825105-cefce2a4720a?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 63,
      location: 'Red Deer North',
      city: 'Red Deer',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'Practical crossover with comfortable seating and smooth long-drive manners.',
      available: true,
      features: ['AWD', 'Blind Spot Monitor', 'Remote Start', 'Backup Camera'],
      createdAt: '2026-01-30T15:45:00Z',
    },
    {
      id: 'car_12',
      ownerId: 'mock_owner_10',
      ownerName: 'Maya Thompson',
      make: 'Jeep',
      model: 'Wrangler',
      year: 2021,
      imageUrl:
        'https://images.unsplash.com/photo-1506015391300-4802dc74de2e?q=80&w=1259&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1506015391300-4802dc74de2e?q=80&w=1259&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 90,
      location: 'Banff Avenue',
      city: 'Banff',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'Adventure-ready SUV for scenic routes and weekend outdoor plans.',
      available: true,
      features: ['4x4', 'Removable Top', 'Navigation', 'All-Terrain Tires'],
      createdAt: '2026-02-07T08:40:00Z',
    },
    {
      id: 'car_13',
      ownerId: 'mock_owner_11',
      ownerName: 'Daniel Lee',
      make: 'Mazda',
      model: 'Mazda3',
      year: 2024,
      imageUrl:
        'https://images.unsplash.com/photo-1599491143816-8c1ea12a4e06?q=80&w=1259&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1599491143816-8c1ea12a4e06?q=80&w=1259&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 52,
      location: 'University District, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'Modern compact with premium interior and responsive city performance.',
      available: true,
      features: ['Apple CarPlay', 'Radar Cruise', 'Blind Spot Monitor', 'Heated Seats'],
      createdAt: '2026-02-11T10:10:00Z',
    },
    {
      id: 'car_14',
      ownerId: 'mock_owner_12',
      ownerName: 'Ava Nguyen',
      make: 'Audi',
      model: 'Q5',
      year: 2023,
      imageUrl:
        'https://images.unsplash.com/photo-1605494540548-deb0474f970a?q=80&w=733&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1605494540548-deb0474f970a?q=80&w=733&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 110,
      location: 'Aspen Woods, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 5,
      description: 'Luxury SUV with refined ride quality and premium comfort for longer trips.',
      available: true,
      features: ['Quattro AWD', 'Leather Seats', 'Premium Audio', 'Panoramic Sunroof'],
      createdAt: '2026-02-08T12:35:00Z',
    },
    {
      id: 'car_15',
      ownerId: 'mock_owner_13',
      ownerName: 'Henry Wilson',
      make: 'Toyota',
      model: 'RAV4',
      year: 2023,
      imageUrl:
        'https://images.unsplash.com/photo-1706509234538-9831b1b33d66?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1706509234538-9831b1b33d66?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 72,
      location: 'Okotoks Olde Towne',
      city: 'Okotoks',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      description: 'Hybrid SUV that balances fuel savings with comfort on Alberta roads.',
      available: true,
      features: ['Hybrid Drive', 'Adaptive Cruise', 'Apple CarPlay', 'Lane Keep Assist'],
      createdAt: '2026-02-09T17:20:00Z',
    },
    {
      id: 'car_16',
      ownerId: 'mock_owner_14',
      ownerName: 'Zoe Carter',
      make: 'Chevrolet',
      model: 'Tahoe',
      year: 2022,
      imageUrl:
        'https://images.unsplash.com/photo-1758218921385-375f487730bd?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      imageUrls: [
        'https://images.unsplash.com/photo-1758218921385-375f487730bd?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
      ],
      pricePerDay: 115,
      location: 'Lethbridge Westside',
      city: 'Lethbridge',
      transmission: 'automatic',
      fuelType: 'petrol',
      seats: 8,
      description: 'Large SUV with space for family, gear, and longer cross-province routes.',
      available: true,
      features: ['8 Seats', 'AWD', 'Large Cargo Space', 'Parking Assist'],
      createdAt: '2026-02-02T14:55:00Z',
    },
  ]);

  const parsedCarsRaw: CarSeedInput[] = existingCars ? JSON.parse(existingCars) : [];
  const parsedCars: Car[] = withCargoSpecsForCars(parsedCarsRaw);
  const seedCarsById = new Map(albertaSeedCars.map((car) => [car.id, car]));
  const hasCompleteAlbertaSeed = albertaSeedCars.every((seedCar) => {
    const existingCar = parsedCars.find((car) => car.id === seedCar.id);
    return existingCar && existingCar.city === seedCar.city;
  });

  const galleryPool = [
    'https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1551830820-330a71b99659?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1549399542-7e82138f17c0?auto=format&fit=crop&w=1200&q=80',
  ];

  const withGalleryImages = (cars: Car[]): Car[] => {
    return cars.map((car, index) => {
      const fallbackPrimary = galleryPool[index % galleryPool.length];
      const primaryImage = (car.imageUrl || fallbackPrimary).trim();
      const existingImages = (car.imageUrls ?? [])
        .map((url) => url?.trim())
        .filter((url): url is string => Boolean(url));

      // If a car already has explicit gallery images, keep them as-is.
      if (existingImages.length > 0) {
        const mergedExisting = Array.from(new Set([primaryImage, ...existingImages]));
        return { ...car, imageUrl: primaryImage, imageUrls: mergedExisting };
      }

      const hasMultiImages = index % 2 === 0;
      if (!hasMultiImages) {
        return { ...car, imageUrl: primaryImage, imageUrls: [primaryImage] };
      }

      const second = galleryPool[index % galleryPool.length];
      const third = galleryPool[(index + 2) % galleryPool.length];
      const imageUrls = Array.from(new Set([primaryImage, second, third]));
      return { ...car, imageUrl: primaryImage, imageUrls };
    });
  };

  if (!existingCars || !hasCompleteAlbertaSeed) {
    const preservedCustomCars = parsedCars.filter((car) => !seedCarsById.has(car.id));
    const mergedCars = [...albertaSeedCars, ...preservedCustomCars];
    localStorage.setItem('roadeo_cars', JSON.stringify(withGalleryImages(mergedCars)));
  }

  // Ensure there is at least one owner listing for renter demo user (user_1)
  const carsJson = localStorage.getItem('roadeo_cars');
  const carsBeforeGalleryPassRaw: CarSeedInput[] = carsJson ? JSON.parse(carsJson) : [];
  const carsBeforeGalleryPass: Car[] = withCargoSpecsForCars(carsBeforeGalleryPassRaw);
  const carsAfterGalleryPass = withGalleryImages(carsBeforeGalleryPass);
  if (JSON.stringify(carsAfterGalleryPass) !== JSON.stringify(carsBeforeGalleryPassRaw)) {
    localStorage.setItem('roadeo_cars', JSON.stringify(carsAfterGalleryPass));
  }

  const normalizedCarsJson = localStorage.getItem('roadeo_cars');
  const carsRaw: CarSeedInput[] = normalizedCarsJson ? JSON.parse(normalizedCarsJson) : [];
  const cars: Car[] = withCargoSpecsForCars(carsRaw);

  // Keep seed images in sync for existing local data.
  const seedImageByCarId: Record<string, string> = {
    car_3: 'https://images.unsplash.com/photo-1571388429034-9ce53dbf0047?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_4: 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_5: 'https://images.unsplash.com/photo-1616455263449-0bd3aac04029?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_6: 'https://images.unsplash.com/photo-1698095421420-1f928d67e0a5?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_7: 'https://images.unsplash.com/photo-1632995100596-6e4d13bc0a7a?q=80&w=1074&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_8: 'https://images.unsplash.com/photo-1673734582668-48c01579432b?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_9: 'https://images.unsplash.com/photo-1707325653284-49057765e44c?q=80&w=1074&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_10: 'https://images.unsplash.com/photo-1651041940745-9f04e2f72a1a?q=80&w=2071&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_11: 'https://images.unsplash.com/photo-1630861825105-cefce2a4720a?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_12: 'https://images.unsplash.com/photo-1506015391300-4802dc74de2e?q=80&w=1259&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_13: 'https://images.unsplash.com/photo-1599491143816-8c1ea12a4e06?q=80&w=1259&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_14: 'https://images.unsplash.com/photo-1605494540548-deb0474f970a?q=80&w=733&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_15: 'https://images.unsplash.com/photo-1706509234538-9831b1b33d66?q=80&w=1171&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
    car_16: 'https://images.unsplash.com/photo-1758218921385-375f487730bd?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
  };

  let didUpdateSeedImages = false;
  const migratedCars = cars.map((car) => {
    const targetImageUrl = seedImageByCarId[car.id];
    const sportageSeedImage =
      car.id.startsWith('seed_owner_car_') && car.make === 'Kia' && car.model === 'Sportage'
        ? 'https://images.unsplash.com/photo-1688893288248-3338b8491a46?q=80&w=741&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D'
        : null;
    const resolvedImageUrl = targetImageUrl ?? sportageSeedImage;
    if (!resolvedImageUrl) return car;

    const nextImageUrls = [resolvedImageUrl];
    const imageUnchanged =
      car.imageUrl === resolvedImageUrl &&
      Array.isArray(car.imageUrls) &&
      car.imageUrls.length === 1 &&
      car.imageUrls[0] === resolvedImageUrl;

    if (imageUnchanged) return car;

    didUpdateSeedImages = true;
    return {
      ...car,
      imageUrl: resolvedImageUrl,
      imageUrls: nextImageUrls,
    };
  });

  if (didUpdateSeedImages) {
    localStorage.setItem('roadeo_cars', JSON.stringify(migratedCars));
  }

  const carsForSeeding = didUpdateSeedImages ? migratedCars : cars;

  if (!carsForSeeding.some((car) => car.ownerId === 'user_1')) {
    const seededOwnerCar = withCargoSpecs({
      id: 'seed_owner_car_1',
      ownerId: 'user_1',
      ownerName: 'Sarah Johnson',
      make: 'Mazda',
      model: 'CX-5',
      year: 2023,
      imageUrl:
        'https://images.unsplash.com/photo-1541348263662-e068662d82af?auto=format&fit=crop&w=1200&q=80',
      imageUrls: [
        'https://images.unsplash.com/photo-1541348263662-e068662d82af?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=80',
      ],
      pricePerDay: 72,
      location: 'Beltline, Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      description: 'Owner demo listing for dashboard request testing.',
      available: true,
      features: ['Apple CarPlay', 'Backup Camera', 'Parking Sensors'],
      createdAt: '2026-02-20T09:00:00Z',
    });
    localStorage.setItem('roadeo_cars', JSON.stringify([seededOwnerCar, ...carsForSeeding]));
  }

  // Initialize empty bookings if not exists
  const existingBookings = localStorage.getItem('roadeo_bookings');
  if (!existingBookings) {
    localStorage.setItem('roadeo_bookings', JSON.stringify([]));
  }

  // Ensure at least one pending request exists for owner demo user (user_1)
  const seededCarsJson = localStorage.getItem('roadeo_cars');
  const seededCarsRaw: CarSeedInput[] = seededCarsJson ? JSON.parse(seededCarsJson) : [];
  const seededCars: Car[] = withCargoSpecsForCars(seededCarsRaw);
  const ownerCarId =
    seededCars.find((car) => car.ownerId === 'user_1')?.id || 'car_1';

  const bookingsJson = localStorage.getItem('roadeo_bookings');
  const bookings: Booking[] = bookingsJson ? JSON.parse(bookingsJson) : [];
  const hasPendingRequest = bookings.some(
    (booking) => booking.ownerId === 'user_1' && booking.status === 'pending'
  );

  if (!hasPendingRequest) {
    const seededPendingBooking: Booking = {
      id: 'seed_pending_booking_user_1',
      carId: ownerCarId,
      renteeId: 'user_2',
      renteeName: 'Alex Chen',
      renteeEmail: 'alex@example.com',
      ownerId: 'user_1',
      startDate: '2026-03-02T09:00:00Z',
      endDate: '2026-03-05T18:00:00Z',
      totalPrice: 216,
      status: 'pending',
      message: 'Can I pick up early on March 2nd?',
      createdAt: '2026-02-25T15:00:00Z',
      updatedAt: '2026-02-25T15:00:00Z',
    };
    bookings.unshift(seededPendingBooking);
    localStorage.setItem('roadeo_bookings', JSON.stringify(bookings));
  }

  // Seed rentee trip history demo data (pending + upcoming + past) for user_2
  const bookingsAfterPendingJson = localStorage.getItem('roadeo_bookings');
  const bookingsAfterPending: Booking[] = bookingsAfterPendingJson ? JSON.parse(bookingsAfterPendingJson) : bookings;
  const hasRenteeUpcoming = bookingsAfterPending.some((booking) => booking.id === 'seed_rentee_upcoming_user_2');
  const hasRenteePast = bookingsAfterPending.some((booking) => booking.id === 'seed_rentee_past_user_2');

  const upcomingCarId = seededCars.find((car) => car.id === 'car_4')?.id || ownerCarId;
  const pastCarId = seededCars.find((car) => car.id === 'car_7')?.id || ownerCarId;
  const upcomingOwnerId = seededCars.find((car) => car.id === upcomingCarId)?.ownerId || 'user_1';
  const pastOwnerId = seededCars.find((car) => car.id === pastCarId)?.ownerId || 'user_1';

  let didSeedRenteeTrips = false;

  if (!hasRenteeUpcoming) {
    bookingsAfterPending.unshift({
      id: 'seed_rentee_upcoming_user_2',
      carId: upcomingCarId,
      renteeId: 'user_2',
      renteeName: 'Alex Chen',
      renteeEmail: 'alex@example.com',
      ownerId: upcomingOwnerId,
      startDate: '2026-03-14T10:00:00Z',
      endDate: '2026-03-17T18:00:00Z',
      totalPrice: 276,
      status: 'approved',
      message: 'Approved trip to Banff corridor.',
      createdAt: '2026-02-21T10:15:00Z',
      updatedAt: '2026-02-23T09:10:00Z',
    });
    didSeedRenteeTrips = true;
  }

  if (!hasRenteePast) {
    bookingsAfterPending.unshift({
      id: 'seed_rentee_past_user_2',
      carId: pastCarId,
      renteeId: 'user_2',
      renteeName: 'Alex Chen',
      renteeEmail: 'alex@example.com',
      ownerId: pastOwnerId,
      startDate: '2026-01-09T09:00:00Z',
      endDate: '2026-01-12T18:00:00Z',
      totalPrice: 228,
      status: 'completed',
      message: 'Great winter trip, smooth handoff.',
      createdAt: '2026-01-02T08:35:00Z',
      updatedAt: '2026-01-12T19:20:00Z',
    });
    didSeedRenteeTrips = true;
  }

  if (didSeedRenteeTrips) {
    localStorage.setItem('roadeo_bookings', JSON.stringify(bookingsAfterPending));
  }

  // Initialize empty messages if not exists
  const existingMessages = localStorage.getItem('roadeo_messages');
  if (!existingMessages) {
    localStorage.setItem('roadeo_messages', JSON.stringify([]));
  }

  const latestBookingsJson = localStorage.getItem('roadeo_bookings');
  const latestBookings: Booking[] = latestBookingsJson ? JSON.parse(latestBookingsJson) : [];
  const hasSarahRenteeBooking = latestBookings.some((booking) => booking.id === 'seed_sarah_rentee_booking');

  if (!hasSarahRenteeBooking) {
    latestBookings.unshift({
      id: 'seed_sarah_rentee_booking',
      carId: 'car_4',
      renteeId: 'user_1',
      renteeName: 'Sarah Johnson',
      renteeEmail: 'sarah@example.com',
      ownerId: 'mock_owner_2',
      startDate: '2026-03-18T10:00:00Z',
      endDate: '2026-03-21T18:00:00Z',
      totalPrice: 276,
      status: 'approved',
      message: 'Looking forward to the pickup details.',
      createdAt: '2026-02-27T09:15:00Z',
      updatedAt: '2026-02-28T11:40:00Z',
    });
    localStorage.setItem('roadeo_bookings', JSON.stringify(latestBookings));
  }

  const seededMessagesJson = localStorage.getItem('roadeo_messages');
  const seededMessages: Message[] = seededMessagesJson ? JSON.parse(seededMessagesJson) : [];
  const seedMessagesById = new Set(seededMessages.map((message) => message.id));

  const ownerThreadMessages: Message[] = [
    {
      id: 'seed_msg_sarah_owner_1',
      conversationId: 'conv_seed_sarah_owner',
      senderId: 'user_2',
      senderName: 'Alex Chen',
      senderRole: 'rentee',
      receiverId: 'user_1',
      receiverName: 'Sarah Johnson',
      bookingId: 'seed_pending_booking_user_1',
      carId: ownerCarId,
      content: 'Hi Sarah, the pickup time works for me. Can I still arrive around 9 AM?',
      read: true,
      createdAt: '2026-02-25T15:05:00Z',
    },
    {
      id: 'seed_msg_sarah_owner_2',
      conversationId: 'conv_seed_sarah_owner',
      senderId: 'user_1',
      senderName: 'Sarah Johnson',
      senderRole: 'renter',
      receiverId: 'user_2',
      receiverName: 'Alex Chen',
      bookingId: 'seed_pending_booking_user_1',
      carId: ownerCarId,
      content: 'Yes, 9 AM is fine. I will share the exact Beltline handoff spot once you are on the way.',
      read: true,
      createdAt: '2026-02-25T15:12:00Z',
    },
    {
      id: 'seed_msg_sarah_owner_3',
      conversationId: 'conv_seed_sarah_owner',
      senderId: 'user_2',
      senderName: 'Alex Chen',
      senderRole: 'rentee',
      receiverId: 'user_1',
      receiverName: 'Sarah Johnson',
      bookingId: 'seed_pending_booking_user_1',
      carId: ownerCarId,
      content: 'Perfect. I will message again when I leave for pickup.',
      read: false,
      createdAt: '2026-02-25T15:20:00Z',
    },
  ];

  const renteeThreadMessages: Message[] = [
    {
      id: 'seed_msg_sarah_rentee_1',
      conversationId: 'conv_seed_sarah_rentee',
      senderId: 'mock_owner_2',
      senderName: 'Emily Davis',
      senderRole: 'renter',
      receiverId: 'user_1',
      receiverName: 'Sarah Johnson',
      bookingId: 'seed_sarah_rentee_booking',
      carId: 'car_4',
      content: 'Hi Sarah, your Model 3 trip is approved. Pickup is set for East Village.',
      read: true,
      createdAt: '2026-02-28T11:40:00Z',
    },
    {
      id: 'seed_msg_sarah_rentee_2',
      conversationId: 'conv_seed_sarah_rentee',
      senderId: 'user_1',
      senderName: 'Sarah Johnson',
      senderRole: 'rentee',
      receiverId: 'mock_owner_2',
      receiverName: 'Emily Davis',
      bookingId: 'seed_sarah_rentee_booking',
      carId: 'car_4',
      content: 'Amazing, thank you. I will arrive a few minutes early and message when I am close.',
      read: true,
      createdAt: '2026-02-28T11:52:00Z',
    },
    {
      id: 'seed_msg_sarah_rentee_3',
      conversationId: 'conv_seed_sarah_rentee',
      senderId: 'mock_owner_2',
      senderName: 'Emily Davis',
      senderRole: 'renter',
      receiverId: 'user_1',
      receiverName: 'Sarah Johnson',
      bookingId: 'seed_sarah_rentee_booking',
      carId: 'car_4',
      content: 'Sounds good. I have charging ready and will send the exact meet point on the day.',
      read: false,
      createdAt: '2026-02-28T12:05:00Z',
    },
  ];

  const missingSeedMessages = [...ownerThreadMessages, ...renteeThreadMessages].filter(
    (message) => !seedMessagesById.has(message.id)
  );

  if (missingSeedMessages.length > 0) {
    localStorage.setItem('roadeo_messages', JSON.stringify([...seededMessages, ...missingSeedMessages]));
  }

  // Ensure currently logged-in renter has at least one listing + one pending request for dashboard testing
  const activeUserJson = localStorage.getItem('roadeo_user');
  if (activeUserJson) {
    const activeUser: User = JSON.parse(activeUserJson);
    if (activeUser.role === 'renter') {
      const usersJson = localStorage.getItem('roadeo_users');
      const users: User[] = usersJson ? JSON.parse(usersJson) : [];

      const carsJson = localStorage.getItem('roadeo_cars');
      const carsRaw: CarSeedInput[] = carsJson ? JSON.parse(carsJson) : [];
      const cars: Car[] = withCargoSpecsForCars(carsRaw);
      const safeOwnerId = activeUser.id.replace(/[^a-zA-Z0-9_-]/g, '_');

      if (!cars.some((car) => car.ownerId === activeUser.id)) {
        const ownerDemoCar = withCargoSpecs({
          id: `seed_owner_car_${safeOwnerId}`,
          ownerId: activeUser.id,
          ownerName: activeUser.name,
          make: 'Kia',
          model: 'Sportage',
          year: 2023,
          imageUrl:
            'https://images.unsplash.com/photo-1688893288248-3338b8491a46?q=80&w=741&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
          imageUrls: [
            'https://images.unsplash.com/photo-1688893288248-3338b8491a46?q=80&w=741&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D',
          ],
          pricePerDay: 68,
          location: 'Inglewood, Calgary',
          city: 'Calgary',
          transmission: 'automatic',
          fuelType: 'hybrid',
          seats: 5,
          description: 'Auto-seeded owner listing for dashboard testing.',
          available: true,
          features: ['Apple CarPlay', 'Backup Camera', 'Cruise Control'],
          createdAt: '2026-02-25T09:00:00Z',
        });
        cars.unshift(ownerDemoCar);
        localStorage.setItem('roadeo_cars', JSON.stringify(cars));
      }

      const latestCarsJson = localStorage.getItem('roadeo_cars');
      const latestCarsRaw: CarSeedInput[] = latestCarsJson ? JSON.parse(latestCarsJson) : cars;
      const latestCars: Car[] = withCargoSpecsForCars(latestCarsRaw);
      const ownerCarId = latestCars.find((car) => car.ownerId === activeUser.id)?.id;

      const bookingsJson = localStorage.getItem('roadeo_bookings');
      const bookings: Booking[] = bookingsJson ? JSON.parse(bookingsJson) : [];
      const hasPendingForOwner = bookings.some(
        (booking) => booking.ownerId === activeUser.id && booking.status === 'pending'
      );

      if (!hasPendingForOwner && ownerCarId) {
        const renteeUser = users.find((u) => u.role === 'rentee' && u.id !== activeUser.id);
        const renteeId = renteeUser?.id || 'user_2';
        const renteeName = renteeUser?.name || 'Alex Chen';
        const renteeEmail = renteeUser?.email || 'alex@example.com';

        const ownerPendingBooking: Booking = {
          id: `seed_pending_${safeOwnerId}`,
          carId: ownerCarId,
          renteeId,
          renteeName,
          renteeEmail,
          ownerId: activeUser.id,
          startDate: '2026-03-04T09:00:00Z',
          endDate: '2026-03-07T18:00:00Z',
          totalPrice: 204,
          status: 'pending',
          message: 'Can I confirm pickup by 9:30 AM?',
          createdAt: '2026-02-26T11:20:00Z',
          updatedAt: '2026-02-26T11:20:00Z',
        };
        bookings.unshift(ownerPendingBooking);
        localStorage.setItem('roadeo_bookings', JSON.stringify(bookings));
      }
    }
  }
};

export const getCars = (): Car[] => {
  const carsJson = localStorage.getItem('roadeo_cars');
  const rawCars: CarSeedInput[] = carsJson ? JSON.parse(carsJson) : [];
  return withCargoSpecsForCars(rawCars);
};

export const getCarById = (id: string): Car | undefined => {
  const cars = getCars();
  return cars.find(car => car.id === id);
};

export const saveCar = (car: Car): void => {
  const cars = getCars();
  const normalizedCar = withCargoSpecs(car);
  const existingIndex = cars.findIndex(c => c.id === car.id);
  
  if (existingIndex >= 0) {
    cars[existingIndex] = normalizedCar;
  } else {
    cars.push(normalizedCar);
  }
  
  localStorage.setItem('roadeo_cars', JSON.stringify(cars));
};

export const deleteCar = (id: string): void => {
  const cars = getCars();
  const filteredCars = cars.filter(c => c.id !== id);
  localStorage.setItem('roadeo_cars', JSON.stringify(filteredCars));
};

export const getBookings = (): Booking[] => {
  const bookingsJson = localStorage.getItem('roadeo_bookings');
  return bookingsJson ? JSON.parse(bookingsJson) : [];
};

export const saveBooking = (booking: Booking): void => {
  const bookings = getBookings();
  const existingIndex = bookings.findIndex(b => b.id === booking.id);
  
  if (existingIndex >= 0) {
    bookings[existingIndex] = booking;
  } else {
    bookings.push(booking);
  }
  
  localStorage.setItem('roadeo_bookings', JSON.stringify(bookings));
};

// Message functions
export const getMessages = (): Message[] => {
  const messagesJson = localStorage.getItem('roadeo_messages');
  return messagesJson ? JSON.parse(messagesJson) : [];
};

const oppositeRole = (role: UserRole): UserRole => (role === 'renter' ? 'rentee' : 'renter');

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

export const getConversations = (userId: string, activeRole?: UserRole): Conversation[] => {
  const messages = getMessages();
  const cars = getCars();
  const conversationMap = new Map<string, Conversation>();

  messages.forEach(msg => {
    const isParticipant = isParticipantForRole(msg, userId, activeRole);
    if (!isParticipant) return;

    const conversationId = msg.conversationId;
    
    if (!conversationMap.has(conversationId)) {
      const car = cars.find(c => c.id === msg.carId);
      const conversation: Conversation = {
        id: conversationId,
        participants: {
          renterId: msg.senderRole === 'renter' ? msg.senderId : msg.receiverId,
          renterName: msg.senderRole === 'renter' ? msg.senderName : msg.receiverName,
          renteeId: msg.senderRole === 'rentee' ? msg.senderId : msg.receiverId,
          renteeName: msg.senderRole === 'rentee' ? msg.senderName : msg.receiverName,
        },
        carId: msg.carId || '',
        carInfo: car ? `${car.make} ${car.model} ${car.year}` : 'Unknown Car',
        lastMessage: msg,
        unreadCount: 0,
        updatedAt: msg.createdAt,
      };
      conversationMap.set(conversationId, conversation);
    } else {
      const conv = conversationMap.get(conversationId)!;
      if (new Date(msg.createdAt) > new Date(conv.updatedAt)) {
        conv.lastMessage = msg;
        conv.updatedAt = msg.createdAt;
      }
    }
  });

  // Calculate unread counts
  conversationMap.forEach(conv => {
    conv.unreadCount = messages.filter(
      m => m.conversationId === conv.id && m.receiverId === userId && !m.read && isParticipantForRole(m, userId, activeRole)
    ).length;
  });

  return Array.from(conversationMap.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
};

export const getConversationMessages = (conversationId: string): Message[] => {
  const messages = getMessages();
  return messages
    .filter(m => m.conversationId === conversationId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
};

export const saveMessage = (message: Message): void => {
  const messages = getMessages();
  messages.push(message);
  localStorage.setItem('roadeo_messages', JSON.stringify(messages));
};

export const markMessagesAsRead = (conversationId: string, userId: string): void => {
  const messages = getMessages();
  const updated = messages.map(m => 
    m.conversationId === conversationId && m.receiverId === userId
      ? { ...m, read: true }
      : m
  );
  localStorage.setItem('roadeo_messages', JSON.stringify(updated));
};

export const getOrCreateConversationId = (renterId: string, renteeId: string, carId: string): string => {
  const messages = getMessages();
  const existing = messages.find(m => 
    m.carId === carId && 
    ((m.senderId === renterId && m.receiverId === renteeId) ||
     (m.senderId === renteeId && m.receiverId === renterId))
  );
  
  return existing ? existing.conversationId : `conv_${Date.now()}_${carId}`;
};

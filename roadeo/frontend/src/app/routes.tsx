import { createBrowserRouter, Navigate } from 'react-router';
import { Landing } from './pages/Landing';
import { OwnerLanding } from './pages/OwnerLanding';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { RenterDashboard } from './pages/RenterDashboard';
import { RenteeDashboard } from './pages/RenteeDashboard';
import { CarSearch } from './pages/CarSearch';
import { TripDetailsFilters } from './pages/TripDetailsFilters';
import { CarDetails } from './pages/CarDetails';
import { RenteeTrips } from './pages/RenteeTrips';
import { RenterListings } from './pages/RenterListings';
import { NewListing } from './pages/NewListing';
import { RenterBookings } from './pages/RenterBookings';
import { InboxPage } from './pages/Inbox';
import { UnifiedProfile } from './pages/UnifiedProfile';
import { Root } from './Root';
import { routerBasenameFromBaseUrl } from './routerBase';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Root,
    children: [
      { index: true, Component: Landing },
      { path: 'owner', Component: OwnerLanding },
      { path: 'login', Component: Login },
      { path: 'register', Component: Register },
      
      // Renter routes
      { path: 'renter/dashboard', Component: RenterDashboard },
      { path: 'renter/listings', Component: RenterListings },
      { path: 'renter/listings/new', Component: NewListing },
      { path: 'owner/listings/new', Component: NewListing },
      { path: 'renter/listings/edit/:id', Component: NewListing },
      { path: 'renter/car/:id', Component: CarDetails },
      { path: 'renter/bookings', Component: RenterBookings },
      { path: 'renter/messages', Component: InboxPage },
      { path: 'renter/messages/:threadId', Component: InboxPage },
      { path: 'renter/profile', Component: UnifiedProfile },
      
      // Rentee routes
      { path: 'rentee/dashboard', Component: RenteeDashboard },
      { path: 'rentee/trip-details', Component: TripDetailsFilters },
      { path: 'rentee/search', Component: CarSearch },
      { path: 'rentee/car/:id', Component: CarDetails },
      { path: 'rentee/trips', Component: RenteeTrips },
      { path: 'rentee/messages', Component: InboxPage },
      { path: 'rentee/messages/:threadId', Component: InboxPage },
      { path: 'rentee/inbox', Component: InboxPage },
      { path: 'rentee/profile', Component: UnifiedProfile },
      { path: 'profile', Component: UnifiedProfile },
      
      // Catch-all
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
], {
  basename: routerBasenameFromBaseUrl(import.meta.env.BASE_URL),
});

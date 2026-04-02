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
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute';

// Wrappers for each role so JSX is valid inside createBrowserRouter
function RenterGuard({ children }: { children: React.ReactNode }) {
  return <ProtectedRoute requiredRole="renter">{children}</ProtectedRoute>;
}
function RenteeGuard({ children }: { children: React.ReactNode }) {
  return <ProtectedRoute requiredRole="rentee">{children}</ProtectedRoute>;
}
function AuthGuard({ children }: { children: React.ReactNode }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Root,
    children: [
      // Public routes
      { index: true, Component: Landing },
      { path: 'owner', Component: OwnerLanding },

      // Guest-only routes (redirect to dashboard if already logged in)
      { path: 'login', element: <GuestRoute><Login /></GuestRoute> },
      { path: 'register', element: <GuestRoute><Register /></GuestRoute> },

      // Renter (car owner) routes
      { path: 'renter/dashboard', element: <RenterGuard><RenterDashboard /></RenterGuard> },
      { path: 'renter/listings', element: <RenterGuard><RenterListings /></RenterGuard> },
      { path: 'renter/listings/new', element: <RenterGuard><NewListing /></RenterGuard> },
      { path: 'owner/listings/new', element: <RenterGuard><NewListing /></RenterGuard> },
      { path: 'renter/listings/edit/:id', element: <RenterGuard><NewListing /></RenterGuard> },
      { path: 'renter/car/:id', element: <RenterGuard><CarDetails /></RenterGuard> },
      { path: 'renter/bookings', element: <RenterGuard><RenterBookings /></RenterGuard> },
      { path: 'renter/messages', element: <RenterGuard><InboxPage /></RenterGuard> },
      { path: 'renter/messages/:threadId', element: <RenterGuard><InboxPage /></RenterGuard> },
      { path: 'renter/profile', element: <RenterGuard><UnifiedProfile /></RenterGuard> },

      // Rentee routes
      { path: 'rentee/dashboard', element: <RenteeGuard><RenteeDashboard /></RenteeGuard> },
      { path: 'rentee/trip-details', element: <RenteeGuard><TripDetailsFilters /></RenteeGuard> },
      { path: 'rentee/search', element: <RenteeGuard><CarSearch /></RenteeGuard> },
      { path: 'rentee/car/:id', element: <RenteeGuard><CarDetails /></RenteeGuard> },
      { path: 'rentee/trips', element: <RenteeGuard><RenteeTrips /></RenteeGuard> },
      { path: 'rentee/messages', element: <RenteeGuard><InboxPage /></RenteeGuard> },
      { path: 'rentee/messages/:threadId', element: <RenteeGuard><InboxPage /></RenteeGuard> },
      { path: 'rentee/inbox', element: <RenteeGuard><InboxPage /></RenteeGuard> },
      { path: 'rentee/profile', element: <RenteeGuard><UnifiedProfile /></RenteeGuard> },

      // Role-agnostic authenticated routes
      { path: 'profile', element: <AuthGuard><UnifiedProfile /></AuthGuard> },

      // Catch-all
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
], {
  basename: routerBasenameFromBaseUrl(import.meta.env.BASE_URL),
});

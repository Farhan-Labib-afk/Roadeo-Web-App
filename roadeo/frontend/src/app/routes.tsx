import { createBrowserRouter, Navigate } from "react-router";
import { Root } from "./Root";
import { CarDetails } from "./pages/CarDetails";
import { CarSearch } from "./pages/CarSearch";
import { InboxPage } from "./pages/Inbox";
import { Landing } from "./pages/Landing";
import { Login } from "./pages/Login";
import { NewListing } from "./pages/NewListing";
import { OwnerLanding } from "./pages/OwnerLanding";
import { Register } from "./pages/Register";
import { RenteeDashboard } from "./pages/RenteeDashboard";
import { RenteeTrips } from "./pages/RenteeTrips";
import { RenterBookings } from "./pages/RenterBookings";
import { RenterDashboard } from "./pages/RenterDashboard";
import { RenterListings } from "./pages/RenterListings";
import { TripDetailsFilters } from "./pages/TripDetailsFilters";
import { UnifiedProfile } from "./pages/UnifiedProfile";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Root,
    children: [
      { index: true, Component: Landing },
      { path: "owner", Component: OwnerLanding },
      { path: "login", Component: Login },
      { path: "register", Component: Register },
      { path: "renter/dashboard", Component: RenterDashboard },
      { path: "renter/listings", Component: RenterListings },
      { path: "renter/listings/new", Component: NewListing },
      { path: "owner/listings/new", Component: NewListing },
      { path: "renter/listings/edit/:id", Component: NewListing },
      { path: "renter/car/:id", Component: CarDetails },
      { path: "renter/bookings", Component: RenterBookings },
      { path: "renter/messages", Component: InboxPage },
      { path: "renter/profile", Component: UnifiedProfile },
      { path: "rentee/dashboard", Component: RenteeDashboard },
      { path: "rentee/trip-details", Component: TripDetailsFilters },
      { path: "rentee/search", Component: CarSearch },
      { path: "rentee/car/:id", Component: CarDetails },
      { path: "rentee/trips", Component: RenteeTrips },
      { path: "rentee/messages", Component: InboxPage },
      { path: "rentee/messages/:threadId", Component: InboxPage },
      { path: "rentee/inbox", Component: InboxPage },
      { path: "rentee/profile", Component: UnifiedProfile },
      { path: "profile", Component: UnifiedProfile },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

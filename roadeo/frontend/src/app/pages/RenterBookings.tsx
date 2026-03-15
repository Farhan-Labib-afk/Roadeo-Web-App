import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { CheckCircle, XCircle, Clock, User, Calendar, DollarSign } from 'lucide-react';
import { getBookings, getCars, saveBooking } from '../utils/mockData';
import { Booking } from '../types';
import { toast } from 'sonner';

export function RenterBookings() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [rejectMessage, setRejectMessage] = useState('');

  const loadBookings = () => {
    const allBookings = getBookings();
    const cars = getCars();
    
    const userBookings = allBookings
      .filter(b => b.ownerId === user?.id)
      .map(booking => ({
        ...booking,
        car: cars.find(c => c.id === booking.carId)
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    setBookings(userBookings);
  };

  useEffect(() => {
    loadBookings();
  }, [user]);

  const handleApprove = (booking: Booking) => {
    const updatedBooking: Booking = {
      ...booking,
      status: 'approved',
      updatedAt: new Date().toISOString(),
    };
    saveBooking(updatedBooking);
    loadBookings();
    toast.success('Booking request approved!');
  };

  const handleReject = () => {
    if (!selectedBooking) return;

    const updatedBooking: Booking = {
      ...selectedBooking,
      status: 'rejected',
      message: rejectMessage || 'Request declined by owner',
      updatedAt: new Date().toISOString(),
    };
    saveBooking(updatedBooking);
    loadBookings();
    setShowRejectDialog(false);
    setSelectedBooking(null);
    setRejectMessage('');
    toast.success('Booking request rejected');
  };

  const openRejectDialog = (booking: Booking) => {
    setSelectedBooking(booking);
    setShowRejectDialog(true);
  };

  const pendingBookings = bookings.filter(b => b.status === 'pending');
  const approvedBookings = bookings.filter(b => b.status === 'approved');
  const completedBookings = bookings.filter(b => ['rejected', 'completed', 'cancelled'].includes(b.status));

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl mb-2">Booking Requests</h1>
        <p className="text-gray-600">Review and manage rental requests for your cars</p>
      </div>

      <Tabs defaultValue="pending" className="space-y-6">
        <TabsList>
          <TabsTrigger value="pending">
            Pending ({pendingBookings.length})
          </TabsTrigger>
          <TabsTrigger value="approved">
            Approved ({approvedBookings.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            History ({completedBookings.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          {pendingBookings.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                No pending booking requests
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {pendingBookings.map(booking => (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  onApprove={handleApprove}
                  onReject={openRejectDialog}
                  showActions
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="approved">
          {approvedBookings.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                No approved bookings
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {approvedBookings.map(booking => (
                <BookingCard key={booking.id} booking={booking} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="history">
          {completedBookings.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                No booking history
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {completedBookings.map(booking => (
                <BookingCard key={booking.id} booking={booking} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Reject Dialog */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Booking Request</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this booking (optional)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="rejectMessage">Message to Renter</Label>
            <Textarea
              id="rejectMessage"
              placeholder="Sorry, my car is not available for these dates..."
              rows={4}
              value={rejectMessage}
              onChange={(e) => setRejectMessage(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRejectDialog(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleReject}>
              Reject Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface BookingCardProps {
  booking: Booking;
  onApprove?: (booking: Booking) => void;
  onReject?: (booking: Booking) => void;
  showActions?: boolean;
}

function BookingCard({ booking, onApprove, onReject, showActions }: BookingCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg">
              {booking.car?.make} {booking.car?.model} {booking.car?.year}
            </CardTitle>
            <p className="text-sm text-gray-600">{booking.car?.location}</p>
          </div>
          <BookingStatusBadge status={booking.status} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="flex items-start gap-2">
            <User className="size-4 text-gray-400 mt-0.5" />
            <div>
              <p className="text-sm font-medium">{booking.renteeName}</p>
              <p className="text-xs text-gray-600">{booking.renteeEmail}</p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Calendar className="size-4 text-gray-400 mt-0.5" />
            <div>
              <p className="text-sm">
                {new Date(booking.startDate).toLocaleDateString()} - {new Date(booking.endDate).toLocaleDateString()}
              </p>
              <p className="text-xs text-gray-600">
                {Math.ceil((new Date(booking.endDate).getTime() - new Date(booking.startDate).getTime()) / (1000 * 60 * 60 * 24))} days
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <DollarSign className="size-4 text-gray-400 mt-0.5" />
            <div>
              <p className="text-sm font-medium">${booking.totalPrice}</p>
              <p className="text-xs text-gray-600">Total price</p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Clock className="size-4 text-gray-400 mt-0.5" />
            <div>
              <p className="text-xs text-gray-600">
                Requested {new Date(booking.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>
        </div>

        {booking.message && (
          <div className="p-3 bg-gray-50 rounded-lg">
            <p className="text-sm mb-1">Message from renter:</p>
            <p className="text-sm text-gray-600">{booking.message}</p>
          </div>
        )}

        {showActions && onApprove && onReject && (
          <div className="flex gap-2 pt-2">
            <Button onClick={() => onApprove(booking)} className="flex-1">
              <CheckCircle className="size-4 mr-2" />
              Approve
            </Button>
            <Button onClick={() => onReject(booking)} variant="outline" className="flex-1 text-red-600 hover:text-red-700">
              <XCircle className="size-4 mr-2" />
              Reject
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BookingStatusBadge({ status }: { status: string }) {
  const variants: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string; icon?: React.ReactNode }> = {
    pending: { variant: 'secondary', label: 'Pending', icon: <Clock className="size-3 mr-1" /> },
    approved: { variant: 'default', label: 'Approved', icon: <CheckCircle className="size-3 mr-1" /> },
    rejected: { variant: 'destructive', label: 'Rejected', icon: <XCircle className="size-3 mr-1" /> },
    completed: { variant: 'outline', label: 'Completed' },
    cancelled: { variant: 'outline', label: 'Cancelled' },
  };

  const config = variants[status] || variants.pending;
  return (
    <Badge variant={config.variant} className="flex items-center w-fit">
      {config.icon}
      {config.label}
    </Badge>
  );
}

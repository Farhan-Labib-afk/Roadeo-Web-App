import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { saveCar } from '../utils/mockData';
import { Car } from '../types';
import { toast } from 'sonner';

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

export function NewListing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    make: '',
    model: '',
    year: new Date().getFullYear(),
    imageUrl: 'https://images.unsplash.com/photo-1766918070754-0518b6505df5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=1080',
    pricePerDay: '',
    location: '',
    city: 'San Francisco',
    transmission: 'automatic' as 'automatic' | 'manual',
    fuelType: 'petrol' as 'petrol' | 'diesel' | 'electric' | 'hybrid',
    seats: 5,
    description: '',
    features: [] as string[],
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error('You must be logged in to create a listing');
      return;
    }

    const newCar: Car = {
      id: `car_${Date.now()}`,
      ownerId: user.id,
      ownerName: user.name,
      make: formData.make,
      model: formData.model,
      year: formData.year,
      imageUrl: formData.imageUrl,
      pricePerDay: parseFloat(formData.pricePerDay),
      location: formData.location,
      city: formData.city,
      transmission: formData.transmission,
      fuelType: formData.fuelType,
      seats: formData.seats,
      description: formData.description,
      available: true,
      features: formData.features,
      createdAt: new Date().toISOString(),
    };

    saveCar(newCar);
    toast.success('Car listing created successfully!');
    navigate('/renter/listings');
  };

  const toggleFeature = (feature: string) => {
    setFormData(prev => ({
      ...prev,
      features: prev.features.includes(feature)
        ? prev.features.filter(f => f !== feature)
        : [...prev.features, feature],
    }));
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl">
      <Button variant="ghost" onClick={() => navigate('/renter/listings')} className="mb-4">
        ← Back to Listings
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Create New Car Listing</CardTitle>
          <CardDescription>Add your car to start earning rental income</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Information */}
            <div className="space-y-4">
              <h3 className="font-semibold">Basic Information</h3>
              
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="make">Make *</Label>
                  <Input
                    id="make"
                    placeholder="Toyota"
                    value={formData.make}
                    onChange={(e) => setFormData({ ...formData, make: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="model">Model *</Label>
                  <Input
                    id="model"
                    placeholder="Camry"
                    value={formData.model}
                    onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="year">Year *</Label>
                  <Input
                    id="year"
                    type="number"
                    min="1990"
                    max={new Date().getFullYear() + 1}
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pricePerDay">Price per Day ($) *</Label>
                  <Input
                    id="pricePerDay"
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="50"
                    value={formData.pricePerDay}
                    onChange={(e) => setFormData({ ...formData, pricePerDay: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Location */}
            <div className="space-y-4">
              <h3 className="font-semibold">Location</h3>
              
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="city">City *</Label>
                  <Input
                    id="city"
                    placeholder="San Francisco"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="location">Specific Location *</Label>
                  <Input
                    id="location"
                    placeholder="Downtown, City Center"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Vehicle Specifications */}
            <div className="space-y-4">
              <h3 className="font-semibold">Vehicle Specifications</h3>
              
              <div className="grid md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="transmission">Transmission *</Label>
                  <Select 
                    value={formData.transmission} 
                    onValueChange={(value: 'automatic' | 'manual') => setFormData({ ...formData, transmission: value })}
                  >
                    <SelectTrigger id="transmission">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="automatic">Automatic</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="fuelType">Fuel Type *</Label>
                  <Select 
                    value={formData.fuelType} 
                    onValueChange={(value: 'petrol' | 'diesel' | 'electric' | 'hybrid') => setFormData({ ...formData, fuelType: value })}
                  >
                    <SelectTrigger id="fuelType">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="petrol">Petrol</SelectItem>
                      <SelectItem value="diesel">Diesel</SelectItem>
                      <SelectItem value="electric">Electric</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="seats">Number of Seats *</Label>
                  <Input
                    id="seats"
                    type="number"
                    min="2"
                    max="9"
                    value={formData.seats}
                    onChange={(e) => setFormData({ ...formData, seats: parseInt(e.target.value) })}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <Textarea
                id="description"
                placeholder="Describe your car, its condition, and any special notes for renters..."
                rows={4}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                required
              />
            </div>

            {/* Features */}
            <div className="space-y-3">
              <Label>Features</Label>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {FEATURE_OPTIONS.map(feature => (
                  <div key={feature} className="flex items-center space-x-2">
                    <Checkbox
                      id={feature}
                      checked={formData.features.includes(feature)}
                      onCheckedChange={() => toggleFeature(feature)}
                    />
                    <Label htmlFor={feature} className="font-normal cursor-pointer">
                      {feature}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* Image URL */}
            <div className="space-y-2">
              <Label htmlFor="imageUrl">Image URL</Label>
              <Input
                id="imageUrl"
                type="url"
                placeholder="https://example.com/car-image.jpg"
                value={formData.imageUrl}
                onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
              />
              <p className="text-xs text-gray-500">
                Provide a URL to an image of your car (default image will be used if left empty)
              </p>
            </div>

            <div className="flex gap-4">
              <Button type="submit" size="lg" className="flex-1">
                Create Listing
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={() => navigate('/renter/listings')}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

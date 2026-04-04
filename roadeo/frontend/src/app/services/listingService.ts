import axios from 'axios';

const API_BASE_URL = '/api';

export interface Listing {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  imageUrls: string[];
}

export const createListing = async (listingData: Partial<Listing>): Promise<Listing> => {
  const response = await axios.post(`${API_BASE_URL}/listings`, listingData);
  return response.data;
};

export const getListing = async (id: string): Promise<Listing> => {
  const response = await axios.get(`${API_BASE_URL}/listings/${id}`);
  return response.data;
};

export const updateListing = async (id: string, listingData: Partial<Listing>): Promise<Listing> => {
  const response = await axios.put(`${API_BASE_URL}/listings/${id}`, listingData);
  return response.data;
};

export const deleteListing = async (id: string): Promise<void> => {
  await axios.delete(`${API_BASE_URL}/listings/${id}`);
};
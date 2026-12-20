import { api, expectArray, expectObject } from './api';
import { Reservation } from '../types';

/** Unwraps `{ reservation: {...} }`, rejecting any other shape. */
const readReservation = (data: unknown): Reservation =>
  expectObject<Reservation>(
    expectObject<{ reservation?: unknown }>(data, 'reservation').reservation,
    'reservation'
  );

/**
 * Fetch all reservations.
 * @returns {Promise<Reservation[]>} A promise that resolves to an array of reservations.
 */
export const fetchReservations = async (date = ''): Promise<Reservation[]> => {
  let response;
  if (date === '') {
    response = await api.get(`/api/reservations`);
  } else {
    response = await api.get(`/api/reservations?date=${date}`);
  }
  return expectArray<Reservation>(
    expectObject<{ reservations?: unknown }>(response.data, 'reservations')
      .reservations,
    'reservations'
  );
};

/**
 * Create a new reservation.
 * @param {Omit<Reservation, 'id'>} newReservation - The new reservation data without the ID.
 * @returns {Promise<Reservation>} A promise that resolves to the created reservation.
 */
export const createReservation = async (
  newReservation: Omit<Reservation, 'id'>
): Promise<Reservation> => {
  const response = await api.post('/api/reservations', newReservation);
  return readReservation(response.data);
};

/**
 * Update an existing reservation.
 * @param {number} id - The ID of the reservation to update.
 * @param {Partial<Reservation>} updatedFields - The fields to update.
 * @returns {Promise<Reservation>} A promise that resolves to the updated reservation.
 */
export const updateReservation = async (
  id: string,
  updatedFields: Partial<Reservation>
): Promise<Reservation> => {
  const response = await api.patch(`/api/reservations/${id}`, updatedFields);
  return readReservation(response.data);
};

/**
 * Delete a reservation.
 * @param {string} id - The ID of the reservation to delete.
 * @returns {Promise<void>} A promise that resolves when the reservation is deleted.
 */
export const deleteReservation = async (id: string): Promise<void> => {
  await api.delete(`/api/reservations/${id}`);
};

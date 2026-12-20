import { api, expectArray, expectCollection, reportApiError } from './api';
import { AvailableDay, Provider, Slot } from '../types';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';
import { DATE_TIME_FORMAT } from '../consts';
type TProvidersArray = Record<string, Slot[]>;

/**
 * Merge provider dates
 */
function mergeProviderData(providers: TProvidersArray): AvailableDay[] {
  const mergedDates: Record<string, Slot[]> = {};

  Object.values(providers)
    .flat()
    .forEach((slot) => {
      const date = String(slot.date);
      const { timezone, start, end } = slot;
      if (!mergedDates[date]) {
        mergedDates[date] = [];
      }
      mergedDates[date].push({ timezone, start, end });
    });

  return Object.entries(mergedDates).map(([date, slot]) => ({ date, slot }));
}

export const getProviderAvailability = async (
  providerId: string | null
): Promise<AvailableDay[] | null> => {
  try {
    if (!providerId) return null;

    const response = await api.get(`/api/providers/${providerId}/availability`);
    // One provider: an array of days; all providers: { [id]: days }.
    const data = expectCollection(
      response.data,
      'availability'
    ) as TProvidersArray;

    // Sort the data by date.
    const response2 = mergeProviderData(data).sort((a, b) =>
      dayjs(a.date).isAfter(dayjs(b.date)) ? 1 : -1
    );

    return response2;
  } catch (error) {
    reportApiError(error);
    return null;
  }
};

/**
 * Update provider availability
 * @param providerId
 * @param availability
 */
export async function updateProvidersAvailability(
  providerId: string,
  availability: Slot
): Promise<AvailableDay[] | null> {
  try {
    const response = await api.post(
      `/api/providers/${providerId}/availability`,
      availability
    );
    // One provider: an array of days; all providers: { [id]: days }.
    const data = expectCollection(
      response.data,
      'availability'
    ) as TProvidersArray;

    toast('Availability submitted successfully');
    const response2 = mergeProviderData(data).sort((a, b) =>
      dayjs(a.date).isAfter(dayjs(b.date)) ? 1 : -1
    );

    return response2;
  } catch (error) {
    reportApiError(error);
    return null;
  }
}

export function getProvidersAvailabilityForExactDay(
  availability: AvailableDay[] | null,
  date: string
): AvailableDay | null {
  if (!availability || !Array.isArray(availability)) return null;

  const result: AvailableDay | undefined = availability.find(
    (slot) => slot.date === date
  );

  if (!result || result === undefined) return null;

  // Prepare start and end date.
  result.start = dayjs(`${result.date} ${result.start}`, DATE_TIME_FORMAT);
  result.end = dayjs(`${result.date} ${result.end}`, DATE_TIME_FORMAT);

  return result;
}

export async function deleteProviderAvailability(providerId, date) {
  try {
    await api.delete(`/api/providers/${providerId}/availability/${date}`);
    toast('Availability deleted successfully');
  } catch (error) {
    reportApiError(error);
  }
}

export const fetchProviders = async (): Promise<Provider[]> => {
  try {
    const response = await api.get('/api/providers');
    return expectArray<Provider>(response.data, 'providers');
  } catch (error) {
    reportApiError(error);
    return [];
  }
};

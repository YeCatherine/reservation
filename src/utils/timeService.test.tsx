import { describe, expect, it } from 'vitest';
import { prepareTimeSlotPeriod } from './timeService';
import dayjs from 'dayjs';
import { Reservation } from '../types';

describe('prepareTimeSlotPeriod', () => {
  it('should return null start and end times if slot is not defined', () => {
    const timeSlot: Reservation = {
      id: '1',
      clientId: '1',
      providerId: '1',
      date: '2022-01-01',
      status: 'available',
    };

    const result = prepareTimeSlotPeriod(timeSlot);

    expect(result.preparedTimeSlotStart).toBeNull();
    expect(result.preparedTimeSlotEnd).toBeNull();
  });

  it('should return prepared start and end times if slot is defined', () => {
    const timeSlot: Reservation = {
      id: '1',
      clientId: '1',
      providerId: '1',
      date: '2022-01-01',
      status: 'available',
      slot: [
        {
          start: '08:00',
          end: '10:00',
        },
      ],
    };

    const result = prepareTimeSlotPeriod(timeSlot);

    // Compare instants and rendered times, not dayjs internals: the
    // timezone plugin attaches zone metadata that a plain dayjs() lacks.
    expect(result.preparedTimeSlotStart?.valueOf()).toBe(
      dayjs('2022-01-01 08:00', 'YYYY-MM-DD HH:mm').valueOf()
    );
    expect(result.preparedTimeSlotEnd?.valueOf()).toBe(
      dayjs('2022-01-01 10:00', 'YYYY-MM-DD HH:mm').valueOf()
    );
    expect(result.preparedTimeSlotStart?.format('YYYY-MM-DD HH:mm')).toBe(
      '2022-01-01 08:00'
    );
  });

  it('converts the slot into the requested time zone', () => {
    const timeSlot: Reservation = {
      id: '1',
      clientId: '1',
      providerId: '1',
      date: '2022-01-01',
      status: 'available',
      slot: [{ start: '08:00', end: '10:00' }],
    };

    // The slot is entered in the local zone (America/Los_Angeles in tests).
    const result = prepareTimeSlotPeriod(timeSlot, 'America/New_York');

    expect(result.preparedTimeSlotStart?.format('HH:mm')).toBe('11:00');
    expect(result.preparedTimeSlotEnd?.format('HH:mm')).toBe('13:00');
  });
});

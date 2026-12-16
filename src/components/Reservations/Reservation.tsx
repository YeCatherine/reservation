import React from 'react';
import { Reservation, Slot } from '../../types';
import {
  Card,
  CardContent,
  CardHeader,
  List,
  ListItem,
  ListItemText,
} from '@mui/material';
import dayjs from 'dayjs';
import { ReservationActions } from './ReservationActions';
import { useReservations } from './context/ReservationContext';

/**
 * Reservations component
 *
 * A component for displaying a list of reservations.
 *
 * @returns {JSX.Element | null} The rendered component or null if no reservations exist
 */
const Reservations: React.FC = () => {
  const { reservations } = useReservations();

  /**
   * Prepare the display text for a reservation.
   *
   * @param {Reservation} reservation - The reservation object
   *
   * @returns {string} The formatted text for the reservation
   */
  const prepareText = (reservation: Reservation): string => {
    if (reservation.slots) {
      return reservation.slots
        .map((slot) => `${slot.start} - ${slot.end}`)
        .join(', ');
    } else if (reservation.slot) {
      // `slot` is typed as a list but holds the one booked slot.
      const slot = reservation.slot as unknown as Slot;
      const provider = reservation.providerId
        ? `| Provider: ${reservation.providerId}`
        : '';
      // The times are as shown when booking, in the zone chosen then.
      const zone = slot.offset ? ` (${slot.offset})` : '';
      return `Reserved time: ${slot.start} - ${slot.end}${zone} | Status: ${reservation.status} ${provider}`;
    }
    return '';
  };

  if (reservations.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader
        title="All Submitted Schedules"
        subheader="Times as booked, with their UTC offset"
      />
      <CardContent
        sx={{
          pr: 1,
          pl: 1,
          pt: 0,
          m: 0,
          '&:last-child': { paddingBottom: 0 },
        }}
      >
        <List>
          {reservations.map((reservation) => (
            <ListItem
              key={reservation.id}
              sx={{
                borderBottom: '1px solid #ccc',
                padding: 1,
                backgroundColor: 'primary',
                // On phones the actions move under the details instead of
                // squeezing them into a narrow column.
                flexWrap: 'wrap',
                columnGap: 2,
              }}
            >
              <ListItemText
                primary={dayjs(reservation.date).format('MMMM D, YYYY')}
                secondary={prepareText(reservation)}
              />
              <ReservationActions reservation={reservation} />
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
};

export default Reservations;

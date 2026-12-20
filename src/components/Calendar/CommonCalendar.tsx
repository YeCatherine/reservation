import { useState } from 'react';
import { Card, CardContent, CardHeader, Paper } from '@mui/material';
import TimeZoneSelector from '../TimeZones/TimeZoneSelector';
import { LocalizationProvider, StaticDatePicker } from '@mui/x-date-pickers';
import type { PickersDayProps } from '@mui/x-date-pickers/PickersDay';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs, { Dayjs } from 'dayjs';
import BuzyDay from '../Calendar/BuzyDay';
import CalendarMobile from './CalendarMobile';
import { useDay } from './context/DayContext';
import { AvailableDay } from '../../types';

/**
 * CommonCalendar component
 *
 * A calendar component for selecting dates and displaying schedules.
 *
 * @param {Array} props.schedules - Array of schedule objects
 * @param {React.ReactNode} props.children - Child components
 * @param {dayjs.Dayjs} [minDate] - Minimum selectable date
 */
export function CommonCalendar({
  schedules,
  minDate = dayjs().add(1, 'day'),
}: {
  schedules?: AvailableDay[];
  minDate?: dayjs.Dayjs | undefined;
}): JSX.Element {
  const { selectedDate, setSelectedDate } = useDay();
  const [expanded, setExpanded] = useState(true);

  /**
   * Toggle the expanded state of the calendar.
   */
  const handleToggleExpand = () => {
    setExpanded(!expanded);
  };

  // Extra props reach BuzyDay through slotProps; the day component itself
  // stays the same, so the picker never remounts its cells.
  const dayProps: Partial<PickersDayProps<Dayjs>> & {
    schedules?: AvailableDay[];
  } = { schedules };

  return (
    <Card>
      <CardHeader title="Select Date and Time" action={<TimeZoneSelector />} />
      <CardContent
        sx={{ pr: 1, pl: 1, pt: 0, m: 0, '&:last-child': { paddingBottom: 1 } }}
      >
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <Paper elevation={3} sx={{ padding: 1, overflow: 'hidden' }}>
            <CalendarMobile
              handleToggleExpand={handleToggleExpand}
              expanded={expanded}
              minDate={minDate}
            />
            {expanded && (
              <StaticDatePicker
                displayStaticWrapperAs="desktop"
                openTo="day"
                // The calendar is 320px wide by default; let it shrink on
                // narrow phones (WCAG reflow at 320 CSS px).
                sx={{
                  minWidth: 0,
                  '& .MuiPickersLayout-contentWrapper, & .MuiDateCalendar-root':
                    { width: '100%', maxWidth: 320, minWidth: 0 },
                }}
                value={selectedDate}
                onChange={(newValue) => setSelectedDate(newValue)}
                minDate={minDate}
                slots={{ day: BuzyDay }}
                slotProps={{ day: dayProps }}
              />
            )}
          </Paper>
        </LocalizationProvider>
      </CardContent>
    </Card>
  );
}
export default CommonCalendar;

import { createServer, Model, Response } from 'miragejs';
import { nanoid } from 'nanoid';
import dayjs from 'dayjs';
import { Provider, Reservation, Slot, User } from '../types';
import { ALL_PROVIDERS, DATE_FORMAT, ReservationStatus } from '../consts';

/** A record as Mirage returns it: the attributes plus update/destroy. */
type MirageRecord<T> = T & {
  attrs: T;
  update(attrs: Partial<T>): MirageRecord<T>;
  destroy(): void;
};

/** The collection accessors this server uses (schema.providers, ...). */
interface MirageCollection<T> {
  all(): { models: MirageRecord<T>[]; destroy(): void };
  find(id: string): MirageRecord<T>;
  findBy(query: Partial<T>): MirageRecord<T> | null;
  where(test: (record: T) => boolean): unknown;
  create(attrs: Partial<T>): MirageRecord<T>;
}

/**
 * Mirage generates schema types from the model registry, but those types do
 * not include the plural collection accessors this server reads. This
 * describes the collections the dev server actually uses.
 */
type DevSchema = {
  providers: MirageCollection<Provider>;
  schedules: MirageCollection<Reservation>;
  reservations: MirageCollection<Reservation>;
  users: MirageCollection<User & { password: string }>;
};
const db = (schema: unknown) => schema as DevSchema;

/**
 * Mirage js sever to emulate server on dev mode.
 */
export function makeServer({ environment = 'development' } = {}) {
  return createServer({
    environment,

    models: {
      provider: Model.extend<Partial<Provider>>({}),
      user: Model.extend<Partial<User>>({}),
      reservation: Model.extend<Partial<Reservation>>({}),
      schedule: Model.extend<Partial<Reservation>>({}),
      slot: Model.extend<Partial<Slot>>({}),
    },

    seeds(server) {
      server.create('user', {
        id: nanoid(),
        name: 'client1',
        password: 'client1',
        role: 'client',
      });

      server.create('user', {
        id: nanoid(),
        name: 'client2',
        password: 'client2',
        role: 'client',
      });

      server.create('user', {
        id: 'provider1',
        name: 'provider1',
        password: 'provider1',
        role: 'provider',
      });

      server.create('user', {
        id: 'provider2',
        name: 'provider2',
        password: 'provider2',
        role: 'provider',
      });

      server.create('reservation', {
        id: nanoid(),
        clientId: 'client1',
        providerId: 'provider1',
        date: dayjs().add(2, 'day').format(DATE_FORMAT),
        slot: {
          start: '08:15',
          end: '08:30',
        },
        status: ReservationStatus.BOOKED,
      });

      server.create('reservation', {
        id: nanoid(),
        clientId: 'client2',
        providerId: 'provider1',
        date: dayjs().add(3, 'day').format(DATE_FORMAT),
        slot: {
          start: '09:30',
          end: '09:45',
        },
        status: ReservationStatus.RESERVED,
      });

      server.create('reservation', {
        id: nanoid(),
        clientId: 'client2',
        providerId: 'provider1',
        date: dayjs().add(3, 'day').format(DATE_FORMAT),
        slot: {
          start: '14:30',
          end: '14:45',
        },
        status: ReservationStatus.RESERVED,
      });

      server.create('reservation', {
        id: nanoid(),
        clientId: 'client2',
        providerId: 'provider1',
        date: dayjs().add(2, 'day').format(DATE_FORMAT),
        slot: {
          start: '10:30',
          end: '10:45',
        },
        status: ReservationStatus.RESERVED,
      });

      server.create('provider', {
        id: 'provider1',
        name: 'Provider A',
        availability: [
          {
            date: dayjs().format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '08:00',
            end: '15:00',
            slot: [
              {
                timezone: 'America/Los_Angeles',
                start: '08:00',
                end: '15:00',
              },
            ],
          },
          {
            date: dayjs().add(1, 'day').format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '09:15',
            end: '14:15',
            slot: [
              {
                timezone: 'America/Los_Angeles',
                start: '09:15',
                end: '14:15',
              },
            ],
          },
          {
            date: dayjs().add(2, 'day').format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '08:00',
            end: '15:00',
            slot: [
              {
                timezone: 'America/Los_Angeles',
                start: '08:00',
                end: '15:00',
              },
            ],
          },
          {
            date: dayjs().add(10, 'day').format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '08:00',
            end: '15:00',
            slot: [
              {
                timezone: 'America/Los_Angeles',
                start: '08:00',
                end: '15:00',
              },
            ],
          },
        ],
      });

      server.create('provider', {
        id: 'provider2',
        name: 'Provider B',
        availability: [
          {
            date: dayjs().format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '09:00',
            end: '15:00',
          },
          {
            date: dayjs().add(1, 'day').format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '08:00',
            end: '15:00',
          },
          {
            date: dayjs().add(2, 'day').format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '10:00',
            end: '15:00',
          },
          {
            date: dayjs().add(3, 'day').format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '08:00',
            end: '14:00',
          },
          {
            date: dayjs().add(15, 'day').format(DATE_FORMAT),
            timezone: 'America/Los_Angeles',
            start: '08:00',
            end: '15:00',
          },
        ],
      });
    },

    routes() {
      this.namespace = 'api';
      const providerAvailability: Record<string, Provider['availability']> = {};
      this.get('/providers', (schema) => {
        return db(schema).providers.all().models;
      });

      this.get('/providers/:id', (schema, request) => {
        const id = request.params.id;
        return db(schema).providers.find(id);
      });

      this.get('/providers/:id/availability', (schema, request) => {
        const id = request.params.id;

        if (id === ALL_PROVIDERS) {
          const providers = db(schema).providers.all().models as Provider[];
          providers.forEach((provider) => {
            if (!providerAvailability[provider.id]) {
              providerAvailability[provider.id] = provider.availability;
            }
          });

          return providerAvailability;
        }
        const provider = db(schema).providers.findBy({ id });
        if (provider) {
          if (providerAvailability[provider.id]) {
            return providerAvailability[provider.id];
          }
          providerAvailability[provider.id] = provider.availability;
          return { id: provider.availability };
        } else {
          return new Response(
            404,
            { some: 'header' },
            { error: 'Provider not found' }
          );
        }
      });

      this.post('/providers/:id/availability', (schema, request) => {
        const id = request.params.id;

        const attrs = JSON.parse(request.requestBody);
        const provider = db(schema).providers.findBy({ id });

        if (provider) {
          // Check for duplicates
          const existingSlotIndex = provider.availability.findIndex(
            (slot) => slot.date === attrs.date
          );

          if (existingSlotIndex === -1) {
            // No duplicate found, add new availability
            provider.update({
              availability: [...provider.availability, attrs],
            });
          } else {
            // Duplicate found, update existing availability
            provider.availability[existingSlotIndex] = attrs;
            provider.update({
              availability: provider.availability,
            });
          }

          providerAvailability[provider.id] = provider.availability.sort(
            (a, b) => {
              return dayjs(a.date).unix() - dayjs(b.date).unix();
            }
          );
          // return provider.availability;
          return { id: provider.availability };
        } else {
          return new Response(
            404,
            { some: 'header' },
            { error: 'Provider not found' }
          );
        }
      });

      this.delete('/providers/:id/availability/:date', (schema, request) => {
        const id = request.params.id;
        const date = request.params.date;

        const provider = db(schema).providers.findBy({ id });

        if (provider) {
          provider.update({
            availability: provider.availability.filter((a) => a.date !== date),
          });

          providerAvailability[provider.id] = provider.availability;
          // return provider.availability;
          return { id: provider.availability };
        } else {
          return new Response(
            404,
            { some: 'header' },
            { error: 'Provider not found' }
          );
        }
      });

      this.get('/schedules', (schema) => {
        const schedules = db(schema).schedules.all().models;
        return schedules;
      });

      this.post('/schedules', (schema, request) => {
        const attrs: Reservation[] = JSON.parse(request.requestBody);

        // Clear existing schedules before creating new ones
        db(schema).schedules.all().destroy();

        // Create new schedules
        attrs.forEach((schedule) => {
          db(schema).schedules.create(schedule);
        });

        return db(schema).schedules.all().models;
      });

      this.get('/reservations', (schema, request) => {
        // add possibility to search by date;
        const { date } = request.queryParams;
        if (date) {
          const testDate = db(schema).reservations.all().models;
          console.log('all reservations', testDate);
          return db(schema).reservations.where((r) => r.date === date);
        } else {
          return db(schema).reservations.all();
        }
      });

      this.post('/reservations', (schema, request) => {
        const attrs = JSON.parse(request.requestBody);
        return db(schema).reservations.create(attrs);
      });

      this.patch('/reservations/:id', (schema, request) => {
        const newAttrs = JSON.parse(request.requestBody);
        const id = request.params.id;
        const reservation = db(schema).reservations.find(id);
        return reservation.update(newAttrs);
      });

      this.del('/reservations/:id', (schema, request) => {
        const id = request.params.id;
        db(schema).reservations.find(id).destroy();
        // Same as before: no body, 204 No Content.
        return new Response(204);
      });

      this.post('/auth/login', (schema, request) => {
        try {
          const { name, password } = JSON.parse(request.requestBody);

          const user = db(schema).users.findBy({ name, password });
          if (user) {
            return new Response(
              200,
              {},
              { user: { ...user.attrs, token: nanoid() } }
            );
          } else {
            return new Response(
              401,
              {},
              { error: 'Invalid email or password' }
            );
          }
        } catch (e) {
          console.log(e);
          return new Response(500, {}, { error: 'Internal Server Error' });
        }
      });
    },
  });
}

import React, {
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
  useContext,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { AvailableDay, Provider } from '../../../types';
import {
  fetchProviders,
  getProviderAvailability,
  getProvidersAvailabilityForExactDay,
} from '../../../utils/providersService';
import { useAuth } from '../../Auth/context/AuthContext';
import { useDay } from '../../Calendar/context/DayContext';
import { DATE_FORMAT, Role } from '../../../consts';
import { ALL_PROVIDERS } from '../../../consts';

interface ProviderContextProps {
  currentProvider: string;
  setCurrentProvider: (provider: string) => void;
  /** The provider's published days, sorted by date. */
  availableSlots: AvailableDay[] | null;
  setAvailableSlots: Dispatch<SetStateAction<AvailableDay[] | null>>;
  /** The selected day's entry, if the provider has published one. */
  currentDaySlots: AvailableDay | null;
  setCurrentDaySlots: Dispatch<SetStateAction<AvailableDay | null>>;
  providers: Provider[];
}

const ProviderContext = createContext<ProviderContextProps | undefined>(
  undefined
);

export const ProviderContextProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [currentProvider, setCurrentProvider] = useState<string>(ALL_PROVIDERS);
  const [availableSlots, setAvailableSlots] = useState<AvailableDay[] | null>(
    []
  );
  const [currentDaySlots, setCurrentDaySlots] = useState<AvailableDay | null>(
    null
  );
  const [providers, setProviders] = useState<Provider[]>([]);
  const { user } = useAuth();
  const { selectedDate } = useDay();

  const fetchProvidersData = useCallback(async () => {
    try {
      const data = await fetchProviders();
      setProviders(data);
    } catch (error) {
      console.error('Failed to fetch providers:', error);
    }
  }, []);

  const fetchProviderAvailability = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      try {
        const providersAvailability =
          await getProviderAvailability(currentProvider);
        // A newer request (another day or provider) started while this one was
        // in flight: its answer would put the previous day's hours back on
        // screen, so drop it.
        if (!isCurrent()) return;

        setAvailableSlots(providersAvailability);

        const exactDay = getProvidersAvailabilityForExactDay(
          providersAvailability,
          selectedDate.format(DATE_FORMAT)
        );
        setCurrentDaySlots(exactDay);

        setProviders((prevProviders) => {
          return prevProviders.map((provider) => {
            if (provider.id === currentProvider) {
              return {
                ...provider,
                availability: providersAvailability,
              };
            }
            return provider;
          });
        });
      } catch (error) {
        console.error('Failed to fetch provider availability:', error);
      }
    },
    [currentProvider, selectedDate]
  );

  useEffect(() => {
    fetchProvidersData();
  }, [fetchProvidersData]);

  useEffect(() => {
    if (
      user &&
      user.role === Role.Provider &&
      user.id &&
      currentProvider !== user.id
    ) {
      setCurrentProvider(user.id);
    }
  }, [user, currentProvider]);

  useEffect(() => {
    let current = true;
    fetchProviderAvailability(() => current);
    return () => {
      current = false;
    };
  }, [fetchProviderAvailability]);

  return (
    <ProviderContext.Provider
      value={{
        currentProvider,
        setCurrentProvider,
        availableSlots,
        setAvailableSlots,
        currentDaySlots,
        setCurrentDaySlots,
        providers,
      }}
    >
      {children}
    </ProviderContext.Provider>
  );
};

// The hook belongs with its context; fast refresh reloads this file fully.
// eslint-disable-next-line react-refresh/only-export-components
export const useProvider = () => {
  const context = useContext(ProviderContext);

  if (!context) {
    throw new Error(
      'useProvider must be used within a ProviderContextProvider'
    );
  }

  return context;
};

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { getServices, type Services } from '@/services';

import { Body, Button, Row } from './components';
import { useTheme } from './theme';

const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices needs a ServicesProvider');
  return services;
}

/** Opens storage and picks up an unfinished activity before showing any screen. */
export function ServicesProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const [services, setServices] = useState<Services | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const open = useCallback(() => {
    getServices()
      .then(async (opened) => {
        await opened.session.open();
        setServices(opened);
        setProblem(null);
      })
      .catch((error: unknown) => {
        setProblem(error instanceof Error ? error.message : String(error));
      });
  }, []);
  useEffect(open, [open]);

  if (services) return <ServicesContext value={services}>{children}</ServicesContext>;
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      {problem ? (
        <>
          <Body>{`Your activities could not be opened. ${problem}`}</Body>
          <Row>
            <Button label="Try again" onPress={open} />
          </Row>
        </>
      ) : (
        <ActivityIndicator color={theme.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: 24, gap: 16 },
});

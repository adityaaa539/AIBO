import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import HistoryScreen from '@/app/(tabs)/history';
import RecordScreen from '@/app/(tabs)/index';
import SettingsScreen from '@/app/(tabs)/settings';
import WalkScreen from '@/app/walk/[id]';
import { at } from '@/domain/__tests__/helpers';
import type { RecorderProblem } from '@/recording/types';
import { createWalkSession } from '@/recording/walkSession';
import type { Services } from '@/services';
import type { StepAccess } from '@/steps/types';
import { openTestDatabase } from '@/storage/__tests__/testDatabase';
import { openWalkRepository } from '@/storage/sqliteWalkRepository';

// Real screens, session and SQLite. Only the phone parts are replaced: GPS, Health Connect, map drawing.
let mockServices: Services;
jest.mock('@/services', () => ({ getServices: async () => mockServices }));
jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Map: ({ children }: { children: React.ReactNode }) => <View testID="map">{children}</View>,
    GeoJSONSource: ({ data }: { data: GeoJSON.Feature<GeoJSON.MultiLineString> }) => (
      <View testID="route" accessibilityLabel={`${data.geometry.coordinates.flat().length} points`} />
    ),
    Camera: () => null,
    Layer: () => null,
    UserLocation: () => null,
  };
});

const routes = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': RecordScreen,
  '(tabs)/history': HistoryScreen,
  '(tabs)/settings': SettingsScreen,
  'walk/[id]': WalkScreen,
};

const phone = {
  problem: null as RecorderProblem | null,
  access: 'granted' as StepAccess,
  steps: 0,
  sources: [] as string[],
};
let clock: number;
const user = userEvent.setup();
const open = (initialUrl = '/') => renderRouter(routes, { initialUrl });
const press = async (name: string) => user.press(await screen.findByRole('button', { name }));
const confirmAlert = async () => {
  const buttons = jest.mocked(Alert.alert).mock.lastCall?.[2];
  await act(async () => buttons?.find((b) => b.text === 'Delete')?.onPress?.());
};
/** 100 m in 72 s. */
const walkPoints = () => Array.from({ length: 25 }, (_, i) => at(i * 3, (i * 100) / 24));

beforeEach(async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  Object.assign(phone, { problem: null, access: 'granted', steps: 0, sources: [] });
  clock = 0;
  const repository = await openWalkRepository(openTestDatabase());
  const recorder = {
    isAllowed: async () => phone.problem === null,
    prepare: async () => phone.problem,
    start: async () => {},
    stop: async () => {},
  };
  mockServices = {
    repository,
    recorder,
    session: createWalkSession({ repository, recorder, now: () => clock }),
    steps: {
      getAccess: async () => phone.access,
      requestAccess: async () => (phone.access = 'granted'),
      read: async () => ({ count: phone.steps, sources: phone.sources, readAt: Date.now() }),
      openSettings: () => {},
    },
  };
});
afterEach(() => jest.restoreAllMocks());

const saveWalk = async () => {
  const id = await mockServices.repository.start(0);
  await mockServices.repository.addPoints(id, walkPoints());
  await mockServices.repository.finish(id, 72_000);
  return id;
};

test('records a walk and shows it with route, distance, time, pace and steps', async () => {
  Object.assign(phone, { steps: 130, sources: ['android'] });
  await open();
  await press('Start');
  await screen.findByRole('button', { name: 'Pause' });
  await act(() => mockServices.session.receive(walkPoints()));
  expect(screen.getByText('0.10 km')).toBeOnTheScreen();

  clock = 72_000;
  await press('Stop');
  expect(await screen.findByText('130')).toBeOnTheScreen();
  expect(screen).toHavePathname('/walk/1');
  expect(screen.getByText('1:12')).toBeOnTheScreen();
  expect(screen.getByText(/^12:0\d/)).toBeOnTheScreen();
  // The filter keeps about one point per 8 m.
  expect(screen.getByLabelText('13 points')).toBeOnTheScreen();
  expect(screen.getByText(/Source: android/)).toBeOnTheScreen();
});

test('pause offers resume, finish and discard', async () => {
  await open();
  await press('Start');
  await press('Pause');
  expect(await screen.findByRole('button', { name: 'Finish' })).toBeOnTheScreen();
  await press('Discard');
  await confirmAlert();
  expect(await screen.findByRole('button', { name: 'Start' })).toBeOnTheScreen();
  expect(await mockServices.repository.listFinished()).toEqual([]);
});

test('says why recording cannot start', async () => {
  phone.problem = 'approximate';
  await open();
  await press('Start');
  expect(Alert.alert).toHaveBeenCalledWith('Precise location is off', expect.any(String), expect.any(Array));
  expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
});

test('explains a walk that was interrupted', async () => {
  const id = await mockServices.repository.start(0);
  await mockServices.repository.addPoints(id, walkPoints());
  clock = 3 * 3_600_000;
  await open();
  expect(await screen.findByText('Your walk was interrupted')).toBeOnTheScreen();
  expect(screen.getByText('1:12')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Resume' })).toBeOnTheScreen();
});

test('missing steps are explained and never shown as a number', async () => {
  const id = await saveWalk();
  await open(`/walk/${id}`);
  expect(await screen.findByText(/No step data/)).toBeOnTheScreen();
  expect(screen.queryByText('0')).toBeNull();
});

test('a walk can be opened from history and deleted', async () => {
  await saveWalk();
  await open('/history');
  await user.press(await screen.findByText('0.10 km'));
  await press('Delete walk');
  await confirmAlert();
  expect(await screen.findByText(/No walks yet/)).toBeOnTheScreen();
});

test('settings connects steps and deletes everything', async () => {
  phone.access = 'not-granted';
  await saveWalk();
  await open('/settings');
  await press('Connect Health Connect');
  expect(await screen.findByText(/Connected to Health Connect/)).toBeOnTheScreen();
  await press('Delete all walks');
  await confirmAlert();
  expect(await mockServices.repository.listFinished()).toEqual([]);
});

test('shows a readable message when storage cannot be opened', async () => {
  mockServices.session.open = async () => {
    throw new Error('disk is full');
  };
  await open();
  expect(await screen.findByText(/disk is full/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
});

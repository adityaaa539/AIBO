import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import HistoryScreen from '@/app/(tabs)/history';
import RecordScreen from '@/app/(tabs)/index';
import SettingsScreen from '@/app/(tabs)/settings';
import SuggestScreen from '@/app/(tabs)/suggest';
import WalkScreen from '@/app/walk/[id]';
import { at } from '@/domain/__tests__/helpers';
import type { RecorderProblem } from '@/recording/types';
import { createWalkSession } from '@/recording/walkSession';
import type { Services } from '@/services';
import type { LiveStepsAccess } from '@/steps/liveSteps';
import { createStepMeter } from '@/steps/stepMeter';
import type { StepAccess } from '@/steps/types';
import { openTestDatabase } from '@/storage/__tests__/testDatabase';
import { openWalkRepository } from '@/storage/sqliteWalkRepository';
import { createChosenLoop } from '@/suggest/chosenLoop';
import type { SuggestRequest, SuggestResult } from '@/suggest/types';

// Real screens, session and SQLite. Only the phone parts are replaced: GPS, Health Connect, map drawing.
let mockServices: Services;
jest.mock('@/services', () => ({ getServices: async () => mockServices }));
jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Map: ({ children }: { children: React.ReactNode }) => <View testID="map">{children}</View>,
    GeoJSONSource: ({ id, data }: { id: string; data: GeoJSON.Feature<GeoJSON.MultiLineString> }) => (
      <View testID={id} accessibilityLabel={`${data.geometry.coordinates.flat().length} points`} />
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
  '(tabs)/suggest': SuggestScreen,
  'walk/[id]': WalkScreen,
};

const phone = {
  problem: null as RecorderProblem | null,
  access: 'granted' as StepAccess,
  steps: 0,
  sources: [] as string[],
  liveAccess: 'granted' as LiveStepsAccess,
  takeStep: (_reading: number) => {},
};
const place = { latitude: 1.23456, longitude: 2.34567 };
const suggestion = (distanceMeters: number, reason: string) => ({
  line: walkPoints().map(({ latitude, longitude }) => ({ latitude, longitude })),
  distanceMeters,
  reasons: [reason],
});
const suggest = jest.fn<Promise<SuggestResult>, [SuggestRequest]>();
const find = jest.fn<ReturnType<Services['placeFinder']['find']>, []>();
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
  Object.assign(phone, { problem: null, access: 'granted', steps: 0, sources: [], liveAccess: 'granted' });
  clock = 0;
  const repository = await openWalkRepository(openTestDatabase());
  const recorder = {
    isAllowed: async () => phone.problem === null,
    prepare: async () => phone.problem,
    start: async () => {},
    stop: async () => {},
  };
  const session = createWalkSession({ repository, recorder, now: () => clock });
  const sensor = {
    requestAccess: async () => phone.liveAccess,
    watch: (listener: (reading: number) => void) => {
      phone.takeStep = listener;
      return () => {};
    },
  };
  mockServices = {
    repository,
    recorder,
    session,
    stepMeter: createStepMeter({ session, sensor }),
    steps: {
      getAccess: async () => phone.access,
      requestAccess: async () => (phone.access = 'granted'),
      read: async () => ({ count: phone.steps, sources: phone.sources, readAt: Date.now() }),
      openSettings: () => {},
    },
    placeFinder: { find },
    suggester: { suggest },
    chosenLoop: createChosenLoop(),
  };
  find.mockReset().mockResolvedValue({ place });
  suggest.mockReset().mockImplementation(async ({ timeOfDay }) => ({
    kind: 'loops',
    loops: [suggestion(3100, `Best ${timeOfDay} loop`), suggestion(2800, 'Second loop')],
  }));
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

test('the step meter shows today before a walk and counts live during it', async () => {
  Object.assign(phone, { steps: 4210, sources: ['android'] });
  await open();
  expect(await screen.findByLabelText('4210 steps today')).toBeOnTheScreen();
  await press('Start');
  expect(await screen.findByLabelText('0 steps this walk')).toBeOnTheScreen();
  await act(async () => {
    phone.takeStep(1);
    phone.takeStep(38);
  });
  expect(screen.getByLabelText('37 steps this walk')).toBeOnTheScreen();
  expect(screen.getByText(/estimate/i)).toBeOnTheScreen();
});

test('the step meter explains missing steps', async () => {
  Object.assign(phone, { access: 'not-granted', liveAccess: 'refused' });
  await open();
  expect(await screen.findByText(/Connect Health Connect/)).toBeOnTheScreen();
  await press('Start');
  expect(await screen.findByText(/Physical activity/)).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^\d+ steps/)).toBeNull();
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

describe('suggest', () => {
  test('says what is sent before anything is sent', async () => {
    await open('/suggest');
    expect(await screen.findByText(/rounded to about 100 m/)).toBeOnTheScreen();
    expect(find).not.toHaveBeenCalled();
    expect(suggest).not.toHaveBeenCalled();
  });

  test('finds loops for the chosen distance and time', async () => {
    await open('/suggest');
    await press('Longer');
    await press('Evening');
    await press('Find loops');
    expect(await screen.findByText('Best evening loop')).toBeOnTheScreen();
    expect(suggest).toHaveBeenCalledWith({ start: place, distanceMeters: 4000, timeOfDay: 'evening' });
    expect(screen.getByText('3.10 km')).toBeOnTheScreen();
    expect(screen.getByText('2.80 km')).toBeOnTheScreen();
    expect(screen.getByText(/© openrouteservice by HeiGIT/)).toBeOnTheScreen();
  });

  test('switching the time updates the loops without looking for the place again', async () => {
    await open('/suggest');
    await press('Evening');
    await press('Find loops');
    await screen.findByText('Best evening loop');
    await press('Morning');
    expect(await screen.findByText('Best morning loop')).toBeOnTheScreen();
    expect(find).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['busy', /in a minute/],
    ['daily-limit', /tomorrow/],
    ['offline', /connection/],
    ['no-street-nearby', /No street/],
    ['no-loops', /another distance/],
    ['unavailable', /not available/],
  ] as const)('explains %s', async (problem, words) => {
    suggest.mockResolvedValue({ kind: 'problem', problem });
    await open('/suggest');
    await press('Find loops');
    expect(await screen.findByText(words)).toBeOnTheScreen();
  });

  test('explains missing location access', async () => {
    find.mockResolvedValue({ problem: 'denied' });
    await open('/suggest');
    await press('Find loops');
    expect(Alert.alert).toHaveBeenCalledWith('Location is not allowed', expect.any(String), expect.any(Array));
    expect(suggest).not.toHaveBeenCalled();
  });

  test('a chosen loop is shown while recording and can be removed', async () => {
    await open('/suggest');
    await press('Find loops');
    await user.press(await screen.findByText('Second loop'));
    await press('Walk this loop');
    expect(screen).toHavePathname('/');
    expect(mockServices.chosenLoop.get()?.distanceMeters).toBe(2800);
    expect(await screen.findByText(/Following a 2.80 km loop/)).toBeOnTheScreen();
    await press('Remove loop');
    expect(screen.queryByText(/Following a/)).toBeNull();
  });

  test('the chosen loop is gone after the walk', async () => {
    mockServices.chosenLoop.set(suggestion(3100, 'Loop'));
    await open();
    await press('Start');
    await press('Stop');
    await screen.findByText(/No route to show/);
    expect(mockServices.chosenLoop.get()).toBeNull();
  });
});

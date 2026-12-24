import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, Share } from 'react-native';

import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import FriendsScreen from '@/app/(tabs)/friends';
import HomeScreen from '@/app/(tabs)/index';
import MapsScreen from '@/app/(tabs)/maps';
import RecordScreen from '@/app/(tabs)/record';
import YouScreen from '@/app/(tabs)/you';
import ProfileScreen from '@/app/profile';
import EditScreen from '@/app/edit/[id]';
import SettingsScreen from '@/app/settings';
import ShareScreen from '@/app/share/[id]';
import SharedWalkScreen from '@/app/shared/[id]';
import WalkScreen from '@/app/walk/[id]';
import { at } from '@/domain/__tests__/helpers';
import type { Sport } from '@/domain/sports';
import type { RecorderProblem } from '@/recording/types';
import { createWalkSession } from '@/recording/walkSession';
import type { Services } from '@/services';
import type { LiveStepsAccess } from '@/steps/liveSteps';
import { createAccount } from '@/social/account';
import {
  SocialError,
  type GoogleResult,
  type Person,
  type Profile,
  type SharedWalk,
  type WeekEntry,
} from '@/social/types';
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
  '(tabs)/index': HomeScreen,
  '(tabs)/friends': FriendsScreen,
  '(tabs)/maps': MapsScreen,
  '(tabs)/record': RecordScreen,
  '(tabs)/you': YouScreen,
  profile: ProfileScreen,
  settings: SettingsScreen,
  'edit/[id]': EditScreen,
  'walk/[id]': WalkScreen,
  'share/[id]': ShareScreen,
  'shared/[id]': SharedWalkScreen,
};

const phone = {
  problem: null as RecorderProblem | null,
  switchedOn: true,
  access: 'granted' as StepAccess,
  steps: 0,
  sources: [] as string[],
  liveAccess: 'granted' as LiveStepsAccess,
  takeStep: (_reading: number) => {},
  files: [] as { name: string; text: string }[],
  isFull: false,
  picked: null as string | null,
};
const TOKEN: GoogleResult = { kind: 'token', idToken: 'token', nonce: 'nonce' };
/** The account server and the Google window. */
const online = {
  reachable: true,
  userId: null as string | null,
  profile: null as Profile | null,
  google: TOKEN as GoogleResult,
  friends: [] as Person[],
  blocked: [] as Person[],
  walks: [] as SharedWalk[],
  week: [] as WeekEntry[],
};
const asha: Profile = { name: 'Asha', username: null, sports: [] };
const person = (id: string, name: string, more: Partial<Profile> = {}): Person => ({
  id,
  name,
  username: null,
  sports: [],
  ...more,
});
const move = (id: string, from: Person[], to?: Person[]) => {
  const [moved] = from.splice(from.findIndex((p) => p.id === id), 1);
  to?.push(moved);
};
const answer = async <T,>(value: () => T) => {
  if (!online.reachable) throw new SocialError('offline');
  return value();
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
const open = (initialUrl = '/record') => renderRouter(routes, { initialUrl });
const press = async (name: string) => user.press(await screen.findByRole('button', { name }));
const confirmAlert = async (choice = 'Delete') => {
  const buttons = jest.mocked(Alert.alert).mock.lastCall?.[2];
  await act(async () => buttons?.find((b) => b.text === choice)?.onPress?.());
};
/** 100 m in 72 s. */
const walkPoints = () => Array.from({ length: 25 }, (_, i) => at(i * 3, (i * 100) / 24));

beforeEach(async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  Object.assign(phone, { problem: null, switchedOn: true, files: [], isFull: false, picked: null, access: 'granted', steps: 0, sources: [], liveAccess: 'granted' });
  Object.assign(online, { reachable: true, userId: null, profile: null, google: TOKEN, friends: [], blocked: [], walks: [], week: [] });
  clock = 0;
  const repository = await openWalkRepository(openTestDatabase());
  const recorder = {
    isAllowed: async () => phone.problem === null,
    isSwitchedOn: async () => phone.switchedOn,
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
    files: {
      share: async ({ name }, write) => {
        if (phone.isFull) throw new Error('disk is full');
        let text = '';
        await write(async (part) => void (text += part));
        phone.files.push({ name, text });
      },
      open: async () => phone.picked,
      clear: async () => void (phone.files = []),
    },
    friends: {
      listPeople: () => answer(() => ({ friends: [...online.friends], blocked: [...online.blocked] })),
      createInvite: () => answer(() => 'ABCDEFGHJK'),
      acceptInvite: (code) =>
        answer(() => {
          if (code !== 'GOODCODE22') throw new SocialError('invite-not-valid');
          online.friends.push(person('zoe', 'Zoe'));
        }),
      removeFriend: (_me, id) => answer(() => move(id, online.friends)),
      block: (id) => answer(() => move(id, online.friends, online.blocked)),
      unblock: (id) => answer(() => move(id, online.blocked)),
    },
    sharing: {
      shareWalk: (ownerId, id, route) => answer(() => void online.walks.push({ ...route, id, ownerId })),
      listSharedWalks: () => answer(() => [...online.walks]),
      getSharedWalk: (id) => answer(() => online.walks.find((w) => w.id === id) ?? null),
      unshareWalk: (id) => answer(() => void (online.walks = online.walks.filter((w) => w.id !== id))),
      unshareAll: (me) => answer(() => void (online.walks = online.walks.filter((w) => w.ownerId !== me))),
      readWeek: (me) =>
        answer(() => ({ joined: online.week.some((e) => e.personId === me), entries: [...online.week] })),
      saveWeek: (me, _week, distanceMeters) =>
        answer(() => {
          online.week = [...online.week.filter((e) => e.personId !== me), { personId: me, distanceMeters }];
        }),
      leaveLeaderboard: (me) => answer(() => void (online.week = online.week.filter((e) => e.personId !== me))),
    },
    account: createAccount({
      google: { signIn: async () => online.google, signOut: async () => {} },
      backend: {
        getUserId: async () => online.userId,
        signIn: () => answer(() => void (online.userId = 'me')),
        signOut: () => answer(() => void (online.userId = null)),
        getProfile: () => answer(() => online.profile),
        saveProfile: (_id, changes) =>
          answer(() => {
            if (changes.username === 'taken') throw new SocialError('username-taken');
            online.profile = { ...asha, ...online.profile, ...changes };
          }),
        deleteAccount: () => answer(() => void (online.profile = null)),
      },
    }),
  };
  find.mockReset().mockResolvedValue({ place });
  suggest.mockReset().mockImplementation(async ({ timeOfDay }) => ({
    kind: 'loops',
    loops: [suggestion(3100, `Best ${timeOfDay} loop`), suggestion(2800, 'Second loop')],
  }));
});
afterEach(() => jest.restoreAllMocks());

const saveWalk = async (sport: Sport = 'walk') => {
  const id = await mockServices.repository.start(0, sport);
  await mockServices.repository.addPoints(id, walkPoints());
  await mockServices.repository.finish(id, 72_000);
  return id;
};

/** 3 km north in 36 minutes. */
const saveLongWalk = async (start = Date.now()) => {
  const id = await mockServices.repository.start(start, 'walk');
  const points = Array.from({ length: 215 }, (_, i) => ({ ...at(0, i * 14), time: start + i * 10_000 }));
  await mockServices.repository.addPoints(id, points);
  await mockServices.repository.finish(id, start + 214 * 10_000);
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

test('shows the climb while recording and afterwards', async () => {
  await open();
  await press('Hiking');
  await press('Start');
  await screen.findByRole('button', { name: 'Pause' });
  expect(screen.getByLabelText('Climb, about: –')).toBeOnTheScreen();
  // 20 minutes, 5 m up in each.
  const uphill = Array.from({ length: 401 }, (_, i) => ({ ...at(i * 3, i * 3), altitude: i / 4, altitudeAccuracy: 3 }));
  await act(() => mockServices.session.receive(uphill));
  expect(screen.getByLabelText('Climb, about: 100 m')).toBeOnTheScreen();
  clock = 1_200_000;
  await press('Stop');
  expect(await screen.findByRole('button', { name: 'Delete hike' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Climb, about: 100 m')).toBeOnTheScreen();
});

describe('GPS while recording', () => {
  const receive = (accuracy: number) =>
    act(() => mockServices.session.receive(walkPoints().map((point) => ({ ...point, accuracy }))));

  test('says how good it is, and nothing when no activity is running', async () => {
    await open();
    await screen.findByRole('button', { name: 'Start' });
    expect(screen.queryByText(/GPS/)).toBeNull();
    await press('Start');
    expect(await screen.findByText('Searching for GPS')).toBeOnTheScreen();
    await receive(6);
    expect(screen.getByText('GPS good')).toBeOnTheScreen();
    await press('Pause');
    await screen.findByRole('button', { name: 'Resume' });
    expect(screen.queryByText(/GPS/)).toBeNull();
  });

  test('warns that a weak signal is not counted', async () => {
    await open();
    await press('Start');
    await receive(60);
    expect(await screen.findByText('GPS weak')).toBeOnTheScreen();
    expect(screen.getByText(/does not count/)).toBeOnTheScreen();
  });

  test('notices when readings stop', async () => {
    await open();
    await press('Start');
    await receive(6);
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + 17_000);
    expect(await screen.findByText('Searching for GPS', {}, { timeout: 3000 })).toBeOnTheScreen();
  });

  test('says when location was switched off', async () => {
    phone.switchedOn = false;
    await open();
    await press('Start');
    expect(await screen.findByText('Location is switched off')).toBeOnTheScreen();
  });
});

describe('sports', () => {
  test('a ride shows speed and no steps, live and afterwards', async () => {
    Object.assign(phone, { steps: 130, sources: ['android'] });
    await open();
    await press('Cycling');
    await press('Start');
    await screen.findByRole('button', { name: 'Pause' });
    // 100 m in 12 s.
    await act(() => mockServices.session.receive(walkPoints().map((point) => ({ ...point, time: point.time / 6 }))));
    expect(screen.getByLabelText('Speed now: 30.0 km/h')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Average speed: /)).toBeOnTheScreen();
    expect(screen.queryByText(/steps/)).toBeNull();
    clock = 12_000;
    await press('Stop');
    expect(await screen.findByRole('button', { name: 'Delete ride' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Average speed: 30.0 km/h')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Steps/)).toBeNull();
    expect((await mockServices.repository.get(1))?.steps).toBeNull();
  });

  test('starts with the sport of the last activity', async () => {
    await saveWalk('hike');
    await open();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hiking' })).toBeSelected());
    await press('Start');
    expect(await screen.findByText(/steps this hike/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Hiking' })).toBeNull();
  });

  test('puts the sports of the profile first', async () => {
    Object.assign(online, { userId: 'me', profile: { ...asha, sports: ['ride', 'hike'] } });
    await open('/');
    await waitFor(() => expect(mockServices.account.getState().kind).toBe('ready'));
    await press('Record your first activity');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cycling' })).toBeSelected());
    const names = screen.getAllByText(/^(Walking|Running|Cycling|Hiking)$/).map((label) => label.props.children);
    expect(names).toEqual(['Cycling', 'Hiking', 'Walking', 'Running']);
  });

  test('lists each activity by its sport', async () => {
    await saveWalk('run');
    await open('/you');
    await press('Activities');
    expect(await screen.findByText(/ run$/)).toBeOnTheScreen();
  });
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
  const id = await mockServices.repository.start(0, 'walk');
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
  await open('/you');
  await press('Activities');
  await user.press(await screen.findByText('0.10 km'));
  await press('Delete walk');
  await confirmAlert();
  expect(await screen.findByText(/No activities yet/)).toBeOnTheScreen();
});

test.each([
  ['the progress', '/you', 'listFinished', '0.00 km'],
  ['the home screen', '/', 'listFinished', '0.10 km'],
  ['a walk', '/walk/1', 'get', '0.10 km'],
] as const)('says when %s could not be loaded, and can try again', async (_, path, method, distance) => {
  await saveWalk();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const broken = jest.spyOn(mockServices.repository, method).mockRejectedValue(new Error('disk'));
  await open(path);
  expect(await screen.findByText(/could not be loaded/)).toBeOnTheScreen();
  expect(screen.queryByText(/No activities yet|no longer exists/)).toBeNull();
  broken.mockRestore();
  await press('Try again');
  expect((await screen.findAllByText(distance)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/could not be loaded/)).toBeNull();
});

test('settings connects steps and deletes everything', async () => {
  phone.access = 'not-granted';
  await saveWalk();
  await open('/settings');
  await press('Connect Health Connect');
  expect(await screen.findByText(/Connected to Health Connect/)).toBeOnTheScreen();
  await press('Delete all activities');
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

describe('name and notes', () => {
  test('can be added and are shown on the page and in the list', async () => {
    await open(`/walk/${await saveWalk()}`);
    await press('Name and notes');
    await user.type(await screen.findByLabelText('Name (optional)'), 'Around the lake');
    await user.type(screen.getByLabelText('Notes (optional)'), 'Two swans.');
    expect(screen.getByText(/Only you see/)).toBeOnTheScreen();
    await press('Save');
    expect(await screen.findByText('Two swans.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/walk/1');
    expect(await mockServices.repository.listFinished()).toMatchObject([{ name: 'Around the lake' }]);
  });

  test('start with what is saved, and stay when saving fails', async () => {
    const id = await saveWalk();
    await mockServices.repository.describe(id, { name: 'Old name', notes: null });
    await open(`/edit/${id}`);
    const field = await screen.findByLabelText('Name (optional)');
    expect(field.props.value).toBe('Old name');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(mockServices.repository, 'describe').mockRejectedValue(new Error('disk is full'));
    await user.type(field, ' 2');
    await press('Save');
    expect(Alert.alert).toHaveBeenCalledWith('Not saved', expect.any(String));
    expect(screen.getByLabelText('Name (optional)').props.value).toBe('Old name 2');
  });

  test('an activity that no longer exists', async () => {
    await open('/edit/99');
    expect(await screen.findByText('This activity no longer exists.')).toBeOnTheScreen();
  });

  test('friends get neither of them', async () => {
    Object.assign(online, { userId: 'me', profile: asha });
    const id = await saveWalk();
    await mockServices.repository.describe(id, { name: 'Secret name', notes: 'Secret notes' });
    await open(`/share/${id}`);
    await press('Share');
    expect(online.walks).toHaveLength(1);
    expect(JSON.stringify(online.walks)).not.toContain('Secret');
  });
});

describe('splits and charts', () => {
  /** Hilly for 3 km: 30 m up and down again. */
  const saveHike = async (sport: Sport = 'hike') => {
    const id = await mockServices.repository.start(0, sport);
    const points = Array.from({ length: 701 }, (_, i) => ({
      ...at(i * 3, i * 4.5),
      altitude: 250 + 30 * Math.sin((Math.PI * i) / 700),
      altitudeAccuracy: 4,
    }));
    await mockServices.repository.addPoints(id, points);
    await mockServices.repository.finish(id, 2_100_000);
    return id;
  };

  test('lists the time for each kilometre and marks the fastest', async () => {
    await open(`/walk/${await saveHike()}`);
    expect(await screen.findByRole('header', { name: 'Splits' })).toBeOnTheScreen();
    expect(screen.getAllByLabelText(/^Kilometre \d: 11:\d\d, 11:\d\d \/km/)).toHaveLength(3);
    expect(screen.getAllByLabelText(/fastest/)).toHaveLength(1);
    expect(screen.getByLabelText(/^Last 0\.1\d km: /)).toBeOnTheScreen();
  });

  test('the charts can be read step by step, and the map shows the place', async () => {
    await open(`/walk/${await saveHike()}`);
    const chart = await screen.findByLabelText('Pace along the way');
    expect(screen.getByLabelText('Height along the way')).toBeOnTheScreen();
    expect(screen.getByText(/averages over 2 minutes/)).toBeOnTheScreen();
    expect(screen.queryByTestId('marker')).toBeNull();
    const step = (actionName: string) => fireEvent(chart, 'accessibilityAction', { nativeEvent: { actionName } });
    await step('increment');
    expect(screen.getByText(/^0\.00 km: 11:\d\d \/km$/)).toBeOnTheScreen();
    expect(screen.getByText('0.00 km: ±0 m')).toBeOnTheScreen();
    expect(screen.getByTestId('marker')).toBeOnTheScreen();
    for (let i = 0; i < 70; i++) await step('increment');
    expect(screen.getByText(/^1\.5\d km: \+29 m$/)).toBeOnTheScreen();
    await step('decrement');
    expect(screen.getByText(/^1\.5\d km: 11:\d\d \/km$/)).toBeOnTheScreen();
    // A finger at three quarters of the chart.
    await fireEvent(chart, 'layout', { nativeEvent: { layout: { width: 200 } } });
    await fireEvent(chart, 'responderMove', { nativeEvent: { locationX: 150 } });
    expect(screen.getByText(/^2\.3\d km: 11:\d\d \/km$/)).toBeOnTheScreen();
  });

  test('a ride shows speed, and unknown heights show no chart', async () => {
    const id = await mockServices.repository.start(0, 'ride');
    await mockServices.repository.addPoints(id, Array.from({ length: 401 }, (_, i) => at(i * 3, i * 18)));
    await mockServices.repository.finish(id, 1_200_000);
    await open(`/walk/${id}`);
    expect(await screen.findByLabelText('Speed along the way')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Height along the way')).toBeNull();
    expect(screen.getByLabelText(/^Kilometre 1: 2:4\d, 21\.\d km\/h/)).toBeOnTheScreen();
    expect(screen.getByText(/averages over 1 minute/)).toBeOnTheScreen();
  });

  test('a short activity has neither', async () => {
    await open(`/walk/${await saveWalk()}`);
    await screen.findByRole('button', { name: 'Delete walk' });
    expect(screen.queryByRole('header', { name: 'Splits' })).toBeNull();
    expect(screen.queryByLabelText('Pace along the way')).toBeNull();
  });
});

describe('export', () => {
  test('one activity, after saying that the file has the exact start and end', async () => {
    await open(`/walk/${await saveWalk('run')}`);
    await press('Export GPX file');
    expect(phone.files).toEqual([]);
    expect(jest.mocked(Alert.alert).mock.lastCall?.[1]).toMatch(/exact route with start and end/);
    await confirmAlert('Export');
    expect(phone.files.map(({ name }) => name)).toEqual([expect.stringMatching(/^aibo-run-.*\.gpx$/)]);
  });

  test('all activities, from the settings', async () => {
    await saveWalk();
    await saveLongWalk();
    await open('/settings');
    await press('Export all activities');
    await confirmAlert('Export');
    expect(phone.files[0].text.match(/<trk>/g)).toHaveLength(2);
  });

  test('says when there is nothing to export, and when it did not work', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await open('/settings');
    await press('Export all activities');
    await confirmAlert('Export');
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toBe('Nothing to export');
    await saveWalk();
    phone.isFull = true;
    await press('Export all activities');
    await confirmAlert('Export');
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toBe('Not exported');
  });

  test('deleting an activity or everything also deletes exported files', async () => {
    const id = await saveWalk();
    await saveWalk();
    phone.files = [{ name: 'old.gpx', text: '' }];
    await open(`/walk/${id}`);
    await press('Delete walk');
    await confirmAlert();
    expect(phone.files).toEqual([]);
    phone.files = [{ name: 'old.gpx', text: '' }];
    await open('/settings');
    await press('Delete all activities');
    await confirmAlert();
    expect(phone.files).toEqual([]);
  });
});

describe('backup', () => {
  const alertTitle = () => jest.mocked(Alert.alert).mock.lastCall?.[0];
  const alertText = () => jest.mocked(Alert.alert).mock.lastCall?.[1];
  const startAgain = async () => {
    mockServices = { ...mockServices, repository: await openWalkRepository(openTestDatabase()) };
  };

  test('is saved after saying what is in it, and restored in an empty app', async () => {
    await saveWalk();
    await saveLongWalk();
    await open('/settings');
    expect(await screen.findByText(/2 activities are in no backup yet/)).toBeOnTheScreen();
    await press('Save backup');
    expect(phone.files).toEqual([]);
    expect(alertText()).toMatch(/where you live.*not encrypted.*never send it/s);
    await confirmAlert('Continue');
    expect(phone.files.map(({ name }) => name)).toEqual([expect.stringMatching(/^aibo-backup-.*\.aibo$/)]);
    // The phone does not tell the app whether the file was kept.
    expect(alertTitle()).toBe('Did you save the file?');
    expect(screen.getByText(/2 activities are in no backup yet/)).toBeOnTheScreen();
    await confirmAlert('Yes');
    expect(await screen.findByText(/All your activities are in a backup/)).toBeOnTheScreen();

    phone.picked = phone.files[0].text;
    await startAgain();
    await open('/settings');
    await press('Restore backup');
    await waitFor(() => expect(alertTitle()).toBe('Backup restored'));
    expect(alertText()).toBe('2 activities were added.');
    expect(await mockServices.repository.listFinished()).toHaveLength(2);
    await press('Restore backup');
    await waitFor(() => expect(alertText()).toBe('Nothing was added. All 2 activities were already here.'));
  });

  test('explains a file that cannot be used, and nothing happens without a file', async () => {
    await open('/settings');
    await press('Restore backup');
    expect(Alert.alert).not.toHaveBeenCalled();
    phone.picked = '<gpx/>';
    await press('Restore backup');
    await waitFor(() => expect(alertTitle()).toBe('Not restored'));
    expect(alertText()).toMatch(/not an AIBO backup/);
  });

  test('says when there is nothing to save, and when it did not work', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await open('/settings');
    await press('Save backup');
    await confirmAlert('Continue');
    expect(alertTitle()).toBe('Nothing to save');
    await saveWalk();
    phone.isFull = true;
    await press('Save backup');
    await confirmAlert('Continue');
    expect(alertTitle()).toBe('Not saved');
  });

  test('is not possible while recording', async () => {
    await mockServices.session.start('walk');
    await open('/settings');
    expect(await screen.findByRole('button', { name: 'Restore backup' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save backup' })).toBeDisabled();
  });

  test('the You tab reminds only when something is in no backup for two weeks', async () => {
    await mockServices.repository.markBackedUp([await saveWalk()]);
    await saveLongWalk(Date.now() - 3_600_000 * 24);
    await open('/you');
    await screen.findByText('This week');
    expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull();
    await saveWalk('run'); // In 1970.
    await open('/you');
    expect(await screen.findByText(/2 activities are in no backup/)).toBeOnTheScreen();
    await press('Back up now');
    expect(screen).toHavePathname('/settings');
  });
});

describe('home', () => {
  test('starts with an invitation when there are no walks', async () => {
    await open('/');
    expect(await screen.findByLabelText('AIBO')).toBeOnTheScreen();
    await press('Record your first activity');
    expect(screen).toHavePathname('/record');
  });

  test('sums up this week and shows recent walks with their route', async () => {
    const id = await saveLongWalk();
    await saveWalk(); // In 1970, so not this week.
    await open('/');
    expect(await screen.findByLabelText('This week: 3.00 km, 35:40, 1 activity')).toBeOnTheScreen();
    expect(await screen.findAllByLabelText('Route')).toHaveLength(2);
    await user.press(screen.getAllByText('3.00 km').at(-1)!);
    expect(screen).toHavePathname(`/walk/${id}`);
  });

  test('leads back to a walk that is being recorded', async () => {
    await mockServices.session.start('walk');
    await open('/');
    expect(await screen.findByText('Recording a walk')).toBeOnTheScreen();
    await press('Open recording');
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeOnTheScreen();
  });

  test('says when a walk was interrupted', async () => {
    const id = await mockServices.repository.start(0, 'walk');
    await mockServices.repository.addPoints(id, walkPoints());
    clock = 3 * 3_600_000;
    await open('/');
    expect(await screen.findByText('Your walk was interrupted')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open recording' })).toBeOnTheScreen();
  });
});

describe('you', () => {
  test('shows the last 12 weeks, and the numbers of a chosen week', async () => {
    await saveLongWalk();
    await saveLongWalk(Date.now() - 7 * 24 * 3_600_000);
    await saveLongWalk(Date.now() - 7 * 24 * 3_600_000);
    await open('/you');
    expect(await screen.findByText('This week')).toBeOnTheScreen();
    expect(screen.getByLabelText('Distance: 3.00 km')).toBeOnTheScreen();
    const weeks = screen.getAllByRole('button', { name: /^Week of/ });
    expect(weeks).toHaveLength(12);
    await user.press(weeks[10]);
    expect(screen.getByLabelText('Distance: 5.99 km')).toBeOnTheScreen();
    expect(screen.getByLabelText('Activities: 2')).toBeOnTheScreen();
    expect(screen.queryByText('This week')).toBeNull();
  });

  test('the chart can show one sport', async () => {
    await saveLongWalk();
    await saveWalk('hike'); // In 1970, so the sport is offered, but not in these weeks.
    const ride = await mockServices.repository.start(Date.now(), 'ride');
    await mockServices.repository.finish(ride, Date.now() + 60_000);
    await open('/you');
    expect(await screen.findByLabelText('Activities: 2')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Running' })).toBeNull();
    await press('Cycling');
    expect(screen.getByLabelText('Activities: 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Distance: 0.00 km')).toBeOnTheScreen();
    await press('All sports');
    expect(screen.getByLabelText('Activities: 2')).toBeOnTheScreen();
  });

  test('no choice of sports when there is only one', async () => {
    await saveLongWalk();
    await open('/you');
    await screen.findByText('This week');
    expect(screen.queryByRole('button', { name: 'All sports' })).toBeNull();
  });

  test('opens the settings', async () => {
    await open('/you');
    await press('Settings');
    expect(screen).toHavePathname('/settings');
    expect(await screen.findByText('Privacy')).toBeOnTheScreen();
  });
});

describe('maps', () => {
  test('says what is sent before anything is sent', async () => {
    await open('/maps');
    expect(await screen.findByTestId('map')).toBeOnTheScreen();
    expect(await screen.findByText(/rounded to about 100 m/)).toBeOnTheScreen();
    expect(find).not.toHaveBeenCalled();
    expect(suggest).not.toHaveBeenCalled();
  });

  test('shows no map of the area before location is allowed', async () => {
    phone.problem = 'denied';
    await open('/maps');
    await screen.findByRole('button', { name: 'Find loops' });
    expect(screen.queryByTestId('map')).toBeNull();
  });

  test('finds loops for the chosen distance and time', async () => {
    await open('/maps');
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
    await open('/maps');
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
    await open('/maps');
    await press('Find loops');
    expect(await screen.findByText(words)).toBeOnTheScreen();
  });

  test('explains missing location access', async () => {
    find.mockResolvedValue({ problem: 'denied' });
    await open('/maps');
    await press('Find loops');
    expect(Alert.alert).toHaveBeenCalledWith('Location is not allowed', expect.any(String), expect.any(Array));
    expect(suggest).not.toHaveBeenCalled();
  });

  test('a chosen loop is shown while recording and can be removed', async () => {
    await open('/maps');
    await press('Find loops');
    await user.press(await screen.findByText('Second loop'));
    await press('Walk this loop');
    expect(screen).toHavePathname('/record');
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

describe('account', () => {
  beforeEach(() => void jest.spyOn(console, 'warn').mockImplementation(() => {}));

  test('says what is sent, signs in and asks for a name', async () => {
    await open('/friends');
    expect(await screen.findByText(/email address/)).toBeOnTheScreen();
    await press('Sign in with Google');
    const save = await screen.findByRole('button', { name: 'Save name' });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText('Your name'), 'Asha');
    await press('Save name');
    expect(await screen.findByText(/Asha/)).toBeOnTheScreen();
    expect(online.profile?.name).toBe('Asha');
  });

  test.each([
    ['no-google', /not available on this phone/],
    ['no-account', /Google account/],
    ['failed', /did not work/],
  ] as const)('explains %s', async (problem, words) => {
    online.google = { kind: 'problem', problem };
    await open('/friends');
    await press('Sign in with Google');
    expect(Alert.alert).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(words));
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeOnTheScreen();
  });

  test('closing the Google window shows no message', async () => {
    online.google = { kind: 'cancelled' };
    await open('/friends');
    await press('Sign in with Google');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  test('without a connection a signed-in person can try again', async () => {
    Object.assign(online, { userId: 'me', profile: asha, reachable: false });
    await open('/friends');
    expect(await screen.findByText(/connection/)).toBeOnTheScreen();
    online.reachable = true;
    await press('Try again');
    expect(await screen.findByText(/Asha/)).toBeOnTheScreen();
  });

  test('Settings offers sign out only to a signed-in person', async () => {
    await open('/settings');
    await screen.findByText('Privacy');
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });

  test('signs out in Settings', async () => {
    Object.assign(online, { userId: 'me', profile: asha });
    await open('/settings');
    await press('Sign out');
    expect(online.userId).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });

  test('deletes the account after asking, and keeps the walks', async () => {
    Object.assign(online, { userId: 'me', profile: asha });
    await saveWalk();
    await open('/settings');
    await press('Delete account');
    expect(online.profile?.name).toBe('Asha');
    await confirmAlert();
    expect(online.profile).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
    expect(await mockServices.repository.listFinished()).toHaveLength(1);
  });
});

describe('profile', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.assign(online, { userId: 'me', profile: { name: 'Asha', username: 'asha', sports: ['walk'] } });
  });
  const chip = (name: string) => screen.getByRole('button', { name });

  test('is shown on the You tab and can be changed there', async () => {
    await open('/you');
    expect(await screen.findByText('@asha')).toBeOnTheScreen();
    expect(screen.getByText('Walking')).toBeOnTheScreen();
    await press('Edit profile');
    expect(await screen.findByText(/Friends see/)).toBeOnTheScreen();
    expect(chip('Walking')).toBeSelected();
    const username = screen.getByLabelText('Username (optional)');
    await user.clear(username);
    await user.type(username, 'Asha_M');
    await press('Walking');
    await press('Hiking');
    await press('Cycling');
    await press('Save profile');
    expect(await screen.findByText('@asha_m')).toBeOnTheScreen();
    expect(screen).toHavePathname('/you');
    expect(screen.getByText('Cycling, Hiking')).toBeOnTheScreen();
    expect(online.profile).toEqual({ name: 'Asha', username: 'asha_m', sports: ['ride', 'hike'] });
  });

  test('keeps what was typed when the username is taken', async () => {
    await open('/you');
    await press('Edit profile');
    const username = await screen.findByLabelText('Username (optional)');
    await user.clear(username);
    await user.type(username, 'taken');
    await press('Save profile');
    expect(Alert.alert).toHaveBeenCalledWith('Profile not saved', expect.stringMatching(/taken/));
    expect(screen.getByLabelText('Username (optional)')).toHaveDisplayValue('taken');
    expect(online.profile?.username).toBe('asha');
  });

  test('cannot save a name or username that does not work', async () => {
    await open('/you');
    await press('Edit profile');
    const username = await screen.findByLabelText('Username (optional)');
    await user.type(username, ' m');
    expect(chip('Save profile')).toBeDisabled();
    await user.clear(username);
    expect(chip('Save profile')).toBeEnabled();
    await user.clear(screen.getByLabelText('Your name'));
    expect(chip('Save profile')).toBeDisabled();
  });

  test('without an account there is nothing to edit', async () => {
    Object.assign(online, { userId: null });
    await open('/you');
    await screen.findByText('This week');
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
  });
});

describe('friends', () => {
  test('shows username and sports of a friend', async () => {
    await open('/friends');
    await press('Ben');
    expect(Alert.alert).toHaveBeenCalledWith('Ben', expect.stringContaining('@ben_w · Running, Hiking'), expect.any(Array));
  });

  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.assign(online, { userId: 'me', profile: asha, friends: [person('ben', 'Ben', { username: 'ben_w', sports: ['run', 'hike'] })] });
  });

  test('creates a code and shares it', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await open('/friends');
    await press('Create invite code');
    expect(await screen.findByText('ABCDE-FGHJK')).toBeOnTheScreen();
    await press('Send code');
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('ABCDE-FGHJK') });
  });

  test('adds a friend with a code', async () => {
    await open('/friends');
    expect(await screen.findByRole('button', { name: 'Add friend' })).toBeDisabled();
    await user.type(screen.getByLabelText('Code from your friend'), 'GOODCODE22');
    await press('Add friend');
    expect(await screen.findByRole('button', { name: 'Zoe' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Code from your friend')).toHaveDisplayValue('');
  });

  test('explains a wrong code and keeps it for correcting', async () => {
    await open('/friends');
    await user.type(await screen.findByLabelText('Code from your friend'), 'WRONG');
    await press('Add friend');
    expect(Alert.alert).toHaveBeenCalledWith('Friend not added', expect.stringMatching(/used, expired/));
    expect(screen.getByLabelText('Code from your friend')).toHaveDisplayValue('WRONG');
  });

  test('removes a friend after asking', async () => {
    await open('/friends');
    await press('Ben');
    expect(online.friends).toHaveLength(1);
    await confirmAlert('Remove');
    expect(screen.queryByRole('button', { name: 'Ben' })).toBeNull();
    expect(online.blocked).toEqual([]);
  });

  test('blocks and unblocks', async () => {
    await open('/friends');
    await press('Ben');
    await confirmAlert('Block');
    await press('Unblock Ben');
    expect(online.blocked).toEqual([]);
    expect(online.friends).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Unblock Ben' })).toBeNull();
  });

  test('says when there are no friends yet, but not when they could not be loaded', async () => {
    online.friends = [];
    await open('/friends');
    expect(await screen.findByText(/No friends yet/)).toBeOnTheScreen();
    mockServices.friends.listPeople = async () => Promise.reject(new SocialError('offline'));
    await open('/friends');
    expect(await screen.findByText(/Check your internet connection/)).toBeOnTheScreen();
    expect(screen.queryByText(/No friends yet/)).toBeNull();
  });
});

const bensWalk: SharedWalk = {
  id: 'bens-walk',
  ownerId: 'ben',
  sport: 'walk',
  walkedOn: '2026-12-20',
  distanceMeters: 4200,
  durationSeconds: 3000,
  lines: [[{ latitude: 1, longitude: 2 }, { latitude: 1.1, longitude: 2.1 }]],
};

describe('sharing', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.assign(online, { userId: 'me', profile: asha, friends: [person('ben', 'Ben', { username: 'ben_w', sports: ['run', 'hike'] })] });
  });

  test('shows a preview, sends exactly that, and can be undone', async () => {
    const id = await saveLongWalk();
    await open(`/walk/${id}`);
    await press('Share with friends');
    const preview = await screen.findByLabelText(/^\d+ points$/);
    expect(online.walks).toEqual([]);
    await press('Share');
    expect(online.walks).toHaveLength(1);
    const [sent] = online.walks;
    expect(preview.props.accessibilityLabel).toBe(`${sent.lines.flat().length} points`);
    expect(sent.lines.flat().length).toBeLessThan(180);
    expect(sent).toMatchObject({ ownerId: 'me', distanceMeters: 3000 });
    expect(await mockServices.repository.listHiddenPlaces()).toHaveLength(2);

    expect(screen).toHavePathname(`/walk/${id}`);
    await press('Stop sharing');
    expect(online.walks).toEqual([]);
    expect(await screen.findByRole('button', { name: 'Share with friends' })).toBeOnTheScreen();
  });

  test('says when only numbers are shared', async () => {
    const id = await saveWalk();
    await open(`/share/${id}`);
    expect(await screen.findByText(/too short/)).toBeOnTheScreen();
    await press('Share');
    expect(online.walks[0].lines).toEqual([]);
  });

  test('a failed try can be repeated without a second copy or second circles', async () => {
    const id = await saveLongWalk();
    await open(`/share/${id}`);
    online.reachable = false;
    await press('Share');
    expect(Alert.alert).toHaveBeenCalledWith('Not shared', expect.stringMatching(/connection/));
    const firstId = (await mockServices.repository.get(id))?.shareId;
    online.reachable = true;
    await press('Share');
    expect(online.walks.map((w) => w.id)).toEqual([firstId]);
    expect(await mockServices.repository.listHiddenPlaces()).toHaveLength(2);
  });

  test('without a connection it does not offer sharing a walk that may be shared already', async () => {
    const id = await saveLongWalk();
    await open(`/share/${id}`);
    await press('Share');
    online.reachable = false;
    await open(`/walk/${id}`);
    expect(await screen.findByText(/may still see this/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Share with friends' })).toBeNull();
    online.reachable = true;
    await press('Check again');
    await press('Stop sharing');
    expect(online.walks).toEqual([]);
  });

  test('asks to sign in first', async () => {
    online.userId = null;
    await open(`/share/${await saveLongWalk()}`);
    await press('Go to Friends');
    expect(screen).toHavePathname('/friends');
  });

  test('deleting a shared walk also removes it for friends', async () => {
    const id = await saveLongWalk();
    await mockServices.sharing.shareWalk('me', await mockServices.repository.getShareId(id), bensWalk);
    await open(`/walk/${id}`);
    await screen.findByRole('button', { name: 'Stop sharing' });
    online.reachable = false;
    await press('Delete walk');
    await confirmAlert();
    expect(await mockServices.repository.get(id)).not.toBeNull();
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toMatch(/still see/);
    online.reachable = true;
    await press('Delete walk');
    await confirmAlert();
    expect(online.walks).toEqual([]);
    expect(await mockServices.repository.get(id)).toBeNull();
  });

  test('without a connection a shared walk can be deleted on the phone only', async () => {
    const id = await saveLongWalk();
    await mockServices.repository.getShareId(id);
    online.reachable = false;
    await open(`/walk/${id}`);
    await press('Delete walk');
    await confirmAlert();
    expect(await mockServices.repository.get(id)).not.toBeNull();
    await confirmAlert('Delete here only');
    expect(await mockServices.repository.get(id)).toBeNull();
  });

  test('deleting all walks also removes what I shared, not what friends shared', async () => {
    await saveLongWalk();
    online.walks = [{ ...bensWalk, id: 'mine', ownerId: 'me' }, bensWalk];
    await open('/settings');
    await screen.findByRole('button', { name: 'Sign out' });
    await press('Delete all activities');
    await confirmAlert();
    expect(online.walks).toEqual([bensWalk]);
    expect(await mockServices.repository.listFinished()).toEqual([]);
  });

  test('deleting all walks while the sign-in is still being checked removes shared ones too', async () => {
    await saveLongWalk();
    online.walks = [{ ...bensWalk, id: 'mine', ownerId: 'me' }];
    const { refresh } = mockServices.account;
    const slow = jest.spyOn(mockServices.account, 'refresh').mockReturnValue(new Promise(() => {}));
    await open('/settings');
    await press('Delete all activities');
    expect(jest.mocked(Alert.alert).mock.lastCall?.[1]).toMatch(/friends/);
    slow.mockImplementation(refresh);
    online.reachable = false;
    await confirmAlert();
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toMatch(/still see/);
    expect(await mockServices.repository.listFinished()).toHaveLength(1);
    online.reachable = true;
    await press('Delete all activities');
    await confirmAlert();
    expect(online.walks).toEqual([]);
    expect(await mockServices.repository.listFinished()).toEqual([]);
  });

  test('someone signed out is told that shared walks stay', async () => {
    online.userId = null;
    await saveLongWalk();
    await open('/settings');
    await waitFor(() => expect(mockServices.account.getState().kind).toBe('signed-out'));
    await press('Delete all activities');
    expect(jest.mocked(Alert.alert).mock.lastCall?.[1]).toMatch(/sign in first/);
    await confirmAlert();
    expect(await mockServices.repository.listFinished()).toEqual([]);
  });

  test('shows what friends shared', async () => {
    online.walks = [bensWalk];
    await open('/friends');
    await user.press(await screen.findByText(/^Ben ·/));
    expect(screen).toHavePathname('/shared/bens-walk');
    expect(await screen.findByLabelText('2 points')).toBeOnTheScreen();
    expect(screen.getByText('4.20 km')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Stop sharing' })).toBeNull();
  });

  test('a shared ride is shown as a ride, with speed', async () => {
    online.walks = [{ ...bensWalk, sport: 'ride' }];
    await open('/friends');
    await user.press(await screen.findByText(/^Ben · Cycling ·/));
    expect(await screen.findByLabelText('Average speed: 5.0 km/h')).toBeOnTheScreen();
  });

  test('sharing sends the sport, but neither climb nor speed', async () => {
    await open(`/share/${await saveWalk('run')}`);
    await press('Share');
    expect(online.walks).toHaveLength(1);
    expect(Object.keys(online.walks[0]).sort()).toEqual(
      ['distanceMeters', 'durationSeconds', 'id', 'lines', 'ownerId', 'sport', 'walkedOn'],
    );
    expect(online.walks[0].sport).toBe('run');
  });

  test('stops sharing one of my walks from the Friends tab', async () => {
    online.walks = [{ ...bensWalk, id: 'mine', ownerId: 'me' }];
    await open('/friends');
    await user.press(await screen.findByText(/^You ·/));
    await press('Stop sharing');
    expect(online.walks).toEqual([]);
    expect(screen).toHavePathname('/friends');
  });

  test('a walk that is no longer shared', async () => {
    await open('/shared/gone');
    expect(await screen.findByText(/no longer shared/)).toBeOnTheScreen();
  });
});

describe('leaderboard', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.assign(online, {
      userId: 'me',
      profile: asha,
      friends: [person('ben', 'Ben', { username: 'ben_w', sports: ['run', 'hike'] })],
      week: [{ personId: 'ben', distanceMeters: 5000 }],
    });
  });

  test('sends nothing before joining', async () => {
    await saveLongWalk();
    await open('/friends');
    expect(await screen.findByText('1. Ben')).toBeOnTheScreen();
    expect(online.week).toHaveLength(1);
  });

  test('joining shares my week, leaving removes it', async () => {
    await saveLongWalk();
    await open('/friends');
    await press('Join leaderboard');
    expect(await screen.findByText('2. You')).toBeOnTheScreen();
    expect(online.week).toContainEqual({ personId: 'me', distanceMeters: 3000 });
    await press('Leave leaderboard');
    expect(await screen.findByRole('button', { name: 'Join leaderboard' })).toBeOnTheScreen();
    expect(online.week).toEqual([{ personId: 'ben', distanceMeters: 5000 }]);
  });

  test('brings my distance up to date when Friends is opened', async () => {
    await saveLongWalk();
    online.week = [{ personId: 'me', distanceMeters: 100 }];
    await open('/friends');
    expect(await screen.findByText('3.00 km')).toBeOnTheScreen();
    expect(online.week).toEqual([{ personId: 'me', distanceMeters: 3000 }]);
  });
});

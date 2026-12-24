import { gpsStatus } from '../gps';

const fine = { accuracy: 6, quietMs: 3000, isSwitchedOff: false };

test('good while accurate readings arrive', () => {
  expect(gpsStatus(fine)).toBe('good');
});

test('weak when readings are too uncertain to be counted', () => {
  expect(gpsStatus({ ...fine, accuracy: 25 })).toBe('good');
  expect(gpsStatus({ ...fine, accuracy: 26 })).toBe('weak');
  expect(gpsStatus({ ...fine, accuracy: null })).toBe('weak');
});

test('searching before the first reading and when readings stop', () => {
  expect(gpsStatus({ ...fine, accuracy: undefined })).toBe('searching');
  expect(gpsStatus({ ...fine, quietMs: 15_000 })).toBe('good');
  expect(gpsStatus({ ...fine, quietMs: 15_001 })).toBe('searching');
});

test('switched off is said first, because only the person can change it', () => {
  expect(gpsStatus({ ...fine, isSwitchedOff: true })).toBe('switched-off');
});

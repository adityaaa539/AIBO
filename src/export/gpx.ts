import { titleOf } from '@/domain/description';
import { SPORT_NAMES } from '@/domain/sports';
import type { GeoPoint, Segment } from '@/domain/types';
import type { Walk } from '@/storage/types';

/**
 * GPX 1.1, see http://www.topografix.com/GPX/1/1/. What GPX has no place for is added under `aibo:`,
 * which other programs skip. The file has every reading as it was recorded, not the filtered route.
 */
export const GPX_START = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="AIBO" xmlns="http://www.topografix.com/GPX/1/1" xmlns:aibo="urn:aibo:gpx:1">
`;
export const GPX_END = '</gpx>\n';

/** Without the control characters that XML does not allow. */
const text = (value: string) =>
  value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const time = (at: number) => new Date(at).toISOString();
/** Nothing for a value the phone did not know. */
const element = (name: string, value: number | null, decimals: number) =>
  value === null ? '' : `<${name}>${value.toFixed(decimals)}</${name}>`;

function trackPoint(point: GeoPoint): string {
  const more =
    element('aibo:accuracy', point.accuracy, 1) +
    element('aibo:elevationAccuracy', point.altitudeAccuracy, 1) +
    element('aibo:speed', point.speed, 2);
  return (
    // Eight decimals are about one millimetre.
    `<trkpt lat="${point.latitude.toFixed(8)}" lon="${point.longitude.toFixed(8)}">` +
    `${element('ele', point.altitude, 1)}<time>${time(point.time)}</time>` +
    `${more && `<extensions>${more}</extensions>`}</trkpt>\n`
  );
}

const trackSegment = ({ startedAt, endedAt, points }: Segment) =>
  `<trkseg>\n${points.map(trackPoint).join('')}<extensions><aibo:start>${time(startedAt)}</aibo:start>` +
  `${endedAt === null ? '' : `<aibo:end>${time(endedAt)}</aibo:end>`}</extensions></trkseg>\n`;

/** Each stretch without a pause is a segment of its own. */
export function gpxTrack(walk: Walk): string {
  const { sport, notes, steps, segments } = walk;
  return (
    `<trk><name>${text(titleOf(walk))}</name>${notes === null ? '' : `<desc>${text(notes)}</desc>`}` +
    `<type>${SPORT_NAMES[sport].toLowerCase()}</type>` +
    `${steps ? `<extensions>${element('aibo:steps', steps.count, 0)}</extensions>` : ''}\n` +
    `${segments.map(trackSegment).join('')}</trk>\n`
  );
}

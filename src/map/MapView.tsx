import { Camera, GeoJSONSource, Layer, Map, UserLocation } from '@maplibre/maplibre-react-native';
import { useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import type { Place } from '@/domain/types';
import { colors } from '@/ui/theme';

import { LOOP_ATTRIBUTION, MAP_ATTRIBUTION, MAP_ATTRIBUTION_URL, MAP_STYLE_URL } from './config';
import { boundsOf, toPointShape, toRouteShape } from './routeShape';

interface Props {
  lines: Place[][];
  /** Suggested loops, drawn fainter and under the lines. */
  loops?: Place[][];
  /** Keep the user in the middle, or show the whole route. Following needs location access. */
  view: 'follow-user' | 'whole-route';
  /** One place on the route to point out. */
  marker?: Place | null;
  /** Height at the bottom that a sheet covers. */
  bottomInset?: number;
}

const NO_LOOPS: Place[][] = [];

export function MapView({ lines, loops = NO_LOOPS, view, marker = null, bottomInset = 0 }: Props) {
  const [failed, setFailed] = useState(false);
  const shape = useMemo(() => toRouteShape(lines), [lines]);
  const loopShape = useMemo(() => toRouteShape(loops), [loops]);
  const bounds = useMemo(() => boundsOf([...lines, ...loops]), [lines, loops]);

  return (
    <View style={styles.fill}>
      <Map
        style={styles.fill}
        mapStyle={MAP_STYLE_URL}
        attribution={false}
        logo={false}
        touchPitch={false}
        onDidFailLoadingMap={() => setFailed(true)}
        onDidFinishLoadingMap={() => setFailed(false)}
      >
        {view === 'follow-user' ? (
          <Camera initialViewState={{ zoom: 16 }} trackUserLocation="default" />
        ) : (
          bounds && (
            <Camera
              initialViewState={{
                bounds,
                padding: { top: 40, right: 40, bottom: 40 + bottomInset, left: 40 },
              }}
              maxZoom={18}
            />
          )
        )}
        {loops.length > 0 && (
          <GeoJSONSource id="loops" data={loopShape}>
            <Layer
              id="loop-lines"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': colors.loop, 'line-width': 5, 'line-opacity': 0.7 }}
            />
          </GeoJSONSource>
        )}
        {lines.length > 0 && (
          <GeoJSONSource id="route" data={shape}>
            <Layer
              id="route-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': colors.primary, 'line-width': 5 }}
            />
          </GeoJSONSource>
        )}
        {marker && (
          <GeoJSONSource id="marker" data={toPointShape(marker)}>
            <Layer
              id="marker-dot"
              type="circle"
              paint={{
                'circle-radius': 7,
                'circle-color': colors.text,
                'circle-stroke-color': colors.background,
                'circle-stroke-width': 3,
              }}
            />
          </GeoJSONSource>
        )}
        {view === 'follow-user' && <UserLocation />}
      </Map>
      {failed && (
        <Text style={styles.failed}>The map could not load. Your route is not affected.</Text>
      )}
      <Text
        accessibilityRole="link"
        style={[styles.attribution, { bottom: bottomInset }]}
        onPress={() => void Linking.openURL(MAP_ATTRIBUTION_URL)}
      >
        {loops.length > 0 ? `${LOOP_ATTRIBUTION} | ${MAP_ATTRIBUTION}` : MAP_ATTRIBUTION}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  attribution: {
    position: 'absolute',
    right: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    color: '#fff',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  failed: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    padding: 10,
    borderRadius: 8,
    overflow: 'hidden',
    color: '#fff',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
  },
});

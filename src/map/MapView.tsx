import { Camera, GeoJSONSource, Layer, Map, UserLocation } from '@maplibre/maplibre-react-native';
import { useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import type { GeoPoint } from '@/domain/types';

import { MAP_ATTRIBUTION, MAP_ATTRIBUTION_URL, MAP_STYLE_URL } from './config';
import { boundsOf, toRouteShape } from './routeShape';

interface Props {
  lines: GeoPoint[][];
  /** Keep the user in the middle, or show the whole route. Following needs location access. */
  view: 'follow-user' | 'whole-route';
}

const ROUTE_COLOR = '#E4572E';

export function MapView({ lines, view }: Props) {
  const [failed, setFailed] = useState(false);
  const shape = useMemo(() => toRouteShape(lines), [lines]);
  const bounds = useMemo(() => boundsOf(lines), [lines]);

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
          <Camera initialViewState={{ zoom: 16 }} zoom={16} trackUserLocation="default" />
        ) : (
          bounds && (
            <Camera
              initialViewState={{
                bounds,
                padding: { top: 40, right: 40, bottom: 40, left: 40 },
              }}
              maxZoom={18}
            />
          )
        )}
        {lines.length > 0 && (
          <GeoJSONSource id="route" data={shape}>
            <Layer
              id="route-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': ROUTE_COLOR, 'line-width': 5 }}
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
        style={styles.attribution}
        onPress={() => void Linking.openURL(MAP_ATTRIBUTION_URL)}
      >
        {MAP_ATTRIBUTION}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  attribution: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    color: '#333',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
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

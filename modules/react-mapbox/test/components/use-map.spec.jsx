import {Map, MapProvider, useMap} from '@vis.gl/react-mapbox';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {expect, test} from 'vitest';
import {MapContext} from '@vis.gl/react-mapbox/context';
import {waitForMapLoad} from '../utils/test-utils';
import {MapboxAccessToken} from '../utils/token';

test('useMap', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  let maps = null;
  function TestControl() {
    maps = useMap();
    return null;
  }

  await act(() =>
    root.render(
      <MapProvider>
        <Map id="mapA" mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} />
        <Map
          id="mapB"
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
        />
        <TestControl />
      </MapProvider>
    )
  );

  await waitForMapLoad(mapRef);

  expect(maps.mapA, 'Context has mapA').toBeTruthy();
  expect(maps.mapB, 'Context has mapB').toBeTruthy();

  await act(() =>
    root.render(
      <MapProvider>
        <Map id="mapA" mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} />
        <TestControl />
      </MapProvider>
    )
  );
  expect(maps.mapA, 'Context has mapA').toBeTruthy();
  expect(maps.mapB, 'mapB is removed').toBeFalsy();

  await act(() =>
    root.render(
      <MapProvider>
        <TestControl />
      </MapProvider>
    )
  );
  expect(maps.mapA, 'mapA is removed').toBeFalsy();

  await act(() => root.unmount());
});

test('MapContext subpath reads the enclosing Map instance', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  let value = null;
  function ReadContext() {
    value = React.useContext(MapContext);
    return null;
  }
  await act(() =>
    root.render(
      <Map ref={mapRef} mapStyle={{version: 8, sources: {}, layers: []}}>
        <ReadContext />
      </Map>
    )
  );
  await waitForMapLoad(mapRef);
  expect(value.map).toBe(mapRef.current);
  expect(value.mapLib).toBeTruthy();
  await act(() => root.unmount());
});

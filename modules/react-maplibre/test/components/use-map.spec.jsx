/* global document */
import {expect, test} from 'vitest';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {Map, MapProvider, useMap} from '@vis.gl/react-maplibre';
import {MapContext} from '@vis.gl/react-maplibre/context';
import {waitForMapLoad} from '../utils/test-utils';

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
        <Map id="mapA" />
        <Map id="mapB" ref={mapRef} />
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
        <Map id="mapA" />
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

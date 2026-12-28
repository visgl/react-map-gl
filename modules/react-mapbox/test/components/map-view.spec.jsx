/* global document */
import {expect, test} from 'vitest';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {MapViewContext, useMapView} from '@vis.gl/react-fiber/context';
import {Map} from '@vis.gl/react-mapbox';
import {waitForMapLoad} from '../utils/test-utils';
import {MapboxAccessToken} from '../utils/token';

/** A view from another library, such as deck.gl's `<Html>`, whose camera the test moves. */
function enclosingView(hostType, longitude) {
  let viewState =
    longitude === null ? null : {longitude, latitude: 40, zoom: 4, bearing: 0, pitch: 0};
  const listeners = new Set();
  return {
    hostType,
    host: {},
    getViewState: () => viewState,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    moveTo(nextLongitude) {
      viewState = {
        latitude: 40,
        zoom: 4,
        bearing: 0,
        pitch: 0,
        ...viewState,
        longitude: nextLongitude
      };
      listeners.forEach(listener => listener());
    }
  };
}

test('Map without camera props follows an enclosing view from another library', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const view = enclosingView('deck', -100);

  await act(() =>
    root.render(
      <MapViewContext.Provider value={view}>
        <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} />
      </MapViewContext.Provider>
    )
  );
  await waitForMapLoad(mapRef);
  expect(mapRef.current.getCenter().lng, 'starts at the view').toBeCloseTo(-100);

  await act(() => view.moveTo(-90));
  expect(mapRef.current.getCenter().lng, 'follows the view').toBeCloseTo(-90);

  await act(() => root.unmount());
});

test('Map keeps its own camera props and ignores an enclosing map', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const innerRef = {current: null};
  const view = enclosingView('deck', -100);

  await act(() =>
    root.render(
      <MapViewContext.Provider value={view}>
        <Map
          ref={mapRef}
          initialViewState={{longitude: 10, latitude: 0, zoom: 2}}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
        />
      </MapViewContext.Provider>
    )
  );
  await waitForMapLoad(mapRef);
  await act(() => view.moveTo(-90));
  expect(mapRef.current.getCenter().lng, 'initialViewState wins').toBeCloseTo(10);

  await act(() =>
    root.render(
      <MapViewContext.Provider value={enclosingView('mapbox', -100)}>
        <Map
          key="nested"
          ref={innerRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
        />
      </MapViewContext.Provider>
    )
  );
  await waitForMapLoad(innerRef);
  expect(innerRef.current.getCenter().lng, 'a nested map does not follow').toBeCloseTo(0);

  await act(() => root.unmount());
});

test('Map with any camera prop keeps its own camera', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const view = enclosingView('deck', -100);

  await act(() =>
    root.render(
      <MapViewContext.Provider value={view}>
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          zoom={10}
          pitch={30}
        />
      </MapViewContext.Provider>
    )
  );
  await waitForMapLoad(mapRef);
  await act(() => view.moveTo(-90));
  expect(mapRef.current.getZoom(), 'zoom prop wins').toBe(10);
  expect(mapRef.current.getPitch(), 'pitch prop wins').toBe(30);
  expect(mapRef.current.getCenter().lng, 'does not follow the view').toBeCloseTo(0);

  await act(() => root.unmount());
});

test('Map shares itself in MapViewContext', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const seen = [];
  function Reader() {
    seen.push(useMapView());
    return null;
  }

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        initialViewState={{longitude: -100, latitude: 40, zoom: 4}}
        mapLib={import('mapbox-gl-v3')}
        mapboxAccessToken={MapboxAccessToken}
      >
        <Reader />
      </Map>
    )
  );
  await waitForMapLoad(mapRef);
  const view = seen.at(-1);
  expect(view.hostType).toBe('mapbox');
  expect(view.host).toBe(mapRef.current);

  const first = view.getViewState();
  expect(first.longitude).toBeCloseTo(-100);
  expect(view.getViewState(), 'the same object until the camera moves').toBe(first);

  let notified = 0;
  const unsubscribe = view.subscribe(() => notified++);
  await act(() => mapRef.current.jumpTo({center: [-90, 40]}));
  expect(notified).toBeGreaterThan(0);
  expect(view.getViewState().longitude).toBeCloseTo(-90);
  unsubscribe();

  expect(new Set(seen).size, 'the view stays the same while the camera moves').toBe(1);
  await act(() => root.unmount());
});

/** Whether the map handles pointer input, as `interactive` sets when the map is created. */
/** Whether the map takes drags, and whether its canvas is a tab stop for keyboard input. */
function getInput(mapRef) {
  const map = mapRef.current.getMap();
  return {dragPan: Boolean(map.dragPan.isEnabled()), tabStop: map.getCanvas().tabIndex >= 0};
}

test('Map that follows an enclosing view takes no input unless interactive is set', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  // The view has no camera yet, as before deck.gl draws its first frame
  const view = enclosingView('deck', null);

  await act(() =>
    root.render(
      <MapViewContext.Provider value={view}>
        <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} />
      </MapViewContext.Provider>
    )
  );
  await waitForMapLoad(mapRef);
  const noInput = {dragPan: false, tabStop: false};
  expect(getInput(mapRef), 'following, before the view has a camera').toEqual(noInput);
  await act(() => view.moveTo(-90));
  expect(mapRef.current.getCenter().lng, 'follows once the camera arrives').toBeCloseTo(-90);
  expect(getInput(mapRef), 'following, after the camera arrives').toEqual(noInput);
  await act(() => root.unmount());
});

test('Map keeps interactive when it is set or the map does not follow', async () => {
  const cases = [
    ['interactive set', enclosingView('deck', -100), {interactive: true}],
    [
      'own camera',
      enclosingView('deck', -100),
      {initialViewState: {longitude: 0, latitude: 0, zoom: 2}}
    ],
    ['nested in a map', enclosingView('mapbox', -100), {}],
    ['no enclosing view', null, {}]
  ];
  for (const [name, view, props] of cases) {
    const root = createRoot(document.createElement('div'));
    const mapRef = {current: null};
    await act(() =>
      root.render(
        <MapViewContext.Provider value={view}>
          <Map
            ref={mapRef}
            mapLib={import('mapbox-gl-v3')}
            mapboxAccessToken={MapboxAccessToken}
            {...props}
          />
        </MapViewContext.Provider>
      )
    );
    await waitForMapLoad(mapRef);
    expect(getInput(mapRef), name).toEqual({dragPan: true, tabStop: true});
    await act(() => root.unmount());
  }
});

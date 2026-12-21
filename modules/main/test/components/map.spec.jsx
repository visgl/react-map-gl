/* global setTimeout */
import {Map} from 'react-map-gl/mapbox-legacy';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {expect, test} from 'vitest';

import {waitForMapLoad, actUntil, sleep} from '../utils/test-utils';
import Mapbox from '../../src/mapbox-legacy/mapbox/mapbox';

test('Map', async () => {
  expect(Map, 'Map is defined').toBeTruthy();

  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  let onloadCalled = 0;
  const onLoad = () => onloadCalled++;

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v1')}
        initialViewState={{longitude: -100, latitude: 40, zoom: 4}}
        onLoad={onLoad}
      />
    )
  );

  await waitForMapLoad(mapRef);

  expect(mapRef.current, 'Map is created').toBeTruthy();
  expect(mapRef.current.getCenter().lng, 'longitude is set').toBe(-100);
  expect(mapRef.current.getCenter().lat, 'latitude is set').toBe(40);
  expect(mapRef.current.getZoom(), 'zoom is set').toBe(4);

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v1')}
        longitude={-122}
        latitude={38}
        zoom={14}
        onLoad={onLoad}
      />
    )
  );

  expect(mapRef.current.getCenter().lng, 'longitude is updated').toBe(-122);
  expect(mapRef.current.getCenter().lat, 'latitude is updated').toBe(38);
  expect(mapRef.current.getZoom(), 'zoom is updated').toBe(14);

  expect(onloadCalled, 'onLoad is called').toBe(1);

  await act(() => root.unmount());
});

test('Map#uncontrolled', async () => {
  await actUntil(resolveTest => {
    const root = createRoot(document.createElement('div'));
    const mapRef = {current: null};

    function onLoad() {
      mapRef.current.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    let lastCenter;
    function onRender() {
      const center = mapRef.current.getCenter();
      if (lastCenter) {
        expect(
          lastCenter.lng > center.lng && lastCenter.lat > center.lat,
          `animated to ${center}`
        ).toBeTruthy();
      }
      lastCenter = center;
    }
    function onMoveEnd() {
      root.unmount();
      resolveTest();
    }

    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v1')}
        initialViewState={{longitude: -100, latitude: 40, zoom: 4}}
        onLoad={onLoad}
        onRender={onRender}
        onMoveEnd={onMoveEnd}
      />
    );
  });
});

test('Map#controlled#no-update', async () => {
  await actUntil(resolveTest => {
    const root = createRoot(document.createElement('div'));
    const mapRef = {current: null};

    function onLoad() {
      mapRef.current.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    function onRender() {
      const center = mapRef.current.getCenter();
      expect(
        center.lng === -100 && center.lat === 40,
        `map center should match props: ${center}`
      ).toBeTruthy();
    }
    function onMoveEnd() {
      root.unmount();
      resolveTest();
    }

    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v1')}
        longitude={-100}
        latitude={40}
        zoom={4}
        onLoad={onLoad}
        onMoveEnd={onMoveEnd}
        onRender={onRender}
      />
    );
  });
});

test('Map#controlled#mirror-back', async () => {
  await actUntil(resolveTest => {
    const root = createRoot(document.createElement('div'));
    const mapRef = {current: null};

    function onLoad() {
      mapRef.current.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    function onRender(vs) {
      const center = mapRef.current.getCenter();
      expect(
        vs.longitude === center.lng && vs.latitude === center.lat,
        `map center should match state: ${center}`
      ).toBeTruthy();
    }
    function onMoveEnd() {
      root.unmount();
      resolveTest();
    }

    function App() {
      const [viewState, setViewState] = React.useState({
        longitude: -100,
        latitude: 40,
        zoom: 4
      });

      return (
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v1')}
          {...viewState}
          onLoad={onLoad}
          onMove={e => setViewState(e.viewState)}
          onRender={onRender.bind(null, viewState)}
          onMoveEnd={onMoveEnd}
        />
      );
    }

    root.render(<App />);
  });
});

test('Map#controlled#delayed-update', async () => {
  await actUntil(resolveTest => {
    const root = createRoot(document.createElement('div'));
    const mapRef = {current: null};

    function onLoad() {
      mapRef.current.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    function onRender(vs) {
      const center = mapRef.current.getCenter();
      expect(
        vs.longitude === center.lng && vs.latitude === center.lat,
        `map center should match state: ${center}`
      ).toBeTruthy();
    }
    function onMoveEnd() {
      root.unmount();
      resolveTest();
    }

    function App() {
      const [viewState, setViewState] = React.useState({
        longitude: -100,
        latitude: 40,
        zoom: 4
      });

      return (
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v1')}
          {...viewState}
          onLoad={onLoad}
          onMove={e => setTimeout(() => setViewState(e.viewState))}
          onRender={onRender.bind(null, viewState)}
          onMoveEnd={onMoveEnd}
        />
      );
    }

    root.render(<App />);
  });
});

test('Map#controlled#jumpTo', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const rotateEvents = [];

  function App() {
    const [viewState, setViewState] = React.useState({
      longitude: -100,
      latitude: 40,
      zoom: 4,
      bearing: 0
    });

    return (
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v1')}
        {...viewState}
        onMove={e => setViewState(e.viewState)}
        onRotate={e => rotateEvents.push(e.viewState.bearing)}
      />
    );
  }

  await act(() => root.render(<App />));
  await waitForMapLoad(mapRef);

  await act(() => mapRef.current.setBearing(30));
  expect(rotateEvents, 'onRotate reports the new bearing').toEqual([30]);
  expect(mapRef.current.getBearing(), 'bearing is updated').toBe(30);

  await act(() => mapRef.current.setBearing(mapRef.current.getBearing() + 10));
  expect(mapRef.current.getBearing(), 'bearing is updated').toBe(40);

  await act(() => root.unmount());
});

test('Map#controlled#jumpTo#no-update', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const rotateEvents = [];

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v1')}
        longitude={-100}
        latitude={40}
        zoom={4}
        bearing={0}
        onRotate={e => rotateEvents.push(e.viewState.bearing)}
      />
    )
  );
  await waitForMapLoad(mapRef);

  const map = mapRef.current.getMap();
  const listenerBearings = [];
  map.on('rotate', () => listenerBearings.push(map.getBearing()));

  await act(() => mapRef.current.setBearing(30));
  expect(rotateEvents, 'onRotate reports the proposed bearing').toEqual([30]);
  expect(listenerBearings, 'map listeners see the controlled bearing').toEqual([expect.closeTo(0)]);
  expect(mapRef.current.getBearing(), 'bearing matches props').toBeCloseTo(0);

  const onRotateError = () => {
    throw new Error('rotate listener');
  };
  map.on('rotate', onRotateError);
  expect(() => mapRef.current.setBearing(45)).toThrow('rotate listener');
  map.off('rotate', onRotateError);

  await act(() => mapRef.current.setBearing(60));
  expect(rotateEvents.at(-1), 'onRotate reports the proposed bearing').toBe(60);
  expect(mapRef.current.getBearing(), 'bearing matches props').toBeCloseTo(0);

  await act(() => root.unmount());
});

// Terrain needs Mapbox GL v2; v1 has no setTerrain
const EMPTY_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const dem = {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256};

function renderTerrainMap(root, mapRef, props) {
  return act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v2')}
        mapboxAccessToken={import.meta.env.VITE_MAPBOX_TOKEN}
        {...props}
      />
    )
  );
}

test('Map removes terrain when the prop is removed', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const mapStyle = {version: 8, sources: {dem}, layers: []};
  const terrain = {source: 'dem', exaggeration: 1.5};

  await renderTerrainMap(root, mapRef, {mapStyle, terrain});
  await waitForMapLoad(mapRef);
  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

  await renderTerrainMap(root, mapRef, {mapStyle, terrain: undefined});
  expect(map.getTerrain(), 'terrain is cleared by undefined').toBeFalsy();

  await renderTerrainMap(root, mapRef, {mapStyle, terrain});
  expect(map.getTerrain(), 'terrain is set again').toEqual(terrain);
  await renderTerrainMap(root, mapRef, {mapStyle});
  expect(map.getTerrain(), 'terrain is cleared when the prop is omitted').toBeFalsy();

  await renderTerrainMap(root, mapRef, {mapStyle, terrain});
  await renderTerrainMap(root, mapRef, {mapStyle, terrain: null});
  expect(map.getTerrain(), 'terrain is cleared by null').toBeFalsy();

  await act(() => root.unmount());
});

test('Map clears prop terrain removed while the style is loading', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const mapStyle = {version: 8, sources: {dem}, layers: []};
  const terrain = {source: 'dem', exaggeration: 1.5};

  await renderTerrainMap(root, mapRef, {mapStyle, terrain});
  await waitForMapLoad(mapRef);
  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

  // Sources still loading tiles make isStyleLoaded() false
  const isStyleLoaded = map.isStyleLoaded;
  map.isStyleLoaded = () => false;
  await renderTerrainMap(root, mapRef, {mapStyle});
  expect(map.getTerrain(), 'the removal waits for the style').toEqual(terrain);

  map.isStyleLoaded = isStyleLoaded;
  // Adding a layer fires styledata
  await act(() => map.addLayer({id: 'background', type: 'background'}));
  await act(() => sleep(50));
  expect(map.getTerrain(), 'terrain is cleared once the style loads').toBeFalsy();

  await act(() => root.unmount());
});

test('Map keeps the terrain of a new style when the prop is removed with it', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const styleTerrain = {source: 'dem2', exaggeration: 3};
  const styleA = {version: 8, sources: {dem}, layers: []};
  const styleB = {version: 8, sources: {dem2: dem}, layers: [], terrain: styleTerrain};
  const terrain = {source: 'dem', exaggeration: 1.5};

  await renderTerrainMap(root, mapRef, {mapStyle: styleA, terrain});
  await waitForMapLoad(mapRef);
  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

  await renderTerrainMap(root, mapRef, {mapStyle: styleB});
  await act(() => sleep(300));
  expect(map.getTerrain(), 'the new style keeps its terrain').toEqual(styleTerrain);

  await act(() => root.unmount());
});

test('Map clears prop terrain on a reused map', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const mapStyle = {version: 8, sources: {dem}, layers: []};
  const terrain = {source: 'dem', exaggeration: 1.5};

  await renderTerrainMap(root, mapRef, {key: 'first', reuseMaps: true, mapStyle, terrain});
  await waitForMapLoad(mapRef);
  const reused = mapRef.current.getMap();
  expect(reused.getTerrain(), 'terrain is set').toEqual(terrain);
  await act(() => root.render(<div />));
  await renderTerrainMap(root, mapRef, {key: 'second', reuseMaps: true, mapStyle});
  await waitForMapLoad(mapRef);
  await act(() => sleep(300));
  expect(mapRef.current.getMap(), 'the map is reused').toBe(reused);
  expect(reused.getTerrain(), 'a reused map does not keep the previous terrain').toBeFalsy();

  await act(() => root.unmount());
  while (Mapbox.savedMaps.length > 0) {
    Mapbox.savedMaps.pop().destroy();
  }
});

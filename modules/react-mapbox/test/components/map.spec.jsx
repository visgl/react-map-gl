/* global setTimeout */
import {Map, Marker, useControl} from '@vis.gl/react-mapbox';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {expect, test} from 'vitest';

import {sleep, waitForMapLoad, actUntil} from '../utils/test-utils';
import {MapboxAccessToken} from '../utils/token';
import Mapbox from '../../src/mapbox/mapbox';

function TestControl({onRemove}) {
  useControl(
    () => ({
      onAdd: () => document.createElement('div'),
      onRemove: () => {}
    }),
    onRemove
  );
  return null;
}

const EMPTY_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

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
        mapLib={import('mapbox-gl-v3')}
        mapboxAccessToken={MapboxAccessToken}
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
        mapLib={import('mapbox-gl-v3')}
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

test('Map recreates its instance when an Activity becomes visible again', async () => {
  const rootContainer = document.createElement('div');
  const root = createRoot(rootContainer);
  const mapRef = {current: null};

  const render = mode =>
    act(() =>
      root.render(
        <React.Activity mode={mode}>
          <Map
            ref={mapRef}
            mapLib={import('mapbox-gl-v3')}
            mapboxAccessToken={MapboxAccessToken}
            initialViewState={{longitude: -100, latitude: 40, zoom: 4}}
          >
            <Marker longitude={-100} latitude={40} />
            <TestControl
              onRemove={({map}) => expect(map, 'Map is available during cleanup').toBeTruthy()}
            />
          </Map>
        </React.Activity>
      )
    );

  await render('visible');
  await waitForMapLoad(mapRef);
  const firstMap = mapRef.current.getMap();

  await render('hidden');
  await render('visible');
  await waitForMapLoad(mapRef);

  expect(mapRef.current.getMap(), 'Map instance is recreated').not.toBe(firstMap);
  expect(rootContainer.querySelector('.mapboxgl-marker'), 'Marker is reattached').toBeTruthy();

  await act(() => root.unmount());
});

test('Map reuses a map across two Activity containers', async () => {
  const rootContainer = document.createElement('div');
  document.body.appendChild(rootContainer);
  const errors = [];
  const root = createRoot(rootContainer, {onUncaughtError: error => errors.push(error)});
  const mapLib = await import('mapbox-gl-v3');
  const refs = [{current: null}, {current: null}];
  const mapStyle = {version: 8, sources: {}, layers: []};
  const style = {width: 400, height: 300};
  const actEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;

  function Switcher() {
    const [active, setActive] = React.useState(0);
    return (
      <>
        <button onClick={() => setActive(index => 1 - index)}>Switch</button>
        {refs.map((ref, index) => (
          <React.Activity key={index} mode={active === index ? 'visible' : 'hidden'}>
            <Map
              id={`map-${index}`}
              ref={ref}
              mapLib={mapLib}
              mapStyle={mapStyle}
              style={style}
              reuseMaps
              mapboxAccessToken={MapboxAccessToken}
            />
          </React.Activity>
        ))}
      </>
    );
  }
  async function waitForMap(ref) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (errors.length || ref.current?.isStyleLoaded()) break;
      await sleep(20);
    }
    expect(errors).toEqual([]);
    expect(ref.current?.isStyleLoaded()).toBe(true);
  }

  try {
    root.render(<Switcher />);
    await waitForMap(refs[0]);
    const map = refs[0].current.getMap();
    rootContainer.querySelector('button').click();
    await waitForMap(refs[1]);
    expect(refs[1].current.getMap()).toBe(map);
    expect(rootContainer.querySelector('#map-0 > [mapboxgl-children]')).toBeNull();
    expect(rootContainer.querySelector('#map-1 > [mapboxgl-children]')).toBeTruthy();
    rootContainer.querySelector('button').click();
    await waitForMap(refs[0]);
    expect(refs[0].current.getMap()).toBe(map);
  } finally {
    root.unmount();
    globalThis.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
    rootContainer.remove();
    while (Mapbox.savedMaps.length > 0) {
      Mapbox.savedMaps.pop().destroy();
    }
  }
});

test('Map reconnects its children when an Activity reuses a map', async () => {
  const rootContainer = document.createElement('div');
  const root = createRoot(rootContainer);
  const mapRef = {current: null};

  const render = mode =>
    act(() =>
      root.render(
        <React.Activity mode={mode}>
          <Map
            ref={mapRef}
            mapLib={import('mapbox-gl-v3')}
            mapboxAccessToken={MapboxAccessToken}
            initialViewState={{longitude: -100, latitude: 40, zoom: 4}}
            reuseMaps
          >
            <Marker longitude={-100} latitude={40} />
          </Map>
        </React.Activity>
      )
    );

  await render('visible');
  await waitForMapLoad(mapRef);
  const firstMap = mapRef.current.getMap();

  await render('hidden');
  await render('visible');
  await waitForMapLoad(mapRef);

  expect(mapRef.current.getMap(), 'Map instance is reused').toBe(firstMap);
  expect(rootContainer.querySelector('.mapboxgl-marker'), 'Marker is reattached').toBeTruthy();

  await act(() => root.unmount());
  while (Mapbox.savedMaps.length > 0) {
    Mapbox.savedMaps.pop().destroy();
  }
});

test('Map resets maxBounds to the Mapbox default when the prop is removed', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} />
    )
  );
  await waitForMapLoad(mapRef);

  const map = mapRef.current.getMap();
  expect(map.getMaxBounds(), 'no bounds by default').toBe(null);

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapboxAccessToken={MapboxAccessToken}
        maxBounds={[-10, -20, 30, 40]}
      />
    )
  );
  expect(map.getMaxBounds().toArray(), 'maxBounds is set').toEqual([
    [-10, -20],
    [30, 40]
  ]);

  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} />
    )
  );
  expect(map.getMaxBounds(), 'maxBounds is cleared').toBe(null);

  await act(() => root.unmount());
});

test('Map removes terrain when the prop is removed', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const mapStyle = {
    version: 8,
    sources: {dem: {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256}},
    layers: []
  };
  const terrain = {source: 'dem', exaggeration: 1.5};
  const renderMap = props =>
    act(() =>
      root.render(
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          mapStyle={mapStyle}
          {...props}
        />
      )
    );

  await renderMap({terrain});
  await waitForMapLoad(mapRef);

  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toMatchObject(terrain);

  await renderMap({terrain: undefined});
  expect(map.getTerrain(), 'terrain is cleared by undefined').toBeFalsy();

  await renderMap({terrain});
  expect(map.getTerrain(), 'terrain is set again').toMatchObject(terrain);

  await renderMap({});
  expect(map.getTerrain(), 'terrain is cleared when the prop is omitted').toBeFalsy();

  await act(() => root.unmount());
});

test('Map clears prop terrain removed while the style is loading', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const mapStyle = {
    version: 8,
    sources: {dem: {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256}},
    layers: []
  };
  const terrain = {source: 'dem', exaggeration: 1.5};
  const renderMap = props =>
    act(() =>
      root.render(
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          mapStyle={mapStyle}
          {...props}
        />
      )
    );

  await renderMap({terrain});
  await waitForMapLoad(mapRef);
  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

  // Sources still loading tiles make isStyleLoaded() false
  const isStyleLoaded = map.isStyleLoaded;
  map.isStyleLoaded = () => false;
  await renderMap({});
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
  const dem = {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256};
  const styleTerrain = {source: 'dem2', exaggeration: 3};
  const styleA = {version: 8, sources: {dem}, layers: []};
  const styleB = {version: 8, sources: {dem2: dem}, layers: [], terrain: styleTerrain};
  const terrain = {source: 'dem', exaggeration: 1.5};
  const renderMap = props =>
    act(() =>
      root.render(
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          {...props}
        />
      )
    );

  await renderMap({mapStyle: styleA, terrain});
  await waitForMapLoad(mapRef);
  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

  await renderMap({mapStyle: styleB});
  await act(() => sleep(300));
  expect(map.getTerrain(), 'the new style keeps its terrain').toEqual(styleTerrain);

  await act(() => root.unmount());
});

test('Map clears prop terrain on a reused map', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const mapStyle = {
    version: 8,
    sources: {dem: {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256}},
    layers: []
  };
  const terrain = {source: 'dem', exaggeration: 1.5};
  const renderMap = (key, props) =>
    act(() =>
      root.render(
        <Map
          key={key}
          reuseMaps
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          mapStyle={mapStyle}
          {...props}
        />
      )
    );

  await renderMap('first', {terrain});
  await waitForMapLoad(mapRef);
  const reused = mapRef.current.getMap();
  expect(reused.getTerrain(), 'terrain is set').toEqual(terrain);
  await act(() => root.render(<div />));
  await renderMap('second', {});
  await waitForMapLoad(mapRef);
  await act(() => sleep(300));
  expect(mapRef.current.getMap(), 'the map is reused').toBe(reused);
  expect(reused.getTerrain(), 'a reused map does not keep the previous terrain').toBeFalsy();

  await act(() => root.unmount());
  while (Mapbox.savedMaps.length > 0) {
    Mapbox.savedMaps.pop().destroy();
  }
});

test('Map#invalid token', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  let errorMessage = null;
  const onError = ({error}) => {
    errorMessage = error.message;
  };

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        initialViewState={{longitude: -100, latitude: 40, zoom: 4}}
        onError={onError}
      />
    )
  );

  await waitForMapLoad(mapRef);

  expect(errorMessage?.includes('access token'), 'Throws on missing access token').toBeTruthy();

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
      if (!mapRef.current) return;
      const center = mapRef.current.getCenter();
      if (lastCenter) {
        expect(
          lastCenter.lng >= center.lng && lastCenter.lat >= center.lat,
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
        mapLib={import('mapbox-gl-v3')}
        mapboxAccessToken={MapboxAccessToken}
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
      if (!mapRef.current) return;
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
        mapLib={import('mapbox-gl-v3')}
        mapboxAccessToken={MapboxAccessToken}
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

test('Map#uncontrolled#delayedSettingsUpdate', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  let resolveSettingsUpdated;
  const settingsUpdated = new Promise(resolve => {
    resolveSettingsUpdated = resolve;
  });

  function App() {
    const [settings, setSettings] = React.useState({
      maxPitch: 85
    });

    async function onLoad() {
      await sleep(1);
      setSettings({maxPitch: 60});
      resolveSettingsUpdated();
    }

    return (
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapboxAccessToken={MapboxAccessToken}
        initialViewState={{longitude: -100, latitude: 40, zoom: 4}}
        {...settings}
        onLoad={onLoad}
      />
    );
  }

  await act(() => root.render(<App />));

  await waitForMapLoad(mapRef);
  await actUntil(resolveTest => settingsUpdated.then(resolveTest));

  expect(mapRef.current.getMaxPitch(), 'maxPitch is updated').toBe(60);

  await act(() => root.unmount());
});

test('Map#controlled#mirror-back', async () => {
  await actUntil(resolveTest => {
    const root = createRoot(document.createElement('div'));
    const mapRef = {current: null};

    function onLoad() {
      mapRef.current.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    function onRender(vs) {
      if (!mapRef.current) return;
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
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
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
      if (!mapRef.current) return;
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
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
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

test('Map#viewState resizes only when it gives a size', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const camera = {longitude: -100, latitude: 40, zoom: 4, bearing: 0, pitch: 0};
  const render = viewState =>
    act(() =>
      root.render(
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          viewState={viewState}
          style={{width: 600, height: 400}}
        />
      )
    );

  await render(camera);
  await waitForMapLoad(mapRef);

  const map = mapRef.current.getMap();
  let resizeCount = 0;
  const resize = map.resize.bind(map);
  map.resize = (...args) => {
    resizeCount++;
    return resize(...args);
  };

  await render({...camera, zoom: 5});
  expect(mapRef.current.getZoom(), 'camera is applied').toBe(5);
  expect(resizeCount, 'a camera without a size does not resize').toBe(0);

  await render({...camera, zoom: 5, width: 1, height: 1});
  expect(resizeCount, 'a size that does not match the canvas resizes').toBe(1);

  await act(() => root.unmount());
});

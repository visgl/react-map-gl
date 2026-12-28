/* global setTimeout, document */
import {expect, test} from 'vitest';
import * as React from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {Map, Marker, useControl} from '@vis.gl/react-maplibre';
import Maplibre from '../../src/maplibre/maplibre';
import {waitForMapLoad, actUntil, sleep} from '../utils/test-utils';

const EMPTY_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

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

function getCameraConstraints(map) {
  return {
    minZoom: map.getMinZoom(),
    maxZoom: map.getMaxZoom(),
    minPitch: map.getMinPitch(),
    maxPitch: map.getMaxPitch()
  };
}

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
    root.render(<Map ref={mapRef} longitude={-122} latitude={38} zoom={14} onLoad={onLoad} />)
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
          <Map ref={mapRef} initialViewState={{longitude: -100, latitude: 40, zoom: 4}}>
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
  expect(rootContainer.querySelector('.maplibregl-marker'), 'Marker is reattached').toBeTruthy();

  await act(() => root.unmount());
});

test('Map reconnects its children when an Activity reuses a map', async () => {
  const rootContainer = document.createElement('div');
  const root = createRoot(rootContainer);
  const mapRef = {current: null};

  const render = mode =>
    act(() =>
      root.render(
        <React.Activity mode={mode}>
          <Map ref={mapRef} initialViewState={{longitude: -100, latitude: 40, zoom: 4}} reuseMaps>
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
  expect(rootContainer.querySelector('.maplibregl-marker'), 'Marker is reattached').toBeTruthy();

  await act(() => root.unmount());
  while (Maplibre.savedMaps.length > 0) {
    Maplibre.savedMaps.pop().destroy();
  }
});

test('Map resets camera constraints to MapLibre defaults', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  await act(() => root.render(<Map ref={mapRef} />));
  await waitForMapLoad(mapRef);

  const defaults = getCameraConstraints(mapRef.current);

  await act(() =>
    root.render(<Map ref={mapRef} minZoom={2} maxZoom={10} minPitch={5} maxPitch={40} />)
  );

  expect(getCameraConstraints(mapRef.current)).toEqual({
    minZoom: 2,
    maxZoom: 10,
    minPitch: 5,
    maxPitch: 40
  });

  await act(() =>
    root.render(<Map ref={mapRef} minZoom={null} maxZoom={null} minPitch={null} maxPitch={null} />)
  );

  expect(getCameraConstraints(mapRef.current)).toEqual(defaults);

  await act(() =>
    root.render(<Map ref={mapRef} minZoom={3} maxZoom={11} minPitch={6} maxPitch={41} />)
  );
  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        minZoom={undefined}
        maxZoom={undefined}
        minPitch={undefined}
        maxPitch={undefined}
      />
    )
  );

  expect(getCameraConstraints(mapRef.current)).toEqual(defaults);

  await act(() =>
    root.render(<Map ref={mapRef} minZoom={4} maxZoom={12} minPitch={7} maxPitch={42} />)
  );
  await act(() => root.render(<Map ref={mapRef} />));

  expect(getCameraConstraints(mapRef.current)).toEqual(defaults);

  await act(() => root.unmount());

  for (const resetValue of [null, undefined]) {
    const initialRoot = createRoot(document.createElement('div'));
    const initialMapRef = {current: null};
    await act(() =>
      initialRoot.render(
        <Map
          ref={initialMapRef}
          minZoom={resetValue}
          maxZoom={resetValue}
          minPitch={resetValue}
          maxPitch={resetValue}
        />
      )
    );
    await waitForMapLoad(initialMapRef);
    expect(getCameraConstraints(initialMapRef.current)).toEqual(defaults);
    await act(() => initialRoot.unmount());
  }
});

test('Map resets maxBounds to the MapLibre default when the prop is removed', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  await act(() => root.render(<Map ref={mapRef} />));
  await waitForMapLoad(mapRef);

  const map = mapRef.current.getMap();
  expect(map.getMaxBounds(), 'no bounds by default').toBe(null);

  await act(() => root.render(<Map ref={mapRef} maxBounds={[-10, -20, 30, 40]} />));
  expect(map.getMaxBounds().toArray(), 'maxBounds is set').toEqual([
    [-10, -20],
    [30, 40]
  ]);

  await act(() => root.render(<Map ref={mapRef} />));
  map.jumpTo({center: [170, 60], zoom: 1.5});
  expect(map.getZoom(), 'camera keeps the requested zoom').toBeCloseTo(1.5);
  expect(map.getCenter().lng, 'camera keeps the requested longitude').toBeCloseTo(170);
  expect(map.getMaxBounds(), 'maxBounds is cleared').toBe(null);

  await act(() => root.unmount());
});

test('Map removes terrain when the prop is removed', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const dem = {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256};
  const mapStyle = {version: 8, sources: {dem, dem2: dem}, layers: []};
  const terrain = {source: 'dem', exaggeration: 1.5};

  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} terrain={terrain} />));
  await waitForMapLoad(mapRef);

  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} terrain={undefined} />));
  expect(map.getTerrain(), 'terrain is cleared by undefined').toBeFalsy();

  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} terrain={terrain} />));
  expect(map.getTerrain(), 'terrain is set again').toEqual(terrain);

  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} />));
  expect(map.getTerrain(), 'terrain is cleared when the prop is omitted').toBeFalsy();

  // The prop is removed while its last value is still waiting for a source
  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} terrain={terrain} />));
  await act(() =>
    root.render(<Map ref={mapRef} mapStyle={mapStyle} terrain={{source: 'not-loaded'}} />)
  );
  expect(map.getTerrain(), 'terrain is kept until the source is available').toEqual(terrain);
  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} />));
  expect(map.getTerrain(), 'previous terrain is cleared').toBeFalsy();

  // Terrain that is defined by the style is not affected by a missing prop
  const styleTerrain = {source: 'dem2', exaggeration: 1};
  await act(() =>
    root.render(<Map ref={mapRef} mapStyle={{...mapStyle, terrain: styleTerrain}} />)
  );
  await waitForMapLoad(mapRef);
  await act(() =>
    root.render(<Map ref={mapRef} mapStyle={{...mapStyle, terrain: styleTerrain}} minZoom={1} />)
  );
  expect(map.getTerrain(), 'terrain of the style is kept').toEqual(styleTerrain);

  await act(() => root.unmount());
});

test('Map keeps the terrain of a new style when the prop is removed with it', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const dem = {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256};
  const styleTerrain = {source: 'dem2', exaggeration: 3};
  const styleA = {version: 8, sources: {dem, dem2: dem}, layers: []};
  const styleB = {version: 8, sources: {dem, dem2: dem}, layers: [], terrain: styleTerrain};

  for (const terrain of [{source: 'dem', exaggeration: 1.5}, styleTerrain]) {
    await act(() => root.render(<Map ref={mapRef} mapStyle={styleA} terrain={terrain} />));
    await waitForMapLoad(mapRef);
    const map = mapRef.current.getMap();
    expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

    await act(() => root.render(<Map ref={mapRef} mapStyle={styleB} />));
    await act(() => sleep(300));
    expect(map.getTerrain(), 'the new style keeps its terrain').toEqual(styleTerrain);

    await act(() => root.render(<div />));
  }

  await act(() => root.unmount());
});

test('Map clears a prop terrain that matches the style terrain', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const terrain = {source: 'dem', exaggeration: 1.5};
  const mapStyle = {
    version: 8,
    sources: {dem: {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256}},
    layers: [],
    terrain
  };

  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} terrain={terrain} />));
  await waitForMapLoad(mapRef);
  const map = mapRef.current.getMap();
  expect(map.getTerrain(), 'terrain is set').toEqual(terrain);

  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} />));
  await act(() => sleep(100));
  expect(map.getTerrain(), 'removing the prop clears it').toBeFalsy();

  await act(() => root.unmount());
});

test('Map clears prop terrain after a style change and on a reused map', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const dem = {type: 'raster-dem', tiles: [EMPTY_IMAGE], tileSize: 256};
  const styleA = {version: 8, sources: {dem}, layers: []};
  const styleB = {version: 8, sources: {dem}, layers: [{id: 'bg', type: 'background'}]};
  const terrain = {source: 'dem', exaggeration: 1.5};
  const renderMap = props => act(() => root.render(<Map ref={mapRef} {...props} />));

  await renderMap({mapStyle: styleA, terrain});
  await waitForMapLoad(mapRef);
  const map = mapRef.current.getMap();

  await renderMap({mapStyle: styleB, terrain});
  await act(() => sleep(300));
  expect(map.getTerrain(), 'terrain is applied again after the style change').toEqual(terrain);
  await renderMap({mapStyle: styleB});
  await act(() => sleep(300));
  expect(map.getTerrain(), 'removing the prop after a style change clears it').toBeFalsy();

  await act(() =>
    root.render(<Map key="first" reuseMaps ref={mapRef} mapStyle={styleA} terrain={terrain} />)
  );
  await waitForMapLoad(mapRef);
  const reused = mapRef.current.getMap();
  expect(reused.getTerrain(), 'terrain is set').toEqual(terrain);
  await act(() => root.render(<div />));
  await act(() => root.render(<Map key="second" reuseMaps ref={mapRef} mapStyle={styleA} />));
  await waitForMapLoad(mapRef);
  await act(() => sleep(300));
  expect(mapRef.current.getMap(), 'the map is reused').toBe(reused);
  expect(reused.getTerrain(), 'a reused map does not keep the previous terrain').toBeFalsy();

  await act(() => root.unmount());
  while (Maplibre.savedMaps.length > 0) {
    Maplibre.savedMaps.pop().destroy();
  }
});

test('Map resets camera constraints when reusing a map', async () => {
  const firstRoot = createRoot(document.createElement('div'));
  const firstMapRef = {current: null};

  await act(() => firstRoot.render(<Map ref={firstMapRef} reuseMaps />));
  await waitForMapLoad(firstMapRef);

  const defaults = getCameraConstraints(firstMapRef.current);

  await act(() =>
    firstRoot.render(
      <Map ref={firstMapRef} reuseMaps minZoom={2} maxZoom={10} minPitch={5} maxPitch={40} />
    )
  );
  await act(() => firstRoot.unmount());

  const secondRoot = createRoot(document.createElement('div'));
  const secondMapRef = {current: null};
  await act(() => secondRoot.render(<Map ref={secondMapRef} reuseMaps />));
  await waitForMapLoad(secondMapRef);

  expect(getCameraConstraints(secondMapRef.current)).toEqual(defaults);

  await act(() => secondRoot.unmount());
  while (Maplibre.savedMaps.length > 0) {
    Maplibre.savedMaps.pop().destroy();
  }
});

test('Map#uncontrolled', async () => {
  await actUntil(resolveTest => {
    const root = createRoot(document.createElement('div'));

    function onLoad(e) {
      e.target.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    let lastCenter;
    function onRender(e) {
      const center = e.target.getCenter();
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

    function onLoad(e) {
      e.target.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    function onRender(e) {
      const center = e.target.getCenter();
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

    function onLoad(e) {
      e.target.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    function onRender(vs, e) {
      const center = e.target.getCenter();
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

    function onLoad(e) {
      e.target.easeTo({center: [-122, 38], zoom: 14, duration: 100});
    }
    function onRender(vs, e) {
      const center = e.target.getCenter();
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

test('Map#controlled#scroll reaches maxZoom', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  function App() {
    const [viewState, setViewState] = React.useState({
      longitude: -3.16,
      latitude: 51.5,
      zoom: 15
    });

    return (
      <Map
        ref={mapRef}
        {...viewState}
        maxZoom={18}
        onMove={e => setViewState(e.viewState)}
        mapStyle={{version: 8, sources: {}, layers: []}}
        style={{width: 600, height: 400}}
      />
    );
  }

  await act(() => root.render(<App />));
  await waitForMapLoad(mapRef);

  const canvas = mapRef.current.getCanvas();
  let moveEndPromise;
  for (let i = 0; i < 60; i++) {
    if (i === 59) {
      moveEndPromise = new Promise(resolve => mapRef.current.once('moveend', resolve));
    }
    canvas.dispatchEvent(new WheelEvent('wheel', {deltaY: -100, bubbles: true}));
    await act(() => sleep(50));
  }
  await actUntil(resolveTest => moveEndPromise.then(resolveTest));

  expect(mapRef.current.getZoom()).toBe(18);

  await act(() => root.unmount());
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
          viewState={viewState}
          mapStyle={{version: 8, sources: {}, layers: []}}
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

test('Map does not report the camera of the previous owner when reusing a map', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const zooms = [];
  const onCamera = e => zooms.push(e.viewState.zoom);
  const renderMap = (key, zoom) =>
    act(() =>
      root.render(
        <Map
          key={key}
          reuseMaps
          ref={mapRef}
          mapStyle={{version: 8, sources: {}, layers: []}}
          initialViewState={{longitude: -100, latitude: 40, zoom}}
          minZoom={zoom - 1}
          onMoveStart={onCamera}
          onMove={onCamera}
          onZoom={onCamera}
          onMoveEnd={onCamera}
        />
      )
    );

  await renderMap('first', 4);
  await waitForMapLoad(mapRef);
  const reused = mapRef.current.getMap();
  await act(() => mapRef.current.jumpTo({zoom: 5}));
  expect(zooms, 'camera events of the first map').toContain(5);
  await act(() => root.render(<div />));

  zooms.length = 0;
  await renderMap('second', 8);
  await waitForMapLoad(mapRef);
  await act(() => sleep(100));
  expect(mapRef.current.getMap(), 'the map is reused').toBe(reused);
  expect(mapRef.current.getZoom(), 'the new camera is applied').toBe(8);
  expect(
    zooms.filter(zoom => zoom !== 8),
    'only the new camera is reported'
  ).toEqual([]);

  await act(() => mapRef.current.jumpTo({zoom: 9}));
  expect(zooms, 'later camera changes are reported').toContain(9);

  await act(() => root.unmount());
  while (Maplibre.savedMaps.length > 0) {
    Maplibre.savedMaps.pop().destroy();
  }
});

test('Map#controlled keeps the camera of the props when the map resizes', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  let setViewState;
  function ControlledMap() {
    const [viewState, set] = React.useState({longitude: -100, latitude: 40, zoom: 4});
    setViewState = set;
    return <Map ref={mapRef} {...viewState} onMove={e => set(e.viewState)} />;
  }

  await act(() => root.render(<ControlledMap />));
  await waitForMapLoad(mapRef);

  await actUntil(resolve => {
    mapRef.current.once('moveend', resolve);
    mapRef.current.easeTo({center: [-90, 30], duration: 50});
  });
  expect(mapRef.current.getCenter().lng, 'the map has moved').toBeCloseTo(-90);

  await act(() => setViewState({longitude: -122, latitude: 38, zoom: 14}));
  await act(() => mapRef.current.resize());

  const {lng, lat} = mapRef.current.getCenter();
  expect([lng, lat, mapRef.current.getZoom()], 'camera matches the props').toEqual([-122, 38, 14]);

  await act(() => {
    mapRef.current.jumpTo({zoom: 5});
    mapRef.current.resize();
  });
  expect(mapRef.current.getZoom(), 'a jump right before the resize is kept').toBe(5);

  await act(() => root.unmount());
});

test('Map#controlled drops a proposed camera only after the camera is done changing', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  let isLocked = true;
  let update;
  function ControlledMap() {
    const [viewState, setViewState] = React.useState({longitude: -100, latitude: 40, zoom: 4});
    const [, setCount] = React.useState(0);
    update = () => setCount(count => count + 1);
    return (
      <Map
        ref={mapRef}
        {...viewState}
        onMoveStart={() => flushSync(update)}
        onMove={e => !isLocked && setViewState(e.viewState)}
      />
    );
  }

  await act(() => root.render(<ControlledMap />));
  await waitForMapLoad(mapRef);

  await actUntil(resolve => {
    mapRef.current.once('moveend', resolve);
    mapRef.current.easeTo({zoom: 6, duration: 50});
  });
  expect(mapRef.current.getZoom(), 'the move is rejected').toBe(4);

  isLocked = false;
  await act(() => update());
  await act(() => mapRef.current.resize());
  expect(mapRef.current.getZoom(), 'the rejected move does not come back').toBe(4);

  await act(() => mapRef.current.jumpTo({zoom: 5}));
  expect(mapRef.current.getZoom(), 'a jump is kept if the map renders in onMoveStart').toBe(5);

  await act(() => root.unmount());
});

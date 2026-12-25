import {Map, Source, Layer} from '@vis.gl/react-mapbox';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {expect, test, vi} from 'vitest';
import {waitForMapLoad, waitForMapStyleLoad, actUntil, sleep} from '../utils/test-utils';
import {MapboxAccessToken} from '../utils/token';

test('Source/Layer', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  const mapStyle = {version: 8, sources: {}, layers: []};
  const geoJSON = {
    type: 'Point',
    coordinates: [0, 0]
  };
  const geoJSON2 = {
    type: 'Point',
    coordinates: [1, 1]
  };

  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken}>
        <Source id="my-data" type="geojson" data={geoJSON}>
          <React.Fragment key="group">
            <>
              <Layer id="nested" type="circle" />
            </>
          </React.Fragment>
        </Source>
      </Map>
    )
  );
  await waitForMapLoad(mapRef);
  expect(mapRef.current.getSource('my-data'), 'Source is added').toBeTruthy();
  expect(mapRef.current.getLayer('nested')?.source, 'Layer in a fragment inherits source').toBe(
    'my-data'
  );

  const styleLoaded = waitForMapStyleLoad(mapRef);
  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapStyle={mapStyle}
        mapboxAccessToken={MapboxAccessToken}
      >
        <Source id="my-data" type="geojson" data={geoJSON} />
      </Map>
    )
  );
  await actUntil(resolveTest => styleLoaded.then(resolveTest));
  expect(mapRef.current.getSource('my-data'), 'Source is added after style change').toBeTruthy();

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapStyle={mapStyle}
        mapboxAccessToken={MapboxAccessToken}
      >
        <Source id="my-data" type="geojson" data={geoJSON2} />
      </Map>
    )
  );
  const sourceData = await mapRef.current.getSource('my-data')?._data;
  expect(sourceData, 'Source is updated').toEqual(geoJSON2);

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapStyle={mapStyle}
        mapboxAccessToken={MapboxAccessToken}
      />
    )
  );
  expect(mapRef.current.getSource('my-data'), 'Source is removed').toBeFalsy();

  await act(() => root.unmount());
});

test('Source/geojson keeps data set imperatively when another prop changes', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  const mapStyle = {version: 8, sources: {}, layers: []};
  const emptyData = {type: 'FeatureCollection', features: []};
  const pushedData = {
    type: 'FeatureCollection',
    features: [{type: 'Feature', geometry: {type: 'Point', coordinates: [0, 0]}, properties: {}}]
  };

  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapStyle={mapStyle}
        mapboxAccessToken={MapboxAccessToken}
      >
        <Source id="my-data" type="geojson" data={emptyData} tolerance={0.375} />
      </Map>
    )
  );
  await waitForMapLoad(mapRef);
  const source = mapRef.current.getSource('my-data');
  expect(source, 'Source is added').toBeTruthy();
  source.setData(pushedData);

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await act(() =>
    root.render(
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapStyle={mapStyle}
        mapboxAccessToken={MapboxAccessToken}
      >
        <Source id="my-data" type="geojson" data={emptyData} tolerance={1} />
      </Map>
    )
  );
  expect(source._data, 'Data set with setData is kept').toEqual(pushedData);
  expect(warn, 'Option that cannot be applied is reported').toHaveBeenCalledWith(
    'Unable to update <Source> prop: tolerance'
  );
  warn.mockRestore();

  await act(() => root.unmount());
});

test('Source passes its ID to a list of layers in a fragment', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const data = {type: 'FeatureCollection', features: []};
  const mapStyle = {version: 8, sources: {}, layers: []};
  const renderLayers = (ids, color) =>
    act(() =>
      root.render(
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          mapStyle={mapStyle}
        >
          <Source id="my-data" type="geojson" data={data}>
            {false}
            <>
              {ids.map(id => (
                <Layer key={id} id={id} type="circle" paint={{'circle-color': color}} />
              ))}
            </>
          </Source>
        </Map>
      )
    );

  await renderLayers(['a', 'b'], 'red');
  await waitForMapLoad(mapRef);
  await act(() => sleep(100));
  const map = mapRef.current.getMap();
  expect(map.getLayer('a')?.source, 'first layer inherits source').toBe('my-data');
  expect(map.getLayer('b')?.source, 'second layer inherits source').toBe('my-data');

  // Mapbox's getLayer returns a copy, so compare the style's own layer
  const layerA = map.style.getOwnLayer('a');
  await renderLayers(['a', 'b'], 'blue');
  await act(() => sleep(100));
  expect(map.style.getOwnLayer('a'), 'a re-render keeps the layer').toBe(layerA);
  expect(map.getPaintProperty('a', 'circle-color'), 'paint updates').toBe('blue');

  await renderLayers(['b'], 'blue');
  await act(() => sleep(100));
  expect(map.getLayer('a'), 'a dropped layer is removed').toBeUndefined();
  expect(map.getLayer('b')?.source, 'the other layer stays').toBe('my-data');

  await act(() => root.unmount());
});

test('Source applies tiles when another prop changes in the same render', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};
  const mapStyle = {version: 8, sources: {}, layers: []};
  const tilesA = ['http://localhost/a/{z}/{x}/{y}.pbf'];
  const tilesB = ['http://localhost/b/{z}/{x}/{y}.pbf'];
  const renderSource = (tiles, attribution) =>
    act(() =>
      root.render(
        <Map
          ref={mapRef}
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          mapStyle={mapStyle}
        >
          <Source id="my-tiles" type="vector" tiles={tiles} attribution={attribution} />
        </Map>
      )
    );

  await renderSource(tilesA, 'A');
  await waitForMapLoad(mapRef);
  await act(() => sleep(100));
  const source = mapRef.current.getSource('my-tiles');
  expect(source, 'Source is added').toBeTruthy();
  const setTiles = vi.spyOn(source, 'setTiles').mockReturnValue(source);

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await renderSource(tilesB, 'B');
  expect(setTiles.mock.calls, 'tiles are updated').toEqual([[tilesB]]);
  expect(warn, 'Option that cannot be applied is reported').toHaveBeenCalledWith(
    'Unable to update <Source> prop: attribution'
  );
  warn.mockRestore();

  await act(() => root.unmount());
});

/* global document */
import {expect, test, vi} from 'vitest';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {Map, Source, Layer} from '@vis.gl/react-maplibre';
import {waitForMapLoad, waitForMapStyleLoad, actUntil, sleep} from '../utils/test-utils';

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
      <Map ref={mapRef}>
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
      <Map ref={mapRef} mapStyle={mapStyle}>
        <Source id="my-data" type="geojson" data={geoJSON} />
      </Map>
    )
  );
  await actUntil(resolveTest => styleLoaded.then(resolveTest));
  expect(mapRef.current.getSource('my-data'), 'Source is added after style change').toBeTruthy();

  await act(() =>
    root.render(
      <Map ref={mapRef} mapStyle={mapStyle}>
        <Source id="my-data" type="geojson" data={geoJSON2} />
      </Map>
    )
  );
  const sourceData = await mapRef.current.getSource('my-data')?.getData();
  expect(sourceData, 'Source is updated').toEqual(geoJSON2);

  await act(() => root.render(<Map ref={mapRef} mapStyle={mapStyle} />));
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
      <Map ref={mapRef} mapStyle={mapStyle}>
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
      <Map ref={mapRef} mapStyle={mapStyle}>
        <Source id="my-data" type="geojson" data={emptyData} tolerance={1} />
      </Map>
    )
  );
  expect(await source.getData(), 'Data set with setData is kept').toEqual(pushedData);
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
        <Map ref={mapRef} mapStyle={mapStyle}>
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

  const layerA = map.getLayer('a');
  await renderLayers(['a', 'b'], 'blue');
  await act(() => sleep(100));
  expect(map.getLayer('a'), 'a re-render keeps the layer').toBe(layerA);
  expect(map.getPaintProperty('a', 'circle-color'), 'paint updates').toBe('blue');

  await renderLayers(['b'], 'blue');
  await act(() => sleep(100));
  expect(map.getLayer('a'), 'a dropped layer is removed').toBeUndefined();
  expect(map.getLayer('b')?.source, 'the other layer stays').toBe('my-data');

  await act(() => root.unmount());
});

test('Source/geojson cluster options', async () => {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  const mapStyle = {version: 8, sources: {}, layers: []};
  const geoJSON = {
    type: 'FeatureCollection',
    features: [{type: 'Feature', geometry: {type: 'Point', coordinates: [0, 0]}, properties: {}}]
  };

  await act(() =>
    root.render(
      <Map ref={mapRef} mapStyle={mapStyle}>
        <Source id="my-data" type="geojson" data={geoJSON} cluster={false} />
      </Map>
    )
  );
  await waitForMapLoad(mapRef);

  const source = mapRef.current.getSource('my-data');
  expect(source, 'Source is added').toBeTruthy();

  const setClusterOptionsCalls = [];
  const setDataCalls = [];
  const setClusterOptions = source.setClusterOptions.bind(source);
  const setData = source.setData.bind(source);
  source.setClusterOptions = options => {
    setClusterOptionsCalls.push(options);
    return setClusterOptions(options);
  };
  source.setData = data => {
    setDataCalls.push(data);
    return setData(data);
  };

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await act(() =>
    root.render(
      <Map ref={mapRef} mapStyle={mapStyle}>
        <Source id="my-data" type="geojson" data={geoJSON} cluster clusterRadius={30} />
      </Map>
    )
  );
  expect(setClusterOptionsCalls, 'Cluster options are updated').toEqual([
    {cluster: true, clusterMaxZoom: 17, clusterRadius: 30}
  ]);
  expect(warn, 'Cluster options are not reported as unsupported').not.toHaveBeenCalledWith(
    expect.stringContaining('Unable to update <Source> prop')
  );
  warn.mockRestore();
  expect(setDataCalls, 'Data is not reset when only cluster options change').toEqual([]);

  const geoJSON2 = {
    type: 'FeatureCollection',
    features: [{type: 'Feature', geometry: {type: 'Point', coordinates: [1, 1]}, properties: {}}]
  };
  await act(() =>
    root.render(
      <Map ref={mapRef} mapStyle={mapStyle}>
        <Source id="my-data" type="geojson" data={geoJSON2} cluster clusterRadius={30} />
      </Map>
    )
  );
  expect(setClusterOptionsCalls.length, 'Cluster options are not updated again').toBe(1);
  expect(setDataCalls, 'Data is updated').toEqual([geoJSON2]);

  await act(() => root.unmount());
});

async function renderClusterSource(initialProps) {
  const root = createRoot(document.createElement('div'));
  const mapRef = {current: null};

  const mapStyle = {version: 8, sources: {}, layers: []};
  const geoJSON = {
    type: 'FeatureCollection',
    features: [{type: 'Feature', geometry: {type: 'Point', coordinates: [0, 0]}, properties: {}}]
  };
  const render = props =>
    act(() =>
      root.render(
        <Map ref={mapRef} mapStyle={mapStyle}>
          <Source id="my-data" type="geojson" data={geoJSON} {...props} />
        </Map>
      )
    );

  await render(initialProps);
  await waitForMapLoad(mapRef);

  const source = mapRef.current.getSource('my-data');
  expect(source, 'Source is added').toBeTruthy();

  const setClusterOptionsCalls = [];
  const setDataCalls = [];
  const setClusterOptions = source.setClusterOptions.bind(source);
  const setData = source.setData.bind(source);
  source.setClusterOptions = options => {
    setClusterOptionsCalls.push(options);
    return setClusterOptions(options);
  };
  source.setData = data => {
    setDataCalls.push(data);
    return setData(data);
  };

  return {root, render, setClusterOptionsCalls, setDataCalls};
}

test('Source/geojson removing cluster turns clustering off', async () => {
  const {root, render, setClusterOptionsCalls, setDataCalls} = await renderClusterSource({
    cluster: true
  });

  await render({});
  expect(setClusterOptionsCalls.length, 'Cluster options are updated').toBe(1);
  expect(setClusterOptionsCalls[0].cluster, 'Clustering is turned off').toBe(false);
  expect(setDataCalls, 'Data is not reset').toEqual([]);

  await act(() => root.unmount());
});

test('Source/geojson removing a cluster option resets it', async () => {
  const {root, render, setClusterOptionsCalls} = await renderClusterSource({
    cluster: true,
    clusterRadius: 30
  });

  await render({cluster: true});
  expect(setClusterOptionsCalls, 'Cluster radius is reset to the default').toEqual([
    {cluster: true, clusterMaxZoom: 17, clusterRadius: 50}
  ]);

  await act(() => root.unmount());
});

test('Source/geojson removing an unrelated prop does not update cluster options', async () => {
  const {root, render, setClusterOptionsCalls, setDataCalls} = await renderClusterSource({
    cluster: true,
    attribution: 'test'
  });

  await render({cluster: true});
  expect(setClusterOptionsCalls, 'Cluster options are not updated').toEqual([]);
  expect(setDataCalls, 'Data is not reset').toEqual([]);

  await act(() => root.unmount());
});

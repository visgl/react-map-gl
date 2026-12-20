/* global document */
import * as React from 'react';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect, test, vi} from 'vitest';
import {MapViewContext, useMapViewContext} from '@vis.gl/react-fiber/context';
import {Map, Layer, Source, Html, useMap, type MapRef} from '@vis.gl/react-mapbox';
import Mapbox from '../../src/mapbox/mapbox';
import {MapboxAccessToken} from '../utils/token';
import {waitForMapLoad} from '../utils/test-utils';

const point = {type: 'Point' as const, coordinates: [0, 0]};

test('Nested layers inherit a generated source across components and keyed moves', async () => {
  const root = createRoot(document.createElement('div'));
  const ref = React.createRef<MapRef>();
  function Points({ids}: {ids: string[]}) {
    return (
      <>
        {ids.map(id => (
          <Layer type="circle" key={id} id={id} />
        ))}
      </>
    );
  }
  const render = (ids: string[]) =>
    act(() =>
      root.render(
        <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={ref}>
          <Source type="geojson" data={point}>
            <Points ids={ids} />
          </Source>
        </Map>
      )
    );
  await render(['a', 'b']);
  await waitForMapLoad(ref);
  const map = ref.current.getMap();
  const [source] = Object.keys(map.getStyle().sources);
  expect(source).toBeTruthy();
  expect(map.getLayer('a').source).toBe(source);
  const layer = map.style.getLayer('b');
  await render(['b', 'a']);
  expect(map.getStyle().layers.map(item => item.id)).toEqual(['b', 'a']);
  expect(map.style.getLayer('b')).toBe(layer);
  expect(layer.source).toBe(source);
  await act(() =>
    root.render(
      <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={ref} />
    )
  );
  expect(map.getLayer('a')).toBeFalsy();
  expect(map.getSource(source)).toBeFalsy();
  await act(() => root.unmount());
});

test('Host elements honor explicit sources and attach controls once', async () => {
  const root = createRoot(document.createElement('div'));
  const ref = React.createRef<MapRef>();
  const button = document.createElement('button');
  const control = {onAdd: vi.fn(() => button), onRemove: vi.fn(() => button.remove())};
  const render = (position: 'top-left' | 'bottom-right') =>
    act(() =>
      root.render(
        <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={ref}>
          <mapboxSource source={{type: 'geojson', id: 'one', data: point}} />
          <mapboxSource source={{type: 'geojson', id: 'two', data: point}}>
            <mapboxLayer layer={{id: 'points', type: 'circle', source: 'one'}} />
          </mapboxSource>
          <mapboxControl control={control} position={position} />
        </Map>
      )
    );
  await render('top-left');
  await waitForMapLoad(ref);
  expect(ref.current.getLayer('points').source).toBe('one');
  await render('top-left');
  expect(control.onAdd).toHaveBeenCalledTimes(1);
  await render('bottom-right');
  expect(button.parentElement.className).toContain('bottom-right');
  expect(control.onRemove).toHaveBeenCalledTimes(1);
  await act(() => root.unmount());
  expect(control.onRemove).toHaveBeenCalledTimes(2);
});

test('Map follows its parent camera and publishes the native map through Html', async () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const ref = React.createRef<MapRef>();
  const Theme = React.createContext('default');
  function Overlay() {
    const view = useMapViewContext();
    const {current} = useMap();
    return (
      <output>
        {[
          React.useContext(Theme),
          view.hostType,
          view.host === current.getMap(),
          view.viewState.zoom
        ].join('/')}
      </output>
    );
  }
  const children = (
    <Html>
      <Overlay />
    </Html>
  );
  const render = (zoom: number, theme: string) =>
    act(() =>
      root.render(
        <Theme.Provider value={theme}>
          <MapViewContext.Provider
            value={{
              hostType: 'parent',
              host: {},
              viewState: {zoom, longitude: 0, latitude: 0, bearing: 0, pitch: 0}
            }}
          >
            <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={ref}>
              {children}
            </Map>
          </MapViewContext.Provider>
        </Theme.Provider>
      )
    );
  await render(3, 'day');
  await waitForMapLoad(ref);
  const output = container.querySelector('output');
  expect(output.textContent).toBe('day/mapbox/true/3');
  await render(5, 'night');
  expect(ref.current.getZoom()).toBe(5);
  expect(output.textContent).toBe('night/mapbox/true/5');
  await act(() => root.unmount());
});

test('Sky and slot layers do not inherit a surrounding source', async () => {
  const root = createRoot(document.createElement('div'));
  const ref = React.createRef<MapRef>();
  await act(() =>
    root.render(
      <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={ref}>
        <Source type="geojson" data={point}>
          <Layer type="sky" id="sky" />
          <Layer type="slot" id="slot" />
        </Source>
      </Map>
    )
  );
  await waitForMapLoad(ref);
  for (const id of ['sky', 'slot']) {
    const layer = ref.current.getLayer(id);
    expect(layer).toBeTruthy();
    expect(layer).not.toHaveProperty('source');
  }
  await act(() => root.unmount());
});

test('Explicit layer anchors work in either sibling order and can be cleared', async () => {
  const root = createRoot(document.createElement('div'));
  const ref = React.createRef<MapRef>();
  const render = (beforeId?: string) =>
    act(() =>
      root.render(
        <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={ref}>
          <Layer type="background" id="first" />
          <Layer type="background" id="last" beforeId={beforeId} />
        </Map>
      )
    );
  await render('first');
  await waitForMapLoad(ref);
  const map = ref.current.getMap();
  expect(map.style._order).toEqual(['last', 'first']);
  await render();
  expect(map.style._order).toEqual(['first', 'last']);
  await act(() => root.unmount());
});

test('Moving a layer to a replacement source preserves its explicit ID', async () => {
  const root = createRoot(document.createElement('div'));
  const ref = React.createRef<MapRef>();
  const render = (id: string) =>
    act(() =>
      root.render(
        <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={ref}>
          <Source type="geojson" id={id} data={point}>
            <Layer type="circle" id="points" />
          </Source>
        </Map>
      )
    );
  await render('old');
  await waitForMapLoad(ref);
  await render('new');
  expect(ref.current.getSource('old')).toBeFalsy();
  expect(ref.current.getLayer('points').source).toBe('new');
  await act(() => root.unmount());
});

test('Map settings commit before children and only when Map renders', async () => {
  const root = createRoot(document.createElement('div'));
  const ref = React.createRef<MapRef>();
  const setProps = vi.spyOn(Mapbox.prototype, 'setProps');
  const observed: number[] = [];
  const button = document.createElement('button');
  const control = {onAdd: () => button, onRemove: () => button.remove()};
  let toggle: () => void;

  function Child({revision}: {revision: number}) {
    const {current} = useMap();
    const [visible, setVisible] = React.useState(false);
    React.useLayoutEffect(() => {
      observed.push(current.getZoom());
      toggle = () => setVisible(value => !value);
    }, [current, revision]);
    return (
      <>
        <mapboxControl control={control} />
        {visible && <Layer type="background" id="child" />}
      </>
    );
  }

  const render = (zoom: number, children: React.ReactNode) =>
    act(() =>
      root.render(
        <Map
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          ref={ref}
          zoom={zoom}
        >
          {children}
        </Map>
      )
    );

  try {
    const child = <Child revision={1} />;
    await render(2, child);
    await waitForMapLoad(ref);
    setProps.mockClear();
    // A styledata event can independently replay layers. Controls only sync on child commits.
    const hasControl = vi.spyOn(ref.current.getMap(), 'hasControl');
    await render(3, child);
    expect(hasControl).not.toHaveBeenCalledWith(control);
    expect(ref.current.getZoom()).toBe(3);
    expect(setProps).toHaveBeenCalledTimes(1);

    await render(4, <Child revision={2} />);
    expect(observed).toEqual([2, 4]);
    setProps.mockClear();
    await act(() => toggle());
    expect(ref.current.getLayer('child')).toBeTruthy();
    expect(setProps).not.toHaveBeenCalled();
    expect(hasControl).toHaveBeenCalledWith(control);
    hasControl.mockRestore();
  } finally {
    setProps.mockRestore();
    await act(() => root.unmount());
  }
});

test('The first commit publishes camera props changed while mapLib loads', async () => {
  const root = createRoot(document.createElement('div'));
  const ref = React.createRef<MapRef>();
  let resolve: (lib: typeof import('mapbox-gl-v3')) => void;
  const mapLib = new Promise<typeof import('mapbox-gl-v3')>(done => {
    resolve = done;
  });
  let zoom: number;
  function Camera() {
    const view = useMapViewContext();
    React.useLayoutEffect(() => {
      zoom = view.viewState.zoom;
    }, [view]);
    return null;
  }
  const render = (level: number) =>
    act(() =>
      root.render(
        <Map mapboxAccessToken={MapboxAccessToken} mapLib={mapLib} ref={ref} zoom={level}>
          <Camera />
        </Map>
      )
    );
  await render(2);
  await render(6);
  await act(async () => resolve(await import('mapbox-gl-v3')));
  await waitForMapLoad(ref);
  expect(ref.current.getZoom()).toBe(6);
  expect(zoom).toBe(6);
  await act(() => root.unmount());
});

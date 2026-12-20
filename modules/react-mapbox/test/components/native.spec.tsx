/* global document */
import * as React from 'react';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect, test, vi} from 'vitest';
import {
  Map,
  Control,
  CustomLayer,
  Layer,
  ScaleControl,
  GeolocateControl,
  type ScaleControlInstance,
  type GeolocateControlInstance,
  type MapRef
} from '@vis.gl/react-mapbox';
import {MapboxAccessToken} from '../utils/token';
import {waitForMapLoad} from '../utils/test-utils';

class ButtonControl {
  button = document.createElement('button');
  constructor(readonly options: {label: string}) {
    this.button.textContent = options.label;
  }
  onAdd() {
    return this.button;
  }
  onRemove() {
    this.button.remove();
  }
}

test('Control keeps the native instance through updates and moves, and resets on type or key', async () => {
  const root = createRoot(document.createElement('div'));
  const map = React.createRef<MapRef>();
  const ref = React.createRef<ButtonControl>();
  const update = vi.fn();
  class OtherControl extends ButtonControl {}
  const render = (
    label: string,
    type = ButtonControl,
    key = 'a',
    position: 'top-left' | 'bottom-left' = 'top-left'
  ) =>
    act(() =>
      root.render(
        <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={map}>
          <Control
            type={type}
            key={key}
            ref={ref}
            label={label}
            position={position}
            onUpdate={(control, next, previous) => {
              control.button.textContent = next.label;
              update(next, previous);
            }}
          />
        </Map>
      )
    );
  await render('one');
  await waitForMapLoad(map);
  const first = ref.current;
  expect(first.options).toEqual({label: 'one'});
  await render('one', ButtonControl, 'a', 'bottom-left');
  expect(first.button.parentElement.className).toContain('bottom-left');
  expect(update).not.toHaveBeenCalled();
  await render('two');
  expect(ref.current).toBe(first);
  expect(first.button.textContent).toBe('two');
  expect(update).toHaveBeenCalledExactlyOnceWith({label: 'two'}, {label: 'one'});
  await render('three', OtherControl);
  expect(ref.current).toBeInstanceOf(OtherControl);
  expect(map.current.hasControl(first)).toBe(false);
  const second = ref.current;
  await render('three', OtherControl, 'b');
  expect(ref.current).not.toBe(second);
  expect(map.current.hasControl(second)).toBe(false);
  await act(() => root.unmount());
  expect(ref.current).toBeNull();
});

class Drawing {
  readonly type = 'custom' as const;
  id: string;
  opacity: number;
  onAdd = vi.fn();
  onRemove = vi.fn();
  constructor(options: {id: string; opacity: number}) {
    this.id = options.id;
    this.opacity = options.opacity;
  }
  render() {}
}

test('CustomLayer resolves IDs, updates in place, reorders and replaces a class at the same ID', async () => {
  const root = createRoot(document.createElement('div'));
  const map = React.createRef<MapRef>();
  const ref = React.createRef<Drawing>();
  class OtherDrawing extends Drawing {}
  const render = (opacity: number, beforeId?: string, type = Drawing, id?: string) =>
    act(() =>
      root.render(
        <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={map}>
          <Layer type="background" id="base" />
          <CustomLayer
            type={type}
            ref={ref}
            opacity={opacity}
            id={id}
            beforeId={beforeId}
            onUpdate={(drawing, next) => {
              drawing.opacity = next.opacity;
            }}
          />
        </Map>
      )
    );
  await render(1);
  await waitForMapLoad(map);
  const first = ref.current;
  expect(first.id).toBeTruthy();
  expect(first.onAdd).toHaveBeenCalledTimes(1);
  const repaint = vi.spyOn(map.current.getMap(), 'triggerRepaint');
  await render(0.5);
  expect(repaint).toHaveBeenCalled();
  repaint.mockRestore();
  await render(0.5, 'base');
  expect(ref.current).toBe(first);
  expect(first.opacity).toBe(0.5);
  expect(map.current.getMap().style._order).toEqual([first.id, 'base']);
  expect(first.onRemove).not.toHaveBeenCalled();
  await render(1, 'base', OtherDrawing);
  expect(first.onRemove).toHaveBeenCalledTimes(1);
  expect(ref.current).toBeInstanceOf(OtherDrawing);
  expect(ref.current.id).toBe(first.id);
  await render(1, undefined, OtherDrawing, 'explicit');
  expect(ref.current.id).toBe('explicit');
  expect(map.current.getLayer(first.id)).toBeFalsy();
  const last = ref.current;
  await act(() => root.unmount());
  expect(last.onRemove).toHaveBeenCalledTimes(1);
  expect(ref.current).toBeNull();
});

test('Style reload reattaches both class and plain object custom layers', async () => {
  const root = createRoot(document.createElement('div'));
  const map = React.createRef<MapRef>();
  const ref = React.createRef<Drawing>();
  const onAdd = vi.fn();
  const render = (name: string) =>
    act(() =>
      root.render(
        <Map
          mapLib={import('mapbox-gl-v3')}
          mapboxAccessToken={MapboxAccessToken}
          ref={map}
          styleDiffing={false}
          mapStyle={{name, version: 8, sources: {}, layers: []}}
        >
          <CustomLayer type={Drawing} ref={ref} id="class" opacity={1} />
          <Layer type="custom" id="object" onAdd={onAdd} render={() => {}} />
        </Map>
      )
    );
  await render('first');
  await waitForMapLoad(map);
  const first = ref.current;
  await render('second');
  await waitForMapLoad(map);
  expect(ref.current).toBe(first);
  expect(first.onAdd).toHaveBeenCalledTimes(2);
  expect(onAdd).toHaveBeenCalledTimes(2);
  await act(() => root.unmount());
});

test('Built-in controls use native refs, live scale options and current event listeners', async () => {
  const root = createRoot(document.createElement('div'));
  const map = React.createRef<MapRef>();
  const scale = React.createRef<ScaleControlInstance>();
  const geo = React.createRef<GeolocateControlInstance>();
  const first = vi.fn();
  const second = vi.fn();
  const render = (width: number, callback: () => void) =>
    act(() =>
      root.render(
        <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={map}>
          <ScaleControl ref={scale} maxWidth={width} unit={width === 100 ? 'metric' : 'imperial'} />
          <GeolocateControl ref={geo} onTrackUserLocationStart={callback} />
        </Map>
      )
    );
  await render(100, first);
  await waitForMapLoad(map);
  const control = scale.current;
  const location = geo.current;
  location.fire('trackuserlocationstart');
  await render(200, second);
  expect(scale.current).toBe(control);
  expect(control.options.maxWidth).toBe(200);
  expect(control.options.unit).toBe('imperial');
  expect(geo.current).toBe(location);
  location.fire('trackuserlocationstart');
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
  await act(() => root.unmount());
  expect(geo.current).toBeNull();
  location.fire('trackuserlocationstart');
  expect(second).toHaveBeenCalledTimes(1);
});

test('A no-argument control supports React callback ref cleanup', async () => {
  const root = createRoot(document.createElement('div'));
  const map = React.createRef<MapRef>();
  class DefaultControl extends ButtonControl {
    constructor() {
      super({label: 'default'});
    }
  }
  const cleanup = vi.fn();
  const ref = vi.fn((_instance: DefaultControl) => cleanup);
  await act(() =>
    root.render(
      <Map mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} ref={map}>
        <Control type={DefaultControl} ref={ref} />
      </Map>
    )
  );
  await waitForMapLoad(map);
  expect(ref).toHaveBeenCalledExactlyOnceWith(expect.any(DefaultControl));
  await act(() => root.unmount());
  expect(cleanup).toHaveBeenCalledTimes(1);
});

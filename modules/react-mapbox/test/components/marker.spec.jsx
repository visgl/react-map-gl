import {Map, Marker} from '@vis.gl/react-mapbox';
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {expect, test} from 'vitest';

import {waitForMapLoad} from '../utils/test-utils';
import {MapboxAccessToken} from '../utils/token';

test('Marker', async () => {
  const rootContainer = document.createElement('div');
  const root = createRoot(rootContainer);
  const markerRef = {current: null};
  const mapRef = {current: null};

  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken}>
        <Marker ref={markerRef} longitude={-122} latitude={38} offset={[0, 0]} />
      </Map>
    )
  );

  await waitForMapLoad(mapRef);

  expect(rootContainer.querySelector('.mapboxgl-marker'), 'Marker is attached to DOM').toBeTruthy();
  expect(markerRef.current, 'Marker is created').toBeTruthy();

  const marker = markerRef.current;
  const offset = marker.getOffset();
  const draggable = marker.isDraggable();
  const rotation = marker.getRotation();
  const pitchAlignment = marker.getPitchAlignment();
  const rotationAlignment = marker.getRotationAlignment();

  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken}>
        <Marker ref={markerRef} longitude={-122} latitude={38} offset={[0, 0]} />
      </Map>
    )
  );

  expect(offset, 'offset did not change deeply').toBe(marker.getOffset());

  let callbackType = '';
  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken}>
        <Marker
          ref={markerRef}
          longitude={-122}
          latitude={38}
          offset={[0, 1]}
          rotation={30}
          draggable
          className="classA"
          pitchAlignment="map"
          rotationAlignment="map"
          onDragStart={() => (callbackType = 'dragstart')}
          onDrag={() => (callbackType = 'drag')}
          onDragEnd={() => (callbackType = 'dragend')}
        />
      </Map>
    )
  );

  expect(offset, 'offset is updated').not.toBe(marker.getOffset());
  expect(draggable, 'draggable is updated').not.toBe(marker.isDraggable());
  expect(rotation, 'rotation is updated').not.toBe(marker.getRotation());
  expect(pitchAlignment, 'pitchAlignment is updated').not.toBe(marker.getPitchAlignment());
  expect(rotationAlignment, 'rotationAlignment is updated').not.toBe(marker.getRotationAlignment());
  expect(marker._element.classList.contains('classA'), 'className is updated').toBeTruthy();

  marker.fire('dragstart');
  expect(callbackType, 'onDragStart called').toBe('dragstart');
  marker.fire('drag');
  expect(callbackType, 'onDrag called').toBe('drag');
  marker.fire('dragend');
  expect(callbackType, 'onDragEnd called').toBe('dragend');

  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken} />
    )
  );

  expect(markerRef.current, 'marker is removed').toBeFalsy();

  await act(() =>
    root.render(
      <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken}>
        <Marker ref={markerRef} longitude={-100} latitude={40}>
          <div id="marker-content" />
        </Marker>
      </Map>
    )
  );

  expect(rootContainer.querySelector('#marker-content'), 'content is rendered').toBeTruthy();

  await act(() => root.unmount());
});

test('Marker resets offset to the default when the prop is removed', async () => {
  const root = createRoot(document.createElement('div'));
  const pinRef = {current: null};
  const customRef = {current: null};
  const mapRef = {current: null};
  const render = props =>
    act(() =>
      root.render(
        <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken}>
          <Marker ref={pinRef} longitude={-122} latitude={38} {...props} />
          <Marker ref={customRef} longitude={-122} latitude={38} {...props}>
            <div />
          </Marker>
        </Map>
      )
    );

  await render({});
  await waitForMapLoad(mapRef);
  const pinOffset = pinRef.current.getOffset();
  const customOffset = customRef.current.getOffset();

  await render({offset: [10, 20]});
  expect(pinRef.current.getOffset(), 'offset is updated').toMatchObject({x: 10, y: 20});
  expect(customRef.current.getOffset(), 'offset is updated').toMatchObject({x: 10, y: 20});

  await render({});
  expect(pinRef.current.getOffset(), 'pin offset is reset').toEqual(pinOffset);
  expect(customRef.current.getOffset(), 'custom marker offset is reset').toEqual(customOffset);

  // An offset set on the instance is kept when the prop was never given
  pinRef.current.setOffset([5, 5]);
  await render({rotation: 30});
  expect(pinRef.current.getOffset(), 'instance offset is kept').toMatchObject({x: 5, y: 5});

  await act(() => root.unmount());
});

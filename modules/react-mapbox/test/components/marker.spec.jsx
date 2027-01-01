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

test('Marker aria-label', async () => {
  const rootContainer = document.createElement('div');
  const root = createRoot(rootContainer);
  const markerRef = {current: null};
  const mapRef = {current: null};

  const render = children =>
    act(() =>
      root.render(
        <Map ref={mapRef} mapLib={import('mapbox-gl-v3')} mapboxAccessToken={MapboxAccessToken}>
          <Marker ref={markerRef} longitude={-100} latitude={40}>
            {children}
          </Marker>
        </Map>
      )
    );
  const getLabel = () => markerRef.current.getElement().getAttribute('aria-label');

  await render(<div aria-label="City hall" />);
  await waitForMapLoad(mapRef);
  expect(getLabel(), 'label of the child is used').toBe('City hall');

  await render(<div aria-label="Library" />);
  expect(getLabel(), 'label is updated').toBe('Library');

  markerRef.current.getElement().setAttribute('aria-label', 'Set by the app');
  await render(<div aria-label="Library" className="selected" />);
  expect(getLabel(), 'label is only written when it changes').toBe('Set by the app');

  await render(<div>Library</div>);
  expect(getLabel(), 'default label is restored').toBe('Map marker');

  await act(() => root.unmount());
});

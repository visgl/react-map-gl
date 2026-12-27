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

test('Marker#re-render while dragging', async () => {
  const rootContainer = document.createElement('div');
  document.body.appendChild(rootContainer);
  const root = createRoot(rootContainer);
  const markerRef = {current: null};
  const mapRef = {current: null};
  const initialViewState = {longitude: -122, latitude: 38, zoom: 5};
  const mapSize = {width: 400, height: 400};

  const render = async markerProps => {
    const map = (
      <Map
        ref={mapRef}
        mapLib={import('mapbox-gl-v3')}
        mapboxAccessToken={MapboxAccessToken}
        initialViewState={initialViewState}
        style={mapSize}
      >
        <Marker ref={markerRef} longitude={-122} latitude={38} draggable {...markerProps}>
          <div style={{width: 20, height: 20}} />
        </Marker>
      </Map>
    );
    await act(() => root.render(map));
  };
  const fireMouse = (target, type, offset) => {
    const {left, top} = mapRef.current.getCanvas().getBoundingClientRect();
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: type === 'mouseup' ? 0 : 1,
        clientX: left + 200 + offset,
        clientY: top + 200
      })
    );
  };
  const startDrag = offset => {
    fireMouse(markerRef.current.getElement(), 'mousedown', 0);
    fireMouse(mapRef.current.getCanvas(), 'mousemove', offset);
  };
  const endDrag = offset => fireMouse(mapRef.current.getCanvas(), 'mouseup', offset);

  await render();
  await waitForMapLoad(mapRef);
  const marker = markerRef.current;

  // Without onDrag, the position is only reported when the drag ends
  let droppedAt = null;
  const onDragEnd = evt => (droppedAt = evt.lngLat);
  await render({onDragEnd});
  startDrag(50);
  const {lng: draggedLng} = marker.getLngLat();
  expect(draggedLng, 'marker follows the pointer').toBeGreaterThan(-121);

  await render({onDragEnd});
  expect(marker.getLngLat().lng, 'unchanged coordinates do not interrupt the drag').toBe(
    draggedLng
  );

  await render({onDragEnd, longitude: -123});
  expect(marker.getLngLat().lng, 'changed coordinates are applied during the drag').toBe(-123);

  fireMouse(mapRef.current.getCanvas(), 'mousemove', 60);
  endDrag(60);
  expect(droppedAt.lng, 'onDragEnd reports the dropped position').toBeGreaterThan(draggedLng);

  await render({onDragEnd, longitude: -123});
  expect(marker.getLngLat().lng, 'coordinates are applied after the drag').toBe(-123);

  // With onDrag, the app controls the position during the drag
  const onDrag = () => {};
  await render({onDrag});
  startDrag(50);
  expect(marker.getLngLat().lng, 'marker follows the pointer').toBeGreaterThan(-121);
  await render({onDrag});
  expect(marker.getLngLat().lng, 'onDrag keeps the marker controlled').toBe(-122);
  endDrag(50);

  await act(() => root.unmount());
  rootContainer.remove();
});

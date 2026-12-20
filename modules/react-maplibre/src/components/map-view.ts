import {MapViewContext, type MapView, type MapViewState} from '@vis.gl/react-fiber/context';
import type {MapRef} from '../maplibre/create-ref';

export {MapViewContext};

/** Whether two cameras are the same, so `getViewState` can return the same object. */
function isSameCamera(a: MapViewState, b: MapViewState): boolean {
  return (
    a.longitude === b.longitude &&
    a.latitude === b.latitude &&
    a.zoom === b.zoom &&
    a.bearing === b.bearing &&
    a.pitch === b.pitch &&
    a.padding?.top === b.padding?.top &&
    a.padding?.bottom === b.padding?.bottom &&
    a.padding?.left === b.padding?.left &&
    a.padding?.right === b.padding?.right
  );
}

/**
 * The map as a `MapView`, for components under `<Map>` in other renderers, such as a deck.gl
 * map root that attaches itself to the map. The object stays the same while the camera moves.
 */
export function createMapView(map: MapRef): MapView {
  let lastState: MapViewState | null = null;
  return {
    hostType: 'maplibre',
    host: map,
    getViewState() {
      const center = map.getCenter();
      const {top = 0, bottom = 0, left = 0, right = 0} = map.getPadding();
      const state: MapViewState = {
        longitude: center.lng,
        latitude: center.lat,
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
        padding: {top, bottom, left, right}
      };
      if (!lastState || !isSameCamera(lastState, state)) {
        lastState = state;
      }
      return lastState;
    },
    subscribe(listener) {
      map.on('move', listener);
      return () => {
        map.off('move', listener);
      };
    }
  };
}

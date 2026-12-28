import * as React from 'react';
import {useState, useRef, useEffect, useContext, useMemo, useImperativeHandle} from 'react';

import {
  useMapView,
  useMapViewState,
  type MapView,
  type MapViewState
} from '@vis.gl/react-fiber/context';
import {MountedMapsContext} from './use-map';
import {createMapView, MapViewContext} from './map-view';
import Maplibre, {MaplibreProps} from '../maplibre/maplibre';
import createRef, {MapRef} from '../maplibre/create-ref';

import type {CSSProperties} from 'react';
import useIsomorphicLayoutEffect from '../utils/use-isomorphic-layout-effect';
import setGlobals, {GlobalSettings} from '../utils/set-globals';
import type {MapLib, MapOptions} from '../types/lib';

export type MapContextValue = {
  mapLib: MapLib;
  map: MapRef;
};

export const MapContext = React.createContext<MapContextValue>(null);

type MapInitOptions = Omit<
  MapOptions,
  'style' | 'container' | 'bounds' | 'fitBoundsOptions' | 'center'
>;

export type MapProps = MapInitOptions &
  MaplibreProps &
  GlobalSettings & {
    mapLib?: MapLib | Promise<MapLib>;
    reuseMaps?: boolean;
    /** Map container id */
    id?: string;
    /** Map container CSS style */
    style?: CSSProperties;
    children?: any;
  };

/** `MapView` host types of React Map GL's own maps, whose camera a nested `<Map>` doesn't follow. */
const MAP_HOST_TYPES = ['maplibre', 'mapbox'];

/** Props that give a map a camera of its own. */
const CAMERA_PROPS = ['longitude', 'latitude', 'zoom', 'bearing', 'pitch', 'padding'] as const;

/**
 * Follows the camera of an enclosing view from another library, such as deck.gl's
 * `<Html behind>`, when the map has no camera of its own. A `viewState`, `initialViewState`
 * or camera prop, such as `zoom`, takes precedence.
 *
 * A following map defaults `interactive` to `false`, so only the view's own controller moves the
 * camera. The map reads `interactive` once, when it is created, which can be before the view has a
 * camera, so following is decided from the view alone.
 */
function withEnclosingCamera(
  props: MapProps,
  view: MapView | null,
  viewState: MapViewState | null
): MapProps {
  if (
    !view ||
    MAP_HOST_TYPES.includes(view.hostType) ||
    props.viewState ||
    props.initialViewState ||
    CAMERA_PROPS.some(key => props[key] !== undefined)
  ) {
    return props;
  }
  const following: MapProps = {...props, interactive: props.interactive ?? false};
  if (viewState) {
    following.viewState = viewState;
  }
  return following;
}

function _Map(inputProps: MapProps, ref: React.Ref<MapRef>) {
  const props = withEnclosingCamera(inputProps, useMapView(), useMapViewState());
  const mountedMapsContext = useContext(MountedMapsContext);
  const [mapInstance, setMapInstance] = useState<Maplibre>(null);
  const containerRef = useRef();
  const [loadAttempt, setLoadAttempt] = useState(0);

  const {current: contextValue} = useRef<MapContextValue>({mapLib: null, map: null});

  useEffect(() => {
    const mapLib = props.mapLib;
    const hadContainer = Boolean(containerRef.current);
    let isMounted = true;
    let maplibre: Maplibre;

    Promise.resolve(mapLib || import('maplibre-gl'))
      .then((module: MapLib | {default: MapLib}) => {
        if (!isMounted) {
          return;
        }
        if (!module) {
          throw new Error('Invalid mapLib');
        }
        const mapboxgl = 'Map' in module ? module : module.default;
        if (!mapboxgl.Map) {
          throw new Error('Invalid mapLib');
        }

        // Retry on reveal if Suspense detached the container. Some renderers never attach one.
        if (hadContainer && !containerRef.current) {
          setLoadAttempt(attempt => attempt + 1);
          return;
        }

        setGlobals(mapboxgl, props);
        if (props.reuseMaps) {
          maplibre = Maplibre.reuse(props, containerRef.current);
        }
        if (!maplibre) {
          maplibre = new Maplibre(mapboxgl.Map, props, containerRef.current);
        }
        contextValue.map = createRef(maplibre);
        contextValue.mapLib = mapboxgl;

        setMapInstance(maplibre);
        mountedMapsContext?.onMapMount(contextValue.map, props.id);
      })
      .catch(error => {
        const {onError} = props;
        if (onError) {
          onError({
            type: 'error',
            target: null,
            originalEvent: null,
            error
          });
        } else {
          console.error(error); // eslint-disable-line
        }
      });

    return () => {
      isMounted = false;
      if (maplibre) {
        mountedMapsContext?.onMapUnmount(props.id);
        if (props.reuseMaps) {
          maplibre.recycle();
        } else {
          maplibre.destroy();
        }
        setMapInstance(null);
      }
    };
  }, [loadAttempt]);

  useIsomorphicLayoutEffect(() => {
    if (mapInstance) {
      mapInstance.setProps(props);
    }
  });

  useImperativeHandle(ref, () => contextValue.map, [mapInstance]);

  // Lets components from other renderers, such as a deck.gl map root, find this map
  const mapView = useMemo(
    () => (mapInstance ? createMapView(contextValue.map) : null),
    [mapInstance]
  );

  const style: CSSProperties = useMemo(
    () => ({
      position: 'relative',
      width: '100%',
      height: '100%',
      ...props.style
    }),
    [props.style]
  );

  const CHILD_CONTAINER_STYLE = {
    height: '100%'
  };

  return (
    <div id={props.id} ref={containerRef} style={style}>
      {mapInstance && (
        <MapContext.Provider value={contextValue}>
          <MapViewContext.Provider value={mapView}>
            <div mapboxgl-children="" style={CHILD_CONTAINER_STYLE}>
              {props.children}
            </div>
          </MapViewContext.Provider>
        </MapContext.Provider>
      )}
    </div>
  );
}

export const Map = React.forwardRef(_Map);

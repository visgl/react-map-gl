import * as React from 'react';
import {useState, useRef, useEffect, useContext, useMemo, useImperativeHandle} from 'react';

import {Dom, FiberProvider} from '@vis.gl/react-fiber';
import {useMapViewContext} from '@vis.gl/react-fiber/context';
import {MapChildren} from '../reconciler/map-children';
import {MountedMapsContext} from './use-map';
import Maplibre, {MaplibreProps} from '../maplibre/maplibre';
import createRef, {MapRef} from '../maplibre/create-ref';

import type {CSSProperties} from 'react';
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
    children?: React.ReactNode;
  };

function _Map(input: MapProps, ref: React.Ref<MapRef>) {
  const parent = useMapViewContext();
  const props = parent ? {interactive: false, ...parent.viewState, ...input} : input;
  const mountedMapsContext = useContext(MountedMapsContext);
  const [mapInstance, setMapInstance] = useState<Maplibre>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const {current: contextValue} = useRef<MapContextValue>({mapLib: null, map: null});

  useEffect(() => {
    const mapLib = props.mapLib;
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
      }
    };
  }, []);

  useImperativeHandle(ref, () => contextValue.map, [mapInstance]);

  const style: CSSProperties = useMemo(
    () => ({
      position: 'relative',
      width: '100%',
      height: '100%',
      ...props.style
    }),
    [props.style]
  );

  return (
    <div id={props.id} ref={containerRef} style={style}>
      {mapInstance && (
        <MapContext.Provider value={contextValue}>
          <FiberProvider>
            <MapChildren mapInstance={mapInstance} mapProps={props} />
          </FiberProvider>
        </MapContext.Provider>
      )}
    </div>
  );
}

const MapImpl = React.forwardRef(_Map);

export const Map = React.forwardRef<MapRef, MapProps>((props, ref) => (
  <Dom behind>
    <MapImpl {...props} ref={ref} />
  </Dom>
));

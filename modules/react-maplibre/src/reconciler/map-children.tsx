import * as React from 'react';
import {useRootBridge, type ReconcilerRoot} from '@vis.gl/react-fiber';
import {MapViewContext} from '@vis.gl/react-fiber/context';
import type {MapProps} from '../components/map';
import type Maplibre from '../maplibre/maplibre';
import {deepEqual} from '../utils/deep-equal';
import type {MapInstance} from '../types/lib';
import {getTransformLike, transformToViewState} from '../utils/transform';
import useIsomorphicLayoutEffect from '../utils/use-isomorphic-layout-effect';
import {MapContainer, renderer} from './renderer';

type Props = {mapInstance: Maplibre; mapProps: MapProps};

function MapView({map, children}: {map: MapInstance; children?: React.ReactNode}) {
  const readView = () => {
    const {padding, ...camera} = transformToViewState(getTransformLike(map));
    return {
      hostType: 'maplibre',
      host: map,
      viewState: {...camera, padding: {top: 0, bottom: 0, left: 0, right: 0, ...padding}}
    };
  };
  const [value, setValue] = React.useState(readView);
  React.useLayoutEffect(() => {
    const onMove = () => setValue(readView());
    map.on('move', onMove);
    // Props may have changed while mapLib loaded. The first commit applies them
    // before this subscription can observe the resulting move.
    const current = readView();
    if (!deepEqual(current.viewState, value.viewState)) setValue(current);
    return () => {
      map.off('move', onMove);
    };
  }, [map]);
  return <MapViewContext.Provider value={value}>{children}</MapViewContext.Provider>;
}

export function MapChildren({mapInstance, mapProps}: Props) {
  const element = React.useRef<HTMLDivElement>(null);
  const root = React.useRef<ReconcilerRoot<MapContainer>>(null);
  const {Bridge, contextValues} = useRootBridge();

  useIsomorphicLayoutEffect(() => {
    const container = new MapContainer(element.current, mapInstance);
    const current = renderer.createRoot(container);
    root.current = current;
    return () => {
      current.unmount();
      container.destroy();
      root.current = null;
    };
  }, [mapInstance]);

  useIsomorphicLayoutEffect(() => {
    root.current.renderSync(
      <Bridge>
        <maplibreMap mapProps={mapProps}>
          <MapView map={mapInstance.map}>{mapProps.children}</MapView>
        </maplibreMap>
      </Bridge>
    );
  }, [mapInstance, Bridge, contextValues, mapProps]);

  return <div mapboxgl-children="" ref={element} style={{height: '100%'}} />;
}

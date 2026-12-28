import * as React from 'react';
import {useContext, useEffect, useMemo, useState, useRef, cloneElement} from 'react';
import {MapContext} from './map';
import assert from '../utils/assert';
import {deepEqual} from '../utils/deep-equal';

import type {
  GeoJSONSourceImplementation,
  ImageSourceImplementation,
  AnySourceImplementation
} from '../types/internal';
import type {SourceSpecification} from '../types/style-spec';
import type {MapInstance} from '../types/lib';

export type SourceProps = SourceSpecification & {
  id?: string;
  children?: any;
};

let sourceCounter = 0;

function createSource(map: MapInstance, id: string, props: SourceProps) {
  // @ts-ignore
  if (map.style && map.style._loaded) {
    const options = {...props};
    delete options.id;
    delete options.children;
    // @ts-ignore
    map.addSource(id, options);
    return map.getSource(id);
  }
  return null;
}

/** GeoJSON source props that can be updated with `GeoJSONSource.setClusterOptions` */
const CLUSTER_OPTIONS = ['cluster', 'clusterMaxZoom', 'clusterRadius'] as const;

/* eslint-disable complexity */
function updateSource(source: AnySourceImplementation, props: SourceProps, prevProps: SourceProps) {
  assert(props.id === prevProps.id, 'source id changed');
  assert(props.type === prevProps.type, 'source type changed');

  let changedKey = '';
  let changedKeyCount = 0;
  const changedKeys: string[] = [];

  for (const key in props) {
    if (key !== 'children' && key !== 'id' && !deepEqual(prevProps[key], props[key])) {
      changedKey = key;
      changedKeyCount++;
      changedKeys.push(key);
    }
  }

  const type = props.type;
  // Also catches cluster options that were removed from props
  const clusterOptionsChanged =
    type === 'geojson' && CLUSTER_OPTIONS.some(key => !deepEqual(prevProps[key], props[key]));

  if (!changedKeyCount && !clusterOptionsChanged) {
    return;
  }

  if (type === 'geojson') {
    const geojsonSource = source as GeoJSONSourceImplementation;
    let clusterOptionsUpdated = false;
    if (clusterOptionsChanged && 'setClusterOptions' in geojsonSource) {
      // setClusterOptions ignores undefined values, so pass the library defaults explicitly
      geojsonSource.setClusterOptions({
        cluster: props.cluster ?? false,
        clusterMaxZoom: props.clusterMaxZoom ?? geojsonSource.maxzoom - 1,
        clusterRadius: props.clusterRadius ?? 50
      });
      clusterOptionsUpdated = true;
    }
    for (const key of changedKeys) {
      if (key === 'data') {
        // Only send data when it changed, it may have been set imperatively
        geojsonSource.setData(props.data);
      } else if (!clusterOptionsUpdated || !(CLUSTER_OPTIONS as readonly string[]).includes(key)) {
        // eslint-disable-next-line
        console.warn(`Unable to update <Source> prop: ${key}`);
      }
    }
  } else if (type === 'image') {
    (source as ImageSourceImplementation).updateImage({
      url: props.url,
      coordinates: props.coordinates
    });
  } else {
    switch (changedKey) {
      case 'coordinates':
        // @ts-ignore
        source.setCoordinates?.(props.coordinates);
        break;
      case 'url':
        // @ts-ignore
        source.setUrl?.(props.url);
        break;
      case 'tiles':
        // @ts-ignore
        source.setTiles?.(props.tiles);
        break;
      default:
        // eslint-disable-next-line
        console.warn(`Unable to update <Source> prop: ${changedKey}`);
    }
  }
}
/* eslint-enable complexity */

export function Source(props: SourceProps) {
  const map = useContext(MapContext).map.getMap();
  const propsRef = useRef(props);
  const [, setStyleLoaded] = useState(0);

  const id = useMemo(() => props.id || `jsx-source-${sourceCounter++}`, []);

  useEffect(() => {
    if (map) {
      /* global setTimeout */
      const forceUpdate = () => setTimeout(() => setStyleLoaded(version => version + 1), 0);
      map.on('styledata', forceUpdate);
      forceUpdate();

      return () => {
        map.off('styledata', forceUpdate);
        // @ts-ignore
        if (map.style && map.style._loaded && map.getSource(id)) {
          // Parent effects are destroyed before child ones, see
          // https://github.com/facebook/react/issues/16728
          // Source can only be removed after all child layers are removed
          const allLayers = map.getStyle()?.layers;
          if (allLayers) {
            for (const layer of allLayers) {
              // @ts-ignore (2339) source does not exist on all layer types
              if (layer.source === id) {
                map.removeLayer(layer.id);
              }
            }
          }
          map.removeSource(id);
        }
      };
    }
    return undefined;
  }, [map]);

  // @ts-ignore
  let source = map && map.style && map.getSource(id);
  if (source) {
    updateSource(source, props, propsRef.current);
  } else {
    source = createSource(map, id, props);
  }
  propsRef.current = props;

  return source ? renderChildren(props.children, id) : null;
}

function renderChildren(children: React.ReactNode, id: string): React.ReactNode {
  return React.Children.map(children, child => {
    if (!React.isValidElement<{children?: React.ReactNode; source?: string}>(child)) {
      return child;
    }
    if (child.type === React.Fragment) {
      return cloneElement(child, {}, renderChildren(child.props.children, id));
    }
    return cloneElement(child, {source: id});
  });
}

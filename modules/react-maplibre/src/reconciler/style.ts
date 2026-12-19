import type {LayerSpecification} from '../types/style-spec';
import assert from '../utils/assert';
import {deepEqual} from '../utils/deep-equal';
import type {LayerProps} from '../components/layer';
import type {SourceProps} from '../components/source';
import type {MapInstance, CustomLayerInterface} from '../types/lib';
import type {
  GeoJSONSourceImplementation,
  ImageSourceImplementation,
  AnySourceImplementation
} from '../types/internal';

// Keep placement separate from the native object, whose methods may live on its prototype.
export type StyleLayer =
  | LayerProps
  | {
      type: 'custom';
      id: string;
      beforeId?: string;
      instance: CustomLayerInterface;
    };

export type MapStyle = {
  layers: Map<string, StyleLayer>;
  sources: Map<string, SourceProps>;
};

function needsReplacement(
  layer: StyleLayer,
  next: StyleLayer | undefined,
  removedSources: Set<string>
) {
  if (!next || layer.type !== next.type) return true;
  if (layer.type === 'custom') {
    // Plain object layers are init-only. Class layers can be replaced by key or constructor.
    return 'instance' in layer
      ? !('instance' in next) || layer.instance !== next.instance
      : 'instance' in next;
  }
  return (
    'source' in layer &&
    (removedSources.has(layer.source) || !('source' in next) || layer.source !== next.source)
  );
}

export function syncStyle(map: MapInstance, scene: MapStyle, applied: MapStyle) {
  const replaced = new Set<string>();
  for (const [id, source] of applied.sources) {
    if (source.type !== scene.sources.get(id)?.type) replaced.add(id);
  }
  // MapLibre rejects removing a source while a layer still references it.
  for (const [id, layer] of applied.layers) {
    if (needsReplacement(layer, scene.layers.get(id), replaced) && map.getLayer(id)) {
      map.removeLayer(id);
    }
  }
  for (const id of replaced) {
    if (map.getSource(id)) map.removeSource(id);
  }
  for (const [id, props] of scene.sources) {
    const source = map.getSource(id);
    const previous = applied.sources.get(id);
    if (!source) {
      const options = {...props};
      delete options.id;
      map.addSource(id, options);
    } else if (previous && previous !== props) {
      updateSource(source, props, previous);
    }
  }

  syncLayers(map, scene.layers, applied.layers);
}

function syncLayers(
  map: MapInstance,
  layers: Map<string, StyleLayer>,
  previous: Map<string, StyleLayer>
) {
  // Resolve explicit anchors after creation. A beforeId can refer to a sibling
  // anywhere in JSX, including one added during the same commit.
  const oldOrder = [...previous.keys()];
  let orderChanged = oldOrder.length !== layers.size;
  let index = 0;
  for (const [id, props] of layers) {
    const last = previous.get(id);
    if (oldOrder[index++] !== id || last?.beforeId !== props.beforeId) orderChanged = true;
    if (!map.getLayer(id)) {
      if (
        props.type !== 'background' &&
        props.type !== 'custom' &&
        (!props.source || !map.getSource(props.source))
      )
        continue;
      if (props.type === 'custom') {
        // Native custom layers can implement lifecycle methods on their prototype.
        map.addLayer('instance' in props ? props.instance : props);
      } else {
        const options = {...props};
        delete options.beforeId;
        map.addLayer(options as LayerSpecification);
      }
      orderChanged = true;
    } else if (last && last !== props) {
      updateLayer(map, id, props, last);
    }
  }
  if (orderChanged && layers.size) positionLayers(map, layers, previous);
}

function positionLayers(
  map: MapInstance,
  layers: Map<string, StyleLayer>,
  previous: Map<string, StyleLayer>
) {
  // Preserve the base style and move only React-managed layers.
  const order = map.getLayersOrder().filter(id => layers.has(id));
  const desired = [...layers.keys()].filter(id => map.getLayer(id));
  if (
    desired.some(
      (id, i) => order[i] !== id || (previous.get(id)?.beforeId && !layers.get(id).beforeId)
    )
  ) {
    for (const id of desired) map.moveLayer(id);
  }
  for (const {id, beforeId} of layers.values()) {
    if (beforeId && map.getLayer(id) && map.getLayer(beforeId)) map.moveLayer(id, beforeId);
  }
}

/* eslint-disable complexity, max-statements */
function updateLayer(map: MapInstance, id: string, props: StyleLayer, prevProps: StyleLayer) {
  assert(props.id === prevProps.id, 'layer id changed');
  assert(props.type === prevProps.type, 'layer type changed');

  if (props.type === 'custom' || prevProps.type === 'custom') {
    return;
  }

  // @ts-ignore filter does not exist in some Layer types
  const {layout = {}, paint = {}, filter, minzoom, maxzoom} = props;

  if (layout !== prevProps.layout) {
    const prevLayout = prevProps.layout || {};
    for (const key in layout) {
      if (!deepEqual(layout[key], prevLayout[key])) {
        map.setLayoutProperty(id, key as any, layout[key]);
      }
    }
    for (const key in prevLayout) {
      if (!layout.hasOwnProperty(key)) {
        map.setLayoutProperty(id, key as any, undefined);
      }
    }
  }
  if (paint !== prevProps.paint) {
    const prevPaint = prevProps.paint || {};
    for (const key in paint) {
      if (!deepEqual(paint[key], prevPaint[key])) {
        map.setPaintProperty(id, key as any, paint[key]);
      }
    }
    for (const key in prevPaint) {
      if (!paint.hasOwnProperty(key)) {
        map.setPaintProperty(id, key as any, undefined);
      }
    }
  }

  // @ts-ignore filter does not exist in some Layer types
  if (!deepEqual(filter, prevProps.filter)) {
    map.setFilter(id, filter);
  }
  if (minzoom !== prevProps.minzoom || maxzoom !== prevProps.maxzoom) {
    map.setLayerZoomRange(id, minzoom, maxzoom);
  }
}

/* eslint-enable complexity, max-statements */

/* eslint-disable complexity */
function updateSource(source: AnySourceImplementation, props: SourceProps, prevProps: SourceProps) {
  assert(props.id === prevProps.id, 'source id changed');
  assert(props.type === prevProps.type, 'source type changed');

  let changedKey = '';
  let changedKeyCount = 0;

  for (const key in props) {
    if (key !== 'children' && key !== 'id' && !deepEqual(prevProps[key], props[key])) {
      changedKey = key;
      changedKeyCount++;
    }
  }

  if (!changedKeyCount) {
    return;
  }

  const type = props.type;

  if (type === 'geojson') {
    (source as GeoJSONSourceImplementation).setData(props.data);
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

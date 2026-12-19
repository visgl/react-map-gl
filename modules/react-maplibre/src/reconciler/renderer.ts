import {createRenderer, formatElementId} from '@vis.gl/react-fiber';
import type {ChildSet, DomNode, MountedReactContent} from '@vis.gl/react-fiber';
import type {CSSProperties} from 'react';
import type {ControlPosition, CustomLayerInterface, IControl, MapInstance} from '../types/lib';
import type Maplibre from '../maplibre/maplibre';
import type {MaplibreProps} from '../maplibre/maplibre';
import type {SourceProps} from '../components/source';
import type {LayerProps} from '../components/layer';
import {applyReactStyle} from '../utils/apply-react-style';
import {resolveNative, type NativeDescriptor} from './native';
import {syncStyle, type MapStyle, type StyleLayer} from './style';

export type MapLibreControlProps = {
  control: IControl;
  position?: ControlPosition;
  style?: CSSProperties;
};

type NativeControl = Omit<MapLibreControlProps, 'control'> & {native: NativeDescriptor<IControl>};
type NativeLayer = {native: NativeDescriptor<CustomLayerInterface>; id?: string; beforeId?: string};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      maplibreMap: {mapProps: MaplibreProps; children?: React.ReactNode};
      maplibreSource: {source: SourceProps & {children?: never}; children?: React.ReactNode};
      maplibreLayer: {layer: LayerProps} | NativeLayer;
      maplibreControl: MapLibreControlProps | NativeControl;
    }
  }
}

type Node =
  | {type: 'map'; props: MaplibreProps}
  | {type: 'source'; source: SourceProps}
  | {type: 'layer'; layer: LayerProps}
  | {type: 'custom'; props: NativeLayer}
  | {type: 'control'; props: MapLibreControlProps | NativeControl}
  | {type: 'dom'; dom: DomNode};

class Scene implements MapStyle {
  sources = new Map<string, SourceProps>();
  layers = new Map<string, StyleLayer>();
  controls = new Map<IControl, MapLibreControlProps>();
  dom = new Map<string, DomNode>();
  needsRepaint = false;

  constructor(readonly children: ChildSet<Node> = []) {
    this.collect(children);
  }

  private collect(children: ChildSet<Node>, sourceId?: string) {
    for (const {node, children: nested, hidden} of children) {
      if (hidden) continue;
      switch (node.type) {
        case 'source':
          this.sources.set(node.source.id, node.source);
          this.collect(nested, node.source.id);
          break;
        case 'layer': {
          const {layer} = node;
          const inherit = sourceId && layer.type !== 'background' && layer.type !== 'custom';
          this.layers.set(layer.id, inherit ? {source: sourceId, ...layer} : layer);
          break;
        }
        case 'custom': {
          const {native, id, beforeId} = node.props;
          const {instance, updated} = resolveNative(native, id);
          this.needsRepaint ||= updated;
          // MapLibre registers the ID the class exposes, even if it supplies its own default.
          this.layers.set(instance.id, {type: 'custom', id: instance.id, beforeId, instance});
          break;
        }
        case 'control': {
          const {position, style} = node.props;
          const control =
            'native' in node.props ? resolveNative(node.props.native).instance : node.props.control;
          this.controls.set(control, {control, position, style});
          break;
        }
        case 'dom':
          this.dom.set(node.dom.id, node.dom);
          break;
      }
    }
  }
}

export class MapContainer {
  private mapProps?: MaplibreProps;
  private scene = new Scene();
  private applied: MapStyle = new Scene();
  private applying = false;
  private mounts = new Map<
    string,
    {element: HTMLElement; root: MountedReactContent; node: DomNode}
  >();

  constructor(
    readonly element: HTMLElement,
    private readonly mapInstance: Maplibre
  ) {
    this.map.on('styledata', this.syncStyle);
  }

  get map(): MapInstance {
    return this.mapInstance.map;
  }

  destroy() {
    this.map.off('styledata', this.syncStyle);
    this.commit([]);
  }

  commit([root]: ChildSet<Node>) {
    const previous = this.scene;
    if (root?.node.type === 'map') {
      const {props} = root.node;
      const sameChildren = root.children === previous.children;
      // Child state updates clone the host root with the same map props.
      if (props !== this.mapProps) {
        // Defer synchronous styledata until the new child scene is ready.
        this.applying = !sameChildren;
        try {
          this.mapInstance.setProps(props);
          this.mapProps = props;
        } finally {
          this.applying = false;
        }
      }
      // React retains the child set for camera-only updates. Style changes
      // still reach syncStyle through MapLibre's styledata event.
      if (sameChildren) return;
    }
    const next = new Scene(root?.children);
    this.scene = next;
    this.syncStyle();
    this.syncControls(previous, next);
    this.syncDom(next);
    // Mutating a custom layer does not invalidate MapLibre's style on an idle map.
    if (next.needsRepaint) this.map.triggerRepaint();
  }

  private syncControls(previous: Scene, next: Scene) {
    for (const [control, props] of previous.controls) {
      if (
        (!next.controls.has(control) || next.controls.get(control).position !== props.position) &&
        this.map.hasControl(control)
      ) {
        this.map.removeControl(control);
      }
    }
    for (const [control, {position, style}] of next.controls) {
      if (!this.map.hasControl(control)) this.map.addControl(control, position);
      // FullscreenControl uses a different name for its outer element.
      const native = control as IControl & {
        _container?: HTMLElement;
        _controlContainer?: HTMLElement;
      };
      applyReactStyle(native._controlContainer || native._container, style);
    }
  }

  private syncDom(next: Scene) {
    for (const [id, mount] of this.mounts) {
      if (!next.dom.has(id)) {
        mount.root.unmount();
        mount.element.remove();
        this.mounts.delete(id);
      }
    }
    let cursor = this.element.firstChild;
    for (const [id, dom] of next.dom) {
      const mount = this.mounts.get(id);
      const element = mount?.element ?? this.element.ownerDocument.createElement('div');
      if (cursor !== element) this.element.insertBefore(element, cursor);
      cursor = element.nextSibling;
      if (!mount) {
        element.style.display = 'contents';
        this.mounts.set(id, {element, node: dom, root: dom.mount(element, dom.content)});
      } else if (mount.node !== dom) {
        mount.root.update(dom.content);
        mount.node = dom;
      }
    }
  }

  // Style replacement can discard native objects without a React commit. Replay the
  // latest tree when ready, ignoring synchronous styledata from our own mutations.
  private syncStyle = () => {
    const {map, scene, applied} = this;
    // isStyleLoaded() also waits for tiles. We only need the style to accept edits.
    if (this.applying || !(map.style as unknown as {_loaded: boolean})?._loaded) return;
    this.applying = true;
    try {
      syncStyle(map, scene, applied);
      this.applied = {sources: scene.sources, layers: scene.layers};
    } finally {
      this.applying = false;
    }
  };
}

export const renderer = createRenderer<Node, MapContainer>({
  name: '@vis.gl/react-maplibre',
  version: '8.1.0-alpha.2',
  createNode(type, props, path) {
    switch (type) {
      case 'maplibreMap':
        return {type: 'map', props: props.mapProps as MaplibreProps};
      case 'maplibreSource': {
        const source = props.source as SourceProps;
        return {
          type: 'source',
          source: {...source, id: source.id ?? formatElementId('jsx-source', path)}
        };
      }
      case 'maplibreLayer': {
        if ('native' in props) {
          const {native, id, beforeId} = props as NativeLayer;
          return {
            type: 'custom',
            props: {native, id: id ?? formatElementId('jsx-layer', path), beforeId}
          };
        }
        const layer = props.layer as LayerProps;
        return {
          type: 'layer',
          layer: layer.id != null ? layer : {...layer, id: formatElementId('jsx-layer', path)}
        };
      }
      case 'maplibreControl':
        return {type: 'control', props: props as MapLibreControlProps | NativeControl};
      case 'fiberDom':
        return {type: 'dom', dom: props.node as DomNode};
      default:
        throw new Error(`Wrap <${type}> in <Html> inside <Map>.`);
    }
  },
  commit(container, children) {
    container.commit(children);
  }
});

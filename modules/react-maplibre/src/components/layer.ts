import {createElement} from 'react';
import {useNative, type NativeProps} from '../reconciler/native';
import type {CustomLayerInterface} from '../types/lib';
import type {LayerSpecification} from '../types/style-spec';

// Omiting property from a union type, see
// https://github.com/microsoft/TypeScript/issues/39556#issuecomment-656925230
type OptionalId<T> = T extends {id: string} ? Omit<T, 'id'> & {id?: string} : T;
type OptionalSource<T> = T extends {source: string} ? Omit<T, 'source'> & {source?: string} : T;

export type LayerProps = (OptionalSource<OptionalId<LayerSpecification>> | CustomLayerInterface) & {
  /** If set, the layer will be inserted before the specified layer */
  beforeId?: string;
};

export function Layer(props: LayerProps) {
  return createElement('maplibreLayer', {layer: props});
}

type LayerConstructor = new (options: never) => CustomLayerInterface;

export type CustomLayerProps<C extends LayerConstructor> = NativeProps<
  C,
  {
    /** Passed to the constructor. Defaults to an ID derived from the React tree. */
    id?: string;
    /** Insert this layer before the specified layer. */
    beforeId?: string;
  }
>;

/** Mount a custom layer class and preserve its instance across style changes. */
export function CustomLayer<C extends LayerConstructor>(props: CustomLayerProps<C>) {
  const {type, id, beforeId, ref, onUpdate, ...options} = props;
  const native = useNative<CustomLayerInterface>(type, options, onUpdate, ref, id);
  return createElement('maplibreLayer', {native, id, beforeId});
}

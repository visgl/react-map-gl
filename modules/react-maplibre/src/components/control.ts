import {createElement, type CSSProperties} from 'react';
import type {ControlPosition, IControl} from '../types/lib';
import {useNative, type NativeProps} from '../reconciler/native';

type ControlConstructor = new (options: never) => IControl;

export type ControlProps<C extends ControlConstructor> = NativeProps<
  C,
  {
    /** Corner of the map where the control is mounted. */
    position?: ControlPosition;
    /** CSS overrides for the control's container. */
    style?: CSSProperties;
  }
>;

/** Mount a MapLibre control and optionally update it in place. */
export function Control<C extends ControlConstructor>(props: ControlProps<C>) {
  const {type, position, style, ref, onUpdate, ...options} = props;
  const native = useNative<IControl>(type, options, onUpdate, ref);
  return createElement('maplibreControl', {native, position, style});
}

import * as React from 'react';
import {useImperativeHandle, useRef, useLayoutEffect, memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {
  ControlPosition,
  GeolocateControlInstance,
  GeolocateControlOptions
} from '../types/lib';
import type {GeolocateEvent, GeolocateResultEvent, GeolocateErrorEvent} from '../types/events';

export type GeolocateControlProps = GeolocateControlOptions & {
  /** Access the native control. */
  ref?: React.Ref<GeolocateControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;

  /** Called on each Geolocation API position update that returned as success. */
  onGeolocate?: (e: GeolocateResultEvent) => void;
  /** Called on each Geolocation API position update that returned as an error. */
  onError?: (e: GeolocateErrorEvent) => void;
  /** Called on each Geolocation API position update that returned as success but user position
   * is out of map `maxBounds`. */
  onOutOfMaxBounds?: (e: GeolocateResultEvent) => void;
  /** Called when the GeolocateControl changes to the active lock state. */
  onTrackUserLocationStart?: (e: GeolocateEvent) => void;
  /** Called when the GeolocateControl changes to the background state. */
  onTrackUserLocationEnd?: (e: GeolocateEvent) => void;
};

function _GeolocateControl(props: GeolocateControlProps) {
  const {mapLib} = React.useContext(MapContext);
  const {
    ref,
    onGeolocate,
    onError,
    onOutOfMaxBounds,
    onTrackUserLocationStart,
    onTrackUserLocationEnd,
    ...options
  } = props;
  const native = useRef<GeolocateControlInstance>(null);
  useLayoutEffect(() => {
    const control = native.current;
    const listeners = {
      geolocate: (e: unknown) => onGeolocate?.(e as GeolocateResultEvent),
      error: (e: unknown) => onError?.(e as GeolocateErrorEvent),
      outofmaxbounds: (e: unknown) => onOutOfMaxBounds?.(e as GeolocateResultEvent),
      trackuserlocationstart: (e: unknown) => onTrackUserLocationStart?.(e as GeolocateEvent),
      trackuserlocationend: (e: unknown) => onTrackUserLocationEnd?.(e as GeolocateEvent)
    };
    const events = Object.keys(listeners) as (keyof typeof listeners)[];
    for (const event of events) control.on(event, listeners[event]);
    return () => {
      for (const event of events) control.off(event, listeners[event]);
    };
  }, [
    mapLib,
    onGeolocate,
    onError,
    onOutOfMaxBounds,
    onTrackUserLocationStart,
    onTrackUserLocationEnd
  ]);
  useImperativeHandle(ref, () => native.current, [mapLib]);
  return React.createElement(Control<typeof mapLib.GeolocateControl>, {
    ...options,
    type: mapLib.GeolocateControl,
    ref: native
  });
}

export const GeolocateControl = memo(_GeolocateControl);

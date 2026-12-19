import * as React from 'react';
import {memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {ControlPosition, GlobeControlInstance} from '../types/lib';

export type GlobeControlProps = {
  /** Access the native control. */
  ref?: React.Ref<GlobeControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;
};

function _GlobeControl(props: GlobeControlProps) {
  const {mapLib} = React.useContext(MapContext);
  if (!mapLib.GlobeControl) {
    throw new Error('GlobeControl is not supported by this version of MapLibre GL JS');
  }
  return React.createElement(Control<typeof mapLib.GlobeControl>, {
    ...props,
    type: mapLib.GlobeControl
  });
}

export const GlobeControl = memo(_GlobeControl);

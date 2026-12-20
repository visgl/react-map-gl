import * as React from 'react';
import {memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {
  ControlPosition,
  AttributionControlInstance,
  AttributionControlOptions
} from '../types/lib';

export type AttributionControlProps = AttributionControlOptions & {
  /** Access the native control. */
  ref?: React.Ref<AttributionControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;
};

function _AttributionControl(props: AttributionControlProps) {
  const {mapLib} = React.useContext(MapContext);
  return React.createElement(Control<typeof mapLib.AttributionControl>, {
    ...props,
    type: mapLib.AttributionControl
  });
}

export const AttributionControl = memo(_AttributionControl);

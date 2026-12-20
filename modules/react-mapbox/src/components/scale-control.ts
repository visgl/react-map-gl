import * as React from 'react';
import {memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {ControlPosition, ScaleControlInstance, ScaleControlOptions} from '../types/lib';

export type ScaleControlProps = ScaleControlOptions & {
  // These props will be further constraint by OptionsT
  unit?: string;
  maxWidth?: number;

  /** Access the native control. */
  ref?: React.Ref<ScaleControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;
};

function _ScaleControl(props: ScaleControlProps) {
  const {mapLib} = React.useContext(MapContext);
  return React.createElement(Control<typeof mapLib.ScaleControl>, {
    ...props,
    type: mapLib.ScaleControl,
    onUpdate(control, next, previous) {
      if (next.maxWidth !== undefined && next.maxWidth !== previous.maxWidth) {
        control.options.maxWidth = next.maxWidth;
      }
      if (next.unit !== undefined && next.unit !== previous.unit) {
        control.setUnit(next.unit);
      }
    }
  });
}

export const ScaleControl = memo(_ScaleControl);

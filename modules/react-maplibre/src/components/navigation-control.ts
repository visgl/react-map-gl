import * as React from 'react';
import {memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {
  ControlPosition,
  NavigationControlInstance,
  NavigationControlOptions
} from '../types/lib';

export type NavigationControlProps = NavigationControlOptions & {
  /** Access the native control. */
  ref?: React.Ref<NavigationControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;
};

function _NavigationControl(props: NavigationControlProps) {
  const {mapLib} = React.useContext(MapContext);
  return React.createElement(Control<typeof mapLib.NavigationControl>, {
    ...props,
    type: mapLib.NavigationControl
  });
}

export const NavigationControl = memo(_NavigationControl);

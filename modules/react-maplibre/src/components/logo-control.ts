import * as React from 'react';
import {memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {ControlPosition, LogoControlInstance, LogoControlOptions} from '../types/lib';

export type LogoControlProps = LogoControlOptions & {
  /** Access the native control. */
  ref?: React.Ref<LogoControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;
};

function _LogoControl(props: LogoControlProps) {
  const {mapLib} = React.useContext(MapContext);
  return React.createElement(Control<typeof mapLib.LogoControl>, {
    ...props,
    type: mapLib.LogoControl
  });
}

export const LogoControl = memo(_LogoControl);

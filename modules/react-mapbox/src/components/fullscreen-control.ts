/* global document */
import * as React from 'react';
import {memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {
  ControlPosition,
  FullscreenControlInstance,
  FullscreenControlOptions
} from '../types/lib';

export type FullscreenControlProps = Omit<FullscreenControlOptions, 'container'> & {
  /** Id of the DOM element which should be made full screen. By default, the map container
   * element will be made full screen. */
  containerId?: string;
  /** Access the native control. */
  ref?: React.Ref<FullscreenControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;
};

function _FullscreenControl(props: FullscreenControlProps) {
  const {mapLib} = React.useContext(MapContext);
  const {containerId, ...options} = props;
  return React.createElement(Control<typeof mapLib.FullscreenControl>, {
    ...options,
    type: mapLib.FullscreenControl,
    container: containerId && document.getElementById(containerId)
  });
}

export const FullscreenControl = memo(_FullscreenControl);

import * as React from 'react';
import {memo} from 'react';
import {Control} from './control';
import {MapContext} from './map';

import type {ControlPosition, TerrainControlInstance} from '../types/lib';
import type {TerrainSpecification} from '../types/style-spec';

export type TerrainControlProps = TerrainSpecification & {
  /** Access the native control. */
  ref?: React.Ref<TerrainControlInstance>;
  /** Placement of the control relative to the map. */
  position?: ControlPosition;
  /** CSS style override, applied to the control's container */
  style?: React.CSSProperties;
};

function _TerrainControl(props: TerrainControlProps) {
  const {mapLib} = React.useContext(MapContext);
  return React.createElement(Control<typeof mapLib.TerrainControl>, {
    ...props,
    type: mapLib.TerrainControl
  });
}

export const TerrainControl = memo(_TerrainControl);

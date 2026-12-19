import {createElement} from 'react';
import type {SourceSpecification, CanvasSourceSpecification} from '../types/style-spec';

export type SourceProps = (SourceSpecification | CanvasSourceSpecification) & {
  id?: string;
  children?: React.ReactNode;
};

export function Source(props: SourceProps) {
  const {children, ...source} = props;
  return createElement('maplibreSource', {source}, children);
}

function createSource<T extends SourceProps['type']>(type: T) {
  return function TypedSource(props: Omit<Extract<SourceProps, {type: T}>, 'type'>) {
    return createElement(Source, {...props, type} as SourceProps);
  };
}

export const VectorSource = createSource('vector');
export const RasterSource = createSource('raster');
export const RasterDEMSource = createSource('raster-dem');
export const GeoJSONSource = createSource('geojson');
export const VideoSource = createSource('video');
export const ImageSource = createSource('image');
export const CanvasSource = createSource('canvas');

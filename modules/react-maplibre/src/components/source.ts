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

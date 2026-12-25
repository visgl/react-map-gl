/* global document */
import {expect, test} from 'vitest';
import Maplibre from '../../src/maplibre/maplibre';

test('reuse leaves React-owned children in the previous container', () => {
  const previous = document.createElement('div');
  const next = document.createElement('div');
  const canvas = document.createElement('canvas');
  const reactChildren = document.createElement('div');
  const controls = document.createElement('div');
  reactChildren.setAttribute('mapboxgl-children', '');
  previous.append(canvas, reactChildren, controls);

  const map = {
    getContainer: () => previous,
    resize() {},
    isStyleLoaded: () => true,
    fire() {},
    _update() {}
  };
  const saved = {map, setProps() {}};
  Maplibre.savedMaps.push(saved);
  try {
    expect(Maplibre.reuse({}, next)).toBe(saved);
    expect(Array.from(next.childNodes)).toEqual([canvas, controls]);
    expect(Array.from(previous.childNodes)).toEqual([reactChildren]);
    // React must still be able to remove the element it rendered.
    previous.removeChild(reactChildren);
  } finally {
    const index = Maplibre.savedMaps.indexOf(saved);
    if (index >= 0) {
      Maplibre.savedMaps.splice(index, 1);
    }
  }
});

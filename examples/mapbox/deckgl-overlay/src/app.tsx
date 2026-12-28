import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {DeckGL} from '@deck.gl/react/mapbox';
import {ArcLayer} from '@deck.gl/react/layers';
import type {PickingInfo} from '@deck.gl/core';
import Map, {NavigationControl} from 'react-map-gl/mapbox';

const TOKEN = ''; // Set your mapbox token here

const initialViewState = {
  latitude: 37.78,
  longitude: -122.45,
  zoom: 12,
  pitch: 45
};

// Type of elements in https://raw.githubusercontent.com/visgl/deck.gl-data/master/website/bart-segments.json
type DataT = {
  inbound: number;
  outbound: number;
  from: {
    name: string;
    coordinates: [number, number];
  };
  to: {
    name: string;
    coordinates: [number, number];
  };
};

export default function App() {
  return (
    <Map
      initialViewState={initialViewState}
      mapStyle="mapbox://styles/mapbox/light-v9"
      mapboxAccessToken={TOKEN}
    >
      <DeckGL getTooltip={getTooltip}>
        <ArcLayer<DataT>
          id="bart-segments"
          data="https://raw.githubusercontent.com/visgl/deck.gl-data/master/website/bart-segments.json"
          getSourcePosition={d => d.from.coordinates}
          getTargetPosition={d => d.to.coordinates}
          getSourceColor={[255, 200, 0]}
          getTargetColor={[0, 140, 255]}
          getWidth={12}
          pickable
          autoHighlight
        />
      </DeckGL>
      <NavigationControl />
    </Map>
  );
}

function getTooltip(info: PickingInfo) {
  const d = info.object as DataT;
  return d && `${d.from.name} -- ${d.to.name}`;
}

export function renderToDom(container) {
  createRoot(container).render(<App />);
}

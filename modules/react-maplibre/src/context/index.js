// A single CommonJS module keeps ESM and require consumers on the same context.
const {createContext} = require('react');

/**
 * The map instance and library supplied by the enclosing Map.
 * @typedef {{mapLib: import('../types/lib.js').MapLib, map: import('../maplibre/create-ref.js').MapRef}} MapContextValue
 */

/** @type {import('react').Context<MapContextValue | null>} */
exports.MapContext = createContext(null);
exports.MapContext.displayName = 'MaplibreMapContext';

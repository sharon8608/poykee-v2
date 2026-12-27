import {previewLocked} from "../preview-safety";
// Server call sites only. Nothing is enabled by default.
export function negotiationEnabled(){return process.env.POYKEE_NEGOTIATION_ENABLED==="true"&&process.env.POYKEE_VERIFIED_STOCK_ENABLED==="true";}
export function negotiationWritesEnabled(){return !previewLocked()&&negotiationEnabled()&&process.env.POYKEE_NEGOTIATION_WRITES_ENABLED==="true";}
export function automaticCountersEnabled(){return negotiationWritesEnabled()&&process.env.POYKEE_NEGOTIATION_AUTO_COUNTERS==="true";}

export function automaticQuotesEnabled(){return automaticCountersEnabled()&&process.env.POYKEE_NEGOTIATION_AUTO_QUOTES==="true";}

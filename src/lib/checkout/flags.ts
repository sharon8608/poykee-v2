import {isPreview} from "../preview-safety";
import {negotiationWritesEnabled} from "../concierge/negotiation-flags";
// The old direct checkout has no shared transaction journal. For now the
// regulated cutover must first stop/drain legacy checkout, then activate this.
export function legacyCheckoutPaused(){return isPreview()||process.env.POYKEE_LEGACY_CHECKOUT_PAUSED==="true";}
export function catalogueCheckoutEnabled(){return negotiatedCheckoutEnabled()&&process.env.POYKEE_CATALOGUE_CHECKOUT_ENABLED==="true";}
export function negotiatedCheckoutEnabled(){return negotiationWritesEnabled()&&legacyCheckoutPaused()&&process.env.POYKEE_NEGOTIATED_CHECKOUT_ENABLED==="true";}

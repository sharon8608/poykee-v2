import "server-only";
import {isPreview,previewLocked} from "../preview-safety";
export function paypalConfig(){
  if(previewLocked())return null;
  const mode=process.env.POYKEE_NEGOTIATED_PAYPAL_MODE;
  if(isPreview()&&mode!=="sandbox")return null;
  const clientId=process.env.POYKEE_NEGOTIATED_PAYPAL_CLIENT_ID,secret=process.env.POYKEE_NEGOTIATED_PAYPAL_CLIENT_SECRET,merchantId=process.env.POYKEE_NEGOTIATED_PAYPAL_MERCHANT_ID;
  if((mode!=="sandbox"&&mode!=="live")||!clientId||!secret||!merchantId||(
    mode==="live"&&process.env.POYKEE_NEGOTIATED_PAYPAL_LIVE_APPROVED!=="true"))return null;
  return {mode,clientId,secret,merchantId,base:mode==="sandbox"?"https://api-m.sandbox.paypal.com":"https://api-m.paypal.com"};
}

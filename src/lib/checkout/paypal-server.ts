import "server-only";
import type {WebhookVerification} from "./webhook-model";
import {paypalConfig} from "./payment-config";
import {paypalCreatePayload,inspectPayPalOrder,providerIdValid,type PaymentExpectation} from "./paypal-model";
export async function paypalClient(){
  const config=paypalConfig();if(!config)throw new Error("PayPal unavailable");
  // Capture the validated non-null fields so nested async functions do not
  // depend on control-flow narrowing of the nullable config object.
  const {base,clientId,secret,merchantId}=config;
  const auth=Buffer.from(clientId+":"+secret).toString("base64");
  const tokenResponse=await fetch(base+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",cache:"no-store",signal:AbortSignal.timeout(15000)});
  const token=await tokenResponse.json();
  if(!tokenResponse.ok||typeof token.access_token!=="string")throw new Error("PayPal unavailable");
  const headers={Authorization:"Bearer "+token.access_token,"Content-Type":"application/json",Prefer:"return=representation"};
  async function details(id:string){
    if(!providerIdValid(id))throw new Error("Invalid payment reference");
    const response=await fetch(base+"/v2/checkout/orders/"+encodeURIComponent(id),{headers,cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error("PayPal verification unavailable");
    return response.json() as Promise<unknown>;
  }
  async function create(order:PaymentExpectation){
    const response=await fetch(base+"/v2/checkout/orders",{method:"POST",headers:{...headers,"PayPal-Request-Id":"N-"+order.id},body:JSON.stringify(paypalCreatePayload(order)),cache:"no-store",signal:AbortSignal.timeout(15000)});
    const data=await response.json();
    if(!response.ok||!providerIdValid(data.id))throw new Error("PayPal creation pending");
    return data.id as string;
  }
  async function capture(order:PaymentExpectation,id:string){
    if(!providerIdValid(id))throw new Error("Invalid payment reference");
    const response=await fetch(base+"/v2/checkout/orders/"+encodeURIComponent(id)+"/capture",{method:"POST",headers:{...headers,"PayPal-Request-Id":"P-"+order.id},body:"{}",cache:"no-store",signal:AbortSignal.timeout(15000)});
    // Even a timeout or non-success may have charged. Never assume failure;
    // callers preserve the hold and verify the provider order before retrying.
    if(!response.ok)throw new Error("PayPal capture pending");
  }
  async function verifyWebhook(verification:WebhookVerification){
    const response=await fetch(base+"/v1/notifications/verify-webhook-signature",{method:"POST",headers,body:JSON.stringify(verification),cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error("Webhook signature verification unavailable");
    const data=await response.json();
    if(data.verification_status==="SUCCESS")return true;
    if(data.verification_status==="FAILURE")return false;
    throw new Error("Unexpected signature verification result");
  }
  return {details,create,capture,verifyWebhook,inspect:(data:unknown,order:PaymentExpectation,id?:string)=>inspectPayPalOrder(data,order,merchantId,id)};
}

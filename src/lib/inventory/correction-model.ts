export const correctionLabels={artist:"Artiste",period:"Époque",technique:"Technique",support:"Support",dimensions:"Dimensions",signature:"Signature",condition:"État de conservation",physical_reference:"Référence physique"} as const;
export type CorrectionField=keyof typeof correctionLabels;
export type CorrectionIntent={actor:string;ref:string;field:CorrectionField;expected:string|null;value:string|null;source:string;reverts?:number;until:number};
export type CorrectionState={error?:string;done?:boolean;notice?:string;token?:string;field?:CorrectionField;old?:string|null;value?:string|null};
export const validRef=(v:string)=>/^[A-Za-z0-9][A-Za-z0-9_. /:-]{0,119}$/.test(v);
export const validField=(v:string):v is CorrectionField=>Object.hasOwn(correctionLabels,v);
export function sameAdminOrigin(origin:string|null, host:string|null){
 if(!origin||!host)return false;
 try{
  const u=new URL(origin);
  return u.host.toLowerCase()===host.toLowerCase()&&!u.username&&!u.password&&u.pathname==="/"&&!u.search&&!u.hash&&
    (u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname));
 }catch{return false}
}

export const inlineFields = ["dimensions","technique","period","physical_reference"] as const;
export type InlineField = typeof inlineFields[number];
export const validInlineField=(v:string):v is InlineField=>inlineFields.some(f=>f===v);
export const validInlineValue=(v:string)=>v.length>=1&&v.length<=300&&!/[\u0000-\u001f\u007f]/.test(v);
export type InlineResult={state:"saved"|"unchanged";value:string} | {state:"error";error:string};

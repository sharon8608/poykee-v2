// Non-destructive visualisation only. The sale photographs and source
// measurement fields are never modified. Coordinate fractions are in the
// original image, independent of the screen/thumbnail resolution.
export type Crop={left:number;top:number;right:number;bottom:number;shape:"rect"|"oval"};
export const fullCrop:Crop={left:0,top:0,right:0,bottom:0,shape:"rect"};
const bound=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
// Exact reviewed image from the screenshot, not a generic oval by title.
export function reviewedCrop(src:string):Crop|null {
 return src==="https://static.wixstatic.com/media/6def76_ae75c78f744b45c08d160fa9bb5eca07~mv2.jpg"
   ?{left:0.013,top:0.075,right:0.013,bottom:0.052,shape:"oval"}:null;
}
export function sanitizedCrop(c:Crop):Crop{
 const left=bound(c.left,0,.85),top=bound(c.top,0,.85);
 return {left,top,right:bound(c.right,0,.90-left),bottom:bound(c.bottom,0,.90-top),shape:c.shape==="oval"?"oval":"rect"};
}
// The sample furniture is a simulated width reference, not a surveyed room.
// Its left/right edges are 20.0% and 88.3% of the image.
export const SAMPLE_REFERENCE_CM=180;
export const SAMPLE_REFERENCE_FRACTION=.683;
export const SAMPLE_WALL_WIDTH_CM=SAMPLE_REFERENCE_CM/SAMPLE_REFERENCE_FRACTION;
export const SAMPLE_ASPECT=4/3;
export const SAMPLE_FURNITURE_TOP=.681;
export type ArtworkSize={first:number;second:number};
export function cropAspect(originalAspect:number,crop:Crop){
 const c=sanitizedCrop(crop);return originalAspect*(1-c.left-c.right)/(1-c.top-c.bottom);
}
// Preserve the photograph's aspect ratio. The longest physical side takes
// precedence because old source descriptions do not specify width/height order.
export function scaleForRoom(size:ArtworkSize|null,artAspect:number,wallWidthCm:number|null,stageAspect:number,manualWidth=20){
 const physical=!!size&&wallWidthCm!==null&&wallWidthCm>0&&Number.isFinite(wallWidthCm);
 const safeAspect=Number.isFinite(artAspect)&&artAspect>.03?artAspect:1;
 const longest=size?Math.max(size.first,size.second):0;
 const widthCm=longest*Math.min(1,safeAspect);
 const raw=physical?widthCm/wallWidthCm!*100:manualWidth;
 const width=Math.max(.8,raw);
 const height=width/safeAspect*stageAspect;
 return {width,height,physical,fits:width<=100&&height<=100};
}
export function demoPosition(height:number,wallWidthCm=SAMPLE_WALL_WIDTH_CM,stageAspect=SAMPLE_ASPECT){
 const gap=12/wallWidthCm*stageAspect*100;
 return bound(SAMPLE_FURNITURE_TOP*100-gap-height/2,height/2,Math.max(height/2,100-height/2));
}
// Points as fractions of the rendered photograph; distance is converted to
// horizontal image fractions even for a diagonal reference.
export type Point={x:number;y:number};
export function wallWidthFromReference(points:Point[],lengthCm:number,aspect:number):number|null{
 if(points.length!==2||!Number.isFinite(lengthCm)||lengthCm<=0||lengthCm>1000||!Number.isFinite(aspect)||aspect<=0)return null;
 if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1))return null;
 const distance=Math.hypot(points[1].x-points[0].x,(points[1].y-points[0].y)/aspect);
 const width=lengthCm/distance;
 return distance>=.03&&width>=10&&width<=5000?width:null;
}
export function estimatedCrop(pixels:Uint8ClampedArray,w:number,h:number):Crop|null{
 if(w<24||h<24||pixels.length!==w*h*4)return null;
 // Conservative corner-colour segmentation. Only suggest a crop on a fairly
 // uniform, light photo background. Ambiguous images require manual review.
 const corner:number[][]=[];
 for(const [x,y] of [[1,1],[w-2,1],[1,h-2],[w-2,h-2]]){
   const sum=[0,0,0,0];let n=0;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     const i=((y+dy)*w+x+dx)*4;for(let c=0;c<4;c++)sum[c]+=pixels[i+c];n++;
   }
   corner.push(sum.map(v=>v/n));
 }
 const bg=[0,1,2,3].map(c=>corner.reduce((s,p)=>s+p[c],0)/4),transparent=bg[3]<20;
 const dist=(r:number,g:number,b:number)=>Math.hypot(r-bg[0],g-bg[1],b-bg[2]);
 if(!transparent&&(Math.min(...bg.slice(0,3))<155||corner.some(p=>dist(p[0],p[1],p[2])>42)))return null;
 const rows=new Array<number>(h).fill(0),cols=new Array<number>(w).fill(0);
 const foreground=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4;
   if(transparent?pixels[i+3]>100:pixels[i+3]>100&&dist(pixels[i],pixels[i+1],pixels[i+2])>48){
     foreground[y*w+x]=1;rows[y]++;cols[x]++;
   }
 }
 const xs=cols.map((n,i)=>n>=h*.075?i:-1).filter(n=>n>=0),ys=rows.map((n,i)=>n>=w*.075?i:-1).filter(n=>n>=0);
 if(!xs.length||!ys.length)return null;
 const l=xs[0],r=xs.at(-1)!,t=ys[0],b=ys.at(-1)!;
 const cw=r-l+1,ch=b-t+1;
 if(cw<w*.28||ch<h*.28||cw*ch>w*h*.975||l> w*.35||t>h*.35||r<w*.65||b<h*.65)return null;
 // Require a recognizable filled silhouette; don't mistake small decorations,
 // label text or a photograph's unrelated edge for the artwork.
 let count=0,ellipseInside=0,ellipseOutside=0,ellipseTotal=0;
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
   const v=foreground[y*w+x],u=(x-l+.5)/cw*2-1,z=(y-t+.5)/ch*2-1;
   const inside=u*u+z*z<=.94;
   count+=v;if(inside){ellipseTotal++;ellipseInside+=v;}else ellipseOutside+=v;
 }
 const area=cw*ch,rect=count/area>=.83,oval=ellipseInside/ellipseTotal>=.80&&ellipseOutside/(area-ellipseTotal)<=.38;
 if(!rect&&!oval)return null;
 const shape=oval&&!rect?"oval":"rect";
 // A 1 px margin prevents cutting the visible painted edge at segmentation noise.
 return sanitizedCrop({left:Math.max(0,(l-1)/w),top:Math.max(0,(t-1)/h),right:Math.max(0,(w-r-2)/w),bottom:Math.max(0,(h-b-2)/h),shape});
}

import test from "node:test";
import assert from "node:assert/strict";
import {isPreview,previewLocked} from "../src/lib/preview-safety.ts";
const approved={VERCEL_ENV:"preview",POYKEE_PREVIEW_STAGING_APPROVED:"true",POYKEE_PREVIEW_SUPABASE_URL:"https://test.example.invalid",NEXT_PUBLIC_SUPABASE_URL:"https://test.example.invalid"};
test("preview mutations are locked by default and production/local are unchanged",()=>{
 assert.equal(isPreview({VERCEL_ENV:"preview"}),true);
 assert.equal(previewLocked({VERCEL_ENV:"preview"}),true);
 assert.equal(previewLocked({VERCEL_GIT_COMMIT_REF:"phase7-preview"}),true);
 assert.equal(previewLocked({VERCEL:"1"}),true);
 assert.equal(previewLocked({VERCEL_ENV:"production",VERCEL:"1"}),false);
 assert.equal(previewLocked({}),false);
});
test("preview's explicit test-database target must match before enabling staging",()=>{
 assert.equal(previewLocked(approved),false);
 assert.equal(previewLocked({...approved,NEXT_PUBLIC_SUPABASE_URL:"https://live.example.invalid"}),true);
 assert.equal(previewLocked({...approved,POYKEE_PREVIEW_STAGING_APPROVED:"false"}),true);
 assert.equal(previewLocked({...approved,POYKEE_PREVIEW_SUPABASE_URL:""}),true);
 assert.equal(previewLocked({...approved,NEXT_PUBLIC_SUPABASE_URL:"https://test.example.invalid/path"}),true);
 assert.equal(previewLocked({...approved,NEXT_PUBLIC_SUPABASE_URL:"http://test.example.invalid"}),true);
});

import test from "node:test";
import assert from "node:assert/strict";
import { deliveryFailure, safeDeliveryError } from "../lib/notification-policy.ts";
test("rate limits honor retry-after",()=>{assert.deepEqual(deliveryFailure(429,180),{status:"retry",delaySeconds:180});assert.equal(deliveryFailure(429,1).delaySeconds,60);});
test("permanent rejections do not retry",()=>{for(const status of [400,401,403,404])assert.equal(deliveryFailure(status).status,"rejected");});
test("ambiguous delivery never retries automatically",()=>{for(const status of [undefined,500,502,504])assert.equal(deliveryFailure(status).status,"uncertain");});
test("bot token is redacted",()=>assert.equal(safeDeliveryError(new Error("https://api.telegram.org/bot123:secret/sendMessage")),"https://api.telegram.org/bot[redacted]/sendMessage"));

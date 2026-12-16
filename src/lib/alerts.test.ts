import { expect,test } from "vitest";
import { transition, subscription, type Alert } from "./alerts";
const a = {fuel:"e10",target:1.75,below:false} as Alert;
const p = {status:"open" as const,prices:{e10:1.75,e5:null,diesel:null}};
test("notify at equality, suppress repeats, rearm above target",()=>{
  expect(transition(a,p)?.below).toBe(true);
  expect(transition({...a,below:true},p)).toBeNull();
  expect(transition({...a,below:true},{...p,prices:{...p.prices,e10:1.76}})?.below).toBe(false);
});
test("closed and missing prices do not change state",()=>{
  expect(transition(a,{...p,status:"closed"})).toBeNull();
  expect(transition({...a,fuel:"diesel"},p)).toBeNull();
});
test("accept supported browser push services only",()=>{
  const keys={auth:"A".repeat(22),p256dh:"B".repeat(87)};
  expect(subscription.safeParse({keys,endpoint:"https://web.push.apple.com/Q"}).success).toBe(true);
  expect(subscription.safeParse({keys,endpoint:"https://example.org/Q"}).success).toBe(false);
});

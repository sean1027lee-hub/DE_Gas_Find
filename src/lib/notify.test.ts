import {test, expect, vi} from "vitest";
import {notify} from "./notify";
const f = vi.hoisted(()=>({redis:vi.fn(),send:vi.fn(),after:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("next/server",()=>({after:f.after}));
vi.mock("./shared",()=>({redis:f.redis}));
vi.mock("./alertStorage",()=>({enabled:()=>true,index:"index",remove:vi.fn()}));
vi.mock("web-push",()=>({sendNotification:f.send}));
test("only one worker can claim a new alert and delivery is deferred",async()=>{
  for (const claimed of [0,"OK"]) {
    vi.clearAllMocks();
    f.redis.mockResolvedValueOnce(0).mockResolvedValueOnce(["key"])
      .mockResolvedValueOnce([JSON.stringify({station:"a",target:1.75,fuel:"e10",below:false})])
      .mockResolvedValueOnce(claimed);
    notify({a:{status:"open",prices:{e10:1.73,e5:null,diesel:null}}});
    expect(f.send).not.toHaveBeenCalled();
    await f.after.mock.calls[0][0]();
    expect(f.send).toHaveBeenCalledTimes(claimed ? 1 : 0);
  }
});

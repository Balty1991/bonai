import { describe, expect, it } from "vitest";
import { sharedPayloadToFile } from "./share-target";

describe("fișierele partajate spre scanare", () => {
  it("transformă payload-ul nativ (base64) într-un File de imagine", async () => {
    const data = btoa("bon-fals");
    const file = sharedPayloadToFile({ name: "bon-whatsapp.jpg", mime: "image/jpeg", data });
    expect(file.name).toBe("bon-whatsapp.jpg");
    expect(file.type).toBe("image/jpeg");
    expect(file.size).toBe(8);
    expect(await file.text()).toBe("bon-fals");
  });

  it("pune nume și tip implicite când nativul nu le știe", () => {
    const file = sharedPayloadToFile({ name: "", mime: "", data: btoa("x") });
    expect(file.name).toBe("bon-partajat.jpg");
    expect(file.type).toBe("image/jpeg");
  });
});

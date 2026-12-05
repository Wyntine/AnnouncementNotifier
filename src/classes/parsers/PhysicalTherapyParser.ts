import { Parser } from "../Parser.ts";

export class PhysicalTherapyParser extends Parser {
  constructor() {
    super("ptr", "ftrfakulte.hacettepe.edu.tr", {
      events: "/tr/duyurular/etkinlikler-5",
      general: "/tr/duyurular/duyurular-1",
      news: "/tr/duyurular/haberler-3",
    });
  }
}

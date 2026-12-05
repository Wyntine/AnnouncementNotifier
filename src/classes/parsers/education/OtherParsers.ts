import { Parser } from "../../Parser.ts";

export class EducationParser extends Parser {
  constructor() {
    super("edu", "egitim.hacettepe.edu.tr", {
      events: "/tr/duyurular/etkinlikler-3",
      general: "/tr/duyurular/guncel_duyurular-1",
      news: "/tr/duyurular/haberler-4",
    });
  }
}

export class TurkishSocialSciencesEducationParser extends Parser {
  constructor() {
    super(
      "edu-tsse",
      "turkceegitimi.hacettepe.edu.tr",
      "/tr/duyurular/duyurular-1",
    );
  }
}

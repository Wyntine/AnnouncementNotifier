import { Parser } from "../../Parser.ts";

export class PhysicalEducationParser extends Parser {
  constructor() {
    super("sport-beo", "beo.hacettepe.edu.tr", {
      general: "/tr/duyurular/genel-1",
      student: "/tr/duyurular/ogrenci-2",
    });
  }
}

export class ExerciseSciencesParser extends Parser {
  constructor() {
    super("sport-esb", "esb.hacettepe.edu.tr", {
      general: "/tr/duyurular/genel-2",
      student: "/tr/duyurular/ogrenci-3",
    });
  }
}

export class RecreationParser extends Parser {
  constructor() {
    super(
      "sport-rekr",
      "rekreasyon.hacettepe.edu.tr",
      "/tr/duyurular/duyurular-2",
    );
  }
}

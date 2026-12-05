import { Parser } from "../../../Parser.ts";

export class AutismSpectrumDisorderEducationParser extends Parser {
  constructor() {
    super(
      "edu-special-asde",
      "otizm.hacettepe.edu.tr",
      "/tr/duyurular/duyurular-1",
    );
  }
}

export class IntellectualDisabilityEducationParser extends Parser {
  constructor() {
    super("edu-special-ide", "zihinengelliler.hacettepe.edu.tr", {
      general: "/tr/duyurular/duyurular-1",
      schedule: "/tr/duyurular/dersler-3",
    });
  }
}

export class GiftedEducationParser extends Parser {
  constructor() {
    super("edu-special-gifted", "ozelyetenekliler.hacettepe.edu.tr", {
      general: "/tr/duyurular/duyurular-1",
      // Will not add archived announcements for now
      // archive: "/tr/duyurular/arsiv_duyurular-11",
    });
  }
}

export class SpecialEducationParser extends Parser {
  constructor() {
    super("edu-special", "ozelegitim.hacettepe.edu.tr", {
      general: "/tr/duyurular/duyurular-17",
      // Will not add archived announcements for now
      // archive: "/tr/duyurular/arsiv_duyurular-15",
    });
  }
}

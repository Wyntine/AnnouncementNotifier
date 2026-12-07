import { Parser } from "../../Parser.ts";

/**
 * Institute parsers.
 *
 * Hacettepe institutes share the same listing format as the department sites:
 * a category page whose rows are <tr> elements with a <td> containing an
 * anchor and a <span class="tarih">. They are parsed by the default
 * Parser#parse() strategy.
 */

export class FineArtsInstituteParser extends Parser {
  constructor() {
    super("arts-inst", "gse.hacettepe.edu.tr", "/tr/duyurular/duyurular-1");
  }
}

export class InformaticsInstituteParser extends Parser {
  constructor() {
    super("inst-inf", "bilisim.hacettepe.edu.tr", {
      general: "/tr/duyurular/duyurular-1",
    });
  }
}

export class EducationalSciencesInstituteParser extends Parser {
  constructor() {
    super(
      "inst-edsci",
      "egitimbilimlerienstitusu.hacettepe.edu.tr",
      "/tr/duyurular/duyurular-1",
    );
  }
}

export class NuclearSciencesInstituteParser extends Parser {
  constructor() {
    super("inst-nucl", "nbe.hacettepe.edu.tr", {
      general: "/tr/duyurular/genel_duyurular-1",
      // The "Other" category is a grid of image links, not announcements.
      // other: "/tr/duyurular/diger_duyurular-3",
      webinar: "/tr/duyurular/webinar_duyurulari_-5",
    });
  }
}

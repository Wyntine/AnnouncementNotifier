import { Parser } from "../../Parser.ts";

/**
 * Administrative unit parsers.
 *
 * These sites share the same listing format as the department sites:
 * a category page whose rows are <tr> elements with a <td> containing an
 * anchor and a <span class="tarih">. They are parsed by the default
 * Parser#parse() strategy.
 */

/**
 * Student Information Directorate (Öğrenci İşleri Daire Başkanlığı).
 */
export class StudentInformationDirectorateParser extends Parser {
  constructor() {
    super("oidb", "oidb.hacettepe.edu.tr", {
      current: "/tr/duyurular/guncel_duyurular-1",
      // Not adding archived announcements for now
      // archive: "/tr/duyurular/arsiv-4",
    });
  }
}

/**
 * Medical Education Information Office (Tıp Fakültesi Eğitim Bilgi İşlem).
 * Category pages exist per semester, but the main listing aggregates them.
 */
export class MedicalInformationParser extends Parser {
  constructor() {
    super("medinfo", "medinfo.hacettepe.edu.tr", "/tr/duyurular/duyurular-1");
  }
}

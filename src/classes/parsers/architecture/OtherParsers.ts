import { Parser } from "../../Parser.ts";

export class ArchitectureFacultyParser extends Parser {
  constructor() {
    super("arch", "mimarlikfakultesi.hacettepe.edu.tr", {
      events: "/tr/duyurular/mesleki_destekli_etkinlik-7",
      staff: "/tr/duyurular/personel_duyurulari-10",
      celebration: "/tr/duyurular/kutlama_ve_taziye_duyurulari-23",
      competition: "/tr/duyurular/yarisma-25",
      student: "/tr/duyurular/ogrenci_duyurulari_burslar-32",
    });
  }
}

export class ArchitectureDepartmentParser extends Parser {
  constructor() {
    super(
      "arch-dept",
      "architecture.hacettepe.edu.tr",
      "/tr/duyurular/duyurular-1",
    );
  }
}

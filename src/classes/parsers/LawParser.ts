import { Parser } from "../Parser.ts";

export class LawParser extends Parser {
  constructor() {
    super("law", "hukukfakultesi.hacettepe.edu.tr", {
      other: "/tr/duyurular/diger_duyurular-5",
      postgrad: "/tr/duyurular/yuksek_lisans_ve_doktora_duyurular-1",
      undergrad: "/tr/duyurular/lisans_duyurulari-4",
    });
  }
}

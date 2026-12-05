import { Parser } from "../Parser.ts";

export class MedicineParser extends Parser {
  constructor() {
    super("medicine", "tip.hacettepe.edu.tr", {
      undergraduate: "/tr/duyurular/mezuniyet_oncesi_egitim_duyuru-1",
      postgraduate: "/tr/duyurular/mezuniyet_sonrasi_egitim_duyur-4",
      events: "/tr/duyurular/etkinlik-27",
      general: "/tr/duyurular/genel_duyuru-5",
    });
  }
}

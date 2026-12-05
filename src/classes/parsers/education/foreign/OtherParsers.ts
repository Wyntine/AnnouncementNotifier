import { Parser } from "../../../Parser.ts";

export class EnglishLangTeachParser extends Parser {
  constructor() {
    super("edu-foreign-en", "elt.hacettepe.edu.tr", {
      exams: "/tr/duyurular/sinav_takvimleri-4",
      general: "/tr/duyurular/anabilim_dali_duyurulari-6",
      postGrad: "/tr/duyurular/lisansustu_duyurular-5",
      schedule: "/tr/duyurular/ders_programlari-3",
    });
  }
}

export class ForeignLangEduParser extends Parser {
  constructor() {
    super(
      "edu-foreign",
      "yde.hacettepe.edu.tr",
      "/tr/duyurular/yabanci_diller_egitimi_bolum_d-1",
    );
  }
}

export class FrenchLangTeachParser extends Parser {
  constructor() {
    super(
      "edu-foreign-fr",
      "fdo.hacettepe.edu.tr",
      "/tr/duyurular/duyurular-1",
    );
  }
}

export class GermanLangTeachParser extends Parser {
  constructor() {
    super("edu-foreign-de", "adea.hacettepe.edu.tr", {
      consultancy: "/tr/duyurular/danismanlik-16",
      courseReg: "/tr/duyurular/ders_program_kaydi-21",
      courses: "/tr/duyurular/derslerle_ilgili_duyurular-17",
      doubleMajor: "/tr/duyurular/cift_anadal-15",
      eduPrograms: "/tr/duyurular/ogretim_programlari-12",
      erasmus: "/tr/duyurular/erasmus-13",
      events: "/tr/duyurular/etkinlikler-35",
      exams: "/tr/duyurular/sinav_programlari-10",
      farabi: "/tr/duyurular/farabi-14",
      graduation: "/tr/duyurular/mezuniyet_islemleri-19",
      newcomers: "/tr/duyurular/yeni_gelen_ogrenciler_18",
      news: "/tr/duyurular/haberler-34",
      other: "/tr/duyurular/diger-20",
      schedule: "/tr/duyurular/ders_programlari-11",
    });
  }
}

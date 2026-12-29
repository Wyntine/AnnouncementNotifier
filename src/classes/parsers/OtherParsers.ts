import { Parser } from "../Parser";

export class ConservatoryParser extends Parser {
  constructor() {
    super("conservatory", "adk.hacettepe.edu.tr", {
      achievements: "/tr/duyurular/basari_odul-14",
      concerts: "/tr/duyurular/konserler-5",
      exams: "/tr/duyurular/sinav_duyurulari-10",
      other: "/tr/duyurular/diger-15",
      performingArts: "/tr/duyurular/sahne_sanatlari-11",
      seminars: "/tr/duyurular/seminersempozyum-32",
      masterClasses: "/tr/duyurular/ustalik_siniflari-19",
      competitions: "/tr/duyurular/yarismalar-29",
    });
  }
}

export class DentistryParser extends Parser {
  constructor() {
    super("dentistry", "dis.hacettepe.edu.tr", {
      general: "/tr/duyurular/genel_duyurular-2",
      student: "/tr/duyurular/ogrenci_duyurulari-3",
    });
  }
}

export class ForeignLanguagesInstituteParser extends Parser {
  constructor() {
    super("flangs", "ydyo.hacettepe.edu.tr", {
      general: "/tr/duyurular/genel-1",
      de: "/tr/duyurular/almanca_hazirlik-5",
      fr: "/tr/duyurular/fransizca_hazirlik-6",
      en: "/tr/duyurular/ingilizce_hazirlik-2",
      ml: "/tr/duyurular/modern_diller-7",
      // Fetches too much old announcements. Will not use this.
      // archive: "/tr/duyurular/duyuru_arsivi-18",
    });
  }
}

export class LawParser extends Parser {
  constructor() {
    super("law", "hukukfakultesi.hacettepe.edu.tr", {
      other: "/tr/duyurular/diger_duyurular-5",
      postgrad: "/tr/duyurular/yuksek_lisans_ve_doktora_duyurular-1",
      undergrad: "/tr/duyurular/lisans_duyurulari-4",
    });
  }
}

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

// May have more branches
export class NursingParser extends Parser {
  constructor() {
    super("nursing", "hemsirelik.hacettepe.edu.tr", {
      events: "/tr/duyurular/etkinlikler-17",
      general: "/tr/duyurular/duyurular-2",
      news: "/tr/duyurular/haberler-15",
    });
  }
}

export class PharmacyParser extends Parser {
  constructor() {
    super("pharmacy", "eczacilik.hacettepe.edu.tr", {
      general: "/tr/duyurular/guncel_duyurular-43",
      // Will not add archived announcements for now
      // archive: "/tr/duyurular/duyuru_arsivi-24",
      meetings: "/tr/duyurular/toplanti_gundemleri-44",
    });
  }
}

export class PhysicalTherapyParser extends Parser {
  constructor() {
    super("ptr", "ftrfakulte.hacettepe.edu.tr", {
      events: "/tr/duyurular/etkinlikler-5",
      general: "/tr/duyurular/duyurular-1",
      news: "/tr/duyurular/haberler-3",
    });
  }
}

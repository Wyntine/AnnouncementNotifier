import { Parser } from "../Parser.ts";

/**
 * Ankara State Conservatory parsers.
 *
 * Uses the same listing format as the other Hacettepe department sites
 * (category page rows with a <span class="tarih">), parsed by the default
 * Parser#parse() strategy.
 */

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

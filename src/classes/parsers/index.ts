import type { Parser } from "../Parser.ts";

import * as administrative from "./administrative/index.ts";
import * as administrativeSciences from "./administrative-sciences/index.ts";
import * as architecture from "./architecture/index.ts";
import { ConservatoryParser } from "./ConservatoryParser.ts";
import * as computing from "./computing/index.ts";
import { DentistryParser } from "./DentistryParser.ts";
import * as education from "./education/index.ts";
import * as engineering from "./engineering/index.ts";
import { ForeignLanguagesInstituteParser } from "./ForeignLanguagesInstituteParser.ts";
import * as finearts from "./finearts/index.ts";
import * as health from "./health/index.ts";
import * as institutes from "./institutes/index.ts";
import { LawParser } from "./LawParser.ts";
import * as literature from "./literature/index.ts";
import { MedicineParser } from "./MedicineParser.ts";
import { NursingParser } from "./NursingParser.ts";
import { PharmacyParser } from "./PharmacyParser.ts";
import { PhysicalTherapyParser } from "./PhysicalTherapyParser.ts";
import { SKSDBParser } from "./SKSDBParser.ts";
import * as science from "./science/index.ts";
import * as sportssciences from "./sportssciences/index.ts";

export {
  administrative,
  administrativeSciences,
  architecture,
  ConservatoryParser,
  computing,
  DentistryParser,
  education,
  engineering,
  ForeignLanguagesInstituteParser,
  finearts,
  health,
  institutes,
  LawParser,
  literature,
  MedicineParser,
  NursingParser,
  PharmacyParser,
  PhysicalTherapyParser,
  SKSDBParser,
  science,
  sportssciences,
};

export function collectAllParsers(): Parser[] {
  const additionalParsers = [
      DentistryParser,
      PharmacyParser,
      ForeignLanguagesInstituteParser,
      PhysicalTherapyParser,
      LawParser,
      NursingParser,
      MedicineParser,
      SKSDBParser,
      ConservatoryParser,
    ] as const,
    allParserConstructors = [
      administrative,
      administrativeSciences,
      architecture,
      computing,
      education,
      engineering,
      institutes,
      literature,
      finearts,
      health,
      science,
      sportssciences,
    ]
      .flatMap((department) => Object.values(department))
      .concat(additionalParsers);

  return allParserConstructors.map((parser) => new parser());
}

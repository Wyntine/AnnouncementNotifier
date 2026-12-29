import type { Parser } from "../Parser.ts";

import * as administrative from "./administrative/index.ts";
import * as administrativeSciences from "./administrative-sciences/index.ts";
import * as architecture from "./architecture/index.ts";
import * as computing from "./computing/index.ts";
import * as education from "./education/index.ts";
import * as engineering from "./engineering/index.ts";
import * as finearts from "./finearts/index.ts";
import * as health from "./health/index.ts";
import * as institutes from "./institutes/index.ts";
import * as literature from "./literature/index.ts";
import * as others from "./OtherParsers.ts";
import { SKSDBParser } from "./SKSDBParser.ts";
import * as science from "./science/index.ts";
import * as sportssciences from "./sportssciences/index.ts";

export {
  administrative,
  administrativeSciences,
  architecture,
  computing,
  education,
  engineering,
  finearts,
  health,
  institutes,
  literature,
  others,
  SKSDBParser,
  science,
  sportssciences,
};

export function collectAllParsers(): Parser[] {
  const additionalParsers = [SKSDBParser] as const;
  const allParserConstructors = [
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
    others,
  ]
    .flatMap((department) => Object.values(department))
    .concat(additionalParsers);

  return allParserConstructors.map((parser) => new parser());
}

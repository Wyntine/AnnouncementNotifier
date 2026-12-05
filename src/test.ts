import { writeFile } from "node:fs/promises";
import { Checker } from "./classes/Checker.ts";
import type { Parser } from "./classes/Parser.ts";
import * as parsers from "./classes/parsers/index.ts";
import { log } from "./utils/log.ts";

const ANNOUNCEMENTS_PER_PARSER = 5;
const checkedParsers = [parsers.health.SpeechTherapyParser]
  .flatMap<new () => Parser>((parser) =>
    typeof parser === "function" ? parser : Object.values(parser),
  )
  .map((NewParser) => new NewParser()) satisfies Parser[];

log(checkedParsers);

const checker = new Checker();
checker.enableTestMode(ANNOUNCEMENTS_PER_PARSER);

const parserData = await checker.fetchParsers({
  parsers: checkedParsers,
});
const time = new Date();

await writeFile(
  `./test/test-${time.toLocaleDateString("tr").split(".").toReversed().join(".")}-${time.toLocaleTimeString("tr")}.json`,
  JSON.stringify(parserData, null, " "),
);

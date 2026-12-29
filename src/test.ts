import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { Checker } from "./classes/Checker.ts";
import type { Parser } from "./classes/Parser.ts";
import * as parsers from "./classes/parsers/index.ts";
import { SqlDatabase } from "./classes/SqlDatabase.ts";
import { log } from "./utils/log.ts";

const ANNOUNCEMENTS_PER_PARSER = 20;

const checkedParsers = [parsers.computing.CSParser]
  .flatMap<new () => Parser>((parser) =>
    typeof parser === "function" ? parser : Object.values(parser),
  )
  .map((NewParser) => new NewParser()) satisfies Parser[];

log(checkedParsers);

const database = new SqlDatabase();
const checker = new Checker(database);
checker.enableTestMode(ANNOUNCEMENTS_PER_PARSER);

const parserData = await checker.fetchParsers({
  parsers: checkedParsers,
});
const time = new Date();

if (!existsSync("./test")) {
  await mkdir("./test");
}

await writeFile(
  `./test/test-${time.toLocaleDateString("tr").split(".").toReversed().join(".")}-${time.toLocaleTimeString("tr")}.json`,
  JSON.stringify(parserData, null, " "),
);

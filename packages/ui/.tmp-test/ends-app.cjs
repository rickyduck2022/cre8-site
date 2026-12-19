const fs = require("fs");
const raw = fs.readFileSync("../../apps/web/src/app/App.tsx", "utf8");
const lines = raw.split("\n");
for (let n = 405; n <= 412; n++) console.log(n + ": " + (lines[n - 1].endsWith("\r") ? "CRLF" : "LF"));
console.log("---");
for (let n = 990; n <= 1030; n++) console.log(n + ": " + (lines[n - 1].endsWith("\r") ? "CRLF" : "LF") + " | " + JSON.stringify(lines[n - 1].slice(0, 60)));

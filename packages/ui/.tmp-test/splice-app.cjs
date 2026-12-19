const fs = require("fs");
const target = "../../apps/web/src/app/App.tsx";
const lines = fs.readFileSync(target, "utf8").split(/\r?\n/);
const startIdx = lines.findIndex((l, i) => l.trim() === "useEffect(() => {" && lines[i + 1] && lines[i + 1].trim() === "let depth = 0;");
const endIdx = lines.findIndex((l) => l.includes("}, [activeSection, chatBuddyId, state.buddies, groups]);"));
if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) { console.log("ABORT anchors"); process.exit(1); }
console.log("replacing lines " + (startIdx + 1) + "-" + (endIdx + 1));
const block = ["  const appDropActive = useGlobalFileDropPrompt(handleAppDrop);"];
const stateIdx = lines.findIndex((l) => l.includes("const [appDropActive, setAppDropActive]"));
if (stateIdx < 0) { console.log("ABORT state line"); process.exit(1); }
let out = [...lines.slice(0, startIdx), ...block, ...lines.slice(endIdx + 1)];
const stateIdx2 = out.findIndex((l) => l.includes("const [appDropActive, setAppDropActive]"));
out = [...out.slice(0, stateIdx2), ...out.slice(stateIdx2 + 1)];
fs.writeFileSync(target, out.join("\r\n"), "utf8");
console.log("spliced App drag block, lines: " + out.length);

import { readFileSync, writeFileSync } from "node:fs";

const files = [
  "packages/ui/src/molecules/DubUploadForm/DubUploadForm.tsx",
  "apps/web/src/components/PackEditor.tsx",
  "apps/web/src/components/StemBundleUpload.tsx",
  "packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx",
];
for (const file of files) {
  let text = readFileSync(file, "utf8");
  const before = text;
  text = text.split("Â·").join("·");
  if (text !== before) {
    writeFileSync(file, text);
    console.log(file, "fixed");
  } else {
    console.log(file, "unchanged");
  }
  const bad = (text.match(/Â/g) || []).length;
  console.log(file, "remaining Â count:", bad);
}

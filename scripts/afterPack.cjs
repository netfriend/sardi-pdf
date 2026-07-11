const path = require("node:path");
const rcedit = require("rcedit");

/** @param {import('electron-builder').AfterPackContext} context */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const iconPath = path.join(context.packager.projectDir, "build", "icon.ico");
  const version = context.packager.appInfo.version;

  await rcedit(exePath, {
    icon: iconPath,
    "file-version": version,
    "product-version": version,
    "version-string": {
      CompanyName: "Sardi",
      FileDescription: "Sardi PDF",
      ProductName: "Sardi PDF",
      InternalName: "SardiPDF",
      OriginalFilename: "Sardi PDF.exe",
      LegalCopyright: "Copyright Sardi",
    },
  });

  console.log(`Patched executable metadata: ${exeName}`);
};

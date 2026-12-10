const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const python = path.join(root, "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
if (!fs.existsSync(python)) {
  console.error("Create the virtual environment first with python -m venv venv and install requirements.txt.");
  process.exit(1);
}
const args = process.argv.slice(2);
if (args[0] === "--test") {
  const scan = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      if (entry.isDirectory() && entry.name !== "__pycache__") scan(filename);
      else if (entry.isFile() && entry.name.endsWith(".py") && fs.readFileSync(filename).includes(0)) {
        throw new Error(`Python source contains null bytes: ${path.relative(root, filename)}`);
      }
    }
  };
  for (const directory of ["backend", "tests"]) scan(path.join(root, directory));
}
const testing = args[0] === "--test";
const temporaryData = testing ? fs.mkdtempSync(path.join(os.tmpdir(), "documind-tests-")) : null;
const environment = { ...process.env };
if (testing) {
  Object.assign(environment, {
    DATA_DIR: temporaryData, VECTOR_STORE_BACKEND: "chroma",
    HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1",
    ANONYMIZED_TELEMETRY: "False",
  });
}
try {
  const result = spawnSync(python, testing ? ["-m", "unittest", "discover", "-s", "tests", "-v"] : args, {
    cwd: root, env: environment, stdio: "inherit",
  });
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
} finally {
  if (temporaryData) fs.rmSync(temporaryData, { recursive: true, force: true });
}

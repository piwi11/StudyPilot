const { developmentAddresses } = require("./lan.cjs");
const { spawn } = require("node:child_process");

const addresses = developmentAddresses();
const address =
  process.argv[2] ||
  addresses.find((ip) => ip.startsWith("192.168.")) ||
  addresses[0];
if (!addresses.includes(address)) {
  console.error("Conecta el ordenador a la red local y vuelve a intentarlo.");
  process.exit(1);
}
const port = process.env.PORT || "3000";
console.log(`Servidor para el Mosaico: http://${address}:${port}`);
const child = spawn(
  process.execPath,
  [
    require.resolve("next/dist/bin/next"),
    "dev",
    "--webpack",
    "-H",
    "0.0.0.0",
    "-p",
    port,
  ],
  { stdio: "inherit", env: { ...process.env, MOSAICO_ENABLED: "1" } },
);
child.on("exit", (code) => process.exit(code ?? 0));

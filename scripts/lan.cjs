const { networkInterfaces } = require("node:os");

function developmentAddresses() {
  const addresses = Object.entries(networkInterfaces())
    .filter(([name]) => !/tailscale|zerotier|virtual|vethernet|vpn/i.test(name))
    .flatMap(([, networks]) => networks || [])
    .filter((network) => network.family === "IPv4" && !network.internal)
    .map((network) => network.address)
    .filter((ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
  return [...new Set(addresses)];
}

module.exports = { developmentAddresses };

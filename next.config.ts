import { developmentAddresses } from "./scripts/lan.cjs";

export default {
  devIndicators: false,
  allowedDevOrigins: developmentAddresses(),
};

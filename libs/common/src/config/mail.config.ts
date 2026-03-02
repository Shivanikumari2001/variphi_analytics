import { registerAs } from "@nestjs/config";

export const MAIL_CONFIG = registerAs("MAIL", () => {
  return {
    SES_ACCESS_KEY: process.env["SES_ACCESS_KEY"],
    SES_SECRET_KEY: process.env["SES_SECRET_KEY"],
    SES_REGION: process.env["SES_REGION"],
    SES_VERIFY_SENDER_EMAIL : process.env["SES_VERIFY_SENDER_EMAIL"]
  };
});
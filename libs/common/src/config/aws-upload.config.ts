import { registerAs } from "@nestjs/config";

export const AWS_UPLOAD_CONFIG = registerAs("UPLOAD", () => {
  return {
    S3_REGION: process.env["UPLOAD_S3_REGION"],
    ACCESS_KEY_ID: process.env["UPLOAD_ACCESS_KEY_ID"],
    ACCESS_KEY_SECRET:process.env["UPLOAD_ACCESS_KEY_SECRET"],
    S3_BUCKET_NAME:process.env["UPLOAD_S3_BUCKET_NAME"],
    GCS_BUCKET_NAME:process.env["UPLOAD_GCS_BUCKET_NAME"]
  };
});